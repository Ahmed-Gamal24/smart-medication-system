# Continuing medication reminders

Behavior reference for the API-connected React Native application, retained in 0.8.0.
The implementation/device evidence below is dated; see [the published release](releases/0.8.0.md)
and [readiness assessment](production_readiness.md) for the latest recorded scope.

The previous implementation scheduled individual pending occurrences within 24 hours
and required foreground refreshes. The new implementation saves recurrence rules,
rather than treating the dose-history browser as a reminder schedule.

## API contract

`GET /api/reminder-plan` requires a verified patient account. There is no caller-supplied
patient selector: the snapshot always belongs to the authenticated patient. Doctors
and caregivers cannot install another patient's local reminder plan.

The response contains:

- `patientId`, patient IANA `timezone`, and `generatedAt`.
- The complete patient-selected active timed `rules`: schedule ID, time, frequency, ISO weekdays,
  start date, inclusive effective end date, earliest permitted instant, medicine name and dosage.
  The last two fields identify the medicine during an unlocked native intake confirmation.
- `dismissals` for recently accepted taken/late/skipped dates, preserving later repeats.
- An iOS projection: `iosNotifications`, `iosRepeats`, and `iosRequiresPush`.

The effective end is the earlier of the prescription end and
`startDate + medication.total_days - 1`. As-needed, inactive, stopped and expired
plans do not become expected reminders. Planning-adoption and timezone-change
cutovers match the canonical dose planner. No historical occurrences are generated
by reading this endpoint. A snapshot over 512 timed rules fails explicitly instead
of returning an incomplete page. The read uses one repeatable-read transaction.
Flyway V15 stores patient selection and its start instant on each prescription. Doctor-created prescriptions start unselected; personal plans are explicitly selected by their patient creator. See [patient prescription choices](patient_sharing_and_prescriptions.md).

## Android

The local Expo module is `mobile/modules/medication-reminders`. Its companion prebuild
plugin enables Java-time desugaring and guards notification-channel APIs to preserve
the existing Android 7 minimum. Install a newly built
APK/development client; this module is not available in Expo Go or old installed APKs.

After opt-in, notification permission and Alarms & reminders access:

1. Save the minimal rule snapshot atomically in app-private, non-backed-up storage.
   It contains medicine names and dosages for the unlocked intake review, but no diagnoses,
   authentication tokens or API credentials. Names and dosages remain hidden on the lock screen.
2. Compute the next eligible instant for every rule and arm **one** exact
   alarm-clock event for the earliest instant. This avoids scheduling hundreds of future alarms.
3. At delivery, the native receiver marks the local date handled, schedules the next
   alarm and starts a foreground alarm-audio service. It needs no JavaScript
   process, daily reopening or network connection to continue the saved plan.
4. Restore the next alarm on boot after unlock, package replacement, clock/timezone
   changes, and granting exact-alarm access. The patient's saved timezone remains
   authoritative; changing the phone timezone does not silently rewrite treatment.
5. Preserve the canonical DST rule: gaps move forward by the gap and overlaps use
   the earlier offset, once per schedule/local date. Retained delivered dates prevent
   duplicate notifications after clock rollback or plan refresh.
6. A dose dismissal suppresses its schedule/date only. It never removes tomorrow's
   repeat. Replacing a changed plan invalidates old alarm generations. Logout,
   disabling or binding another account removes the saved plan and notifications.

Version 0.4.0 loops the phone's alarm sound with vibration for up to two minutes.
Full-screen private Taken / Stop / Snooze / Open Dawak controls are used when allowed by the
OS. Android 14+ has a separate full-screen access setting; activation opens it when
needed and Settings reports its status. Without that access, notification controls
remain available while audio rings. Five-minute snoozes persist separately, never
change the canonical schedule and expire beyond one hour from the original dose.
Clearing reminders also cancels the snooze and stops active playback. A ten-second
Settings test uses no clinical dose and cannot replace an already ringing/snoozed alarm.
Neither stopping nor snoozing confirms ingestion. Sound level and Do Not Disturb
remain controlled by the phone; no overlay permission or forced volume change is used.

A late alarm more than 60 minutes old is not presented as a current reminder. This
is notification staleness handling, not guidance on when a medicine may be taken.
A notification does not create a dose confirmation or prove ingestion.

## Confirming intake from the Android alarm

The alarm screen and alarm notification offer **I took my medicine** separately from
Stop and five-minute Snooze. Intake requires dismissing the device keyguard. The native
review shows medicine name, dosage and scheduled time. One dose is preselected; a group
of simultaneous medicines starts with none selected. The patient selects only medicines
actually taken and presses **Confirm taken**. There is no blanket confirmation of all
medicines, and neither Stop nor Snooze creates a record. Test alarms cannot record intake.
Older saved plans without medicine details ask for an online refresh instead of presenting
an unidentified dose confirmation.

The selection is atomically written to a separate, private, non-backed-up native outbox
before stopping sound or reporting success. A full outbox or storage failure reports failure.
This works without React Native running or an internet connection. Each entry keeps its
patient ID, schedule ID, local date, original scheduled instant, event ID and actual tap time.
No authentication credentials are copied into native alarm storage. The native UI states
that the record is saved on this phone, not already shared with the doctor or caregiver.
Unselected medicines remain unconfirmed; confirming stops the current sound. Tomorrow's
recurrences remain armed. Locally confirmed dates survive plan refresh before sending.

On the next authenticated foreground opening, the mobile app imports these entries into
its existing secure, per-account offline confirmation queue. It acknowledges the native
copy only after the secure copy is durable. Sending runs from any screen, on foreground
and periodically while the app is active, rather than depending on Today being mounted.
**This is foreground synchronization, not a guarantee of background network delivery.**
Disabling reminders or signing out stops alarms but preserves unsent confirmations for
the original account. Switching accounts cannot send or erase another patient's records.
The native outbox accepts at most 40 entries per account and 200 per installation; the
secure queue retains its existing 40-entry limit and review controls.

`POST /api/dose-occurrences/confirm-alarm` accepts `scheduleId`, `localDate`,
`scheduledAt`, `eventId`, and `takenAt`. It requires the verified patient owner, resolves
or materializes the canonical occurrence, rejects a changed scheduled instant, and uses
the existing transactional confirmation, event deduplication and audit path. The original
intake time determines taken/late classification; sync time does not replace it. Existing
seven-day acceptance limits still apply. Stale, conflicting or expired records remain
visible for review in Today rather than being reported as synchronized. A queued alarm
confirmation suppresses a duplicate Today action for the same schedule and local date.
No database migration is required.

Physical-device acceptance for this change:

1. Install the new APK and update the API. Refresh reminders online so saved rules
   contain medicine details. Enable notifications, exact alarms and the desired
   full-screen access; verify the phone's alarm volume.
2. Set a near-future test medicine dose, disconnect networking and background the
   app. At the alarm, verify Stop and Snooze remain distinct. Try intake while the
   phone is locked: cancelling unlock must reveal no medicine names or record intake.
3. Unlock, review the medicine, confirm intake and verify sound stops. For two
   medicines at the same instant, select one only. Open Today while still offline:
   the imported confirmation must show as waiting to send, without another Take action.
4. Reconnect and foreground Dawak on any screen. Check one canonical confirmation
   with the original tap time in dose history; repeat foreground/retry and confirm
   no additional dose record appears. Check the unselected medicine stays unconfirmed
   and tomorrow's reminders remain scheduled.


## iOS

Use native calendar repeats for already-started, open-ended daily/weekday rules.
Use server-resolved one-time dates for the **entire remaining finite course** so
notifications stop at the correct end date. Calendar weekdays convert server ISO
Monday=1 into Apple's Sunday=1; the trigger includes the patient timezone.

Reserve a conservative total of 60 pending requests, including both dated and
repeating requests. Do not keep only the next 60 dates and claim full coverage.
Future-start indefinite courses and finite courses exceeding that budget require
the existing remote push path. Without a configured provider and EAS platform
credentials, activation reports the requirement instead of claiming success.
Remote delivery retains existing session binding/expiry, consent, provider-receipt
and connectivity rules. This path is not an offline delivery guarantee.

Changing or dismissing one date never cancels an ongoing calendar repeat. A failed
partial iOS schedule is cleared and reported. Actual iOS installation, notification
behavior and DST/calendar semantics remain physical-device acceptance work.

## Synchronization and user controls

Account offers opt-in, visible failure/status text and explicit disabling. Local
reminders can be disabled offline. Disabling remote delivery must successfully revoke
its registration; a network failure cannot be reported as a successful remote stop.
Switching to local delivery unregisters this session's remote registration to avoid
duplicate channels. Other devices remain independent.

Clearing authentication, including a recovery path that requires signing in again,
also clears local alarms. The retained per-account preference is reapplied only after
successful authentication and a fresh authorized snapshot.

Foreground sync fetches a complete current snapshot and reconciles it; profile saves
and patient refreshes also trigger reconciliation. Serialized read/apply/preferences
operations and account-generation checks reject stale work after logout/account
switching. Notification permissions are requested by an explicit user action.

The saved schedule continues without daily opening. **Receiving a prescription change
made elsewhere still requires opening online to sync that change.** An offline device
cannot discover a remote stop, account deletion or changed prescription. Notifications
therefore remain generic on the lock screen. The unlocked intake review identifies the saved
medicine and dose; it is a snapshot, and cannot discover a remote treatment change while offline.

Android force-stop, a powered-off device, revoked permissions/channels, OS/OEM battery
policies and notification delays remain platform constraints. Android now uses bounded ringing alarms; iPhone still uses notifications. Neither
path is an emergency service or substitute for prescribed instructions.

## Verification and remaining acceptance

Automated evidence is recorded in `production_readiness.md`. Available commands:

```bash
cd mobile
npm run typecheck
npm test
npm run test:reminders:native
```

Compare real device UTC delivery times against canonical occurrences around timezone
changes, including older Android devices with older timezone databases.

The native clock check uses Java 17+ without Android/JUnit dependencies and executes
the same recurrence calculator used by the Android receiver. It includes 730 successive
daily deliveries, selected weekdays, start/end dates, adoption cutovers, patient
zones, DST gaps/overlaps and duplicate suppression. It does not simulate AlarmManager.

The HTTP integration tests run only against the disposable PostgreSQL service:

```bash
docker compose -f compose.test.yaml up -d --wait
./mvnw -Dtest=DoseOccurrenceIntegrationTest test
```

For local development, the preview builder produces
`mobile/artifacts/smart-medication-local-preview.apk`. It builds ARM64 by default;
select both ARM64 and x86_64 explicitly when testing a phone and an emulator.
Build and verify it from the intended source before installing; it is an ignored local
artifact, not a file included in a fresh clone or the published HTTPS beta. Its API origin is
`http://127.0.0.1:8080` for explicit USB-forwarded development testing, not a public
service. Start the updated backend and then, with your Android test phone connected:

```bash
docker compose up --build -d
REACT_NATIVE_ARCHITECTURES=arm64-v8a,x86_64 EXPO_PUBLIC_API_URL=http://127.0.0.1:8080 npm --prefix mobile run android:preview -- --local
adb reverse tcp:8080 tcp:8080
adb install -r mobile/artifacts/smart-medication-local-preview.apk
```

Open My space → Settings → Reminders and alerts → Enable reminders, allow notifications and (Android 12+) Alarms &
reminders access. No daily reopening is required for the saved Android schedule.
An APK built with both targets supports an ARM64 phone or x86_64 emulator. The APK is a test
build, not a signed store release. See [preview builds](mobile_preview.md) for other
API/build modes. [0.4.0 verification](doctor_workspace_and_alarms.md) preserves that
checkpoint's hash; it does not identify a newly rebuilt local APK.

Before release, record the exact APK/hash and test: notification and exact-alarm
permission denial/grant/revocation; multiple days without opening; normal process
termination; reboot/update restoration; final treatment date; changed/stopped plans
after sync; weekday/timezone/DST cases; one-date dismissal; offline disabling; logout
and account switching; and iOS capacity/provider failures. Use synthetic treatment data.
No connected physical device was available during the original recorded revision; do not mark those
cases passed from unit tests, a bundle export or native compilation.

Primary platform references: [Android alarm scheduling](https://developer.android.com/develop/background-work/services/alarms),
[Expo notification triggers and permissions](https://docs.expo.dev/versions/latest/sdk/notifications/),
[Apple local notification scheduling](https://developer.apple.com/documentation/usernotifications/scheduling-a-notification-locally-from-your-app),
and Apple's [documented local-request limit](https://developer.apple.com/documentation/uikit/uilocalnotification)
(the last reference is the legacy API; the 60-request budget is a conservative policy,
not a claim of a newly measured platform limit).
