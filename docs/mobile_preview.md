# Installable Android previews

The latest recorded public beta is [0.8.0](releases/0.8.0.md), available through the
[download website](https://ahmed-gamal24.github.io/dawak-app/). This page explains
how to build another preview; local `artifacts/` files and signing keys are not
included in a fresh clone. Preserve the existing package/signing key for an install-over
update. A newly generated key cannot update users' existing signed installations.

The native preview script builds a signed APK locally without an Expo login or Play
Console account. It generates native files in an isolated temporary workspace and
does not overwrite your android/ios directories. It embeds the JavaScript bundle, so
Metro is not needed to open the installed app. These are test packages, not store releases.

## Build prerequisites

Use Node 24, a Java 21 JDK and the Android SDK. Install the SDK through Android Studio
or Google's official command-line tools. Set JAVA_HOME and ANDROID_HOME to their actual
installation paths and accept the SDK licences. The current native dependency requires
platform-tools, platforms;android-37.0, build-tools;36.0.0, build-tools;37.0.0,
ndk;27.1.12297006 and cmake;3.22.1. Some Android library modules still select the
36.0.0 build tools. Allow roughly 10 GiB of free space for a first SDK/Gradle setup;
existing SDK and dependency caches reduce that requirement. The script's project-space
preflight is a minimum, not the total toolchain requirement. Gradle may provision a
Java 17 toolchain for included build plugins while the main build runs on Java 21.

```bash
cd mobile
npm ci
npm run typecheck
npm test
```

The script handles Google's API 37 `.0` directory name by adding an android-37 alias
only after checking its API-level metadata. Existing SDK files are not replaced.

## HTTPS staging APK

Point the build at your actual staging HTTPS origin, without an API path or credentials:

```bash
EXPO_PUBLIC_API_URL=https://your-staging-api.example npm run android:preview
```

The output is `mobile/artifacts/smart-medication-preview.apk`, accompanied by SHA-256
and build metadata. If MOBILE_APPLICATION_ID is supplied, `.preview` is appended; a
test build cannot replace the production package. Production builds still require
HTTPS, the permanent application identity, a real EAS project and a privacy policy.

The manual **Android preview APK** GitHub Actions workflow accepts the same HTTPS
origin and produces a verified downloadable artifact. It never deploys the API or
submits an app to a store. It runs only when manually requested. Uploaded artifacts
expire after seven days. The workflow needs no production signing secrets.
Its **architectures** selector supports an ARM64 phone, an x86_64 emulator or both;
the default remains ARM64. The downloadable metadata records the packaged targets.

## Local API APK with USB forwarding

For a physical Android phone connected to your computer with USB debugging enabled:

```bash
EXPO_PUBLIC_API_URL=http://127.0.0.1:8080 npm run android:preview -- --local
adb install -r artifacts/smart-medication-local-preview.apk
adb reverse tcp:8080 tcp:8080
```

Start the backend separately using the repository's Compose instructions. USB reverse
forwarding makes the phone's localhost:8080 reach the computer's API. It works only
while the device is connected and forwarding is active. Reapply after a device reboot
or USB disconnection. An emulator can also use reverse forwarding, or a build configured
with http://10.0.2.2:8080. Only arm64-v8a is built by default; set
REACT_NATIVE_ARCHITECTURES=x86_64 for an x86 emulator, or arm64-v8a,x86_64 for both.

The local package is always dev.smartmedication.localpreview and displays a test-data
banner. HTTP is allowed only for explicit local builds targeting loopback/private IPs;
public HTTP origins, embedded credentials, queries and fragments are rejected. HTTPS
staging and production packages disable cleartext native traffic. Use synthetic accounts
and records in preview environments. No real credentials are bundled into an APK.

Camera permission is for scanning a patient-sharing QR or physical-box pairing code.
The native build blocks
microphone, storage and overlay permissions in preview packages and verifies the
merged APK. Application backup is disabled. Background
push still requires the EAS/APNs/FCM project configuration; local reminders can be tested
without an Expo account. An APK alone does not provide a working notification provider.

## Android emulator

In Android Studio, open **Device Manager → Create Virtual Device**, choose a Pixel
profile and an Android 16 / API 36 **x86_64** system image, then start the device.
Linux needs working KVM hardware acceleration. Budget disk space for the emulator,
system image and AVD data in addition to the native build workspace. See Google's
[AVD setup](https://developer.android.com/studio/run/managing-avds) and
[emulator acceleration](https://developer.android.com/studio/run/emulator-acceleration).

From `mobile/`, build a single local APK for both the physical ARM64 phone and the
x86_64 emulator:

```bash
REACT_NATIVE_ARCHITECTURES=arm64-v8a,x86_64 \
EXPO_PUBLIC_API_URL=http://127.0.0.1:8080 npm run android:preview -- --local
adb -e install -r artifacts/smart-medication-local-preview.apk
adb -e reverse tcp:8080 tcp:8080
adb -e shell am start -n dev.smartmedication.localpreview/.MainActivity
```

`-e` selects the emulator when a physical phone is also connected. Start only one
emulator for these commands, or select its serial explicitly with `-s emulator-5554`
(use the actual serial from `adb devices -l`). The API must already be running on
the laptop. Reverse forwarding lets this same localhost-configured APK use either
device; neither Metro nor a physical USB connection is needed for the emulator.
Reapply forwarding after restarting it. The APK's `.json` metadata lists its actual
architectures; an older ARM64-only package needs an x86_64 or universal rebuild.

## Signing and repeatable builds

The local test signing key is generated in mobile/.preview-signing/debug.keystore,
excluded from Git and source snapshots. Retaining it allows updates with adb install -r.
It uses Android's conventional debug alias/password and must never sign a store release.
For the website-distributed beta, retain the original private key. Its published certificate
SHA-256 is `e20701ad514abc3fdc783e26ff47d4fd0dbb17c823fc4c1e5a29f93a9faed95b`.
Compare the new APK's certificate, package and increased versionCode against the published
APK before updating the website. Never publish a fresh CI preview over this beta: its
certificate differs, so users could not install it as an update. Rebuild using the retained
publisher key instead of asking users to uninstall and lose local state.

A fresh CI runner generates a different preview key. Installing an APK with a different
certificate requires removing the old preview installation first; synchronize or review
any queued confirmations before uninstalling. Production signing belongs in the publisher's
controlled signing system.

The script verifies the expected preview signing certificate, package identity,
requested architectures, permissions and transport policy,
disabled backup/debugging, embedded JavaScript bundle and 16 KB ZIP alignment,
then writes SHA-256, the certificate fingerprint, target origin, architecture and
build-time metadata beside it.
Artifacts, signing files and generated native code are ignored by Git. Set
KEEP_ANDROID_WORKSPACE=true to retain successful build files for investigation; failed
builds retain their isolated workspace and print its path. The source tree is preserved.
Generated `build`, `.gradle` and `.cxx` directories inside local Android modules are
excluded from source snapshots and fingerprints. IDE or Gradle cache changes therefore
do not invalidate a resumable build; actual module sources and build configuration remain checked.

For a long local build, set ANDROID_PREVIEW_TEMP_DIR to an existing persistent directory
outside `mobile/`. Temporary system directories can be cleared by a reboot. The repository
ignores `.local-build/` and `.local-tools/` for local workspaces and downloaded toolchains.
Gradle uses one worker and runs Kotlin compilation in its own build process to limit
simultaneous compiler processes; avoid running other large builds alongside it.

After an interrupted Gradle build, reuse the printed workspace path and the original
environment settings:

```bash
EXPO_PUBLIC_API_URL=http://127.0.0.1:8080 npm run android:preview -- --local --resume /absolute/path/to/smart-medication-android-preview-XXXXXX
```

Resume checks the saved application input hash and build settings before reusing native
files. Changes to application inputs require a new build. Fixes confined to the build
verification script can resume unchanged application compilation; metadata records both
the original source snapshot, the application inputs excluding the builder, and the
executing verifier hash. Keep retained workspaces private and use only workspaces
created by this script.

## Device acceptance

Before a private beta, run the checklist in [release_validation.md](release_validation.md)
on actual Android and iOS phones and the real firmware. A signed APK proves native
compilation and package verification; it does not prove permission dialogs, background
notifications, RTL layout, accessibility or physical dose confirmation work correctly.

ZIP alignment alone does not verify native ELF segment alignment or behavior on a
16 KB device. Follow the [Android page-size checks](https://developer.android.com/guide/practices/page-sizes)
for every packaged native library and include a 16 KB device in acceptance testing.
The repository's Python 3 checker uses the installed NDK's llvm-readelf to check all
packaged arm64-v8a/x86_64 libraries, including LOAD alignment and RELRO overlap:

```bash
python3 ops/verify_android_elf.py mobile/artifacts/smart-medication-local-preview.apk
```

Run that command from the repository root with ANDROID_HOME set, or supply
`--readelf /absolute/path/to/llvm-readelf`. It writes a hash-bound native-alignment
report beside the APK and fails on missing libraries, unsupported ABIs or alignment
problems. The Android preview CI workflow runs this check before uploading artifacts.
These are static checks; they do not replace installing and running on a 16 KB device.

Official references: [Expo native compilation](https://docs.expo.dev/guides/local-app-development/),
[Android command-line builds](https://developer.android.com/build/building-cmdline),
and [Android SDK tools](https://developer.android.com/tools).
