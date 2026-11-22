const { resolveBuild } = require('./config/build.cjs');
const build = resolveBuild(process.env);
module.exports = {
  expo: {
    name: build.name,
    slug: 'smart-medication',
    version: '0.7.0',
    orientation: 'portrait',
    scheme: 'smartmedication',
    userInterfaceStyle: 'light',
    icon: './assets/dawak-icon.png',
    ios: {
      supportsTablet: false,
      buildNumber: '7',
      infoPlist: { NSAppTransportSecurity: { NSAllowsArbitraryLoads: build.cleartext } },
      bundleIdentifier: build.applicationId,
      config: { usesNonExemptEncryption: false },
    },
    android: {
      allowBackup: false,
      ...(process.env.GOOGLE_SERVICES_JSON
        ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON }
        : {}),
      versionCode: 7,
      blockedPermissions: [
        'android.permission.RECORD_AUDIO',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        ...(build.channel === 'development' ? [] : ['android.permission.SYSTEM_ALERT_WINDOW']),
      ],
      package: build.applicationId,
      adaptiveIcon: {
        foregroundImage: './assets/dawak-adaptive-foreground.png',
        backgroundColor: '#0b6354',
      },
    },
    plugins: [
      [
        'expo-splash-screen',
        {
          image: './assets/dawak-splash.png',
          imageWidth: 180,
          resizeMode: 'contain',
          backgroundColor: '#0b6354',
        },
      ],
      ['expo-secure-store', { configureAndroidBackup: true }],
      'expo-notifications',
      'expo-sharing',
      'expo-asset',
      [
        'expo-location',
        {
          locationWhenInUsePermission:
            'Allow Dawak to use your location to find nearby clinics or set your clinic location.',
          isAndroidBackgroundLocationEnabled: false,
          isAndroidForegroundServiceEnabled: false,
        },
      ],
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
      androidPushConfigured: Boolean(process.env.GOOGLE_SERVICES_JSON),
      ...(process.env.EAS_PROJECT_ID ? { eas: { projectId: process.env.EAS_PROJECT_ID } } : {}),
    },
  },
};
