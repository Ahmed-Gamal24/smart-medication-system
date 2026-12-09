# Doctor workspace, dose reports and medication alarms — 0.4.0

Behavior introduced in 0.4.0 and retained in 0.8.0. The APK hashes, test totals and
emulator evidence below belong to their recorded checkpoints. Find the published APK
and current release limits in [the 0.8.0 record](releases/0.8.0.md) and
[production readiness](production_readiness.md).

## Delivered behavior

- The doctor's root navigation contains Patients and My space. Prescriptions are
  opened from an accepted patient's Treatment record; writing starts from the fixed
  patient workspace. Patient My medicines / My prescriptions tabs are unchanged.
- Treatment cards and full details expose `doctorSpecialty` from the prescriber's
  current `doctor_profiles` record. Missing information is labeled; personal plans
  never acquire verified clinical authorship. This is not a historical snapshot of
  a doctor's specialty at the time of prescribing.
- `GET /api/doctor-patient-relations?status=accepted&q=...&limit=20&offset=0`
  searches all accepted patients for the current verified doctor before pagination.
  Search supports Unicode names and case-insensitive Latin matching. SQL wildcard
  characters are treated literally. Pending/rejected/revoked patients and another
  doctor's relationships cannot be discovered through name filtering. The unchanged
  unfiltered endpoint still serves the patient's care-team list. The mobile doctor
  list debounces search and pages pending requests independently.
- The shared patient/doctor/caregiver dose report starts with recorded-as-taken
  counts and labeled on-time, late, unconfirmed and explicitly skipped totals.
  Medicine/course cards show the same breakdown, prioritizing recording gaps without
  assigning clinical severity. Daily/status details load only after a user opens
  them. Source prescriptions, complete server totals, timezone, 28-day browsing and
  the 500-row partial-detail warning remain available. Pending/cancelled doses are
  excluded from the evaluated total; no tracked doses is not presented as 0%.

## Android alarm behavior

The existing persisted native recurrence engine now uses `AlarmManager.setAlarmClock`
for its next account-wide event. A private foreground `mediaPlayback` service plays
looping audio through `USAGE_ALARM`, with vibration, for at most two minutes. A
monotonic timer bounds playback even if the wall clock changes. Generic private
lock-screen controls offer Stop, five-minute Snooze and Open Dawak. Multiple doses
at the same instant share one ringing session. No medicine names or diagnoses are
placed on the lock screen. Stop and snooze never call the dose-confirmation API.

Snoozes are persisted separately, restored after system restart events and bounded
to an hour from the original scheduled instant. They do not cancel tomorrow's rule.
A schedule refresh retains eligible snoozes and removes stopped/confirmed schedules.
Each medicine/date retains its own snooze instant, including when another medicine
becomes due. Early snooze broadcasts rearm that instant rather than discarding it.
Disabling reminders, switching accounts or signing out cancels playback and snoozes.
An old action token cannot silence a subsequent ringing session.
Notification actions and full-screen intents also have session-specific PendingIntent
identities: Android must not update an old button with the next session's token.

Notification and exact-alarm access are required. Android 14+ has separate optional
full-screen access; an explicit activation opens its settings when needed. Without
full-screen access, high-priority notification controls remain while the alarm rings.
Phone alarm volume, Do Not Disturb, power/force-stop and OEM restrictions still apply.
No microphone, overlay, external-storage or forced volume permission is introduced.
Settings offers a ten-second non-clinical test after local reminders are enabled.
Audio preparation runs off the UI thread so a slow ringtone provider cannot block
the stop controls or the independent playback timeout.
Install a newly built native APK; changing JavaScript or using Expo Go is insufficient.

iPhone retains the existing dated/calendar notification path. Its settings explicitly
state that this version does not provide looping clock-style iPhone alarms. No
AlarmKit implementation or native iPhone acceptance is claimed.

## Verification

Backend: 154 current Java tests passed across the full run and the corrected targeted
backup/restore rerun. The initial backup test used the default Compose project name;
rerunning it with `TEST_POSTGRES_PROJECT=dawak-flow-verification` passed. All data was
in disposable PostgreSQL 14; the application's actual database was not used for tests.
New integration coverage checks search beyond the first page, Arabic/Latin matching,
literal `%`, consent boundaries and specialty disclosure only to permitted readers.

Mobile: TypeScript, 53 tests and 743 native recurrence assertions passed. The browser
review passed 35 snapshots with no runtime exceptions or page-width overflow,
including doctor search, specialty cards, report details, small English and magnified
Arabic layouts. Browser fixtures are synthetic and do not establish device behavior.

The 0.4.0 local preview APK is
`mobile/artifacts/smart-medication-local-preview.apk` (59,641,778 bytes), SHA-256
`f56530429db9981ed600172661eb3f7b17659a4732ded6f6c142321563ce7f72`.
It retains the previous preview signing certificate and `dev.smartmedication.localpreview`
application ID. Both arm64-v8a and x86_64 are included. Signature, merged manifest,
private alarm components, native transport policy and ZIP alignment checks passed;
all 44 native libraries passed the hash-bound 16 KB ELF checks. The actual Android
build source map passed the 1,109-source runtime dependency check. Android/iOS JS
exports passed the corresponding combined 2,209-source check; this does not validate
an iPhone native build or device behavior.

For local testing, use the updated backend and USB/emulator forwarding:

```bash
docker compose up -d --build
adb reverse tcp:8080 tcp:8080
adb install -r mobile/artifacts/smart-medication-local-preview.apk
```

With multiple devices, add `-s DEVICE_SERIAL` to each `adb` command. The preview's
embedded API origin is `http://127.0.0.1:8080`; it requires forwarding to the local
backend. It is not configured for a public service or store release. Enable reminders
in My space → Settings → Reminders and alerts, allow notification/exact-alarm access,
and use Alarm display settings if full-screen access is off. Test alarm runs for ten
seconds without recording a dose.

Native playback and final APK verification are separate from these automated checks.
The native harness passed **52 assertions** on the dedicated Android 35 AVD,
including actual `USAGE_ALARM` playback state, secure lock-screen controls, a real
Snooze button press, simultaneous/overlapping schedules, stale notification
PendingIntents, refresh/restore, selective confirmation, account changes, the
ten-second preview and the full two-minute timeout. Its Java-source/test SHA-256 is
`3ce77ccefbdc4f54053b2b6a343d07eaa46716051db5ae64b8ea4506a24fe168`.
The earlier AppOp-based revocation attempt was not a runtime-permission test and
was replaced with a host-side final-APK check; it is not counted among these 52.

The installed **final minified APK** was also tested separately against fictional
accounts and isolated PostgreSQL/API services. The installed APK hash matched the
artifact above. Login, notification/exact-alarm activation from the app's UI, the
native test button and re-enabling after permission restoration passed. Revoking
the actual `POST_NOTIFICATIONS` runtime permission during ringing terminated the
previous app process and stopped its foreground alarm service.

A personal-plan dose scheduled for **2026-11-08 20:27:08 Cairo / 18:27:08 UTC**
then rang after verified normal background process termination (`am kill`, not
force-stop), with the phone securely locked. The final APK played on `USAGE_ALARM`
under its normal application UID, displayed the private native alarm screen and
stopped through that screen's Stop button. The disposable database had zero dose
confirmations/taken/late/skipped records afterward: stopping did not record intake.
The host verifier's package-UID parser was corrected during this same ringing
session; the event itself was not rescheduled or substituted. Hash-bound evidence
is in ignored `final-apk-permission.json`, `final-apk-scheduled.json`, audio dumps
and screenshots under `.local-build/flow-alarm-device/`.

This is emulator evidence, not a claim of audible delivery on a physical phone,
all OEM power modes, all accessibility settings or an iPhone. The test app/data and
isolated API/database are removed/stopped afterward; the normal app database stays
in its existing Docker volume.

The AVD used Emulator 37.2.13, four virtual CPUs, 3 GB RAM, 480×800 at 160 dpi and
three-button navigation. Cold-boot graphics blocked System UI startup on this host;
the disposable image's System UI was restarted with the OpenGL renderer before
the successful run. Root ADB was used for that emulator repair only; the alarm
package itself runs under its normal application UID. No phone/root requirement
is introduced by the app.

The repeatable device harness is:

```bash
python3 ops/test_android_alarms.py --serial emulator-5556
```

It refuses real phones and normal AVDs. Use a dedicated `Dawak_Alarms_QA` or existing
fictional-data `Dawak_Patient_Sharing_QA` emulator. It builds an isolated QA package
from the actual Java reminder sources, pregrants permissions only to that package,
checks ring/lock-screen/snooze/cancellation/account-isolation/timeouts, and removes
that QA package. Evidence goes to ignored `.local-build/flow-alarm-device/`. This
harness does not replace validation of the final minified React Native APK or
physical Android/OEM sound, permission and accessibility acceptance.

The harness sets a **test-only PIN `1234`**, immediate screen locking and 160 dpi on
the named disposable AVD, then verifies a secure keyguard. Do not put real accounts
or personal data in these QA AVDs. The normal Android Studio AVD is not changed.
Runtime notification-permission revocation is checked from the host against the
final app: Android kills the app UID when that permission is revoked, so revoking
it inside the same instrumentation would also kill the test runner. A legacy
`POST_NOTIFICATION` AppOp change is not equivalent to runtime-permission revocation.

Platform references: [Android alarms](https://developer.android.com/develop/background-work/services/alarms),
[foreground service types](https://developer.android.com/develop/background-work/services/fgs/service-types),
and [Android 14 full-screen access](https://developer.android.com/about/versions/14/behavior-changes-14#secure-fsi-notifications).
Store submission must include the applicable alarm/full-screen declarations; local
sideload behavior does not establish Play review eligibility.
