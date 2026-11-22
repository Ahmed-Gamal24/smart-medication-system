import test from 'node:test';
import assert from 'node:assert/strict';
import { notificationDestination, notificationId } from '../src/core/notificationNavigation.ts';
import type { Notification } from '../src/core/types';
const id = '11111111-1111-4111-8111-111111111111';
test('doctor request taps open the focused patient request without accepting it', () => {
  const item = { id, type: 'doctor_request', doctorRelationId: id } as Notification;
  assert.deepEqual(notificationDestination(item, 'patient'), {
    name: 'team',
    params: { relationId: id },
  });
  assert.equal(notificationDestination(item, 'caregiver').name, 'inbox');
  assert.equal(
    notificationDestination({ ...item, doctorRelationId: 'https://evil.invalid' }, 'patient').name,
    'inbox',
  );
  assert.equal(notificationId({ notificationId: id }), id);
  assert.equal(notificationId({ route: 'team', relationId: id }), null);
});
