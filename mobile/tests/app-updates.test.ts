import test from 'node:test';
import assert from 'node:assert/strict';
import {
  availableRelease,
  checkRelease,
  DOWNLOAD_PAGE,
  PREVIEW_PACKAGE,
} from '../src/features/updates/release.ts';
const installed = { applicationId: PREVIEW_PACKAGE, versionCode: 8 };
const next = { ...installed, versionCode: 9, version: '0.9.0', downloadPage: DOWNLOAD_PAGE };
test('only a newer build of the installed package from the known website is offered', () => {
  assert.deepEqual(availableRelease(next, installed), next);
  for (const change of [
    { versionCode: 8 },
    { versionCode: 7 },
    { versionCode: 9.1 },
    { versionCode: Infinity },
    { versionCode: 2147483648 },
    { versionCode: '9' },
    { applicationId: 'other.app' },
    { downloadPage: 'https://evil.example/apk' },
    { version: 'latest' },
  ]) {
    assert.equal(availableRelease({ ...next, ...change }, installed), null);
  }
  assert.equal(
    availableRelease(next, { ...installed, applicationId: 'dev.smartmedication.localpreview' }),
    null,
  );
});
test('offline, unsupported APIs and invalid metadata never interrupt the app', async () => {
  for (const fetcher of [
    async () => {
      throw new Error('offline');
    },
    async () => new Response('', { status: 404 }),
    async () => new Response('bad json'),
  ])
    assert.equal(
      await checkRelease('https://api.example', installed, fetcher as typeof fetch),
      null,
    );
});
test('release checks send no account token, patient data or device identifiers', async () => {
  const result = await checkRelease('https://api.example/', installed, (async (url, options) => {
    assert.equal(url, 'https://api.example/api/mobile-releases/android/preview');
    assert.deepEqual(options?.headers, { Accept: 'application/json' });
    return new Response(JSON.stringify(next));
  }) as typeof fetch);
  assert.deepEqual(result, next);
});
