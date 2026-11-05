import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { resolveBuild } = createRequire(import.meta.url)('../config/build.cjs');
const { isPreviewInput } = createRequire(import.meta.url)('../config/preview-files.cjs');

test('native build snapshots ignore generated local-module caches but retain actual reminder sources', () => {
  for (const path of [
    'modules/medication-reminders/android/.gradle/buildOutputCleanup/buildOutputCleanup.lock',
    'modules/medication-reminders/android/build/intermediates/merged_manifest/release/AndroidManifest.xml',
    'modules/medication-reminders/android/.cxx/Release/build.ninja',
    'modules\\medication-reminders\\android\\.gradle\\cache.properties',
    '.env.local',
    '.preview-signing/debug.keystore',
    'android/app/build.gradle',
  ])
    assert.equal(isPreviewInput(path), false, path);
  for (const path of [
    'modules/medication-reminders/android/build.gradle',
    'modules/medication-reminders/android/src/main/AndroidManifest.xml',
    'modules/medication-reminders/android/src/main/java/dev/smart/medication/reminders/ReminderEngine.java',
    'src/core/time.ts',
    'app.config.js',
    'config/preview-files.cjs',
  ])
    assert.equal(isPreviewInput(path), true, path);
});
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

const { withReminderDesugaring } = createRequire(import.meta.url)(
  '../plugins/withMedicationReminders.cjs',
);
test('native reminder builds retain Android 7 support and regenerate desugaring exactly once', () => {
  const original = 'android { defaultConfig { minSdkVersion 24 } }';
  const configured = withReminderDesugaring(original);
  assert.ok(configured.includes('minSdkVersion 24'));
  assert.ok(configured.includes('coreLibraryDesugaringEnabled true'));
  assert.ok(configured.includes('com.android.tools:desugar_jdk_libs:2.1.5'));
  assert.equal(withReminderDesugaring(configured), configured);
});
