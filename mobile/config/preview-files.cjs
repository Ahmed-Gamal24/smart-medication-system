// Generated Gradle state in local Expo modules is not an application input.
function isPreviewInput(path) {
  const key = path.replaceAll('\\', '/');
  const part = key.split('/')[0];
  return (
    ![
      'node_modules',
      'android',
      'ios',
      'artifacts',
      'dist-preview',
      '.expo',
      '.preview-signing',
      '.smart-medication-preview.json',
    ].includes(part) &&
    !part.startsWith('.env') &&
    !/^modules\/[^/]+\/android\/(?:build|\.gradle|\.cxx)(?:\/|$)/.test(key)
  );
}

module.exports = { isPreviewInput };
