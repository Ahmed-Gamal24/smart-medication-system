# First mobile version — 0.7.0

> Historical implementation checkpoint from 22 November 2026. APK hashes, schema
> targets, test totals and launch statements below apply to that checkpoint. Start
> with [the current mobile guide](../mobile/README.md), [0.8.0 publication](releases/0.8.0.md)
> and [readiness assessment](production_readiness.md). The `next/` prototype below
> has since been archived; [current-screen review](../product-design/README.md)
> exports the actual app.

Implementation checkpoint, 22 November 2026 (Cairo). The live mobile application is
React Native/Expo in `mobile/`. Its screens implement the visual direction in
`product-design/next/`; that directory remains a separate browser prototype with fictional
data. The earlier `design/` export was removed at the owner's request.

This is an internal test version. Public launch still requires the device and
operational acceptance in [release validation](release_validation.md).

## Clinics, request notifications and offline reads (0.7.0)

Clinic saves keep input and expose validation/permission/version failures, with Arabic
phone normalization. Discovery includes published approved doctors across the system;
prior medical consent is not required. Patients get explicit doctor request review,
pending indicators and owner-authorized navigation from a phone notification.

A patient synchronizes complete prescriptions to protected local storage and can read
them after reopening offline. The saved copy shows its synchronization time, and Settings
offers an explicit refresh. Previously enabled Android alarms continue locally; reopening
restores the cached recurrence without a server refresh. New prescriptions and external
changes require reconnection. Force-stop and permission restrictions still apply.

Upgrade the backend through **V18** alongside the app. Outside-app request push needs a
real EAS project/platform credentials and enabled backend; the local preview states when
unavailable. See [the behavior, contracts and update guide](clinic_requests_and_offline_care.md).

## Egyptian selections and clearer records (0.6.0)

Medicine cards explicitly label the medicine, dosage, dose times and source.
Prescriptions label the doctor, specialty, diagnosis and date; previews show up to
three separate medicine summaries before linking to the complete record. These
fields stack on narrow screens and at large system text sizes. Doctor search cards
separate the doctor/specialty, branch, governorate, district, address and distance.

Professional applications and patient searches use the same selectable specialty
catalogue. Arabic/English display labels map to stable selection codes; aliases on
older known specialty names remain searchable. Governorate selection uses all 27
Egyptian governorates. District and full address remain separate details. The
catalogue API is `GET /api/reference-data/egypt-care` (authenticated, including pending
doctors); the mobile copy is packaged for offline selection and checked against the
backend resource in CI.

Flyway **V17** adds `doctor_clinics.governorate`, backfills exact known governorate
names from legacy `area` values and corrects clinic timezones to `Africa/Cairo` while
preserving opening/closing wall-clock times. It does not infer governorates from
ambiguous district names or coordinates. Older unclassified branches remain visible
in unfiltered search but need a governorate selected when edited. New writes require
a listed governorate code and Cairo timezone; the app never derives clinic time from
the phone's timezone. Cairo's daylight-saving rules are applied by the timezone database.

Foreground location distinguishes denied/blocked permission, disabled services,
insufficient accuracy and timeout. It accepts only fresh, sufficiently accurate
positions and removes subscriptions on completion, timeout or leaving the screen.
Clinic placement requires a more accurate position than distance search; the map
opens after a successful clinic fix so the doctor can check the pin. A governorate
or manual map location remains available when GPS fails. Emulator testing requires
an injected location; the emulator cannot infer the laptop's physical coordinates.

The green capsule/check logo replaces the earlier blue icon. A native splash uses
the same mark and colour, held until fonts load; session loading continues with the
same brand without an artificial delay. Editable SVG sources and a PNG rendering
script are committed. Install a newly built native APK for the icon/splash changes.

Update the API and app together. An older app does not send the required governorate.
Existing volumes upgrade through Flyway; do not reset a database to apply V17.

## Approved redesign and doctor discovery (0.5.0)

The approved `product-design/next/` direction is now connected to the real API:
shared green/cream tokens, a focused next-dose card, compact current treatment in
patient records, readable report summaries and role-specific navigation. Patients
retain both medicine/prescription views and gain **Find a doctor**. Doctors retain
patient-scoped prescribing and gain **My clinics and public profile** in My space.

Patients search by specialty, name or area, optionally sort by foreground location,
switch between list and actual interactive map, and open the selected clinic's
hours, phone and directions. Each approved, active, opted-in doctor has one result
card and any number of matching branch pins. The selected branch remains first
when opening the public profile. These actions do not share health information or
create appointments.

Doctors can privately preview their profile before publishing it. The preview uses
only their own approved identity and published branches, with a clear hidden/visible
notice. Doctors manage independent clinic addresses, real coordinates, contact numbers,
timezones and weekday hours. Overnight intervals are supported. Global discovery
visibility and each branch's publication are separate opt-ins; a new branch is a
private draft. Stale edits return 409 with a reload path instead of overwriting a
newer revision. Pending doctors and other users cannot manage practices.

Flyway **V16** adds directory visibility, `doctor_clinics` and `doctor_clinic_hours`;
existing baseline/migrations and clinical records are preserved. The Spring module
`discovery` separates HTTP contracts, transactional commands, read snapshots and JDBC
persistence. Directory pages load clinic details/hours in batches; filtering and
nearest-branch ranking happen before pagination. Concurrent attempts to claim a
branch ID cannot overwrite another doctor's practice. Public projections omit
email, licence number and clinical relationships. Changes are audited.

| API                                                                                                    | Purpose                                                                                |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `GET /api/doctor-directory?specialty=&governorate=&area=&name=&latitude=&longitude=&limit=20&offset=0` | Authenticated directory; `{items, hasMore}`, paired coordinates optional.              |
| `GET /api/doctor-directory/specialties`                                                                | Specialties of currently visible doctors with published clinics.                       |
| `GET /api/doctor-directory/{doctorUserId}`                                                             | Public professional projection and published branches; hidden/unavailable returns 404. |
| `GET /api/my-practice`                                                                                 | Verified approved doctor's own visibility, name, specialty, bio and all branches.      |
| `PUT /api/my-practice/visibility`                                                                      | `{visible: boolean}`; explicit profile opt-in.                                         |
| `PUT /api/my-practice/profile`                                                                         | `{bio: string or null}`; cannot change reviewed credentials.                           |
| `PUT /api/my-practice/clinics/{clientGeneratedUUID}`                                                   | Complete branch + `revision` (0 for new); atomic branch/hour save.                     |
| `DELETE /api/my-practice/clinics/{id}?revision=N`                                                      | Owner-only deletion of the loaded revision.                                            |

Clinic writes contain `name`, `governorate`, `area`, `address`, `phone`, `latitude`, `longitude`,
`timezone`, `published`, `revision`, and `hours: [{day, from, to}]` (ISO Monday=1,
24-hour wire times). A day has one interval. Coordinates/timezone and 1–7 distinct
working days are mandatory. Equal start/end is invalid; end before start means
next day. Each practice supports up to 20 clinics. Distances are approximate
straight-line kilometres, never an estimate of clinical quality.

See [mobile setup, map implementation and architecture](../mobile/README.md).
A new native APK/development build is required for foreground location and WebView.
Update the backend before installing it; opening an older V15 server will not supply
these new endpoints. Local Compose upgrades existing volumes through Flyway; do not
delete a volume to apply this migration.

## Doctor workspace, readable reports and Android alarms (0.4.0)

The doctor opens prescriptions from each patient's Treatment record. Patient search
covers all accepted relationships on the server, not only one page. Prescription
cards include the current prescribing doctor's specialty. Reports show a period
summary, medicine/course counts and optional daily detail. Patient medicine tabs
are unchanged. Android reminders now ring using a bounded native alarm service,
with Stop/Snooze and optional lock-screen presentation. iPhone retains notification
reminders and explains that limitation. See [behavior and verification](doctor_workspace_and_alarms.md).

## Prescription choices and patient QR (0.3.0)

Patients show their sharing QR from Today or My space. Doctors/caregivers scan it
from Add a patient and explicitly send a request; patient approval remains required.
Manual UUID entry remains available. **My medicines → My prescriptions** gives each
prescription a **⋮** menu to explicitly include it in reminders, stop its reminders,
or share a locally rendered Arabic/English PDF. Doctor-created prescriptions start
unselected; patient-created personal reminders start selected. See the complete
[feature and API contract](patient_sharing_and_prescriptions.md).

## Direct doctor registration (0.2.1)

Choose **Doctor** directly alongside Patient and Caregiver during registration. The
API returns `doctor_pending`; the app opens Doctor account instead of patient screens.
Verify email, send the professional licence/specialty and follow review status there.
Submitting or updating a pending application keeps the session. A rejected request
shows its review reason and can be corrected. Approval/revocation still invalidate
sessions; sign in again after review. Clinical features require operator approval
and patient consent. This increment does not add public/admin self-approval.

## Implemented journeys

| Role            | Main navigation                                 | Working journeys                                                                                                                                                                                                                                                                       |
| --------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Patient         | Today / My medicines / Find a doctor / My space | Read due/upcoming doses; record intake or a distinct skip; retain pending offline confirmations; add an existing medicine without a doctor; edit/archive a personal reminder; view instructions, treatment record, visits and saved versions; share own ID and approve/revoke access.  |
| Approved doctor | Patients / My space                             | Request access; open an accepted patient's workspace; read current medicines with sources, health information and earlier prescriptions; read visits and dose reports; create a complete prescription in three steps. Each medicine's instructions and dose times are edited together. |
| Caregiver       | Patients / Alerts / My space                    | Request a patient by shared ID and relationship; await approval; read accepted records and reports; receive separately permitted alerts when the delivery provider is configured. Treatment and dose confirmations stay read-only.                                                     |

The UI uses bundled Arabic/Latin fonts, the approved green/cream palette, labeled
actions and large touch targets. Root destinations are tailored to each role. Detail screens have Back
navigation. The selected patient's identity remains visible in clinical tasks. The
prescribing action stays at the bottom of the doctor's patient workspace. Small
screens and large native text sizes stack the workspace actions.

My space links to health information, the treatment record, doctors/family and Settings.
Reminders live under **My space → Settings → Reminders and alerts**. The optional
physical box lives in Settings. Authentication, recovery, account/session management,
professional applications and inbox pagination remain connected to the Java API.

## Data and API changes

Flyway applies these additions when the updated Java app starts:

- **V12:** explicit `doctor`/`personal` treatment provenance, nullable clinician only
  for a personal plan, an optional patient-reported prescriber name, linked personal
  revisions, retry-safe patient commands and patient-reported visits.
- **V13:** committed treatment snapshots, including medicines and schedules, captured
  after aggregate/legacy child changes. Existing records receive a labeled baseline;
  changes before that migration cannot be reconstructed. Versions preserve source,
  diagnosis, instructions, dates, timezone, actor when supplied and recording time.
- **V15:** per-prescription patient reminder selection and start instant; existing doctor
  prescriptions become unselected without deleting clinical/dose history.
- **V14:** caregiver relationships accept `family`, `friend` and `caregiver` from the
  mobile request form while preserving the older `nurse` and `other` values.

The immutable original SQL baseline is unchanged. Existing doctor authorization is
retained. Personal-plan writes require the verified owning patient; typing a doctor
name never grants verified clinical authorship. Accepted doctor/caregiver reads use
existing consent checks. Relationship responses hide the patient name from requesters
before acceptance and after revocation; patients can still see their own identity
and the requester's name when reviewing consent. Profile and visit defaults use the
patient's timezone.

| Endpoint                                  | Purpose                                                                           |
| ----------------------------------------- | --------------------------------------------------------------------------------- |
| `GET /api/treatments/{id}`                | Authorized full treatment details without searching a page.                       |
| `POST /api/personal-plans`                | Add one patient-owned medicine and its schedules atomically.                      |
| `POST /api/personal-plans/{id}/revisions` | Create a linked replacement of an active own plan; preserve the previous record.  |
| `POST /api/personal-plans/{id}/archive`   | Stop future planning/reminders while retaining history.                           |
| `GET/POST /api/patient-visits`            | Paginated patient-scoped reads / retry-safe patient-reported visit creation.      |
| `GET /api/patient-visits/{id}`            | Authorized visit details and optional same-patient prescription link.             |
| `GET /api/treatments/{id}/versions`       | Paginated preserved snapshots, read-only through the API.                         |
| `GET /api/dose-report`                    | Canonical weekly summary plus complete server counts by medicine/course and date. |
| `GET /api/reminder-plan`                  | Full recurrence snapshot for the signed-in patient.                               |

Treatment and visit saves retain their original request/event ID in account-scoped
SecureStore chunks before sending. An interrupted save can be retried after restarting.
A durable resolution marker makes cleanup failures safe after the server commits.
A recovered prescription identifies its original patient; it cannot be quietly sent
under another patient's label. Changing the selected patient clears the draft.

Legacy prescription/medicine/schedule DELETE operations now cancel/deactivate rather
than delete clinical history. Account erasure remains a separate privacy operation;
retained clinician attribution in version snapshots is pseudonymized with the account.

Dose-report totals come from SQL aggregates, including periods exceeding the browser's
500-row detail limit. Daily detail lists explicitly warn about that limit. Pending and
cancelled doses are excluded from the confirmation percentage. Queued records are not
counted as accepted. The report is not proof of ingestion or treatment effectiveness.

## Run and install

From the repository root, with Docker/Compose installed:

```bash
cp .env.example .env # only for a fresh clone; retain an existing private .env
# Keep the existing database volume when upgrading.
docker compose up --build -d
```

Flyway upgrades the Compose database on app startup. Do not separately import the old
schema SQL, reset the volume, or point this test setup at an unrelated local database.
Read captured verification emails at `http://localhost:8025` by default. If a private
`.env` overrides `MAIL_UI_PORT`, use that port (this workspace uses 18025).

For the generated **local** Android preview APK, use one ARM64 phone or x86_64 emulator:

```bash
adb reverse tcp:8080 tcp:8080
adb install -r mobile/artifacts/smart-medication-local-preview.apk
```

It embeds `http://127.0.0.1:8080`, includes JavaScript, and runs without Metro. Keep reverse
forwarding active for API access; a physical phone also needs its USB connection. The APK is a local ignored artifact, not a file
committed to GitHub. A fresh clone can rebuild it using
[the preview instructions](mobile_preview.md). This checkpoint includes both ARM64 and
x86_64 native libraries; use `adb -e` to select an emulator when a phone is also attached.

The verified APK produced for this checkpoint is **59,165,700 bytes** (56.4 MiB),
version **0.7.0** (Android version code 7), ARM64/x86_64, built on 22 November 2026. SHA-256:

```text
21ff76d1c8fffbcc25e29dd44eefdf65d362d61008986ec4a9013aaf6de73deb
```

Its certificate matches the previous local preview, so `adb install -r` can update
that installation. Build verification checked the current mobile source fingerprint,
embedded JavaScript, all four bundled UI fonts, permission/transport policy, disabled
backup/debugging, 16 KB ZIP and all 44 native libraries' ELF LOAD/RELRO checks. The
Android 7 Java-time backport and private reminder receiver/restoration actions are
present. These checks do not establish delivery or behavior on a physical device.
Metadata and checksum files sit beside the APK. The native alignment report is
`mobile/artifacts/smart-medication-local-preview.apk.native-alignment.json`; its APK hash binds it to this artifact.

Register separate test accounts. Verify email through Mailpit. A doctor needs operator
approval and accepted patient consent; there are no default administrator credentials.
Use [the authentication guide](auth_frontend_guide.md) for that workflow.

## Verification and limits

Current automated evidence: TypeScript passed; **87 mobile tests**, **175 Java tests**
and both Android/iOS Hermes exports passed. Native recurrence verification passed
**743 assertions**. The Java suite ran on a fresh disposable PostgreSQL 14 cluster,
including migration, authorization and directory concurrency/privacy checks.

The browser review renders actual React Native components using isolated fictional
API/storage adapters. Its **54 snapshots** cover existing clinical journeys, directory
list/map selection, independent branches, private profile preview, Arabic/English,
320px widths and doubled browser text, with no runtime exceptions. It does not replace
native or real-server testing. The exported Android/iOS runtime maps contain 2,303 source
entries and exclude review adapters and the documented build-tool advisory packages.
Linux bundle compilation does not establish an iOS native build or iPhone behavior.

The exact native Java sources passed **85 alarm assertions** in a disposable API 35
QA package, including secure lock-screen privacy, actual alarm-stream playback,
snooze/intake and saved-plan restoration after OS cancellation. Permissions were
pregranted in that QA package. Final-APK/API evidence and the earlier 0.6 location
checks are separately scoped in [release evidence](production_readiness.md).

See [release evidence](production_readiness.md) for the native APK and isolated API
checks. Physical Android/iOS, screen-reader and native font-scaling acceptance remain
release requirements.

Android scheduling survives normal app closure using the local native module.
[Reminder behavior](medication_reminders.md) explains permission, reboot, force-stop,
offline treatment changes and iOS notification-capacity limits. The optional box still
requires firmware testing. No physical device delivery or iPhone installation is claimed.

Remaining release work includes physical Android/iOS and screen-reader tests, actual
provider setup, a representative patient/doctor pilot, production hosting/operations,
review of documented dependency findings, publisher accounts and signed store builds.
Doctor aggregate editing with optimistic concurrency and automatic dose-to-version
attribution are outside this first UI version. Earlier mutable changes cannot be
recreated; per-page record search is labeled accordingly. The record covers data
entered into this service, not an automatically complete external medical chart.
