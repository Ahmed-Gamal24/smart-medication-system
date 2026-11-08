import test from 'node:test';
import assert from 'node:assert/strict';
import { displayDate, localDate } from '../src/core/dates.ts';
import { filterHistory, historyWindow } from '../src/core/history.ts';
import { patientProfileBody, profileDraft, ProfileValidationError } from '../src/core/profile.ts';
import type { Occurrence, PatientProfile } from '../src/core/types.ts';

const profile: PatientProfile = {
  id: 'profile',
  userId: 'patient',
  timezone: 'Africa/Cairo',
  dateOfBirth: '2000-02-29',
  gender: 'female',
  bloodType: 'O+',
  medicalHistory: 'Existing history',
  emergencyContactName: 'Family member',
  emergencyContactPhone: '+201000000000',
};

test('editing timezone preserves the complete existing patient profile and whitelists its payload', () => {
  const draft = profileDraft({ ...profile, role: 'admin', emailVerified: true } as PatientProfile);
  draft.timezone = ' America/New_York ';
  const body = patientProfileBody(profile.userId, draft, new Date('2026-10-19T12:00:00Z'));
  assert.deepEqual(body, {
    userId: 'patient',
    timezone: 'America/New_York',
    dateOfBirth: '2000-02-29',
    gender: 'female',
    bloodType: 'O+',
    medicalHistory: 'Existing history',
    emergencyContactName: 'Family member',
    emergencyContactPhone: '+201000000000',
  });
  assert.equal(profile.timezone, 'Africa/Cairo');
});

test('clearing optional patient data sends explicit nulls while retaining the required timezone', () => {
  const draft = profileDraft(null);
  draft.timezone = 'Africa/Cairo';
  draft.medicalHistory = '  ';
  const body = patientProfileBody('patient', draft);
  for (const key of [
    'dateOfBirth',
    'gender',
    'bloodType',
    'medicalHistory',
    'emergencyContactName',
    'emergencyContactPhone',
  ] as const)
    assert.equal(body[key], null);
  assert.equal(body.timezone, 'Africa/Cairo');
});

test('birth date validation handles leap days and the patient timezone at midnight', () => {
  const draft = profileDraft(profile);
  draft.timezone = 'America/Los_Angeles';
  const now = new Date('2026-10-19T00:30:00Z');
  draft.dateOfBirth = '2026-10-19';
  assert.throws(() => patientProfileBody('patient', draft, now), { code: 'invalidBirthDate' });
  draft.dateOfBirth = '2026-10-18';
  assert.equal(patientProfileBody('patient', draft, now).dateOfBirth, '2026-10-18');
  draft.dateOfBirth = '2025-02-29';
  assert.throws(() => patientProfileBody('patient', draft, now), ProfileValidationError);
});

test('unknown timezones and oversized profile values are rejected before sending health data', () => {
  const draft = profileDraft(profile);
  draft.timezone = 'Cairo/not-a-zone';
  assert.throws(() => patientProfileBody('patient', draft), { code: 'invalidTimezone' });
  draft.timezone = 'Africa/Cairo';
  draft.bloodType = 'a'.repeat(51);
  assert.throws(() => patientProfileBody('patient', draft), { code: 'profileFieldTooLong' });
});

test('history windows cross month/year/leap boundaries without leaving the API date limits', () => {
  assert.deepEqual(historyWindow('2026-01-03', 0).days, [
    '2025-12-28',
    '2025-12-29',
    '2025-12-30',
    '2025-12-31',
    '2026-01-01',
    '2026-01-02',
    '2026-01-03',
  ]);
  assert.equal(historyWindow('2024-03-01', 0).days[5], '2024-02-29');
  const oldest = historyWindow('2026-10-19', 3);
  assert.equal(oldest.from, '2026-09-22');
  assert.equal(oldest.to, '2026-09-28');
  assert.throws(() => historyWindow('2026-10-19', 4), RangeError);
  assert.throws(() => historyWindow('2026-02-30', 0), RangeError);
});

test('calendar labels stay on the requested day and history uses the patient timezone across DST', () => {
  const instant = new Date('2026-10-19T00:30:00Z');
  assert.equal(localDate(instant, 'America/Los_Angeles'), '2026-10-18');
  assert.equal(localDate(instant, 'Africa/Cairo'), '2026-10-19');
  assert.equal(displayDate('2026-01-01', 'en'), 'Jan 1, 2026');
  const window = historyWindow(localDate(new Date('2026-11-02T04:30:00Z'), 'America/New_York'), 0);
  assert.equal(window.to, '2026-11-01');
  assert.equal(window.from, '2026-10-26');
});

test('history filters preserve server statuses and sort actual instants through a DST overlap', () => {
  const dose = (id: string, status: Occurrence['status'], scheduledAt: string) =>
    ({ id, status, scheduledAt }) as Occurrence;
  const doses = [
    dose('later', 'late', '2026-11-01T01:15:00-05:00'),
    dose('earlier', 'taken', '2026-11-01T01:45:00-04:00'),
    dose('unconfirmed', 'missed', '2026-11-01T08:00:00Z'),
    dose('pending', 'pending', '2026-11-01T09:00:00Z'),
  ];
  assert.deepEqual(
    filterHistory(doses, 'all').map((item) => item.id),
    ['earlier', 'later', 'unconfirmed', 'pending'],
  );
  assert.deepEqual(
    filterHistory(doses, 'taken').map((item) => item.id),
    ['earlier'],
  );
  assert.deepEqual(
    filterHistory(doses, 'missed').map((item) => item.id),
    ['unconfirmed'],
  );
  assert.deepEqual(
    doses.map((item) => item.id),
    ['later', 'earlier', 'unconfirmed', 'pending'],
  );
});

test('report medicines prioritize missing confirmations without changing server counts or merging courses', async () => {
  const { orderedReportCourses } = await import('../src/core/history.ts');
  const counts = { taken: 5, late: 0, missed: 0, skipped: 0, pending: 2, cancelled: 1 };
  const base = {
    prescriptionId: 'rx',
    medicationId: 'm',
    drugName: 'A',
    dosage: '1',
    source: 'doctor' as const,
    doctorName: 'D',
    startDate: '2026-11-01',
    counts,
  };
  const input = [
    base,
    { ...base, medicationId: 'late', counts: { ...counts, late: 3 } },
    { ...base, medicationId: 'gap', counts: { ...counts, missed: 2 } },
    { ...base, medicationId: 'skip', counts: { ...counts, skipped: 1 } },
  ];
  assert.deepEqual(
    orderedReportCourses(input).map((item) => item.medicationId),
    ['gap', 'skip', 'late', 'm'],
  );
  assert.equal(input[0], base);
  assert.deepEqual(orderedReportCourses([]), []);
  assert.equal(orderedReportCourses(input)[0].counts, input[2].counts);
});
