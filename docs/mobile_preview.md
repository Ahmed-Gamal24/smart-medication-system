# Installable Android previews

The native preview script builds a signed APK locally without an Expo login or Play
Console account. It generates native files in an isolated temporary workspace and
does not overwrite your android/ios directories. It embeds the JavaScript bundle, so
Metro is not needed to open the installed app. These are test packages, not store releases.

## Build prerequisites

Use Node 24, a Java 21 JDK and the Android SDK. Install the SDK through Android Studio
or Google's official command-line tools. Set JAVA_HOME and ANDROID_HOME to their actual
installation paths and accept the SDK licences. The current native dependency requires
platform-tools, platforms;android-37.0, build-tools;37.0.0, ndk;27.1.12297006 and
cmake;3.22.1. First-time SDK/Gradle downloads require several GiB of free space.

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

Camera permission is for scanning a physical pairing code. The native build blocks
microphone, storage and overlay permissions in preview packages and verifies the
merged APK. Application backup is disabled. Background
push still requires the EAS/APNs/FCM project configuration; local reminders can be tested
without an Expo account. An APK alone does not provide a working notification provider.

## Signing and repeatable builds

The local test signing key is generated in mobile/.preview-signing/debug.keystore,
excluded from Git and source snapshots. Retaining it allows updates with adb install -r.
It uses Android's conventional debug alias/password and must never sign a store release.
A fresh CI runner generates a different preview key. Installing an APK with a different
certificate requires removing the old preview installation first; synchronize or review
any queued confirmations before uninstalling. Production signing belongs in the publisher's
controlled signing system.

The script verifies the APK signature, package identity, permissions, transport policy,
disabled backup/debugging and embedded JavaScript bundle,
then writes SHA-256, target origin, architecture and build-time metadata beside it.
Artifacts, signing files and generated native code are ignored by Git. Set
KEEP_ANDROID_WORKSPACE=true to retain successful build files for investigation; failed
builds retain their isolated workspace and print its path. The source tree is preserved.

## Device acceptance

Before a private beta, run the checklist in [release_validation.md](release_validation.md)
on actual Android and iOS phones and the real firmware. A signed APK proves native
compilation and package verification; it does not prove permission dialogs, background
notifications, RTL layout, accessibility or physical dose confirmation work correctly.

Official references: [Expo native compilation](https://docs.expo.dev/guides/local-app-development/),
[Android command-line builds](https://developer.android.com/build/building-cmdline),
and [Android SDK tools](https://developer.android.com/tools).
