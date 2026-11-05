import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  copyFile,
  appendFile,
  writeFile,
  stat,
} from 'node:fs/promises';
import { existsSync, createReadStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash, X509Certificate } from 'node:crypto';
import { createRequire } from 'node:module';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const verificationBuilderSha256 = createHash('sha256')
  .update(await readFile(fileURLToPath(import.meta.url)))
  .digest('hex');
const { resolveBuild } = createRequire(import.meta.url)('../config/build.cjs');
const { isPreviewInput: included } = createRequire(import.meta.url)('../config/preview-files.cjs');
let local = false,
  resumePath;
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--local') local = true;
  else if (args[i] === '--resume' && !resumePath && args[i + 1] && !args[i + 1].startsWith('--'))
    resumePath = resolve(args[++i]);
  else
    throw new Error('Usage: npm run android:preview -- [--local] [--resume /absolute/workspace]');
}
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
const fs = await import('node:fs/promises');
const workspaceParent = await realpath(resumePath || env.ANDROID_PREVIEW_TEMP_DIR || tmpdir());
const [projectSpace, nativeSpace, projectInfo, nativeInfo] = await Promise.all([
  fs.statfs(root),
  fs.statfs(workspaceParent),
  stat(root),
  stat(workspaceParent),
]);
const minimumNativeBytes = resumePath ? 512 * 1024 ** 2 : 2 * 1024 ** 3;
const availableBytes = (space) => Number(space.bavail) * Number(space.bsize);
if (availableBytes(nativeSpace) < minimumNativeBytes)
  throw new Error(
    `${resumePath ? 'At least 512 MiB' : 'At least 2 GiB'} of free space is required on the native workspace filesystem; initial SDK/dependency installs need more.`,
  );
const minimumProjectBytes =
  projectInfo.dev === nativeInfo.dev ? minimumNativeBytes : 128 * 1024 ** 2;
if (availableBytes(projectSpace) < minimumProjectBytes)
  throw new Error(
    'The project filesystem needs space for the final APK (at least 128 MiB with a separate native workspace filesystem).',
  );
const heapMb = env.ANDROID_PREVIEW_HEAP_MB || '3072';
if (!/^\d+$/.test(heapMb) || Number(heapMb) < 1024 || Number(heapMb) > 6144)
  throw new Error('ANDROID_PREVIEW_HEAP_MB must be an integer from 1024 to 6144.');
const workspace = resumePath
  ? workspaceParent
  : await mkdtemp(join(workspaceParent, 'smart-medication-android-preview-'));
if (workspace === root || workspace.startsWith(root + '/'))
  throw new Error('Native workspaces must be outside the mobile source directory.');
const artifacts = join(root, 'artifacts');
const marker = '.smart-medication-preview.json';
async function fingerprint(directory) {
  const all = createHash('sha256'),
    app = createHash('sha256');
  async function visit(folder) {
    for (const name of (await readdir(folder)).sort()) {
      const path = join(folder, name),
        key = relative(directory, path);
      if (!included(key)) continue;
      if ((await stat(path)).isDirectory()) await visit(path);
      else {
        const data = await readFile(path);
        all.update(key + '\0');
        all.update(data);
        // The verifier may be repaired without recompiling unchanged application inputs.
        if (key.replaceAll('\\', '/') !== 'scripts/build-android-preview.mjs') {
          app.update(key + '\0');
          app.update(data);
        }
      }
    }
  }
  await visit(directory);
  return { sourceSha256: all.digest('hex'), resumeSha256: app.digest('hex') };
}
const settings = {
  channel: build.channel,
  applicationId: build.applicationId,
  apiOrigin: build.apiOrigin,
  architectures,
  publicEnvironment: Object.fromEntries(
    [
      'EXPO_PUBLIC_API_URL',
      'EXPO_PUBLIC_ACCOUNT_ORIGIN',
      'EXPO_PUBLIC_PRIVACY_URL',
      'EAS_PROJECT_ID',
      'MOBILE_APPLICATION_ID',
    ].map((key) => [key, env[key] || null]),
  ),
};
let input;
try {
  if (resumePath) {
    input = JSON.parse(await readFile(join(workspace, marker), 'utf8'));
    if (
      input.version !== 1 ||
      input.stage !== 'ready' ||
      JSON.stringify(input.settings) !== JSON.stringify(settings)
    )
      throw new Error(
        'Resume requires the original variant, API, architecture and public build settings.',
      );
    if ((await fingerprint(root)).resumeSha256 !== input.resumeSha256)
      throw new Error('Mobile application inputs changed. Start a new preview build.');
    if (!existsSync(join(workspace, 'android', 'gradlew')))
      throw new Error('The workspace has no complete native project; start a new preview build.');
    console.log(`Resuming unchanged ${build.channel} native project: ${workspace}`);
  } else {
    await cp(root, workspace, {
      recursive: true,
      filter: (source) => included(relative(root, source)),
    });
    input = {
      version: 1,
      stage: 'preparing',
      settings,
      ...(await fingerprint(workspace)),
      baseRevision:
        spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout?.trim() ||
        null,
    };
    await writeFile(join(workspace, marker), JSON.stringify(input), { mode: 0o600 });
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
    await appendFile(
      join(workspace, 'android', 'app', 'build.gradle'),
      '\n// Bound Metro processes for local preview builds.\nreact { extraPackagerArgs = ["--max-workers", "2"] }\n',
    );
    input.stage = 'ready';
    await writeFile(join(workspace, marker), JSON.stringify(input));
  }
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
      '--build-cache',
      '--max-workers=1',
      '-Pkotlin.compiler.execution.strategy=in-process',
      `-Dorg.gradle.jvmargs=-Xmx${heapMb}m -XX:MaxMetaspaceSize=768m`,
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
    .find(
      (path) =>
        existsSync(join(path, 'apksigner')) &&
        existsSync(join(path, 'aapt2')) &&
        existsSync(join(path, 'zipalign')),
    );
  if (!tools)
    throw new Error('Android Build Tools with apksigner, aapt2 and zipalign are required.');
  const signature = run(join(tools, 'apksigner'), ['verify', '--verbose', '--print-certs', apk], {
    stdio: 'pipe',
    encoding: 'utf8',
  });
  process.stdout.write(signature.stdout);
  if (signature.stderr) process.stderr.write(signature.stderr);
  const certificate = run(
    join(env.JAVA_HOME, 'bin', 'keytool'),
    ['-exportcert', '-keystore', signing, '-storepass', 'android', '-alias', 'androiddebugkey'],
    { stdio: 'pipe' },
  );
  const signingCertificateSha256 = new X509Certificate(certificate.stdout).fingerprint256
    .replaceAll(':', '')
    .toLowerCase();
  const signers = [
    ...signature.stdout.matchAll(
      /^(?:Signer #\d+|V\d+(?:\.\d+)? Signer(?: #\d+)?):?\s+certificate SHA-256 digest:\s*([a-f0-9]{64})\s*$/gim,
    ),
  ];
  const signerCount = Number(signature.stdout.match(/^Number of signers:\s*(\d+)\s*$/im)?.[1]);
  if (
    signerCount !== 1 ||
    signers.length === 0 ||
    signers.some((match) => match[1].toLowerCase() !== signingCertificateSha256)
  )
    throw new Error('APK must be signed only with the expected local preview certificate.');
  run(join(tools, 'zipalign'), ['-c', '-P', '16', '4', apk]);
  const badging = spawnSync(join(tools, 'aapt2'), ['dump', 'badging', apk], { encoding: 'utf8' });
  if (badging.status !== 0 || !badging.stdout.includes(`package: name='${build.applicationId}'`))
    throw new Error('APK package does not match the isolated preview identity.');
  const nativeCode = badging.stdout.match(/^native-code:\s*(.+)$/m)?.[1] || '';
  const packagedArchitectures = [...nativeCode.matchAll(/'([^']+)'/g)].map((match) => match[1]);
  if (
    [...new Set(architectures.split(','))].sort().join(',') !==
    packagedArchitectures.sort().join(',')
  )
    throw new Error('APK native architectures do not match the requested preview targets.');
  const forbiddenPermissions = [
    'RECORD_AUDIO',
    'READ_EXTERNAL_STORAGE',
    'WRITE_EXTERNAL_STORAGE',
    'SYSTEM_ALERT_WINDOW',
  ];
  for (const permission of forbiddenPermissions)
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
      new RegExp(
        `android:${name}\\([^)]*\\)\\s*=\\s*(?:\\(type\\s+0x12\\)\\s*)?(true|false|0x[0-9a-f]+)\\b`,
        'i',
      ),
    )?.[1];
    if (value === undefined) return undefined;
    if (value.toLowerCase() === 'true') return true;
    if (value.toLowerCase() === 'false') return false;
    return Number(value) !== 0;
  };
  if (manifest.status !== 0 || bool('usesCleartextTraffic') !== build.cleartext)
    throw new Error('Merged APK does not enforce the expected native transport policy.');
  if (/android:networkSecurityConfig\(/.test(manifest.stdout))
    throw new Error(
      'A network-security configuration could override the verified transport policy.',
    );
  for (const permission of forbiddenPermissions)
    if (manifest.stdout.includes(`android.permission.${permission}`))
      throw new Error(`Merged manifest unexpectedly declares ${permission}.`);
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
        baseRevision: input.baseRevision,
        sourceSha256: input.sourceSha256,
        appSourceSha256: input.resumeSha256,
        verificationBuilderSha256,
        nativePolicyVerified: true,
        zipAlignmentPageBytes: 16384,
        signing: 'local preview key; not a store release',
        signingCertificateSha256,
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
