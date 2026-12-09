# Clinics, doctor requests and offline patient care — 0.7.0

This is the 0.7.0 behavior/verification checkpoint, retained by 0.8.0. The current
migration set ends at V19; the V18 references below describe this increment, not the
latest schema. Use [the release record](releases/0.8.0.md) for publication status.

This increment addresses clinic submission failures, discovery independent of medical
consent, patient request notifications, and reading saved treatment without internet.
The application and backend must be updated together. Flyway upgrades existing volumes
through **V18**; do not delete a volume or replay the baseline SQL.

## Clinic submission and discovery

The previous Arabic error reporter replaced API errors with “try again,” hiding
validation, permission and version-mismatch failures. The clinic editor now preserves
input, shows rejected field names, distinguishes connection/permission/conflict/service
failures, and explains when the clinic API is missing. Submission trims address/name
fields, normalizes Arabic/Persian digits and removes invisible direction marks from
copied phone numbers. Cairo timezone is sent explicitly.

The original reported failure could not be uniquely diagnosed from the generic alert;
no failing live request or running user API was available. Tests reproduce successful
Arabic clinic creation and editing with several visiting days and overnight hours.
Updating the APK alone against an older Docker image can still fail: the backend uses
strict request contracts, and older releases do not recognize newer fields/endpoints.
A 409 can mean a saved revision changed or that the branch capacity was reached; reload
before retrying instead of creating another clinic. A timeout is not proof that a save
failed. The editor keeps the same branch ID during a retry.

Search already uses the directory endpoint, independent of doctor–patient relations.
It includes approved, active doctors with visible profiles and matching published
branches across the system. It does not restrict results to accepted relationships.
Private/draft branches and hidden or unapproved profiles remain excluded. A directory
listing grants no medical-record access. Tests explicitly create two visible doctors,
link only one to the patient, find both, and reject the unrelated doctor's clinical read.

## Patient request notifications

Sending an access request creates a patient-owned `doctor_request` notification in the
same database transaction. Duplicate pending/accepted requests create no extra notice.
V18 also creates notices for pre-existing pending requests from active approved doctors.
Accepting or rejecting marks the request notice read. The push worker rechecks the
recipient/session, pending state, request timestamp and doctor approval before sending;
an outdated or resolved queued request is cancelled.

The patient sees a pending-request banner and bell count. A phone-notification tap
opens the exact request, including when it is outside the first page of relationships.
Both cold and warm taps resolve a notification ID through the authenticated API. Raw
payloads cannot select another patient's medical record or accept consent. Review shows
the doctor, current status and sharing scope, with explicit accept/decline controls.

Outside-app delivery uses the existing durable Expo push outbox. The Android
`care-requests` channel is separate from medication updates. A registration's
`medication_enabled` preference prevents duplicate remote dose alerts when local alarms
are in use, while retaining request notifications. Turning off medication reminders
therefore does not delete the device's care-notification registration.

For delivery while the application is closed, configure all of the following:

- Build with a real `EAS_PROJECT_ID` and the appropriate Android FCM / iOS credentials.
  On Android set `GOOGLE_SERVICES_JSON` to the Firebase client file for this exact
  application ID; EAS alone does not initialize native Firebase. Keep that file outside
  Git. The build exposes Android push capability only when the file is configured.
- Run a reachable backend with `PUSH_ENABLED=true` and scheduled jobs enabled.
- Allow OS notifications. Already authorized patient phones register care delivery
  without another prompt; **Alerts → Enable request notifications** provides the explicit
  permission/setup action when needed.
- Validate delivery and notification taps on a physical device using the deployed API.

No provider credentials are invented or embedded in the local preview. If the build or
server is not configured, the UI states that outside-app delivery is unavailable;
requests remain visible inside the app. Foreground polling is not background push.

## Offline medicines and prescriptions

After an online patient sign-in, background synchronization reads the patient identity,
profile, every bounded treatment page and complete prescription children, plus same-day
occurrences. It publishes a snapshot only after the complete operation succeeds. A
failed network read retains the previous snapshot. Duplicate IDs across changing pages
abort the refresh for retry rather than publish an obviously inconsistent list.

`OfflineCare` stores account-scoped snapshots using the platform protected-storage
adapter, in small SecureStore-sized chunks. Two slots and a final manifest swap keep a
partially written refresh from replacing readable data. Allocation is recorded before
writing so logout can remove incomplete chunks too. Reads are restricted to the signed-in
patient's own supported endpoints; no doctor's or caregiver's shared record is cached.
Signing out removes the saved copy and local medication alarms.

Saved medicines, prescription lists and previously unopened prescription details remain
readable after an offline restart. They show a saved-copy notice and synchronization
time. **Settings → Medicines without internet → Update saved copy** provides an explicit
refresh. Changes on another device and new prescriptions appear after reconnection.
This is a saved copy, not a promise of real-time clinical updates while disconnected.

The snapshot has an explicit 524,288-code-point storage bound; exceeding it fails the
refresh without silently truncating records. Treatment synchronization follows the API's
20-item pages and existing offset limit (10,000). Same-day dose history is cached only
for its actual date; later days do not display an invented shared confirmation history.
The saved medicine/schedule details remain available, and confirmations recorded through
the native alarm outbox continue to wait for synchronization as before.

A refresh-token network failure may be ambiguous: the server may have consumed the old
refresh token. The patient keeps a marked offline identity and local alarms, and the
client does not replay that token. A separate sign-in is required to resume network
synchronization. A failed reauthentication preserves that offline identity and copy;
successful reauthentication returns to the patient home. An explicit credential rejection still ends the session.

Previously enabled Android medication alarms run from the persisted native recurrence
without a React process or network. Reopening the same account rearms the saved plan
and snoozes, including after OS cancellation, before any server refresh succeeds. Switching
accounts clears the former plan. Actual notification/exact-alarm access is checked before
the UI claims offline readiness. Force-stop suppresses Android alarms until the app is
opened again; revoked OS permissions also prevent delivery. Initial synchronization and
reminder opt-in are required. Long finite iOS courses that require remote push retain
that limitation; they are not guaranteed offline coverage.

## API additions

| Endpoint                                    | Purpose                                                                                                          |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `GET /api/doctor-patient-relations/pending` | Patient-owned count/latest pending approved-doctor request.                                                      |
| `GET /api/doctor-patient-relations/{id}`    | Owner-authorized request review beyond list pagination.                                                          |
| `PUT /api/push-devices/preferences`         | `{medicationEnabled: false}` disables remote dose delivery for the current session while retaining care updates. |
| `POST /api/push-devices`                    | Existing registration accepts optional `medicationEnabled`; omitted values preserve the legacy default of true.  |

Notification responses add nullable `doctorRelationId`. Push payloads continue to carry
only a notification ID, with generic content that excludes medicine and patient details.

## Local update

With Docker running, rebuild the API from this checkout before installing the new APK:

```bash
docker compose up -d --build app mailpit
docker compose ps
curl --fail http://localhost:8080/readyz
adb -e install -r mobile/artifacts/smart-medication-local-preview.apk
adb -e reverse tcp:8080 tcp:8080
```

Use `adb -s <serial>` instead of `-e` when selecting a particular emulator/USB phone.
The preview embeds `http://127.0.0.1:8080`; USB/reverse forwarding is for local testing.
A remotely distributed APK needs the deployed HTTPS API origin baked into its build.
Database records remain in the existing named volume. Do not use `down --volumes`.

## Verification

The current automated suite passes **175 backend tests**, **87 mobile tests**, TypeScript
and **743 native recurrence assertions**. A browser review of the actual RN components
captured **54 snapshots**, including offline reloads, saved prescriptions,
focused request review/acceptance, Arabic/English, narrow screens and enlarged text.
Android/iOS JavaScript exports passed and runtime inspection checked **2,303 entries**.
Browser fixtures and a Linux iOS bundle are not native-device or provider-delivery proof.

A synthetic existing V17 database was upgraded to V18. Its pending request was retained
and received a direct-link notification. No user's database or real account was used.
The final APK passed source-fingerprint, signing, native-policy and 16 KB ZIP/ELF
checks. A dedicated API 35 AVD passed **85 native alarm assertions**, including secure
lock-screen privacy, real alarm-stream playback and offline same-account rearming,
using the exact Java module sources in a disposable QA package. Permissions were
pregranted in that package. The final APK also passed real-API patient request review/acceptance and offline
cold-reopen checks on the dedicated AVD: saved medicines/prescriptions, an unopened
full record, restored OS scheduling and actual native test-alarm audio playback.
The native doctor also saved a GPS-positioned private Cairo clinic; the API confirmed
its timezone stayed Cairo while the test phone used Amman. The installed APK hash
matched the artifact. See the release evidence for scope.
See [release acceptance](release_validation.md) for physical devices, remote provider
credentials and deployment checks.

The native alarm regression harness can be repeated after building the preview:

```bash
python3 ops/test_android_alarms.py --serial emulator-5580
```

It requires Java/Android SDK tools and a dedicated `Dawak_Alarms_QA` or
`Dawak_Patient_Sharing_QA` AVD. It installs its own disposable QA package, exercises the
actual native source and removes that package afterwards. It includes explicit OS
alarm cancellation followed by same-account binding without a server refresh.
