import test from 'node:test';
import assert from 'node:assert/strict';
import { hasPushConfiguration } from '../src/core/pushConfiguration.ts';
const eas = { projectId: '11111111-1111-4111-8111-111111111111' };
test('Android request push requires EAS and the native Firebase configuration together', () => {
  assert.equal(hasPushConfiguration({ eas }, 'android'), false);
  assert.equal(hasPushConfiguration({ eas, androidPushConfigured: true }, 'android'), true);
  assert.equal(
    hasPushConfiguration(
      { eas: { projectId: 'placeholder' }, androidPushConfigured: true },
      'android',
    ),
    false,
  );
});
test('iOS push does not depend on the Android Firebase file and unsupported platforms stay unavailable', () => {
  assert.equal(hasPushConfiguration({ eas }, 'ios'), true);
  assert.equal(hasPushConfiguration({ eas }, 'web'), false);
  assert.equal(hasPushConfiguration(undefined, 'ios'), false);
});
