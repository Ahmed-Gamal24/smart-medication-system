import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiClient } from '../src/core/client.ts';
import { OfflineQueue } from '../src/core/offlineQueue.ts';
import {
  AlarmConfirmationSync,
  matchesConfirmation,
  type NativeConfirmation,
} from '../src/core/alarmConfirmations.ts';
import { groupDoses } from '../src/core/product.ts';
import type { Occurrence, PrivateStorage, Session } from '../src/core/types.ts';

const item: NativeConfirmation = {
  patientId: 'patient-one',
  eventId: 'event-one',
  scheduleId: 'schedule-one',
  localDate: '2026-11-20',
  scheduledAt: '2026-11-20T08:00:00Z',
  takenAt: '2026-11-20T08:02:00Z',
};
const dose = {
  id: 'occurrence-one',
  patientId: item.patientId,
  scheduleId: item.scheduleId,
  localDate: item.localDate,
  scheduledAt: item.scheduledAt,
  status: 'taken',
} as Occurrence;
const session: Session = {
  userId: item.patientId,
  role: 'patient',
  emailVerified: true,
  accessToken: 'access',
  refreshToken: 'refresh',
  tokenType: 'Bearer',
  expiresIn: 900,
  refreshExpiresIn: 3600,
};
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
async function fixture() {
  const values = new Map<string, string>();
  const storage: PrivateStorage = {
    get: async (key) => values.get(key) ?? null,
    set: async (key, value) => {
      values.set(key, value);
    },
    remove: async (key) => {
      values.delete(key);
    },
  };
  let offline = false,
    reject = false,
    failAck = false,
    failSave = false;
  let pending = [item],
    dismissed = 0;
  const sends: { path: string; body: unknown }[] = [];
  const queue = new OfflineQueue({
    ...storage,
    set: async (key, value) => {
      if (failSave) throw new Error('Storage locked');
      await storage.set(key, value);
    },
  });
  const api = new ApiClient({
    baseURL: 'https://example.com',
    storage,
    fetcher: async (url, init) => {
      if (String(url).endsWith('/auth/login')) return response(session);
      sends.push({ path: String(url), body: JSON.parse(String(init?.body)) });
      if (offline) throw new Error('No network');
      return reject ? response({}, 409) : response(dose);
    },
  });
  await api.authenticate('/auth/login', {});
  const native = {
    pending: async () => pending,
    acknowledge: async (_owner: string, event: string) => {
      if (failAck) throw new Error('Process died before acknowledgement');
      pending = pending.filter((value) => value.eventId !== event);
    },
  };
  const sync = new AlarmConfirmationSync(api, queue, native, async () => {
    dismissed++;
  });
  return {
    api,
    queue,
    sync,
    sends,
    native,
    storage,
    setOffline: (v: boolean) => {
      offline = v;
    },
    setReject: (v: boolean) => {
      reject = v;
    },
    setFailAck: (v: boolean) => {
      failAck = v;
    },
    setFailSave: (v: boolean) => {
      failSave = v;
    },
    get pending() {
      return pending;
    },
    get dismissed() {
      return dismissed;
    },
  };
}

test('offline alarm confirmation is durably imported, hides the due action and later uses the original event and time', async () => {
  const f = await fixture();
  f.setOffline(true);
  await f.sync.sync();
  assert.equal(f.pending.length, 0);
  const queued = await f.queue.list(item.patientId);
  assert.equal(queued.length, 1);
  assert.equal(matchesConfirmation(queued[0], dose), true);
  assert.equal(matchesConfirmation(queued[0], { ...dose, localDate: '2026-11-21' }), false);
  const groups = groupDoses([{ ...dose, status: 'pending' }], queued, Date.parse(item.takenAt));
  assert.equal(groups.due.length, 0);
  assert.equal(groups.recorded.length, 1);
  f.setOffline(false);
  await f.sync.sync();
  assert.deepEqual(await f.queue.list(item.patientId), []);
  assert.equal(f.dismissed, 1);
  assert.deepEqual(f.sends.at(-1), {
    path: 'https://example.com/api/dose-occurrences/confirm-alarm',
    body: {
      scheduleId: item.scheduleId,
      localDate: item.localDate,
      scheduledAt: item.scheduledAt,
      eventId: item.eventId,
      takenAt: item.takenAt,
    },
  });
});

test('native acknowledgement happens only after secure storage succeeds', async () => {
  const f = await fixture();
  f.setFailSave(true);
  await assert.rejects(f.sync.sync());
  assert.equal(f.pending.length, 1);
  assert.equal(f.sends.length, 0);
  f.setFailSave(false);
  await f.sync.sync();
  assert.equal(f.pending.length, 0);
  assert.equal(f.dismissed, 1);
});

test('a crash before acknowledgement reimports the same event instead of inventing another confirmation', async () => {
  const f = await fixture();
  f.setFailAck(true);
  await assert.rejects(f.sync.sync());
  assert.equal((await f.queue.list(item.patientId)).length, 1);
  f.setFailAck(false);
  await Promise.all([f.sync.sync(), f.sync.sync()]);
  assert.ok(f.sends.every((send) => (send.body as { eventId: string }).eventId === item.eventId));
  assert.equal(f.pending.length, 0);
  assert.deepEqual(await f.queue.list(item.patientId), []);
});

test('permanent alarm conflicts remain visible for review and do not become success', async () => {
  const f = await fixture();
  f.setReject(true);
  await f.sync.sync();
  assert.equal((await f.queue.list(item.patientId))[0].failureStatus, 409);
  assert.equal(f.dismissed, 0);
  const sends = f.sends.length;
  await f.sync.sync();
  assert.equal(f.sends.length, sends);
});

test('a different signed-in account cannot import or send another patient’s alarm record', async () => {
  const f = await fixture();
  f.native.pending = async () => [{ ...item, patientId: 'patient-two' }];
  await assert.rejects(f.sync.sync(), /account mismatch/);
  assert.deepEqual(await f.queue.list(item.patientId), []);
  assert.equal(f.sends.length, 0);
  await f.api.clear();
  await f.sync.sync();
  assert.equal(f.sends.length, 0);
});

test('signing out during the native read leaves the original receipt untouched', async () => {
  const f = await fixture();
  f.native.pending = async () => {
    await f.api.clear();
    return [item];
  };
  await f.sync.sync();
  assert.equal(f.pending.length, 1);
  assert.equal(f.sends.length, 0);
  assert.deepEqual(await f.queue.list(item.patientId), []);
});

test('a full existing queue is sent before importing another native confirmation', async () => {
  const f = await fixture();
  for (let i = 0; i < 40; i++)
    await f.queue.enqueue(item.patientId, {
      occurrenceId: `old-dose-${i}`,
      body: { eventId: `old-event-${i}`, status: 'taken', takenAt: item.takenAt },
      createdAt: item.takenAt,
    });
  await f.sync.sync();
  assert.equal(f.pending.length, 0);
  assert.deepEqual(await f.queue.list(item.patientId), []);
  assert.equal(f.sends.length, 41);
});
