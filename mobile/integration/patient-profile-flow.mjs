// Run only against the disposable local API + Mailpit described in mobile/README.md.
// Creates its own synthetic patient and erases that account through mailbox proof.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ApiClient } from '../src/core/client.ts';
import { patientProfileBody, profileDraft } from '../src/core/profile.ts';
import { localDate } from '../src/core/dates.ts';
import { historyWindow } from '../src/core/history.ts';

function localOrigin(value) {
  const url = new URL(value);
  if (
    url.protocol !== 'http:' ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    throw new Error('This test accepts only a loopback HTTP origin.');
  return url.origin;
}
const origin = localOrigin(process.env.SMOKE_API_ORIGIN || 'http://127.0.0.1:8080');
const mailpit = localOrigin(process.env.MAILPIT_ORIGIN || 'http://127.0.0.1:8025');
const email = `patient-profile-qa-${randomUUID()}@example.test`;
const storage = new Map();
const api = new ApiClient({
  baseURL: origin,
  storage: {
    get: async (key) => storage.get(key) ?? null,
    set: async (key, value) => {
      storage.set(key, value);
    },
    remove: async (key) => {
      storage.delete(key);
    },
  },
});
async function json(url) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`Local test service returned HTTP ${response.status}.`);
  return response.json();
}
async function tokenFor(page) {
  for (let attempt = 0; attempt < 25; attempt++) {
    const found = await json(mailpit + '/api/v1/search?query=' + encodeURIComponent('to:' + email));
    for (const item of found.messages ?? []) {
      const message = await json(mailpit + '/api/v1/message/' + encodeURIComponent(item.ID));
      if (!message.To?.some((recipient) => recipient.Address === email)) continue;
      const token = String(message.Text || '').match(
        new RegExp(page + '\\.html#token=([A-Za-z0-9_-]+)'),
      )?.[1];
      if (token) return token;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error('The synthetic account email did not arrive in local Mailpit.');
}

let created = false;
try {
  await json(origin + '/readyz');
  const session = await api.authenticate('/auth/register', {
    fullName: 'Synthetic patient profile QA',
    email,
    password: 'Local-QA-' + randomUUID(),
    role: 'patient',
    preferredLanguage: 'en',
  });
  created = true;
  await api.publicRequest('/auth/verify-email', { token: await tokenFor('verify-email') });
  const user = await api.request('/users/' + session.userId);
  assert.equal(user.emailVerified, true);

  const draft = profileDraft(null);
  Object.assign(draft, {
    timezone: 'Africa/Cairo',
    dateOfBirth: '2000-02-29',
    gender: 'female',
    bloodType: 'O+',
    medicalHistory: 'Synthetic QA record',
    emergencyContactName: 'Synthetic contact',
    emergencyContactPhone: '+201000000000',
  });
  const body = patientProfileBody(session.userId, draft);
  const createdProfile = await api.request('/patients', 'POST', body);
  const profile = await api.request('/patients/by-user/' + session.userId);
  for (const key of Object.keys(body)) assert.deepEqual(profile[key], body[key]);
  console.log('PASS: verified registration and complete patient profile round trip.');

  const changed = profileDraft(profile);
  changed.timezone = 'America/New_York';
  const updated = await api.request(
    '/patients/' + createdProfile.id,
    'PUT',
    patientProfileBody(session.userId, changed),
  );
  assert.equal(updated.medicalHistory, draft.medicalHistory);
  assert.equal(updated.dateOfBirth, draft.dateOfBirth);
  console.log('PASS: changing timezone preserves existing profile fields.');

  const cleared = profileDraft(null);
  cleared.timezone = updated.timezone;
  await api.request(
    '/patients/' + createdProfile.id,
    'PUT',
    patientProfileBody(session.userId, cleared),
  );
  const empty = await api.request('/patients/by-user/' + session.userId);
  for (const field of [
    'dateOfBirth',
    'gender',
    'bloodType',
    'medicalHistory',
    'emergencyContactName',
    'emergencyContactPhone',
  ])
    assert.equal(empty[field], null);
  console.log('PASS: optional profile fields clear explicitly without clearing timezone.');

  const window = historyWindow(localDate(new Date(), empty.timezone), 0);
  const query = `?patientId=${session.userId}&from=${window.from}&to=${window.to}`;
  assert.deepEqual(await api.request('/api/dose-occurrences' + query), []);
  const summary = await api.request('/api/adherence-summary' + query);
  assert.equal(summary.evaluated, 0);
  assert.equal(summary.confirmedPercentage, null);
  console.log(
    'PASS: history requests respect the patient timezone and show no invented adherence.',
  );
} finally {
  if (created) {
    await api.publicRequest('/auth/request-account-deletion', { email });
    await api.publicRequest('/auth/confirm-account-deletion', {
      token: await tokenFor('delete-account'),
    });
    console.log('PASS: synthetic test account erased through the public mailbox-confirmed flow.');
  }
  await api.clear();
}
