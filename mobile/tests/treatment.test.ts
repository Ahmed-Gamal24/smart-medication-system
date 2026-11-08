import test from 'node:test';
import assert from 'node:assert/strict';
import { treatmentBody, type DraftMedication } from '../src/core/treatment.ts';
const drug = (): DraftMedication => ({
  key: 'local',
  drugName: ' Test medicine ',
  dosage: '5 mg',
  instructions: 'As prescribed',
  totalDays: '7',
  schedules: [{ time: '09:00', frequency: 'daily', days: [] }],
});
test('a complete treatment preserves all medications, times and ISO weekdays', () => {
  const one = drug();
  one.schedules.push({ time: '18:00', frequency: 'specific_days', days: [7, 1, 3] });
  const two = drug();
  two.drugName = 'Second medicine';
  two.totalDays = '';
  two.schedules = [{ time: '12:00', frequency: 'as_needed', days: [] }];
  const body = treatmentBody('patient', ' Review ', '2026-10-18', '2026-10-25', [one, two]);
  assert.equal(body.medications.length, 2);
  assert.equal(body.medications[0].drugName, 'Test medicine');
  assert.deepEqual(body.medications[0].schedules[1].days, [1, 3, 7]);
  assert.equal(body.medications[1].totalDays, null);
  assert.equal(body.medications[1].schedules[0].frequency, 'as_needed');
  assert.deepEqual(one.schedules[1].days, [7, 1, 3]);
});
test('invalid dates, reversed courses, duplicate times and unspecified weekdays are rejected', () => {
  assert.throws(() => treatmentBody('p', '', '2026-02-30', '', [drug()]));
  assert.throws(() => treatmentBody('p', '', '2026-10-18', '2026-10-17', [drug()]));
  const duplicate = drug();
  duplicate.schedules.push({ ...duplicate.schedules[0] });
  assert.throws(() => treatmentBody('p', '', '2026-10-18', '', [duplicate]));
  const noDays = drug();
  noDays.schedules[0].frequency = 'specific_days';
  assert.throws(() => treatmentBody('p', '', '2026-10-18', '', [noDays]));
  const fraction = drug();
  fraction.totalDays = '1.5';
  assert.throws(() => treatmentBody('p', '', '2026-10-18', '', [fraction]));
});

test('as-needed legacy times stay hidden yet remain distinct, and Arabic duration digits are accepted', async () => {
  const { legacyAsNeededTime } = await import('../src/core/treatment.ts');
  const schedules = [
    { time: '00:00', frequency: 'daily' as const, days: [] },
    { time: '', frequency: 'as_needed' as const, days: [] },
  ];
  assert.equal(legacyAsNeededTime(schedules, 1), '00:01');
  schedules[1].time = '13:00';
  assert.equal(legacyAsNeededTime(schedules, 1), '13:00');
  const arabic = drug();
  arabic.totalDays = '٧';
  assert.equal(treatmentBody('p', '', '2026-10-20', '', [arabic]).medications[0].totalDays, 7);
});
