const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');
module.exports = function withNetworkPolicy(config) {
  return withAndroidManifest(config, (mod) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    application.$['android:usesCleartextTraffic'] = ['development', 'local-preview'].includes(
      config.extra?.buildChannel,
    )
      ? 'true'
      : 'false';
    return mod;
  });
};
