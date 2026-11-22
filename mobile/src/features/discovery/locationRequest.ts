import type { Coordinates } from './types';
export type Reading = Coordinates & { accuracy: number | null; timestamp: number };
export type LocationFailure =
  'denied' | 'blocked' | 'services-disabled' | 'timeout' | 'accuracy' | 'unavailable' | 'cancelled';
export type LocationResult =
  | { ok: true; point: Coordinates; accuracy: number; cached: boolean }
  | { ok: false; reason: LocationFailure };
export type LocationDriver = {
  permission(): Promise<{ granted: boolean; canAskAgain: boolean }>;
  servicesEnabled(): Promise<boolean>;
  lastKnown(maxAge: number, accuracy: number): Promise<Reading | null>;
  watch(onPosition: (value: Reading) => void, onError: () => void): Promise<{ remove(): void }>;
};
/** One bounded foreground request. Late subscriptions are removed even after timeout/cancel. */
export async function requestLocation(
  driver: LocationDriver,
  purpose: 'clinic' | 'search',
  signal?: AbortSignal,
  timeoutMs = 20000,
): Promise<LocationResult> {
  if (signal?.aborted) return { ok: false, reason: 'cancelled' };
  try {
    const permission = await driver.permission();
    if (signal?.aborted) return { ok: false, reason: 'cancelled' };
    if (!permission.granted)
      return { ok: false, reason: permission.canAskAgain ? 'denied' : 'blocked' };
    if (!(await driver.servicesEnabled())) return { ok: false, reason: 'services-disabled' };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
  const maxAccuracy = purpose === 'clinic' ? 150 : 1500;
  const maxAge = purpose === 'clinic' ? 60000 : 300000;
  return new Promise<LocationResult>((resolve) => {
    let settled = false,
      received = false,
      subscription: { remove(): void } | undefined;
    const finish = (result: LocationResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      try {
        subscription?.remove();
      } catch {
        /* Native cleanup must not prevent a settled request. */
      }
      resolve(result);
    };
    const cancel = () => finish({ ok: false, reason: 'cancelled' });
    const timer = setTimeout(
      () => finish({ ok: false, reason: received ? 'accuracy' : 'timeout' }),
      timeoutMs,
    );
    signal?.addEventListener('abort', cancel, { once: true });
    if (signal?.aborted) {
      cancel();
      return;
    }
    const accept = (position: Reading, cached: boolean) => {
      received = true;
      const age = Date.now() - position.timestamp;
      if (
        !Number.isFinite(position.latitude) ||
        !Number.isFinite(position.longitude) ||
        Math.abs(position.latitude) > 90 ||
        Math.abs(position.longitude) > 180 ||
        !Number.isFinite(age) ||
        age < -10000 ||
        age > maxAge ||
        position.accuracy === null ||
        !Number.isFinite(position.accuracy) ||
        position.accuracy < 0 ||
        position.accuracy > maxAccuracy
      )
        return;
      finish({
        ok: true,
        point: { latitude: position.latitude, longitude: position.longitude },
        accuracy: position.accuracy,
        cached,
      });
    };
    void (async () => {
      const cached = await driver.lastKnown(maxAge, maxAccuracy).catch(() => null);
      if (settled) return;
      if (cached) accept(cached, true);
      if (settled) return;
      subscription = await driver.watch(
        (value) => accept(value, false),
        () => finish({ ok: false, reason: 'unavailable' }),
      );
      if (settled) subscription.remove();
    })().catch(() => finish({ ok: false, reason: 'unavailable' }));
  });
}
