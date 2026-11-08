import test from 'node:test';
import assert from 'node:assert/strict';
import { patientCode, parsePatientCode } from '../src/core/patientCode.ts';
import { prescriptionHtml } from '../src/core/prescriptionPdf.ts';
import type { Treatment } from '../src/core/types.ts';

const id = '12345678-abcd-4321-9876-123456789abc';
test('patient QR is a locator, round-trips with a manual UUID, and rejects unrelated scans', () => {
  assert.equal(patientCode(id.toUpperCase()), 'smartmedication://patient/' + id);
  for (const value of [patientCode(id), id, '  ' + id.toUpperCase() + '  '])
    assert.equal(parsePatientCode(value), id);
  for (const value of [
    '',
    'https://example.com/patient/' + id,
    patientCode(id) + '?consent=true',
    patientCode(id) + '#approve',
    patientCode(id) + '/extra',
    'smartmedication://box/' + id,
    id + '\u0000',
    'a'.repeat(500),
  ])
    assert.equal(parsePatientCode(value), null);
  assert.throws(() => patientCode('not-an-id'));
  assert.ok(!patientCode(id).includes('name'));
});
const rx: Treatment = {
  id,
  patientId: id,
  patientName: 'ليلى <script>alert(1)</script>',
  doctorId: id,
  doctorName: 'Dr. Example',
  source: 'doctor',
  diagnosis: 'Review & follow-up',
  startDate: '2026-11-01',
  endDate: '2026-11-30',
  status: 'active',
  remindersEnabled: false,
  medications: [
    {
      id: 'medication',
      prescriptionId: id,
      drugName: 'Medicine <img src="https://external.example/track">',
      dosage: '1 tablet',
      instructions: 'After food & water',
      active: true,
      assignable: true,
      totalDays: 7,
      schedules: [
        { id: 'morning', time: '08:30:00', frequency: 'daily', days: [] },
        { id: 'evening', time: '20:30:00', frequency: 'specific_days', days: [1, 4] },
        { id: 'needed', time: '00:00:00', frequency: 'as_needed', days: [] },
      ],
    },
  ],
};
test('PDF escapes medical content, includes full schedule and source, and uses bundled assets only', () => {
  const html = prescriptionHtml(
    rx,
    'en',
    'Zm9udA==',
    'Africa/Cairo',
    new Date('2026-11-06T12:00:00Z'),
  );
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!html.includes('<script>') && !html.includes('<img '));
  for (const value of [
    'Dr. Example',
    'Review &amp; follow-up',
    '8:30 AM',
    '8:30 PM',
    'Monday',
    'Thursday',
    'As needed',
    '2026-11-07',
    'Africa/Cairo',
    'After food &amp; water',
    'no digital signature',
  ])
    assert.ok(html.includes(value), value);
  assert.ok(html.includes("default-src 'none'"));
  assert.ok(html.includes('data:font/ttf;base64,Zm9udA=='));
  assert.ok(!html.includes('Reminders enabled'));
  assert.throws(() => prescriptionHtml(rx, 'en', '" onerror="bad', 'UTC', new Date()));
});
test('Arabic PDF is RTL, retains AM/PM meaning and labels a personal plan as patient-entered', () => {
  const html = prescriptionHtml(
    { ...rx, source: 'personal', doctorName: null, reportedPrescriber: 'طبيب سابق' },
    'ar',
    'Zm9udA==',
    'UTC',
    new Date(),
  );
  for (const value of [
    'dir="rtl"',
    'صباحًا',
    'مساءً',
    'طبيب سابق',
    'ليست روشتة صادرة من طبيب',
    'خطة دواء أضافها المريض',
  ])
    assert.ok(html.includes(value), value);
  assert.ok(!html.includes('Dr. Example'));
});
