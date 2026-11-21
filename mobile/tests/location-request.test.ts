import test from 'node:test';
import assert from 'node:assert/strict';
import {
  requestLocation,
  type LocationDriver,
  type Reading,
} from '../src/features/discovery/locationRequest.ts';
const point = (accuracy = 20, age = 0): Reading => ({
  latitude: 30.05,
  longitude: 31.34,
  accuracy,
  timestamp: Date.now() - age,
});
function driver(override: Partial<LocationDriver> = {}): LocationDriver {
  return {
    permission: async () => ({ granted: true, canAskAgain: true }),
    servicesEnabled: async () => true,
    lastKnown: async () => null,
    watch: async () => ({ remove() {} }),
    ...override,
  };
}
test('location distinguishes denied, blocked and disabled service without starting a watcher', async () => {
  for (const [permission, reason] of [
    [{ granted: false, canAskAgain: true }, 'denied'],
    [{ granted: false, canAskAgain: false }, 'blocked'],
  ] as const) {
    const value = await requestLocation(
      driver({
        permission: async () => permission,
        watch: async () => {
          throw new Error('must not start');
        },
      }),
      'search',
    );
    assert.deepEqual(value, { ok: false, reason });
  }
  assert.deepEqual(
    await requestLocation(driver({ servicesEnabled: async () => false }), 'clinic'),
    { ok: false, reason: 'services-disabled' },
  );
});
test('fresh accurate cached position avoids a second request; old cache is ignored', async () => {
  let watched = 0,
    removed = 0;
  const adapter = driver({
    lastKnown: async () => point(),
    watch: async (callback) => {
      watched++;
      callback(point());
      return {
        remove() {
          removed++;
        },
      };
    },
  });
  const cached = await requestLocation(adapter, 'clinic');
  assert.equal(cached.ok && cached.cached, true);
  assert.equal(watched, 0);
  const fresh = await requestLocation(
    { ...adapter, lastKnown: async () => point(20, 360000) },
    'clinic',
  );
  assert.equal(fresh.ok && !fresh.cached, true);
  assert.equal(watched, 1);
  assert.equal(removed, 1);
});
test('clinic never silently accepts a coarse fix that is adequate for distance search', async () => {
  const adapter = driver({
    lastKnown: async () => point(800),
    watch: async (callback) => {
      callback(point(800));
      return { remove() {} };
    },
  });
  assert.equal((await requestLocation(adapter, 'search')).ok, true);
  assert.deepEqual(await requestLocation(adapter, 'clinic', undefined, 15), {
    ok: false,
    reason: 'accuracy',
  });
});
test('watch is removed after success, timeout and abort, including late subscription setup', async () => {
  for (const mode of ['success', 'timeout', 'abort'] as const) {
    let removed = 0;
    const abort = new AbortController();
    const result = await requestLocation(
      driver({
        watch: async (callback) => {
          if (mode === 'success') callback(point());
          if (mode === 'abort') abort.abort();
          await new Promise((r) => setTimeout(r, 30));
          return {
            remove() {
              removed++;
            },
          };
        },
      }),
      'clinic',
      abort.signal,
      10,
    );
    if (mode === 'success') assert.equal(result.ok, true);
    else
      assert.deepEqual(result, { ok: false, reason: mode === 'abort' ? 'cancelled' : 'timeout' });
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(removed, 1);
  }
});
test('invalid coordinates and future timestamps cannot become a usable location', async () => {
  for (const invalid of [
    { ...point(), latitude: Infinity },
    { ...point(), longitude: 181 },
    { ...point(), timestamp: Date.now() + 3600000 },
    { ...point(), accuracy: null },
  ]) {
    const result = await requestLocation(
      driver({
        lastKnown: async () => invalid,
        watch: async (callback) => {
          callback(invalid);
          return { remove() {} };
        },
      }),
      'clinic',
      undefined,
      5,
    );
    assert.equal(result.ok, false);
  }
});
