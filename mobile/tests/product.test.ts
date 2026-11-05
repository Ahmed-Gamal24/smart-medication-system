import test from 'node:test';
import assert from 'node:assert/strict';
import { rootDestinations, navigationStep } from '../src/core/navigation.ts';
import {
  medicationEnd,
  currentMedicines,
  doseEligibility,
  countsSummary,
  groupDoses,
} from '../src/core/product.ts';
import { PendingWriteStore, type PendingWrite } from '../src/core/pendingWrite.ts';
import type {
  Occurrence,
  PrivateStorage,
  QueuedConfirmation,
  Treatment,
} from '../src/core/types.ts';
const medication = {
  id: 'm',
  drugName: 'Existing medicine',
  dosage: '1 tablet',
  active: true,
  totalDays: 5,
  assignable: true,
  schedules: [],
};
const rx = {
  id: 'rx',
  startDate: '2026-10-01',
  endDate: '2026-10-03',
  status: 'active',
  medications: [medication],
} as unknown as Treatment;
test('each role has three simple roots while patient context stays nested', () => {
  assert.deepEqual(rootDestinations('patient'), ['today', 'treatment', 'account']);
  assert.deepEqual(rootDestinations('doctor'), ['patients', 'treatment', 'account']);
  assert.deepEqual(rootDestinations('caregiver'), ['patients', 'inbox', 'account']);
  assert.deepEqual(rootDestinations('doctor_pending'), ['professional', 'account']);
  assert.deepEqual(rootDestinations('admin'), ['account']);
  const stack = [{ name: 'patients', key: '1' }] as const;
  const context = navigationStep([...stack], 'doctor', {
    name: 'treatment',
    key: '2',
    patientId: 'p',
  });
  assert.equal(context.length, 2);
  assert.equal(context[1].patientId, 'p');
  assert.deepEqual(navigationStep(context, 'doctor', { name: 'account', key: '3' }), [
    { name: 'account', key: '3' },
  ]);
});
test('effective medicine ends honor both duration and prescription dates without relabeling sources', () => {
  assert.equal(medicationEnd(rx, medication as never), '2026-10-03');
  assert.equal(medicationEnd({ ...rx, endDate: undefined }, medication as never), '2026-10-05');
  assert.equal(currentMedicines([rx], '2026-09-30').length, 0);
  assert.equal(currentMedicines([rx], '2026-10-03').length, 1);
  assert.equal(currentMedicines([rx], '2026-10-04').length, 0);
  assert.equal(currentMedicines([{ ...rx, status: 'completed' }], '2026-10-01').length, 0);
  assert.equal(
    medicationEnd({ ...rx, endDate: undefined }, { ...medication, totalDays: null } as never),
    null,
  );
});
test('future, queued, completed and expired doses cannot expose confirmation actions', () => {
  const now = Date.parse('2026-10-20T09:00:00Z');
  const dose = { id: 'd', scheduledAt: '2026-10-20T09:01:00Z', status: 'pending' } as Occurrence;
  assert.equal(doseEligibility(dose, [], now), false);
  const due = { ...dose, scheduledAt: '2026-10-20T08:00:00Z' };
  assert.equal(doseEligibility(due, [], now), true);
  assert.equal(doseEligibility({ ...due, status: 'taken' }, [], now), false);
  assert.equal(doseEligibility({ ...due, scheduledAt: '2026-10-12T08:00:00Z' }, [], now), false);
  const queued = [{ occurrenceId: 'd', body: { status: 'skipped' } }] as QueuedConfirmation[];
  assert.equal(doseEligibility(due, queued, now), false);
  assert.equal(groupDoses([due], queued, now).recorded.length, 1);
  assert.equal(groupDoses([dose], [], now).upcoming.length, 1);
});
test('confirmation counts exclude pending and cancelled and keep zero-denominator undefined', () => {
  assert.deepEqual(
    countsSummary({ taken: 6, late: 2, missed: 1, skipped: 1, pending: 3, cancelled: 3 }),
    { confirmed: 8, evaluated: 10, percentage: 80 },
  );
  assert.equal(
    countsSummary({ taken: 0, late: 0, missed: 0, skipped: 0, pending: 3, cancelled: 7 })
      .percentage,
    null,
  );
});
const memory = () => {
  const values = new Map<string, string>();
  return {
    values,
    get: async (key: string) => values.get(key) ?? null,
    set: async (key: string, value: string) => {
      assert.ok(Buffer.byteLength(value, 'utf8') <= 2048);
      values.set(key, value);
    },
    remove: async (key: string) => {
      values.delete(key);
    },
  } satisfies PrivateStorage & { values: Map<string, string> };
};
const command = (id = '11111111-1111-4111-8111-111111111111'): PendingWrite => ({
  id,
  path: '/api/treatments',
  body: { eventId: id, instructions: 'تعليمات الدواء 💊 '.repeat(1000) },
  context: { patientId: 'patient-a', patientName: 'المريض الأول' },
});
test('large Arabic/emoji drafts round-trip in bounded secure chunks and remain account scoped', async () => {
  const storage = memory(),
    store = new PendingWriteStore(storage),
    one = command();
  await store.save('doctor', 'prescription', one);
  assert.deepEqual(await store.read('doctor', 'prescription'), one);
  assert.equal(await store.read('another', 'prescription'), null);
  await store.clear('doctor', 'prescription');
  assert.equal(storage.values.size, 0);
});
test('concurrent or repeated saves reuse the first durable command and its original patient context', async () => {
  const storage = memory(),
    store = new PendingWriteStore(storage),
    one = command(),
    two = command('22222222-2222-4222-8222-222222222222');
  two.context = { patientId: 'patient-b', patientName: 'Other patient' };
  const results = await Promise.all([
    store.save('doctor', 'prescription', one),
    store.save('doctor', 'prescription', two),
  ]);
  assert.deepEqual(results, [one, one]);
  assert.deepEqual(await new PendingWriteStore(storage).read('doctor', 'prescription'), one);
});
test('a storage failure cannot publish an incomplete command or authorize a network send', async () => {
  const storage = memory();
  let writes = 0;
  const broken = {
    ...storage,
    set: async (key: string, value: string) => {
      if (++writes === 2) throw new Error('Locked secure storage');
      await storage.set(key, value);
    },
  };
  const store = new PendingWriteStore(broken);
  await assert.rejects(store.save('doctor', 'prescription', command()));
  assert.equal(await store.read('doctor', 'prescription'), null);
});

test('a personal revision keeps its original planned end and a future start', async () => {
  const { personalRevisionDates } = await import('../src/core/product.ts');
  const seven = {
    ...rx,
    startDate: '2026-10-24',
    endDate: undefined,
    medications: [{ ...medication, totalDays: 7 }],
  } as unknown as Treatment;
  assert.deepEqual(personalRevisionDates(seven, '2026-10-26'), {
    start: '2026-10-26',
    end: '2026-10-30',
    remainingDays: 5,
  });
  assert.deepEqual(personalRevisionDates({ ...seven, startDate: '2026-11-01' }, '2026-10-26'), {
    start: '2026-11-01',
    end: '2026-11-07',
    remainingDays: 7,
  });
});

test('a resolved command cannot replay as a new write when secure cleanup fails', async () => {
  const storage = memory();
  const store = new PendingWriteStore(storage);
  const original = command();
  await store.save('doctor', 'prescription', original);
  const failingCleanup = new PendingWriteStore({
    ...storage,
    remove: async () => {
      throw new Error('Storage unavailable');
    },
  });
  await failingCleanup.clear('doctor', 'prescription');
  assert.equal(await new PendingWriteStore(storage).read('doctor', 'prescription'), null);
  const next = command('33333333-3333-4333-8333-333333333333');
  assert.deepEqual(await store.save('doctor', 'prescription', next), next);
});

test('a failure to record resolution keeps the exact original request for safe replay', async () => {
  const storage = memory();
  const store = new PendingWriteStore(storage);
  const original = command();
  await store.save('doctor', 'prescription', original);
  const failingResolution = new PendingWriteStore({
    ...storage,
    set: async () => {
      throw new Error('Storage locked');
    },
  });
  await assert.rejects(failingResolution.clear('doctor', 'prescription'));
  assert.deepEqual(await store.read('doctor', 'prescription'), original);
  assert.deepEqual(
    await store.save('doctor', 'prescription', command('33333333-3333-4333-8333-333333333333')),
    original,
  );
});
