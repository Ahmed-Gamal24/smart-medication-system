/** EAS alone does not initialize Android Firebase; the native client file is required. */
export function hasPushConfiguration(extra: unknown, platform: string): boolean {
  if (!extra || typeof extra !== 'object') return false;
  const config = extra as { eas?: unknown; androidPushConfigured?: unknown };
  const eas = config.eas;
  const project = eas && typeof eas === 'object' && 'projectId' in eas ? eas.projectId : undefined;
  if (
    typeof project !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(project)
  )
    return false;
  return platform === 'ios' || (platform === 'android' && config.androidPushConfigured === true);
}
