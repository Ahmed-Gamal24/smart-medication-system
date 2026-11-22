import test from 'node:test';
import assert from 'node:assert/strict';
import { OfflineCare, type CareSnapshot } from '../src/core/offlineCare.ts';
import { ApiClient } from '../src/core/client.ts';
import type { PrivateStorage, Session, Treatment } from '../src/core/types';
class Memory implements PrivateStorage {
  values = new Map<string, string>();
  fail: ((key: string) => boolean) | null = null;
  async get(k: string) {
    return this.values.get(k) ?? null;
  }
  async set(k: string, v: string) {
    if (this.fail?.(k)) throw new Error('Disk full');
    this.values.set(k, v);
  }
  async remove(k: string) {
    this.values.delete(k);
  }
}
const session: Session = {
  userId: 'patient',
  role: 'patient',
  emailVerified: true,
  accessToken: 'access',
  refreshToken: 'refresh',
  tokenType: 'Bearer',
  expiresIn: 900,
  refreshExpiresIn: 3600,
};
const treatment = (id: string, status = 'active'): Treatment => ({
  id,
  patientId: 'patient',
  patientName: 'Patient',
  doctorId: null,
  doctorName: null,
  source: 'personal',
  remindersEnabled: true,
  startDate: '2026-01-01',
  status,
  medications: [],
});
const snapshot = (): CareSnapshot => ({
  version: 1,
  owner: 'patient',
  savedAt: new Date().toISOString(),
  user: {
    id: 'patient',
    role: 'patient',
    email: 'fake@example.invalid',
    fullName: 'Fake patient',
    emailVerified: true,
    preferredLanguage: 'ar',
  },
  profile: null,
  treatments: [treatment('rx1')],
  occurrences: [],
});

test('saved prescriptions and unvisited details survive a restart and remain patient-owned', async () => {
  const storage = new Memory(),
    care = new OfflineCare(storage),
    value = snapshot();
  value.treatments = [treatment('rx1'), treatment('rx2', 'completed')];
  await care.save(value);
  const restarted = new OfflineCare(storage);
  assert.equal((await restarted.lookup<Treatment>(session, '/api/treatments/rx2'))?.data.id, 'rx2');
  assert.equal(
    (
      await restarted.lookup<Treatment[]>(
        session,
        '/api/treatments?patientId=patient&status=active&limit=10&offset=0',
      )
    )?.data.length,
    1,
  );
  for (const path of [
    '/api/treatments?patientId=other',
    '/api/treatments/rx-missing',
    '/api/treatments?status=invalid',
    '//evil.invalid/api/treatments',
    '/api/my-practice',
  ])
    assert.equal(await restarted.lookup(session, path), null);
  assert.equal(await restarted.lookup({ ...session, userId: 'other' }, '/api/treatments'), null);
  assert.equal(await restarted.lookup({ ...session, role: 'doctor' }, '/api/treatments'), null);
});

test('a torn snapshot cannot replace the complete cache and logout removes partial writes too', async () => {
  const storage = new Memory(),
    care = new OfflineCare(storage);
  await care.save(snapshot());
  const changed = { ...snapshot(), treatments: [treatment('new')] };
  storage.fail = (k) => k.includes('-b-1');
  await assert.rejects(care.save(changed), /Disk full/);
  storage.fail = null;
  const restarted = new OfflineCare(storage);
  assert.equal((await restarted.load('patient'))?.treatments[0].id, 'rx1');
  await restarted.clear('patient');
  assert.equal(await restarted.load('patient'), null);
  assert.equal(storage.values.size, 0);
});

test('an interrupted account change prevents publishing and is safe to purge', async () => {
  const storage = new Memory(),
    care = new OfflineCare(storage);
  let current = true;
  const set = storage.set.bind(storage);
  storage.set = async (k, v) => {
    await set(k, v);
    if (k.includes('-a-0')) current = false;
  };
  await care.save(snapshot(), () => current);
  assert.equal(await care.load('patient'), null);
  await care.clear('patient');
  assert.equal(storage.values.size, 0);
});

test('sync downloads every treatment page; a failed refresh retains the last complete snapshot', async () => {
  const storage = new Memory(),
    care = new OfflineCare(storage),
    rows = Array.from({ length: 23 }, (_, i) => treatment('rx' + i));
  let offline = false;
  const calls: string[] = [];
  const api = new ApiClient({
    baseURL: 'https://fake.invalid',
    storage,
    fetcher: async (input) => {
      const url = new URL(String(input));
      calls.push(url.pathname + url.search);
      if (url.pathname === '/auth/login') return Response.json(session);
      if (offline) throw new TypeError('Offline');
      if (url.pathname === '/users/patient') return Response.json(snapshot().user);
      if (url.pathname === '/patients/by-user/patient') return Response.json({}, { status: 404 });
      if (url.pathname === '/api/treatments')
        return Response.json(
          rows.slice(
            Number(url.searchParams.get('offset')),
            Number(url.searchParams.get('offset')) + 20,
          ),
        );
      if (url.pathname === '/api/dose-occurrences') return Response.json([]);
      throw new Error('Unexpected request');
    },
  });
  await api.authenticate('/auth/login', {});
  const saved = await care.sync(api);
  assert.equal(saved.treatments.length, 23);
  assert.ok(calls.some((path) => path.includes('offset=20')));
  offline = true;
  await assert.rejects(care.sync(api));
  const restarted = new OfflineCare(storage);
  assert.equal(
    (await restarted.lookup<Treatment>(session, '/api/treatments/rx22'))?.data.id,
    'rx22',
  );
});

test('oversized caches fail explicitly instead of silently dropping prescriptions', async () => {
  const storage = new Memory(),
    care = new OfflineCare(storage);
  await care.save(snapshot());
  const value = snapshot();
  value.treatments[0].notes = 'x'.repeat(524289);
  await assert.rejects(care.save(value), /capacity/);
  assert.equal((await new OfflineCare(storage).load('patient'))?.treatments[0].id, 'rx1');
});

test('corrupt or mismatched cached identities never expose patient data', async () => {
  const storage = new Memory(),
    care = new OfflineCare(storage),
    value = snapshot();
  value.treatments[0].patientId = 'other';
  await care.save(value);
  assert.equal(await new OfflineCare(storage).load('patient'), null);
});
