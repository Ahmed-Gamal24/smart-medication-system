const { resolveBuild } = require('./config/build.cjs');
const build = resolveBuild(process.env);
module.exports = {
  expo: {
    name: build.name,
    slug: 'smart-medication',
    version: '0.4.0',
    orientation: 'portrait',
    scheme: 'smartmedication',
    userInterfaceStyle: 'light',
    icon: './assets/dawak-icon.png',
    ios: {
      supportsTablet: false,
      infoPlist: { NSAppTransportSecurity: { NSAllowsArbitraryLoads: build.cleartext } },
      bundleIdentifier: build.applicationId,
      config: { usesNonExemptEncryption: false },
    },
    android: {
      allowBackup: false,
      blockedPermissions: [
        'android.permission.RECORD_AUDIO',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        ...(build.channel === 'development' ? [] : ['android.permission.SYSTEM_ALERT_WINDOW']),
      ],
      package: build.applicationId,
      adaptiveIcon: { foregroundImage: './assets/dawak-icon.png', backgroundColor: '#225bd1' },
    },
    plugins: [
      ['expo-secure-store', { configureAndroidBackup: true }],
      'expo-notifications',
      'expo-sharing',
      'expo-asset',
      './plugins/withNetworkPolicy.cjs',
      './plugins/withMedicationReminders.cjs',
      [
        'expo-camera',
        {
          cameraPermission:
            'Allow Dawak to scan a patient sharing QR code or a smart-box pairing code.',
          recordAudioAndroid: false,
          microphonePermission: false,
        },
      ],
    ],
    extra: {
      buildChannel: build.channel,
      apiOrigin: build.apiOrigin,
      ...(process.env.EAS_PROJECT_ID ? { eas: { projectId: process.env.EAS_PROJECT_ID } } : {}),
    },
  },
};
