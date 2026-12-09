/** Update metadata cannot redirect APK users to an arbitrary download origin. */
export const DOWNLOAD_PAGE = 'https://ahmed-gamal24.github.io/dawak-app/#download';
export const PREVIEW_PACKAGE = 'dev.smartmedication.preview';
export type InstalledBuild = { applicationId: string; versionCode: number };
export type AvailableRelease = InstalledBuild & { version: string; downloadPage: string };
export function availableRelease(
  value: unknown,
  installed: InstalledBuild,
): AvailableRelease | null {
  if (!value || typeof value !== 'object') return null;
  const release = value as Partial<AvailableRelease>;
  if (
    installed.applicationId !== PREVIEW_PACKAGE ||
    release.applicationId !== installed.applicationId ||
    !Number.isSafeInteger(installed.versionCode) ||
    installed.versionCode < 1 ||
    !Number.isSafeInteger(release.versionCode) ||
    (release.versionCode ?? 0) <= installed.versionCode ||
    (release.versionCode ?? 0) > 2147483647 ||
    typeof release.version !== 'string' ||
    !/^\d+\.\d+\.\d+$/.test(release.version) ||
    release.downloadPage !== DOWNLOAD_PAGE
  )
    return null;
  return release as AvailableRelease;
}
export async function checkRelease(
  apiOrigin: string,
  installed: InstalledBuild,
  fetcher: typeof fetch = fetch,
): Promise<AvailableRelease | null> {
  if (installed.applicationId !== PREVIEW_PACKAGE) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetcher(
      apiOrigin.replace(/\/+$/, '') + '/api/mobile-releases/android/preview',
      {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      },
    );
    if (!response.ok) return null;
    return availableRelease(await response.json(), installed);
  } catch {
    // Offline care and alarms must never depend on a successful update check.
    return null;
  } finally {
    clearTimeout(timer);
  }
}
