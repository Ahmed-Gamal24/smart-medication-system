#!/usr/bin/env python3
"""Exercise exact native alarm sources in a disposable emulator-only QA app.

Never installs over Dawak or reads its database. The accepted AVD names are restricted
so this cannot silently run on a real phone or the user's normal emulator.
"""
import argparse
import hashlib
import json
import os
import shlex
import sys
from pathlib import Path
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = 'dev.smartmedication.alarmqa'
JAVA_PACKAGE = 'dev.smart.medication.reminders'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--serial', required=True)
    args = parser.parse_args()
    sdk = Path(os.environ.get('ANDROID_HOME', ROOT / '.local-tools/android-sdk'))
    java = Path(os.environ.get('JAVA_HOME', ROOT / '.local-tools/jdk21'))
    adb = [str(sdk / 'platform-tools/adb'), '-s', args.serial]

    def run(command, **kw):
        result = subprocess.run(list(map(str, command)), text=True, capture_output=True, **kw)
        if result.returncode:
            raise RuntimeError(result.stderr.strip() or result.stdout.strip() or f'Tool exited with code {result.returncode}')
        return result.stdout

    if not args.serial.startswith('emulator-'):
        raise SystemExit('This check is restricted to a disposable Android emulator.')
    name = run(adb + ['shell', 'getprop', 'ro.boot.qemu.avd_name']).strip()
    if not name:
        name = run(adb + ['shell', 'getprop', 'ro.kernel.qemu.avd_name']).strip()
    if name not in {'Dawak_Patient_Sharing_QA', 'Dawak_Alarms_QA'}:
        raise SystemExit('Use a dedicated Dawak_Alarms_QA AVD, not your normal emulator.')
    if run(adb + ['shell', 'getprop', 'sys.boot_completed']).strip() != '1':
        raise SystemExit('Wait for the dedicated emulator to finish booting before running this check.')
    evidence = ROOT / '.local-build/flow-alarm-device'
    evidence.mkdir(parents=True, exist_ok=True)
    for filename in ('alarm-qa.json', 'locked-alarm.png', 'alarm-audio.txt',
                     'instrumentation.txt', 'failure-screen.png', 'failure-activities.txt'):
        (evidence / filename).unlink(missing_ok=True)
    environment = dict(os.environ, JAVA_HOME=str(java), PATH=str(java / 'bin') + os.pathsep + os.environ['PATH'])
    tools = sorted((sdk / 'build-tools').iterdir(), reverse=True)[0]
    android = sdk / 'platforms/android-37/android.jar'
    source = ROOT / 'mobile/modules/medication-reminders/android/src/main/java/dev/smart/medication/reminders'
    sources = sorted(source.glob('*.java')) + [ROOT / 'ops/android_alarm_qa/AlarmInstrumentation.java']
    digest = hashlib.sha256()
    for item in sources:
        digest.update(item.name.encode())
        digest.update(item.read_bytes())
    with tempfile.TemporaryDirectory(prefix='dawak-native-alarm-qa-') as work:
        work = Path(work)
        classes, dex = work / 'classes', work / 'dex'
        classes.mkdir()
        dex.mkdir()
        manifest = (ROOT / 'mobile/modules/medication-reminders/android/src/main/AndroidManifest.xml').read_text()
        manifest = manifest.replace('<manifest ', f'<manifest package="{PACKAGE}" ')
        manifest = manifest.replace('<application>', '<uses-sdk android:minSdkVersion="26" android:targetSdkVersion="36" /><application android:label="Dawak alarm QA" android:debuggable="false" android:testOnly="true">')
        for component in ('ReminderReceiver', 'MedicationAlarmService', 'MedicationAlarmActivity'):
            manifest = manifest.replace(f'android:name=".{component}"', f'android:name="{JAVA_PACKAGE}.{component}"')
        manifest = manifest.replace('</application>', f'''<activity android:name="{JAVA_PACKAGE}.AlarmInstrumentation$Home" android:exported="true"><intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter></activity></application>
        <instrumentation android:name="{JAVA_PACKAGE}.AlarmInstrumentation" android:targetPackage="{PACKAGE}" />''')
        (work / 'AndroidManifest.xml').write_text(manifest)
        run([java / 'bin/javac', '--release', '17', '-cp', android, '-d', classes, *sources])
        run([tools / 'd8', '--min-api', '26', '--lib', android, '--output', dex, *classes.rglob('*.class')], env=environment)
        unsigned, aligned, signed = work / 'unsigned.apk', work / 'aligned.apk', evidence / 'alarm-qa.apk'
        run([tools / 'aapt2', 'link', '-I', android, '--manifest', work / 'AndroidManifest.xml', '-o', unsigned])
        with zipfile.ZipFile(unsigned, 'a') as apk:
            apk.write(dex / 'classes.dex', 'classes.dex')
        run([tools / 'zipalign', '-f', '4', unsigned, aligned])
        run([tools / 'apksigner', 'sign', '--ks', ROOT / 'mobile/.preview-signing/debug.keystore', '--ks-key-alias', 'androiddebugkey', '--ks-pass', 'pass:android', '--key-pass', 'pass:android', '--out', signed, aligned], env=environment)
        run(adb + ['install', '--no-incremental', '-r', '-t', signed])
        try:
            # A 480px test display must remain readable even when its AVD profile
            # otherwise inherits a high-density Pixel configuration.
            run(adb + ['shell', 'wm', 'density', '160'])
            run(adb + ['shell', 'pm', 'grant', PACKAGE, 'android.permission.POST_NOTIFICATIONS'])
            for operation in ('POST_NOTIFICATION', 'SCHEDULE_EXACT_ALARM', 'USE_FULL_SCREEN_INTENT'):
                run(adb + ['shell', 'appops', 'set', '--uid', PACKAGE, operation, 'allow'])
            # This fixed credential belongs only to the explicitly named disposable
            # AVD. Testing a secure lock is stronger than an unlocked/None profile.
            try:
                run(adb + ['shell', 'locksettings', 'set-pin', '--old', '1234', '1234'])
            except RuntimeError as error:
                if 'user has no password' not in str(error):
                    raise
                run(adb + ['shell', 'locksettings', 'set-pin', '1234'])
            run(adb + ['shell', 'settings', 'put', 'secure', 'lock_screen_lock_after_timeout', '0'])
            run(adb + ['shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'])
            run(adb + ['shell', 'input', 'keyevent', '82'])
            run(adb + ['shell', 'input', 'text', '1234'])
            run(adb + ['shell', 'input', 'keyevent', '66'])
            run(adb + ['shell', 'am', 'start', '-W', '-n', shlex.quote(PACKAGE + '/' + JAVA_PACKAGE + '.AlarmInstrumentation$Home')])
            run(adb + ['shell', 'locksettings', 'set-disabled', 'false'])
            run(adb + ['shell', 'settings', 'put', 'global', 'stay_on_while_plugged_in', '0'])
            print('Running native alarm checks on disposable AVD ' + name, flush=True)
            result = run(adb + ['shell', 'am', 'instrument', '-w', '-r', PACKAGE + '/' + JAVA_PACKAGE + '.AlarmInstrumentation'], timeout=220)
            (evidence / 'instrumentation.txt').write_text(result)
            if '"passed":true' not in result:
                subprocess.run(list(map(str, adb + ['pull', '/sdcard/Android/data/' + PACKAGE + '/files/locked-alarm.png', evidence / 'failure-screen.png'])), capture_output=True)
                (evidence / 'failure-activities.txt').write_text(run(adb + ['shell','dumpsys','activity','activities']))
                raise RuntimeError(result)
            for filename in ('alarm-qa.json', 'locked-alarm.png', 'alarm-audio.txt', 'intake-selection.png', 'intake-selection-ar.png'):
                run(adb + ['pull', '/sdcard/Android/data/' + PACKAGE + '/files/' + filename, evidence / filename])
            data = json.loads((evidence / 'alarm-qa.json').read_text())
            data.update(nativeSourceSha256=digest.hexdigest(), avd=name, serial=args.serial,
                        permissions='Pregranted only in disposable QA app')
            (evidence / 'alarm-qa.json').write_text(json.dumps(data, indent=2) + '\n')
            print(json.dumps(data), flush=True)
        finally:
            handling_failure = sys.exc_info()[0] is not None
            try:
                run(adb + ['uninstall', PACKAGE])
            except RuntimeError:
                if not handling_failure:
                    raise
                print('QA app cleanup could not reach the emulator; original failure retained.', flush=True)


if __name__ == '__main__':
    main()
