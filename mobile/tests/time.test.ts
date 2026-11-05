import test from 'node:test';
import assert from 'node:assert/strict';
import { clockTime12, clockTime24, displayTime } from '../src/core/time.ts';
import { treatmentBody } from '../src/core/treatment.ts';

test('noon and midnight keep distinct AM/PM labels and round-trip for every minute', () => {
  assert.equal(displayTime('00:00', 'en'), '12:00 AM');
  assert.equal(displayTime('12:00:00', 'en'), '12:00 PM');
  assert.equal(displayTime('08:30', 'ar'), '8:30 صباحًا');
  assert.equal(displayTime('20:30:00', 'ar'), '8:30 مساءً');
  for (let minute = 0; minute < 1440; minute++) {
    const time = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
    const clock = clockTime12(time)!;
    assert.equal(clockTime24(clock.time, clock.period), time);
  }
});

test('Arabic and Persian input keeps AM/PM while incomplete or invalid times cannot be saved', () => {
  assert.equal(clockTime24('٨:٣٠', 'pm'), '20:30');
  assert.equal(clockTime24('۱۲:۰۰', 'am'), '00:00');
  for (const value of ['', '0:30', '13:00', '8:6', '8:60', '8:30 PM']) {
    assert.equal(clockTime24(value, 'am'), null);
  }
  for (const value of ['', '24:00', '12:60', '08:30:99']) {
    assert.equal(clockTime12(value), null);
  }
});

test('morning and evening doses remain distinct in the API schedule without timezone conversion', () => {
  const body = treatmentBody('patient', '', '2026-11-04', '', [
    {
      key: 'medicine',
      drugName: 'Existing medicine',
      dosage: 'As prescribed',
      instructions: '',
      totalDays: '',
      schedules: (['am', 'pm'] as const).map((period) => ({
        time: clockTime24('8:30', period)!,
        frequency: 'daily',
        days: [],
      })),
    },
  ]);
  assert.deepEqual(
    body.medications[0].schedules.map((slot) => slot.time),
    ['08:30:00', '20:30:00'],
  );
});
