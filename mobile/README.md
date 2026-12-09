# دواك — Dawak mobile · 0.8.0

Source guide reconciled on **9 December 2026**. The latest recorded publication is
the signed Android preview **0.8.0 / versionCode 8**, published on 24 November 2026.
See [the publication record](../docs/releases/0.8.0.md) for the actual APK, deployed
backend and verification evidence, and [the documentation index](../docs/README.md)
for operations and earlier checkpoints. iOS exports do not establish an installable
or device-accepted iPhone release.

The launcher, app header, loading view and account communication use the Dawak
identity. The bundled icon is [dawak-icon.png](assets/dawak-icon.png); generation
details and the exact prompt are in [the brand notes](../docs/dawak_brand.md).

Dose times use a 12-hour editor with AM/PM (صباحًا/مساءً), including explicit labels
in the prescription review and medicine details. API schedules and reminder plans
retain their existing 24-hour values in the patient's treatment timezone.

React Native 0.88 / Expo SDK 58 with TypeScript. The app uses role-specific navigation, Arabic/English,
bundled fonts, large controls and patient-scoped clinical tasks. The old `design/` export
has been removed. [The current screen reference](../product-design/README.md) exports
the actual views with synthetic data; `product-design/next/` is an archived proposal.
Fresh installations default to English; the saved Arabic/English preference is retained.

Patients can record existing medicines without an in-app doctor, manage their own
reminders, record doses offline, share access and read prescriptions/visits/history.
Doctors can read a selected patient's organized record and create a complete prescription
in three steps, editing each medicine and its times together. Caregivers can request
access and read accepted patient records/reports. Account, inbox, optional hardware and
native reminder/security handling remain connected to the Java API.

## Doctor discovery and multiple clinics

Patients have **Today / My medicines / Find a doctor / My space**. Search by area,
reviewed specialty or doctor name. Location is optional and requested only after a
button tap; denied/unavailable location leaves manual search available. Results show
one card per doctor; the interactive map shows every matching published branch on
that results page. Distance is a straight-line estimate, not travel time.

Approved doctors use **My space → My clinics and public profile** to edit their
professional introduction, preview their profile privately, manage up to 20 independent clinics and opt into search.
Each branch has a phone, address, coordinates, timezone and weekday opening/closing
times. New clinics start unpublished. Overnight hours explicitly finish the next day.
Global profile visibility and per-clinic publication must both be enabled. Pending,
inactive and hidden platform doctors never appear. The 0.8.0 directory also includes
reviewed imported public practices; these are not approved platform accounts.
Viewing a directory entry does not share
patient records or book an appointment.

Maps use locally bundled Leaflet 1.9.4 (BSD licence in
`src/features/discovery/map/Leaflet.LICENSE`) and HTTPS OpenStreetMap raster tiles.
Native WebView identifies itself as Dawak, uses its HTTP cache, and never requests
prefetch/offline tile packs. Only visible map tiles are requested. Attribution is
visible. [OSMF tile policy](https://operations.osmfoundation.org/policies/tiles/) applies;
the public tile service is best effort. Map failure keeps the clinic list, address,
phone and external directions available. Coordinates used for nearby sorting are
sent to the API for that search, not written to the patient's profile.

Architecture: `App.tsx` only loads fonts/providers; `src/application/AppShell.tsx`
owns navigation; `components/PatientAccess.tsx` guards consent; `design/theme.ts`
owns shared tokens. `features/discovery/` contains typed models, pure validation,
optional location, map adapters and its own screens. Existing treatment, secure
session, pending-write and alarm modules remain the business-logic boundaries.
The web map adapter exists for isolated layout QA; the product remains a native app.
Regenerate the bundled renderer after an intentional Leaflet update with
`node scripts/maps/vendor-leaflet.mjs` and rerun map-escaping/bridge tests.

## Patient QR, prescription reminders and PDF sharing

- Patients open **Today → My sharing QR** or **My space → My sharing QR**.
  Doctors/caregivers choose **Add a patient → Scan patient QR → Send access request**.
  Manual ID entry remains available. Scanning never grants access; the patient accepts
  the request in **Doctors and family**. The QR contains only a patient locator.
- **My medicines → My prescriptions** shows a vertical **⋮** button for each course.
  **Turn medicines into reminders** explicitly selects that prescription; its saved
  times continue automatically after phone notification/alarm permissions are granted.
  Doctor-created prescriptions start with reminders off. Personal reminders are selected
  when the patient creates them. Selecting a prescription does not duplicate its medicines.
- The same menu offers **Stop prescription reminders**, independently of other courses,
  and **Share**, which creates an Arabic/English PDF and opens the native share sheet.
  The document includes the patient, prescriber/source, diagnosis, dates, all medicines,
  instructions and AM/PM schedules. It is an exported record, without a digital signature.
- PDF conversion uses a bundled Arabic font and device-local rendering. No external
  document conversion service receives medical data. Temporary PDFs remain in app cache
  for the receiving app; exports older than 24 hours are cleaned on the next share, and
  the OS can clear its cache. A recipient's shared copy is outside the app's control.
- QR rendering and PDF printing/sharing require a native APK/development build.
  Patient-controlled prescription selection was introduced in **V15**; the current
  backend migrates through **V19**. The V15 upgrade unselects existing doctor
  prescriptions; completed history and personal plans remain.
  Open the updated app online to replace an older device reminder snapshot. A phone
  that stays offline cannot receive a server-side opt-out until it reconnects.

See [the implementation and API contract](../docs/patient_sharing_and_prescriptions.md).

## Doctor registration

Registration offers **Patient / Doctor / Caregiver**. Selecting Doctor creates a
restricted `doctor_pending` account and opens **Doctor account** directly. Verify
email, send the professional licence/specialty, then follow review status in that
screen. The pending account has Doctor account and My space destinations; it never
opens patient medicines or health-profile setup. Submitting pending-account details
keeps the current session. Approval or revocation still invalidates sessions, and
patient consent is required before clinical access. An administrator reviews through
the protected API; mobile registration never grants approval.

Existing dedicated patient/caregiver accounts can still apply from **My space →
Settings → Professional account**. Converting those accounts requires signing in
again and is refused if patient/caregiver records already exist.

## Development

Use Node 24, then:

```bash
cd mobile
npm ci
cp .env.example .env
npm start
```

Start the backend with the root Compose instructions. Android emulators reach the
host API at `http://10.0.2.2:8080`. For a phone, use your computer's LAN IP and allow
port 8080 on your trusted development network. An iOS simulator can use localhost.
The phone must be able to reach the configured origin. Docker imposes no mobile
framework restriction. Native tokens stay in SecureStore, never in `.env` or a public
Expo variable. Development email links are visible in Mailpit at localhost:8025.

The app supports English and Arabic text/layout. Test both on physical Android and
iOS devices before release. Web is not currently a supported deployment target.
For QR scanning, native reminder testing and remote push integration, use a development
build with the required platform notification configuration; Expo Go has limitations.

## Patient experience

- **Today** puts doses and one intake action first. Future doses are read-only. Intake
  and explicit non-intake remain distinct, including when queued offline.
- **My medicines** opens complete instructions and sources. **Add a medicine** creates
  a patient-owned reminder from existing instructions. Editing preserves the previous
  plan and remaining finite end; archiving stops future reminders and retains history.
- **My space** opens health information, the treatment record, doctors/family, Settings
  and Help. The patient shows a QR (or shares their ID) and decides
  each access request. Caregiver alerts are a separate opt-in.
- **Settings → Reminders and alerts** enables/disables reminders. The physical box is
  optional and lives in Settings.
- The treatment record contains paginated prescriptions, visits and preserved versions.
  Dose reports offer four weekly periods, labeled status counts and server aggregates;
  daily details explicitly warn at their 500-row limit. Empty denominators have no score.

Only treatment timezone is required in the optional health profile. Verified email is
required for writes. Profile changes retain the other fields and affect future doses;
completed history remains unchanged. Patient-reported visits and personal medicine
sources never become verified clinician records by entering a doctor's name.

## Verification

```bash
npm run typecheck
npm test
npm run test:reminders:native # JDK 17+; CI uses Java 21
EXPO_PUBLIC_API_URL=https://api.your-domain.example npm run bundle
```

Tests exercise refresh concurrency, sign-out/account-switch races, user-scoped offline
retries and complete treatment payload validation. The actual client was also exercised
through verification, clinician approval, consent, prescribing, queued confirmation/replay
and account deletion against the production-profile Java 21 image with isolated data.
The Android and iOS exports validate JavaScript/Hermes bundling; it is not a signed installable
APK/AAB and does not replace physical device tests. API authorization and clinical
flows are tested by the Java integration suite against a disposable PostgreSQL server.

For an additional real HTTP check against a local disposable API and Mailpit (both must
already be running), use Node 24 from the repository root:

```bash
node --experimental-strip-types mobile/integration/patient-profile-flow.mjs
```

The script accepts loopback HTTP origins only. It creates a synthetic patient, verifies
its email through Mailpit, checks profile create/update/clear and empty-history requests,
then erases that account through email confirmation. It does not erase other accounts
or read their messages. `SMOKE_API_ORIGIN` and `MAILPIT_ORIGIN` override the local ports.

A queued confirmation is displayed as pending until the server acknowledges it.
A rejected confirmation remains available for review; never silently replace its event
ID or claim it was synchronized. Offline confirmations must sync within seven days.
On an ambiguous refresh network failure the app asks for sign-in again rather than
replaying a possibly consumed refresh token. The queue stays scoped to its account.

Local notification content is generic. Android uses the local Expo module in
`modules/medication-reminders`: it saves the complete recurrence snapshot from
`GET /api/reminder-plan`, schedules one next exact alarm, and re-arms natively after
each delivery without JavaScript, internet or daily reopening. Start/end dates,
medicine duration, selected weekdays and the patient timezone are preserved. Boot,
app updates and clock/timezone broadcasts restore the next alarm after unlock.
A completed dose dismisses that date only; tomorrow's reminders remain scheduled.

Enable reminders once in My space → Settings → Reminders and alerts and allow notification and Alarms & reminders
access. The native module and prebuild plugin enable Java-time desugaring and guard channel
APIs to preserve the app's existing Android 7 minimum. The updated native Android build is required; Expo Go/older APKs cannot
provide the module. The same screen offers explicit disabling; local reminders can
be turned off offline. Logout clears the saved native plan and pending alerts.
Foreground notifications are presented only while signed in.

The iOS adapter uses calendar repeats for already-started, open-ended daily/weekly
courses, and explicit dated notifications for the **entire** remaining finite
course. A conservative 60-request budget includes both kinds. Future-start indefinite
courses or larger finite courses require configured remote push; the app never
silently truncates them or repeats a finite course beyond its end. Remote push is
opt-in and session-bound, requires the server provider and EAS platform credentials,
and remains subject to connectivity, provider delivery and session lifetime. iOS
native behavior, including DST transitions, still requires physical device QA.

Opening online refreshes a changed treatment/profile snapshot; profile saves and
patient refreshes also reconcile it. An offline phone cannot discover a remotely
changed/stopped prescription. Android force-stop, disabled permissions/channels,
powered-off devices, OEM battery policies and OS notification delays remain platform
limits. No notification proves ingestion or promises emergency delivery. See
[reminder implementation and testing](../docs/medication_reminders.md).

Physical hardware integration must still be tested
on real firmware using the [hardware protocol](../docs/hardware_protocol.md).

## Release preparation

`eas.json` separates development, internal preview and production. Preview APKs use
an HTTPS staging API; ordinary development clients can use the local HTTP origin. Production refuses
to build without an HTTPS `EXPO_PUBLIC_API_URL` and a permanent `MOBILE_APPLICATION_ID`.
Set those in your EAS environment and use your organization's Expo project ID and
platform publisher accounts. Public Expo variables contain no backend signing keys,
database credentials, encryption keys, SMTP credentials or administrator passwords.

The green Dawak launcher/splash artwork is implemented. Validate the operator's published privacy
policy and retention terms, and test deletion through the public web flow before store
submission. The public deletion page lives at `/account/delete-account.html` on the API
origin, or a separately configured `EXPO_PUBLIC_ACCOUNT_ORIGIN` with the same routes.
Do not submit to a store until the [release gates](../docs/production_readiness.md) pass.

The [dated dependency review](../docs/mobile_dependency_review.md) recorded upstream
advisories affecting build tooling in node-forge and braces. It is not a fresh audit.
The patched UUID
version is pinned by an override. Recheck advisories before every release; do not
use `npm audit fix --force` to downgrade Expo to an incompatible SDK.

The included Expo template LICENSE retains its upstream notice; it does not choose a
licence for this project. Review third-party notices and final artwork before publishing.
Camera access is requested only for patient-sharing or smart-box pairing QR scans;
microphone access is disabled. The app does not save or upload camera photos.

## Installable previews

See [mobile_preview.md](../docs/mobile_preview.md) for a signed Android APK that runs
without Metro or an Expo account. HTTPS staging and explicit local test builds have
separate package identities and transport policies. The manual Android preview CI
workflow generates verified APK/checksum/metadata artifacts without store credentials.

Run `./ops/smoke_mobile_api.sh` from the repository root (Node 24, Java 21, Docker) to
repeat the actual mobile client clinical journey against its own disposable API/database.
It does not use your local PostgreSQL database or contact real email/push providers.

## Egyptian selections, record cards and startup

Professional onboarding and doctor discovery use the same selectable specialty codes.
Clinic editing and directory search use the 27 Egyptian governorates. A district and
full street address remain separate fields. New clinic writes require `governorate`;
the server fixes the timezone to `Africa/Cairo`, including Egyptian DST. V17 preserves
legacy address text and backfills only exact governorate names; unclassified older
branches need a governorate selected on their next save.

The source catalogue is `../src/main/resources/reference-data/egypt-care.json`.
After an intentional catalogue edit run `node scripts/reference/sync-catalog.mjs`.
CI and tests check that the packaged offline JSON matches it. Existing known Arabic
and English specialty aliases resolve to the same code; new applications are stored
with canonical specialty names. Labels follow the selected app language.

Foreground location uses a bounded, cancellable subscription. Fresh cached fixes are
accepted only within 60 seconds / 150 metres for clinic placement or 5 minutes /
1,500 metres for nearby search. Invalid/stale/low-accuracy fixes are rejected, late
subscriptions are removed, and denial, disabled services and timeout have distinct
messages. App/system settings can be opened when appropriate. The clinic map opens
after a successful fix so the doctor can check the pin. No background location is used.
An emulator must have a test location set; its default location is not the laptop's GPS.

`RecordDetails.tsx` provides explicit medicine/dosage/time/source fields and switches
to stacked fields for narrow screens or large system text. Prescription previews show
up to three labeled medicines and link to the complete record. Doctor result cards
separate specialty, clinic, governorate, district, address and approximate distance.

The editable brand original is `assets/brand/dawak-mark.svg`. Run
`python3 scripts/brand/render.py` with ImageMagick installed to regenerate committed
PNG assets; it is not required for normal builds. Native splash configuration uses
`expo-splash-screen` and the same green capsule/check mark. The splash is held until
fonts load, then session initialization uses the same identity without an artificial
delay. Icon/splash changes require a new native APK; Metro or Expo Go cannot replace
the icon and native launch resources of an installed older APK.

## Offline patient care and doctor requests

The patient app automatically synchronizes all bounded treatment pages, including
complete prescription details, into account-scoped protected storage. A two-slot
manifest keeps the previous complete snapshot readable during failed writes. Reads
are restricted to the signed-in patient's own medicines, prescriptions, profile and
cached same-day occurrences. Saved data is labeled with its last synchronization time;
new prescriptions and changes on other devices require reconnection. Settings offers
an explicit saved-copy refresh. Signing out removes the saved copy and local alarms.

An ambiguous refresh-token network failure keeps the patient offline identity and
local alarms. It never replays the potentially consumed refresh token; a separate
sign-in is required to resume network synchronization. Explicit credential rejection
still ends the session. Previously configured Android local alarms remain scheduled
without internet; initial synchronization and notification/exact-alarm access are
required. iOS finite courses that exceed local notification capacity still require
remote delivery, so they cannot be promised offline alarm coverage.

Doctor access requests create patient-owned notifications. Pending requests are
visible from a banner/bell, and tapping a phone notification opens the exact request
for explicit acceptance or rejection. Both cold and warm taps resolve the notification
through the API; a payload alone cannot grant access. Care request push is independent
of remote medication delivery and uses its own Android channel. Enable it from Alerts.

Outside-app delivery requires an EAS project ID in the build, `GOOGLE_SERVICES_JSON`
pointing to the Android Firebase client file for that application ID, valid platform push
credentials and a reachable backend with `PUSH_ENABLED=true` and jobs enabled. The
local preview has no invented provider credentials: when unavailable the UI explains
that limitation and keeps requests visible inside the app. Request notifications were
introduced in V18; the current backend includes V19. Do not reset the database. See
[clinic, request and offline-care verification](../docs/clinic_requests_and_offline_care.md).

## Public directory and app updates (0.8.0)

Find a doctor requests catalog version 2, combining registered practices with reviewed
public directory data. Results use the same cards; unknown phone numbers/hours have no
call action or invented schedule. Specialty/governorate selection and closest-branch
ranking remain on the API. See [directory architecture and source coverage](../docs/public_doctor_directory.md).

Android preview builds check public release metadata on startup and resume, with a
12-hour cooldown. A newer build of the same package offers an optional link to the
existing download page. Update failures never block offline records or medication
alarms. No patient data or session token is sent by the update check. Dismissing an
update hides that build's prompt; a later build can appear again. Existing 0.7.0 users
need the first upgrade from the website because their APK has no update checker.

Preview 0.8.0 uses Android versionCode 8 and the existing preview signing key/package.
Installing over 0.7.0 preserves app data. Do not uninstall or regenerate the signing key.
The 0.8.0 publication record confirms that live metadata was promoted to 0.8.0/code 8.
The source fallback in `application.properties` deliberately remains 0.7.0/code 7;
operators override it for a verified publication. For future releases, publish the APK
before promoting live metadata. A source version change does not publish an update.
