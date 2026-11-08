const { withAppBuildGradle } = require('expo/config-plugins');
const marker = '// Smart Medication: java.time support on the existing Android 7 minimum.';
function withReminderDesugaring(source) {
  if (source.includes(marker)) return source;
  return (
    source +
    `\n${marker}\nandroid { compileOptions { coreLibraryDesugaringEnabled true } }\ndependencies { coreLibraryDesugaring 'com.android.tools:desugar_jdk_libs:2.1.5' }\n`
  );
}
module.exports = function withMedicationReminders(config) {
  return withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language !== 'groovy')
      throw new Error('Expected the Expo Groovy app build.');
    mod.modResults.contents = withReminderDesugaring(mod.modResults.contents);
    return mod;
  });
};
module.exports.withReminderDesugaring = withReminderDesugaring;
