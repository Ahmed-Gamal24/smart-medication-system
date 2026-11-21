import test from 'node:test';
import assert from 'node:assert/strict';
import {
  directoryPath,
  displayClinic,
  directionsURL,
  phoneURL,
  validClinic,
  validCoordinates,
} from '../src/features/discovery/model.ts';
import type { ClinicWrite } from '../src/features/discovery/types.ts';
const valid: ClinicWrite = {
  name: 'عيادة المهندسين',
  area: 'Giza 100%',
  governorate: 'giza',
  address: 'Street 5',
  phone: '+20 100 000 0000',
  latitude: 30.0444,
  longitude: 31.2357,
  timezone: 'Africa/Cairo',
  published: false,
  revision: 0,
  hours: [{ day: 1, from: '20:00', to: '02:00' }],
};
test('directory filters encode literal text and paired coordinates without carrying patient identifiers', () => {
  const path = directoryPath(
    {
      name: 'أحمد & عمر',
      specialty: 'internal-medicine',
      governorate: 'giza',
      area: 'Giza 100%',
      location: { latitude: 30, longitude: 31 },
    },
    20,
  );
  const query = new URL('https://test.invalid' + path).searchParams;
  assert.equal(query.get('name'), 'أحمد & عمر');
  assert.equal(query.get('area'), 'Giza 100%');
  assert.equal(query.get('governorate'), 'giza');
  assert.equal(query.get('specialty'), 'internal-medicine');
  assert.equal(query.get('offset'), '20');
  assert.equal(query.get('latitude'), '30');
  assert.equal(query.get('longitude'), '31');
  assert.equal(query.has('patientId'), false);
  assert.equal(
    new URL(
      'https://test.invalid' + directoryPath({ name: '', specialty: '', area: '' }),
    ).searchParams.has('latitude'),
    false,
  );
});
test('clinic editing accepts overnight hours but rejects equal, duplicate or malformed intervals', () => {
  assert.equal(validClinic(valid), true);
  for (const hours of [
    [],
    [{ day: 1, from: '08:00', to: '08:00' }],
    [valid.hours[0], valid.hours[0]],
    [{ day: 8, from: '08:00', to: '12:00' }],
    [{ day: 1, from: '25:00', to: '12:00' }],
  ])
    assert.equal(validClinic({ ...valid, hours }), false);
});
test('clinic coordinates require finite actual values and timezone/contact validation', () => {
  for (const coordinates of [
    { latitude: NaN, longitude: 31 },
    { latitude: 91, longitude: 31 },
    { latitude: 0, longitude: Infinity },
  ])
    assert.equal(validCoordinates(coordinates), false);
  assert.equal(validCoordinates({ latitude: 0, longitude: 0 }), true);
  for (const change of [
    { name: ' ' },
    { phone: 'javascript:alert(1)' },
    { timezone: 'Not/AZone' },
    { timezone: 'Asia/Amman' },
    { governorate: 'Cairo' },
    { governorate: '' },
    { latitude: NaN },
  ])
    assert.equal(validClinic({ ...valid, ...change }), false);
});
test('clinic contact and direction links use fixed protocols with validated data', () => {
  assert.equal(phoneURL('+20 (100) 000-0000'), 'tel:+201000000000');
  assert.equal(
    directionsURL(valid),
    'https://www.google.com/maps/dir/?api=1&destination=30.0444%2C31.2357',
  );
  assert.throws(() => phoneURL('javascript:alert(1)'));
  assert.throws(() => directionsURL({ latitude: Infinity, longitude: 0 }));
});

test('nearby list cards retain the server-ranked branch even when map pin ordering differs', () => {
  const near = { ...valid, id: 'near' },
    far = { ...valid, id: 'far', latitude: 31 };
  const doctor = {
    id: 'doctor',
    name: 'Doctor',
    specialty: 'Internal medicine',
    clinic: near,
    clinics: [far, near],
    clinicCount: 2,
    distanceKm: 0.1,
  };
  assert.equal(displayClinic(doctor, 'list', 'far').id, 'near');
  assert.equal(displayClinic(doctor, 'map', 'far').id, 'far');
  assert.equal(displayClinic(doctor, 'map', 'missing').id, 'near');
});
