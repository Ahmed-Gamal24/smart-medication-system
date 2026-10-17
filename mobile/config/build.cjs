function url(value, label, originOnly = true) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${label} must be a valid URL.`);
  }
  if (
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    (originOnly && parsed.pathname !== '/')
  )
    throw new Error(`${label} must not contain credentials, a query, a fragment or an API path.`);
  return parsed;
}
function privateHost(host) {
  if (host === 'localhost' || host === '[::1]') return true;
  const parts = host.split('.');
  if (parts.length !== 4 || parts.some((p) => !/^\d+$/.test(p) || Number(p) > 255)) return false;
  const [a, b] = parts.map(Number);
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}
function resolveBuild(env) {
  const production = env.APP_VARIANT === 'production' || env.EAS_BUILD_PROFILE === 'production';
  const requested = env.APP_VARIANT || 'development';
  if (!['development', 'preview', 'local-preview', 'production'].includes(requested))
    throw new Error('Unknown APP_VARIANT.');
  if (production && ['preview', 'local-preview'].includes(requested))
    throw new Error('A production profile cannot build a preview variant.');
  const channel = production ? 'production' : requested;
  const api = url(
    env.EXPO_PUBLIC_API_URL ||
      (!production && channel === 'development' ? 'http://10.0.2.2:8080' : ''),
    'EXPO_PUBLIC_API_URL',
  );
  if (
    api.protocol !== 'https:' &&
    !(
      api.protocol === 'http:' &&
      privateHost(api.hostname) &&
      ['development', 'local-preview'].includes(channel)
    )
  )
    throw new Error(
      'Use HTTPS. Only explicit local test builds can use HTTP to a private or loopback address.',
    );
  const base = env.MOBILE_APPLICATION_ID;
  if (base && !/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){2,}$/.test(base))
    throw new Error(
      'MOBILE_APPLICATION_ID must be a valid Android and iOS application identifier.',
    );
  if (
    production &&
    (!base ||
      base.startsWith('com.example.') ||
      base.startsWith('dev.smartmedication.') ||
      base.includes('preview'))
  )
    throw new Error('Set your organization’s permanent MOBILE_APPLICATION_ID.');
  if (production) {
    if (
      !env.EAS_PROJECT_ID ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(env.EAS_PROJECT_ID)
    )
      throw new Error('Set your EAS project UUID.');
    if (url(env.EXPO_PUBLIC_PRIVACY_URL, 'EXPO_PUBLIC_PRIVACY_URL', false).protocol !== 'https:')
      throw new Error('Publish an HTTPS privacy policy.');
  }
  if (env.EXPO_PUBLIC_ACCOUNT_ORIGIN) {
    const account = url(env.EXPO_PUBLIC_ACCOUNT_ORIGIN, 'EXPO_PUBLIC_ACCOUNT_ORIGIN');
    if (
      account.protocol !== 'https:' &&
      !(
        channel === 'local-preview' &&
        account.protocol === 'http:' &&
        privateHost(account.hostname)
      )
    )
      throw new Error('Account pages must use HTTPS outside local test builds.');
  }
  const applicationId = production
    ? base
    : channel === 'local-preview'
      ? 'dev.smartmedication.localpreview'
      : base
        ? base.replace(/\.preview$/, '') + '.preview'
        : 'dev.smartmedication.preview';
  return {
    channel,
    apiOrigin: api.origin,
    applicationId,
    cleartext: ['development', 'local-preview'].includes(channel),
    production,
    name: production
      ? 'Smart Medication'
      : channel === 'local-preview'
        ? 'Smart Medication Local'
        : channel === 'preview'
          ? 'Smart Medication Preview'
          : 'Smart Medication Dev',
  };
}
module.exports = { resolveBuild };
