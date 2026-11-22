import test from 'node:test';
import assert from 'node:assert/strict';
import { clinicFailure, clinicPayload } from '../src/features/discovery/clinicForm.ts';
import { ApiError } from '../src/core/client.ts';

test('clinic errors name rejected fields and distinguish an outdated API and connection failure', () => {
  const message = clinicFailure(new ApiError(400, 'Invalid', 0, ['phone', 'hours[0].from']), true);
  assert.match(message, /هاتف العيادة/);
  assert.match(message, /مواعيد/);
  assert.match(clinicFailure(new ApiError(404, 'Missing'), true), /تحديث الباك إند/);
  assert.match(clinicFailure(new ApiError(0, 'Offline'), true), /بياناتك ما زالت موجودة/);
});
test('clinic phone payload normalizes Arabic keyboard digits and invisible direction marks', () => {
  const value = clinicPayload({
    name: ' عيادة أحمد ',
    area: ' مدينة نصر ',
    governorate: 'cairo',
    address: ' عنوان ',
    phone: '\u200f٠١٠٠٠٠٠٠٠٠١\u200e',
    latitude: 30,
    longitude: 31,
    timezone: 'Asia/Amman',
    published: false,
    revision: 0,
    hours: [{ day: 1, from: '١٧:٠٠', to: '٢١:٠٠' }],
  });
  assert.equal(value.phone, '01000000001');
  assert.equal(value.name, 'عيادة أحمد');
  assert.equal(value.timezone, 'Africa/Cairo');
  assert.equal(value.hours[0].from, '17:00');
});
