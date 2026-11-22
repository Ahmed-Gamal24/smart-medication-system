import assert from 'node:assert/strict';
import { randomUUID, createDecipheriv } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { ApiClient } from '../src/core/client.ts';
import { OfflineQueue } from '../src/core/offlineQueue.ts';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const project = process.env.TEST_POSTGRES_PROJECT;
if (!project?.startsWith('smart-medication-api-smoke-'))
  throw new Error(
    'Run this integration through ops/smoke_mobile_api.sh with its disposable database.',
  );
const baseURL = process.env.SMOKE_API_ORIGIN;
const origin = new URL(baseURL);
if (origin.hostname !== '127.0.0.1' || origin.protocol !== 'http:')
  throw new Error('The smoke test requires its isolated loopback API.');
const password = 'MobileSmokePassword123!',
  suffix = randomUUID();
const storage = () => {
  const data = new Map();
  return {
    get: async (key) => data.get(key) ?? null,
    set: async (key, value) => {
      data.set(key, value);
    },
    remove: async (key) => {
      data.delete(key);
    },
  };
};
const patient = new ApiClient({ baseURL, storage: storage() }),
  doctor = new ApiClient({ baseURL, storage: storage() }),
  operator = new ApiClient({ baseURL, storage: storage() });
const sql = (text) =>
  execFileSync(
    'docker',
    [
      'compose',
      '-p',
      project,
      '-f',
      'compose.test.yaml',
      'exec',
      '-T',
      'db',
      'psql',
      '-X',
      '-v',
      'ON_ERROR_STOP=1',
      '-At',
      '-U',
      'postgres',
      '-d',
      'smart_medication_test',
      '-c',
      text,
    ],
    { cwd: root, encoding: 'utf8' },
  ).trim();
assert.equal(sql('select current_database()'), 'smart_medication_test');
function actionToken(user, purpose) {
  assert.match(user, /^[0-9a-f-]{36}$/i);
  assert.ok(['verify_email', 'delete_account'].includes(purpose));
  const row = JSON.parse(
    sql(
      `select json_build_object('id',id,'body',body_ciphertext) from outbound_emails where user_id='${user}' and purpose='${purpose}' order by created_at desc limit 1`,
    ),
  );
  const data = Buffer.from(row.body.split('.').at(-1), 'base64'),
    payload = data.subarray(12),
    decipher = createDecipheriv('aes-256-gcm', Buffer.alloc(32), data.subarray(0, 12));
  decipher.setAAD(Buffer.from(row.id));
  decipher.setAuthTag(payload.subarray(-16));
  const body = Buffer.concat([
    decipher.update(payload.subarray(0, -16)),
    decipher.final(),
  ]).toString();
  const token = body.match(/#token=([A-Za-z0-9_-]+)/);
  assert.ok(token);
  return token[1];
}
const patientEmail = `smoke-p-${suffix}@example.com`,
  doctorEmail = `smoke-d-${suffix}@example.com`;
const p = await patient.authenticate('/auth/register', {
  fullName: 'HTTP smoke patient',
  email: patientEmail,
  password,
  role: 'patient',
  preferredLanguage: 'en',
});
await patient.publicRequest('/auth/verify-email', { token: actionToken(p.userId, 'verify_email') });
await patient.request('/patients', 'POST', { userId: p.userId, timezone: 'UTC' });
const d = await doctor.authenticate('/auth/register', {
  fullName: 'HTTP smoke clinician',
  email: doctorEmail,
  password,
  role: 'patient',
  preferredLanguage: 'en',
});
await doctor.publicRequest('/auth/verify-email', { token: actionToken(d.userId, 'verify_email') });
const application = await doctor.request('/api/doctor-applications', 'POST', {
  licenseNumber: 'HTTP-' + suffix,
  specialty: 'Internal medicine',
});
await doctor.clear();
await operator.authenticate('/auth/login', {
  email: process.env.SMOKE_OPERATOR_EMAIL,
  password: process.env.SMOKE_OPERATOR_PASSWORD,
});
await operator.request(`/api/admin/doctor-applications/${application.id}/review`, 'POST', {
  decision: 'approved',
  reason: 'Isolated end-to-end fixture',
  revision: application.revision,
});
await doctor.authenticate('/auth/login', { email: doctorEmail, password });
const relation = await doctor.request('/api/doctor-patient-relations', 'POST', {
  patientId: p.userId,
});
await patient.request('/api/doctor-patient-relations/' + relation.id, 'PUT', {
  status: 'accepted',
});
const scheduled = new Date(Date.now() + 5 * 60000),
  date = scheduled.toISOString().slice(0, 10),
  time = scheduled.toISOString().slice(11, 19);
const treatment = {
  eventId: randomUUID(),
  patientId: p.userId,
  startDate: date,
  medications: [
    {
      drugName: 'HTTP fixture only',
      dosage: 'As prescribed',
      schedules: [{ time, frequency: 'daily', days: [] }],
    },
  ],
};
const created = await doctor.request('/api/treatments', 'POST', treatment);
assert.deepEqual(await doctor.request('/api/treatments', 'POST', treatment), created);
const treatments = await patient.request('/api/treatments?limit=20');
assert.equal(treatments[0].medications.length, 1);
assert.equal(treatments[0].remindersEnabled, false);
assert.equal(
  (await patient.request(`/api/dose-occurrences?patientId=${p.userId}&from=${date}&to=${date}`))
    .length,
  0,
);
await patient.request(`/api/treatments/${created.prescriptionId}/reminders`, 'PUT', {
  enabled: true,
});
assert.equal((await patient.request(`/api/reminder-plan`)).rules.length, 1);
const occurrences = await patient.request(
  `/api/dose-occurrences?patientId=${p.userId}&from=${date}&to=${date}`,
);
assert.equal(occurrences.length, 1);
const queue = new OfflineQueue(storage()),
  body = { eventId: randomUUID(), status: 'taken', takenAt: new Date().toISOString() };
await queue.enqueue(p.userId, {
  occurrenceId: occurrences[0].id,
  body,
  createdAt: new Date().toISOString(),
});
let result;
await queue.flush(
  p.userId,
  async (entry) => {
    result = await patient.request(
      `/api/dose-occurrences/${entry.occurrenceId}/confirm`,
      'POST',
      entry.body,
    );
    return result;
  },
  () => true,
);
assert.equal((await queue.list(p.userId)).length, 0);
assert.deepEqual(
  await patient.request(`/api/dose-occurrences/${occurrences[0].id}/confirm`, 'POST', body),
  result,
);
await patient.publicRequest('/auth/request-account-deletion', { email: patientEmail });
await patient.publicRequest('/auth/confirm-account-deletion', {
  token: actionToken(p.userId, 'delete_account'),
});
await assert.rejects(() => patient.request('/users/' + p.userId));
await doctor.publicRequest('/auth/request-account-deletion', { email: doctorEmail });
await doctor.publicRequest('/auth/confirm-account-deletion', {
  token: actionToken(d.userId, 'delete_account'),
});
await operator.logout();
console.log(
  'Clinical HTTP flow passed: verification, professional review, patient consent, treatment replay, offline confirmation replay and account deletion.',
);
