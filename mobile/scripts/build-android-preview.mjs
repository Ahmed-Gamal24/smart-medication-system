import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  copyFile,
  writeFile,
  stat,
} from 'node:fs/promises';
import { existsSync, createReadStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { resolveBuild } = createRequire(import.meta.url)('../config/build.cjs');
const local = process.argv.includes('--local');
if (process.argv.slice(2).some((arg) => arg !== '--local'))
  throw new Error('Usage: npm run android:preview [-- --local]');
const env = {
  ...process.env,
  APP_VARIANT: local ? 'local-preview' : 'preview',
  EXPO_NO_TELEMETRY: '1',
  EXPO_NO_DOTENV: '1',
  CI: '1',
};
const build = resolveBuild(env);
const sdk = env.ANDROID_HOME || env.ANDROID_SDK_ROOT;
if (!sdk || !existsSync(join(sdk, 'platforms')))
  throw new Error('Install the Android SDK and set ANDROID_HOME. See docs/mobile_preview.md.');
if (!env.JAVA_HOME || !existsSync(join(env.JAVA_HOME, 'bin', 'java')))
  throw new Error('Set JAVA_HOME to an installed Java 21 JDK.');
if (!existsSync(join(root, 'node_modules', 'expo', 'bin', 'cli')))
  throw new Error('Run npm ci in mobile first.');
// Google's API 37 package uses a .0 directory; RN's integer compileSdk requests android-37.
const modernPlatform = join(sdk, 'platforms', 'android-37.0');
if (!existsSync(join(sdk, 'platforms', 'android-37')) && existsSync(modernPlatform)) {
  const properties = await readFile(join(modernPlatform, 'source.properties'), 'utf8');
  if (!/^AndroidVersion\.ApiLevel\s*=\s*37(?:\.0)?\s*$/m.test(properties))
    throw new Error('Unexpected API 37 platform metadata.');
  await import('node:fs/promises').then((fs) =>
    fs.symlink('android-37.0', join(sdk, 'platforms', 'android-37'), 'dir'),
  );
}
const architectures = env.REACT_NATIVE_ARCHITECTURES || 'arm64-v8a';
if (architectures.split(',').some((value) => !['arm64-v8a', 'x86_64'].includes(value)))
  throw new Error('Preview architectures must be arm64-v8a and/or x86_64.');
function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, env, stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed (${result.status}).`);
  return result;
}
const java = spawnSync(join(env.JAVA_HOME, 'bin', 'java'), ['-version'], { encoding: 'utf8' });
if (java.status !== 0 || !/(?:openjdk|java) version "21[.]/.test(java.stderr + java.stdout))
  throw new Error('The preview build requires Java 21.');
const space = await import('node:fs/promises').then((fs) => fs.statfs(root));
if (Number(space.bavail) * Number(space.bsize) < 2 * 1024 ** 3)
  throw new Error(
    'At least 2 GiB of free project disk space is required; a first SDK/Gradle install needs more.',
  );
const workspace = await mkdtemp(
  join(env.ANDROID_PREVIEW_TEMP_DIR || tmpdir(), 'smart-medication-android-preview-'),
);
const artifacts = join(root, 'artifacts');
try {
  await cp(root, workspace, {
    recursive: true,
    filter: (source) => {
      const part = relative(root, source).split(/[\\/]/)[0];
      return (
        ![
          'node_modules',
          'android',
          'ios',
          'artifacts',
          'dist-preview',
          '.expo',
          '.preview-signing',
        ].includes(part) && !part.startsWith('.env')
      );
    },
  });
  const sourceDigest = createHash('sha256');
  async function hashSource(directory) {
    for (const name of (await readdir(directory)).sort()) {
      const path = join(directory, name),
        info = await stat(path);
      if (info.isDirectory()) await hashSource(path);
      else {
        sourceDigest.update(relative(workspace, path) + '\0');
        sourceDigest.update(await readFile(path));
      }
    }
  }
  await hashSource(workspace);
  const sourceSha256 = sourceDigest.digest('hex');
  // Hard links keep dependencies inside Metro's project root without duplicating package data.
  // Separate directories keep generated native build files isolated from the source project.
  const modules = join(workspace, 'node_modules');
  const fs = await import('node:fs/promises');
  async function linkDependencies(source, destination) {
    await mkdir(destination, { recursive: true });
    for (const name of await readdir(source)) {
      const input = join(source, name),
        output = join(destination, name),
        info = await fs.lstat(input);
      if (info.isSymbolicLink()) await fs.symlink(await fs.readlink(input), output);
      else if (info.isDirectory()) await linkDependencies(input, output);
      else {
        try {
          await fs.link(input, output);
        } catch (error) {
          if (error.code !== 'EXDEV') throw error;
          await copyFile(input, output);
        }
      }
    }
  }
  await linkDependencies(await realpath(join(root, 'node_modules')), modules);
  console.log(`Generating isolated ${build.channel} native project: ${workspace}`);
  run(
    process.execPath,
    [join(modules, 'expo', 'bin', 'cli'), 'prebuild', '--platform', 'android', '--no-install'],
    { cwd: workspace },
  );
  const signing = join(root, '.preview-signing', 'debug.keystore');
  await mkdir(dirname(signing), { recursive: true, mode: 0o700 });
  if (!existsSync(signing))
    run(join(env.JAVA_HOME, 'bin', 'keytool'), [
      '-genkeypair',
      '-keystore',
      signing,
      '-storepass',
      'android',
      '-alias',
      'androiddebugkey',
      '-keypass',
      'android',
      '-dname',
      'CN=Smart Medication Preview,O=Development,C=XX',
      '-keyalg',
      'RSA',
      '-keysize',
      '2048',
      '-validity',
      '3650',
      '-storetype',
      'JKS',
    ]);
  await import('node:fs/promises').then((fs) => fs.chmod(signing, 0o600));
  await copyFile(signing, join(workspace, 'android', 'app', 'debug.keystore'));
  const gradle = join(workspace, 'android', 'gradlew');
  run(
    gradle,
    [
      ':app:assembleRelease',
      `-PreactNativeArchitectures=${architectures}`,
      '--no-daemon',
      '--max-workers=2',
      '-Dorg.gradle.jvmargs=-Xmx2g -XX:MaxMetaspaceSize=512m',
    ],
    { cwd: join(workspace, 'android') },
  );
  const apk = join(
    workspace,
    'android',
    'app',
    'build',
    'outputs',
    'apk',
    'release',
    'app-release.apk',
  );
  if (!existsSync(apk)) throw new Error('Gradle did not produce the expected preview APK.');
  const toolVersions = (await readdir(join(sdk, 'build-tools'))).sort((a, b) =>
    b.localeCompare(a, undefined, { numeric: true }),
  );
  const tools = toolVersions
    .map((version) => join(sdk, 'build-tools', version))
    .find((path) => existsSync(join(path, 'apksigner')) && existsSync(join(path, 'aapt2')));
  if (!tools) throw new Error('Android Build Tools with apksigner and aapt2 are required.');
  run(join(tools, 'apksigner'), ['verify', '--verbose', '--print-certs', apk]);
  const badging = spawnSync(join(tools, 'aapt2'), ['dump', 'badging', apk], { encoding: 'utf8' });
  if (badging.status !== 0 || !badging.stdout.includes(`package: name='${build.applicationId}'`))
    throw new Error('APK package does not match the isolated preview identity.');
  for (const permission of [
    'RECORD_AUDIO',
    'READ_EXTERNAL_STORAGE',
    'WRITE_EXTERNAL_STORAGE',
    'SYSTEM_ALERT_WINDOW',
  ])
    if (badging.stdout.includes(`uses-permission: name='android.permission.${permission}'`))
      throw new Error(`Preview unexpectedly requests ${permission}.`);
  if (badging.stdout.includes('application-debuggable'))
    throw new Error('Preview must contain a release bundle with native debugging disabled.');
  const manifest = spawnSync(
    join(tools, 'aapt2'),
    ['dump', 'xmltree', apk, '--file', 'AndroidManifest.xml'],
    { encoding: 'utf8' },
  );
  const bool = (name) => {
    const value = manifest.stdout.match(
      new RegExp(`android:${name}\\([^)]*\\)=\\(type 0x12\\)(0x[0-9a-f]+)`, 'i'),
    )?.[1];
    return value === undefined ? undefined : Number(value) !== 0;
  };
  if (manifest.status !== 0 || bool('usesCleartextTraffic') !== build.cleartext)
    throw new Error('Merged APK does not enforce the expected native transport policy.');
  if (bool('allowBackup') !== false) throw new Error('Merged APK must disable application backup.');
  const contents = spawnSync(join(env.JAVA_HOME, 'bin', 'jar'), ['tf', apk], {
    encoding: 'utf8',
  });
  if (
    contents.status !== 0 ||
    !contents.stdout.split(/\r?\n/).includes('assets/index.android.bundle')
  )
    throw new Error('APK is missing its embedded JavaScript bundle.');
  const digest = createHash('sha256');
  for await (const chunk of createReadStream(apk)) digest.update(chunk);
  const hash = digest.digest('hex');
  await mkdir(artifacts, { recursive: true });
  const filename = `smart-medication-${build.channel}.apk`;
  await copyFile(apk, join(artifacts, filename));
  const revision =
    spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout?.trim() || null;
  await writeFile(join(artifacts, filename + '.sha256'), hash + '  ' + filename + '\n');
  await writeFile(
    join(artifacts, filename + '.json'),
    JSON.stringify(
      {
        channel: build.channel,
        applicationId: build.applicationId,
        apiOrigin: build.apiOrigin,
        architectures: architectures.split(','),
        sha256: hash,
        bytes: (await stat(apk)).size,
        builtAt: new Date().toISOString(),
        baseRevision: revision,
        sourceSha256,
        nativePolicyVerified: true,
        signing: 'local preview key; not a store release',
        testDataOnly: true,
      },
      null,
      2,
    ) + '\n',
  );
  console.log(`Verified installable test APK: ${join(artifacts, filename)}`);
} catch (error) {
  console.error(`Native build workspace retained for inspection: ${workspace}`);
  throw error;
}
if (env.KEEP_ANDROID_WORKSPACE !== 'true') await rm(workspace, { recursive: true, force: true });
