import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { resolveBuild } = createRequire(import.meta.url)('../config/build.cjs');
const production = {
  APP_VARIANT: 'production',
  EXPO_PUBLIC_API_URL: 'https://api.example.com',
  MOBILE_APPLICATION_ID: 'org.example.medication',
  EAS_PROJECT_ID: '12345678-1234-1234-1234-123456789012',
  EXPO_PUBLIC_PRIVACY_URL: 'https://example.com/privacy',
};
test('production requires HTTPS, permanent identity, privacy and a project ID', () => {
  assert.equal(resolveBuild(production).cleartext, false);
  for (const change of [
    { EXPO_PUBLIC_API_URL: 'http://192.168.1.10:8080' },
    { EXPO_PUBLIC_API_URL: 'https://user:password@api.example.com' },
    { EXPO_PUBLIC_API_URL: 'https://api.example.com/path' },
    { MOBILE_APPLICATION_ID: 'com.example.medication' },
    { EAS_PROJECT_ID: 'missing' },
    { EXPO_PUBLIC_PRIVACY_URL: 'http://example.com/privacy' },
  ])
    assert.throws(() => resolveBuild({ ...production, ...change }));
  assert.throws(() =>
    resolveBuild({ ...production, APP_VARIANT: 'local-preview', EAS_BUILD_PROFILE: 'production' }),
  );
});
test('local test builds isolate their app identity and allow HTTP only to private hosts', () => {
  const local = resolveBuild({
    APP_VARIANT: 'local-preview',
    EXPO_PUBLIC_API_URL: 'http://192.168.1.10:8080',
    MOBILE_APPLICATION_ID: 'org.example.medication',
  });
  assert.equal(local.applicationId, 'dev.smartmedication.localpreview');
  assert.equal(local.cleartext, true);
  for (const origin of [
    'http://example.com',
    'http://169.254.169.254',
    'http://0.0.0.0',
    'http://10.0.0.1@evil.example',
  ])
    assert.throws(() =>
      resolveBuild({ APP_VARIANT: 'local-preview', EXPO_PUBLIC_API_URL: origin }),
    );
});
test('staging previews retain HTTPS and cannot replace the production package', () => {
  const preview = resolveBuild({
    APP_VARIANT: 'preview',
    EXPO_PUBLIC_API_URL: 'https://staging.example.com',
    MOBILE_APPLICATION_ID: 'org.example.medication',
  });
  assert.equal(preview.applicationId, 'org.example.medication.preview');
  assert.equal(preview.cleartext, false);
  assert.throws(() =>
    resolveBuild({ APP_VARIANT: 'preview', EXPO_PUBLIC_API_URL: 'http://10.0.0.1:8080' }),
  );
});
