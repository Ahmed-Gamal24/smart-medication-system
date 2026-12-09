# Historical implementation and verification log

> Historical checkpoints from October–November 2026. Statements such as “not deployed,”
> “current APK,” test totals and remaining gates apply to their original checkpoint.
> They do not describe today's deployment. Start with [current readiness](../production_readiness.md),
> [the documentation index](../README.md) and [the 0.8.0 publication record](../releases/0.8.0.md).
> Commands below are retained as evidence, not instructions to rerun on the live environment.

This document tracks the implementation toward a tested backend, React Native app,
and distributable release. Work continues through the stages below. A successful
build alone does not mean that a live service or app-store submission is ready.

## Clinics, access-request notifications and offline care — 0.7.0, 2026-11-22 (Cairo)

Clinic submissions normalize copied Arabic phone digits/direction marks, keep entered
values on failure and show actionable field/permission/version/service errors instead
of the generic Arabic “try again.” Tests save/edit Arabic clinics with multiple/overnight
hours, and prove that directory search finds unlinked published doctors without granting
medical-record access. The original generic failure alone did not establish which
server/contract the user was running; rebuild the API and update the app together.

V18 adds patient-owned doctor request notifications/direct relation references and a
medication push preference on device registrations. Existing pending requests receive
notices during upgrade. Acceptance/rejection resolves notices; delivery rechecks current
consent state, request timestamp and doctor approval. The patient gets a request banner,
bell count and direct review from notification taps. Android care and medication push
channels are separate. Local medication alarms do not require deleting care registrations.
Outside-app push still requires actual Expo/FCM/APNs credentials and an enabled reachable
backend; the local preview explains when it is not configured. No actual provider push
on a physical phone is claimed.

Patient snapshots cover complete bounded treatment pages and full prescription children,
protected and scoped to the account. A two-slot publication scheme preserves the previous
copy after failed writes and tracks partial allocations for logout cleanup. Saved reads
survive offline restarts and display synchronization time. Other roles/shared records
are not cached. An ambiguous token-refresh failure preserves the offline patient identity
and local alarms without replaying a potentially consumed refresh token. Reopening the
same account also restores the persisted Android recurrence/snoozes before any network
refresh, while actual OS permissions determine readiness. Force-stop still suppresses
alarms until the app is opened again.

Final backend source passed **175 tests** against a disposable PostgreSQL 14 cluster.
**87 mobile tests**, TypeScript and **743 native recurrence assertions** passed.
Browser review passed **54 snapshots**, including offline reloads and focused access
request review/acceptance. Android/iOS JS exports and the **2,303-entry** runtime check
passed on the final application source. The actual native source map contains **1,156**
entries and passed the same runtime exclusions.

The final universal local APK is **0.7.0 / Android 7**, **59,165,700 bytes**, built
22 November 2026, ARM64/x86_64, with embedded `http://127.0.0.1:8080`. SHA-256:

```text
21ff76d1c8fffbcc25e29dd44eefdf65d362d61008986ec4a9013aaf6de73deb
```

It retains the previous preview certificate. Package/transport/permission/backup/debugging
checks, packaged fonts and 16 KB ZIP checks passed. **44 native libraries** also passed
ELF LOAD/RELRO alignment checks; the adjacent artifact report is bound to this APK hash.
The build records base revision `096c3e1e0229141b3b05919c0fb6c1e5c6ccad08`, source hash
`bc4cbe93c394b1dbd1d8c25746e5badd2c889e6c9e7a737efcccb4c943c9691b` and application
hash `e8949a271490831b117cd583b5b6327988fc7fd0c75d6bdda676eb7e9893d845`.
The native source map and R8 mapping were retained in `.local-build/care-fixes-release-native-debug/`.
The final artifact's source fingerprints were checked against the working tree.

A dedicated Android 15/API 35 AVD passed **85 native alarm assertions** against
the exact Java module sources in a disposable QA package. Checks include secure
lock-screen privacy, actual alarm-stream playback, snooze, explicit offline intake,
bounded ringing and same-account rearming after simulated OS cancellation. Permissions
were pregranted only in that QA package. Evidence is retained in
`.local-build/care-fixes-device-qa/native-alarm/`. This does not establish physical
speaker delivery, OEM behavior or an iPhone build.

The isolated existing V17 synthetic database upgraded to V18, preserved its pending
request and backfilled a notification with the correct relation reference. Evidence is
`.local-build/care-fixes-device-qa/migration-evidence.json`; no user database was modified.
The final APK was installed on that API 35 x86_64 AVD and its installed bytes matched
SHA-256 `21ff76d1c8fffbcc25e29dd44eefdf65d362d61008986ec4a9013aaf6de73deb`.
The real API found the published doctor before consent, rejected their clinical read,
and accepted an Arabic clinic with multiple/overnight days. The native doctor used an
injected GPS fix to create a private Cairo clinic; the API confirmed its coordinates/governorate and `Africa/Cairo` timezone while the phone
was set to `Asia/Amman`. No physical GPS accuracy is claimed. The native patient
journey found that doctor, opened the specific pending request and explicitly accepted it.
After synchronization, the QA removed ADB API forwarding, disabled Wi-Fi/data,
force-stopped and reopened the APK. Medicines, prescription lists and a previously
unopened full record remained readable; the persisted future OS alarm was rearmed.
The actual preview's ten-second test started its foreground service and an audio
player on `USAGE_ALARM` without an API or network. This test used an emulator with
no host audio output, so it verifies playback state, not a physical speaker.

Evidence is retained under `.local-build/care-fixes-device-qa/`, including the
installed-artifact, migration, real-API, clinic-GPS, patient-online, patient-offline and
offline-alarm JSON reports and screenshots. `release-evidence.json` binds these to
the APK metadata and tested backend JAR hash. The AVD uses **4 KB** pages; static
16 KB alignment is separate from running on a 16 KB device. No real patient record, physical phone,
iPhone build or provider-delivered push was used. Outside-app request delivery still
requires actual provider configuration and physical-device acceptance.

For contracts, update commands, exact offline limits and provider configuration, see
[the 0.7 guide](../clinic_requests_and_offline_care.md).

## Egyptian clinic discovery and readable records — 0.6.0, 2026-11-21 (Cairo)

Medicine and prescription cards now use labeled fields for the medicine, dosage,
patient/doctor, specialty, diagnosis and dates. Medicine schedules retain AM/PM display
and explicit frequency/day labels. Prescription previews show up to three medicines
before opening the complete record. Doctor search cards separately identify the
professional, specialty, clinic, governorate, district, address and approximate distance.
Fields stack for narrow screens and large system fonts.

A shared bilingual catalogue defines 37 selectable specialties and the 27 Egyptian
governorates. Doctor applications normalize listed codes/known names to canonical
specialty names; directory filters also recognize known legacy Arabic/English aliases.
The mobile package contains a generated copy of the authoritative backend JSON;
CI and tests reject drift. `/api/reference-data/egypt-care` is authenticated and
available to pending doctors. Typed text can filter a list but cannot become an
unlisted specialty or governorate value. Governorates were checked against the
[official governorate map](https://www.presidency.eg/ar/مصر/خريطة-المحافظات/).

V17 adds the governorate column/index/check and corrects clinic timezones to Cairo,
keeping local opening/closing times. Exact legacy governorate names are backfilled;
ambiguous districts and addresses remain untouched. Unclassified branches are excluded
only when a specific governorate is selected and require classification on edit.
The API rejects unlisted governorates and clinic timezones other than `Africa/Cairo`.
Changing catalogue governorate codes also requires an additive constraint migration;
never edit an applied migration. Existing clinical records are preserved.

Foreground location now has a pure request coordinator, an Expo adapter and a shared
screen hook. It distinguishes denial, blocked permission, disabled location, timeout
and insufficient accuracy; settings actions are available where appropriate. It
validates coordinates/age/accuracy, uses a fresh cached fix or a bounded high-accuracy
subscription, and cleans up on completion, cancellation, timeout and late native setup.
Clinic placement accepts at most 150 m / 60 seconds; distance search at most 1,500 m /
5 minutes. A successful clinic fix opens the map for pin review. No background location
permission or tracking service is introduced.

The green capsule/check logo is supplied as editable SVG and generated PNGs. Native
launcher/adaptive icon and splash use the same identity. `expo-splash-screen` holds the
native splash until fonts are ready, and a matching React view covers session loading
without a forced delay. A new native build is required; Expo Go and JavaScript-only
updates cannot replace an installed application's native launcher/splash assets.

Verification on the final source: **170 backend tests** passed on fresh isolated
PostgreSQL 14; **74 mobile tests**, TypeScript and **743 native recurrence assertions**
passed. Browser review captured **49 snapshots** with no runtime exceptions, including
specialty/governorate dialogs, labeled cards, existing clinical journeys, Arabic/English,
320px and doubled text. The harness waits for modal transitions before typing and
captures non-password field diagnostics on failure. Both Android/iOS JavaScript exports
passed; runtime inspection checked **2,287 source entries**. Build-tool dependency
findings remain a separate release requirement.

The universal native preview is **0.6.0**, Android version code **6**, package
`dev.smartmedication.localpreview`, **59,130,504 bytes**, ARM64/x86_64, built on
21 November 2026. SHA-256:

```text
9323a9e1af4d67e794d598a307741d6e14b848c73d802acba5306cea69b5a5f4
```

The artifact is `mobile/artifacts/smart-medication-local-preview.apk`, with adjacent
checksum/build metadata and the existing preview signing certificate. API origin is
`http://127.0.0.1:8080`; JavaScript is embedded and Metro is unnecessary. Signature,
permission/transport/backup/debugging policy, packaged fonts, 16 KB ZIP alignment and
**44 native libraries’ ELF LOAD/RELRO alignment** passed. Resource inspection resolves
the optimized APK paths and verifies the new launcher icon, splash mark, theme and
`#0b6354` native background. The actual native JavaScript source map has **1,148**
entries, without browser-review code or the two checked advisory packages. R8 mapping
and the native source map were retained privately in `.local-build/egypt-native-debug/`.
The owner portal serves the same new mark; its resource bytes were verified over HTTP.

An isolated existing V16 database was upgraded through V17 with fictional records.
A clinic configured for `Asia/Amman` moved to Cairo, retained its opening/closing times
and advanced its revision. An exact Giza governorate was backfilled; an ambiguous
Nasr City district was preserved without a guessed classification. Evidence is in
`.local-build/egypt-device-qa/migration-evidence.json`. No user database was changed.

The exact APK was installed on a dedicated Android API 35 x86_64 emulator; its
installed bytes matched the recorded SHA-256. Against the isolated real API, the
patient opened the governorate list, excluded unclassified legacy branches with a
Cairo filter, declined location permission and received an explicit explanation.
An injected native GPS fix selected the expected nearest branch (QA Nasr City).
Disabled phone location produced the services-off message and settings action.
The doctor used native foreground location, reviewed the map and saved the new
clinic with the expected coordinates, Cairo governorate and unpublished status.
The phone timezone was deliberately `Asia/Amman`; the stored clinic remained
`Africa/Cairo`. Synthetic accounts/records only were used.

Native evidence is retained privately in `.local-build/egypt-device-qa/`, including
screenshots and the artifact/migration/location JSON reports. Initial emulator
cold-boot Messages/SystemUI stalls were cleared before these journeys; these results
do not establish launch performance or physical-phone GPS accuracy. This emulator
uses 4 KB pages; 16 KB compatibility here is artifact verification, not execution on
a 16 KB device. Physical Android GPS/permissions, native splash transitions on devices,
iOS native builds and screen-reader acceptance remain release checks.

## Approved mobile redesign and doctor discovery — 2026-11-20 (Cairo)

Version 0.5.0 implements the approved `product-design/next/` direction in the real
React Native app. Shared theme tokens, the next-dose focus, compact patient treatment
and report summaries are connected to existing treatment/consent/reminder contracts.
Patients gain Find a doctor; approved doctors manage independent branches from My
space. Search supports specialty, area/name and optional foreground location. The
list returns one doctor card and the map displays every matching published branch
on the current result page. Profile visibility and each branch's publication are
independent, explicit opt-ins. Pending, hidden and inactive doctors are excluded.

Flyway V16 is additive; it leaves prior migrations and clinical records intact.
`discovery` separates controllers, validated contracts, transactional practice commands,
consistent directory reads and batched JDBC persistence. Ownership, revisions,
serialized practice changes and a guarded upsert prevent lost edits or cross-doctor
branch replacement. Public projections exclude credentials/contact email and never
grant clinical access. Legacy `/doctors` routes also enforce visibility, preserve
consented clinician identity reads and limit licence numbers to owner/admin access.
Complete weekday hours, overnight intervals, coordinates, IANA timezones and a
20-branch capacity are validated. Changes are audited.

The mobile shell now lives in `src/application/AppShell.tsx`; `App.tsx` loads fonts
and providers. Consent gating is a separate component. Discovery has its own typed
models, pure validation/branch selection, optional location adapter, sandboxed map
adapters and screens. Leaflet is pinned and bundled locally with its BSD licence;
no CDN scripts run in the map. Messages are restricted to known branch IDs or valid
coordinates, labels are escaped, and the map cannot navigate to arbitrary pages.
OpenStreetMap tiles use an identifiable native User-Agent, HTTP caching and visible
attribution. There is no background location, tile prefetch or offline map package.
Maps are online and best effort; list, address and external directions remain usable
if tiles fail. [OSMF usage policy](https://operations.osmfoundation.org/policies/tiles/)
applies to this public tile service.

Validation so far: **167 backend tests** passed against fresh isolated PostgreSQL 14,
including ownership, stale writes, concurrent branch-ID claims, filtering before
pagination, nearest branch selection, opt-in privacy, suspended/pending doctors,
capacity, professional introduction and hours/coordinate validation. **67 mobile core
tests**, TypeScript and **743 native recurrence assertions** passed. The complete
browser review captured **45 screens** with no runtime exceptions, including existing
clinical journeys and new map/clinic flows, Arabic/English, 320px and doubled text.
The map review checks one list card versus multiple actual map markers and preserves
the tapped branch in public details. Browser data is fictional and does not establish
native permission, phone delivery or physical-device acceptance. A regression test
also covers list cards using the server-ranked nearest branch even when map pin order
differs. Both Android and iOS JavaScript bundles compile; Linux does not validate an
Xcode build or an iPhone.

See [mobile scope, migration and API contracts](../mobile_first_version.md). No production
services, user databases or external cloud resources were changed by this implementation.

### Native artifact — verified 2026-11-21 (Cairo)

The universal local preview is version **0.5.0**, Android version code **5**, package
`dev.smartmedication.localpreview`, **60,360,606 bytes**, ARM64/x86_64. Its SHA-256 is:

```text
714f7e1a48eef2c5110c0c3d439bd1a937719890073ccb0584a80e7c4ee3ab9f
```

The file is `mobile/artifacts/smart-medication-local-preview.apk`; checksum and JSON
metadata sit beside it. The embedded API origin is `http://127.0.0.1:8080`, with
JavaScript bundled for operation without Metro. It retains the earlier local signing
certificate. Permission/transport/backup/debugging policy, packaged fonts, 16 KB ZIP
alignment and **44 native libraries’ ELF LOAD/RELRO alignment** passed. Both mobile
source fingerprints were recomputed after the final commits and match the recorded
build inputs. The APK copied back from the QA emulator has the same SHA-256.

This local preview requires an updated API with V16. It is not a signed store release.
The existing Docker stack was not redeployed; Docker Desktop was unavailable. The
verification server used an isolated native PostgreSQL 14 cluster, its own port and
fictional identities. The existing local PostgreSQL database was not modified.

The final APK ran without Metro on the dedicated **Android API 35 x86_64** QA emulator
(4 KB native pages), against the final JAR and schema **V16** through an ADB reverse.
Actual API-backed journeys passed:

- Patient login, real personal dose, area-filtered doctor search, native WebView map
  with online OpenStreetMap tiles/pins, and the selected branch's hours and contact controls.
  Doctor prescriptions remained reminder opt-in; opening discovery did not grant access.
- Approved doctor login, private preview while hidden, and absence from patient search
  while hidden. A native edit advanced only the intended clinic to revision 2 and
  preserved the other branch exactly. A third branch created in the native editor
  persisted its hours as a private draft; patients continued to see only two branches.
- Consented caregiver login, linked patient overview and the real dose-report response.
  The sparse fictional fixture did not establish adherence-measurement accuracy.
- Native Arabic settings, followed by an Arabic caregiver patient-list smoke check at
  Android system font scale **1.3**. The language/session survived activity recreation.

Private screenshots, seed scope, APK/JAR hashes and assertions are retained in ignored
`.local-build/redesign-device-qa/final-evidence.json` and its neighbouring files. These
are emulator smoke checks, not physical-device, screen-reader, full large-text,
performance, 16 KB-device or iPhone acceptance. No new alarm-delivery, SMTP or cloud
acceptance is inferred from these UI checks.

## Intake confirmation from the Android alarm — 2026-11-20 (Cairo)

The native alarm now offers **I took my medicine** in addition to Stop and Snooze.
A device-unlocked review identifies the medicine, dosage and scheduled time before
explicit confirmation. Simultaneous medicines are selected individually, starting
with none selected. Stop, Snooze, a cancelled unlock and test alarms never confirm
intake. The alarm screen can save a confirmation without opening the React Native
application or connecting to the API.

A separate atomic native outbox retains the original event ID and intake time until
imported into the existing secure per-account queue. Disabling alarms/signing out
preserves unsent dose history for that account. Shared records synchronize on the
next authenticated foreground opening, and periodically while the app is active,
from any screen. This does not provide background network delivery while the app
is closed. A changed schedule, authorization failure or expired offline record
cannot silently become a successful shared record. See the
[reminder behavior and API contract](../medication_reminders.md#confirming-intake-from-the-android-alarm).

The additive API endpoint resolves a schedule/local-date confirmation to the canonical
occurrence, checks the expected instant and uses the existing locked, idempotent dose
confirmation/audit transaction. No database migration or native-stored credentials
are added. The private plan now includes medicine names and dosages; the lock-screen
view remains generic. Both the updated API and a new native APK are needed.

Verification: **158 Java tests** passed against a fresh disposable PostgreSQL 14
cluster, including the new native-alarm API cases; **60 mobile tests**, TypeScript
checks and **743 native recurrence assertions** passed. A dedicated Android 15/API 35
AVD passed **82 native alarm assertions**, including actual alarm-stream playback,
secure lock-screen privacy, the native unlock/intake path without React or a network
sender, an empty selection, selecting one of two medicines, original intake timestamps,
account isolation, outbox retention, Arabic review/cancel/stop and the full two-minute
timeout. The harness compiles the exact Java module sources into a disposable QA APK;
its permissions are pregranted. Early runs were blocked by a System UI ANR in the
emulator and a test unlock shortcut; the successful run uses the actual intake unlock
flow. Evidence: `.local-build/flow-alarm-device/alarm-qa.json`, screenshots and audio
capture. Physical phone/OEM acceptance remains outstanding. iOS still uses the existing
notification path and does not gain this Android intake UI.

The rebuilt universal preview is `mobile/artifacts/smart-medication-local-preview.apk`
(59,647,322 bytes), SHA-256
`fd330bfafb6c41bbdfcbade8388261694f651ed3a736dae9072ec59ce5c941c5`. It retains the existing preview identity and signing
certificate, contains arm64-v8a/x86_64 and targets the local forwarded API
`http://127.0.0.1:8080`. Signature, native transport/permission/backup policy, embedded
JS, architecture and 16 KB ZIP checks passed. All **44 native libraries** passed ELF
LOAD/RELRO alignment checks. The final APK hash and both build-input fingerprints
were checked against the current mobile sources. The dedicated QA AVD was stopped.

This APK was built and verified; it was not installed on a physical phone in this
checkpoint. Rebuild/restart the API as well as installing the APK, then open Dawak
online once to refresh saved medicine details before testing offline intake. The
existing local Docker service was not redeployed during this checkpoint (Docker
Desktop was unavailable); the API was compiled/tested against an isolated local
PostgreSQL cluster. No production database or user records were changed. This is
still a local test build, not a store-signed or publicly deployed release.

## Patient-focused doctor workspace and Android medication alarms — 2026-11-08 (Cairo)

Mobile 0.4.0 removes the doctor's global Prescriptions tab. Prescriptions remain in
an accepted patient's Treatment record and the doctor can prescribe from that fixed
patient context. Patient My medicines / My prescriptions navigation is unchanged.
Treatment cards and full records read `doctorSpecialty` from the prescribing doctor's
current profile; missing specialties are labeled, never inferred from a diagnosis.
This is current profile information, not a reconstructed historical credential.

Doctor patient search uses server-side `q` and `status=accepted` filtering before
limit/offset. Names from pending, rejected, revoked or other doctors' relationships
cannot be discovered through search. Pending requests have an independent page.
The shared patient/doctor/caregiver dose report starts with plain-language totals and
four labeled counts, followed by medicine/course summaries. Recording gaps sort first;
only opening details fetches the day's occurrences. Complete SQL counts, source
prescriptions, original statuses and the partial-detail warning remain intact.

Android medication alarms use the alarm audio stream with looping sound/vibration
for up to two minutes, private lock-screen controls when the OS allows full-screen
intents, Stop, five-minute Snooze and Open Dawak. Stop/snooze never confirm ingestion.
Snoozes are bounded to one hour from the original scheduled instant and do not change
future recurrence. Successful schedule replacement reconciles removed/confirmed rules;
logout/account changes/disable clear playback and snoozes. Exact alarm, notification
and optional full-screen permissions remain user-controlled; alarm volume and Do Not
Disturb are respected. Settings includes a ten-second test. This requires a new native
APK; Expo Go and an older APK do not gain the service from JavaScript changes.

iPhone retains the existing notification scheduler with explicit UI explaining that
it is not a looping alarm. AlarmKit support is not implemented or claimed here.
Physical Android/OEM audio and accessibility checks, iPhone native testing and public
release acceptance remain required. Verification evidence for this increment is in
[doctor workspace and alarm changes](../doctor_workspace_and_alarms.md).

## Patient QR and prescription choices — 2026-11-06 (Cairo)

Mobile 0.3.0 adds patient QR sharing with doctor/caregiver scanning and a manual fallback.
Scanning prepares a request; accepted patient consent remains the access boundary.
Patient medicines and prescriptions have separate labeled views. Each own prescription's
vertical menu selects or stops its reminders, or shares a device-rendered Arabic/English
PDF through the OS chooser. Personal plans remain explicit patient-created reminders;
a doctor's new prescription has no reminders until the patient chooses it.

Flyway V15 persists that choice and its start instant. Planner, recurring device plans,
lifecycle alerts and push eligibility enforce it, including later caregiver alerts.
Completed clinical/dose history is retained, selection is idempotent, and enabling a
course never backfills historical misses. See [rollout, privacy and API details](../patient_sharing_and_prescriptions.md).

Verification so far: **152 Java tests** passed against fresh disposable PostgreSQL 14,
**52 mobile tests**, TypeScript checks and **743 native recurrence assertions** passed.
The actual mobile HTTP verification/review/consent/prescription/offline-confirmation
journey passed against a separate disposable Docker database, now explicitly checking
that doctor prescriptions start without reminders. Thirty React Native browser snapshots
passed without runtime exceptions or page-width overflow. An independent decoder read
the rendered patient QR; a fictional Arabic prescription PDF was rendered and visually
reviewed. The iOS JS export and runtime dependency reachability check passed. This is
not an iOS native/device verification or permission/delivery claim.

The rebuilt local Docker app is healthy on port 8080 with migration V15. A private
pre-migration backup was retained; user, prescription, medication and dose-record counts
were preserved. Existing doctor courses need the patient's explicit choice, and old
device snapshots must refresh online. Final APK/device evidence follows below; earlier preview evidence in this file
describes previous versions.

### Android 0.3.0 artifact

The final universal local APK is `mobile/artifacts/smart-medication-local-preview.apk`
(59,618,234 bytes), SHA-256
`19d757f224b1ce9cbf1ebcf06fafce318a95f89dd49f3dcc9b4582e7c08f4d4f`.
It retains `dev.smartmedication.localpreview`, both arm64-v8a/x86_64, and the previous
preview signing certificate, so installation can replace the earlier app. Signature,
manifest/native policy and ZIP checks passed; all **44 packaged native libraries**
passed 16 KB ELF LOAD/RELRO checks bound to this APK's hash. Its actual Android source
map passed the **1,109-source** dependency reachability check; the final iOS export
passed the corresponding **1,100-source** check.

Native Android QA used a separate AVD, API and PostgreSQL database with fictional
accounts. Patient QR rendering decoded correctly; camera preview opened; the manual
request fallback created one pending relation and access remained denied before
acceptance. Prescription selection and opt-out persisted on the API and updated the
recurrence snapshot without removing the prescription. A local test receiving app
read the actual shared PDF; no document was uploaded to an outside account. The first
native PDF review caught tight bilingual metadata spacing, which was corrected along
with explicit record status before the final build. The final APK was then installed
as an update on that AVD; its 53,525-byte shared PDF opened successfully in the local
receiver, passed PDF text/status checks and was visually reviewed. Notification/exact-alarm/camera
permissions were pregranted for this controlled QA, so it does not verify OS permission
consent on a real phone. Optical camera scanning still needs a physical-device check:
the emulator's new 3D scene did not show its custom QR poster. iOS native installation,
printing/sharing and actual phone delivery remain release-validation work.

## Owner administration dashboard — 2026-11-05 (Cairo)

The Java application serves an Arabic RTL owner dashboard at `/admin/`, using the
Dawak artwork and locally bundled fonts. It includes overview counts and seven-day
registrations, searched/paginated doctor applications and decisions, account
suspension/reactivation/session revocation, hardware inventory and one-time device
credentials, audit history and operating queue indicators. It uses actual existing
Java/PostgreSQL services; no mock data or independent administrative data store ships
in the dashboard. See [administrator setup and deployment](../administration_dashboard.md).

The new administrator login rejects ordinary roles without retaining a new session.
Every data endpoint enforces the live administrator role. Account actions require
reasons and a matching security version, invalidate sessions and append audit events.
Administrator accounts cannot be suspended through these endpoints. Existing doctor
review revisions, patient consent and hardware credential policies remain enforced.
Browser tokens are held only in page memory, with cookies omitted, single-flight
refresh and guards against stale responses; reload requires sign-in. CSP and no-store
headers protect the shell/data. The supplied public Caddy proxy blocks dashboard,
admin-login and administration routes; production access uses a private connection.

Verification: **148 Java tests** passed against a fresh disposable PostgreSQL 14
cluster, including **8 new administration integration tests**. All **182 Java source
files** matched the tested copy. **6 browser-session unit tests** passed, including
native browser transport invocation, concurrent rotation and responses after logout.
An isolated real API/browser run passed **15 checks with 9 screenshots**: approval,
rejection, stale-review conflict, server pagination, escaping untrusted account text,
session revocation, suspension/reactivation, device provision/rotation/revocation,
audit reasons, operating indicators, 390px layout, logout cleanup and reload login.
There were no browser runtime errors or CSP violations. Fictional accounts/devices
were confined to the disposable browser-test database.

The Docker image was built and deployed locally. Live checks verified owner login,
all six administration data endpoints, anonymous denial and exact deployed JS/CSS,
HTML/artwork bytes. The existing database volume, clinical record counts and Flyway
version were preserved; one local owner account was created with a random password
stored only in an ignored private file. The verification session was logged out.
No mobile APK rebuild was needed. Public deployment, public administrative access,
MFA, external provider probing and owner analytics beyond these operating counts
are not claimed by this checkpoint.

## Dawak identity — 0.2.3, 2026-11-05 (Cairo)

The public name is **دواك — Dawak**. The generated capsule/check artwork is bundled
as the launcher icon and mobile header/loading image. Arabic and English mobile
copy, future reminder/push messages, account email subjects, account web pages and
the design reference use the new name. See [brand assets and generation prompt](../dawak_brand.md).
Package identifiers, secure-storage keys, deep links and database names remain stable.

Validation: TypeScript, **49 mobile tests**, **25 browser snapshots**, Android/iOS
Hermes exports and **36 related Java tests** passed. All 204 API source/build files
matched the isolated Java test copy. Native export maps contain 1,765 combined
entries; the APK map contains 902. They exclude browser review adapters and the
documented advisory build-tool packages. The local API was rebuilt without resetting
the database; readiness and all four account pages passed live HTTP checks.

The universal ARM64/x86_64 local APK is **59,020,970 bytes**, SHA-256
`189d177fbfba5d6982f9d65ff6a83b700e8e343289377cc111fab42f0f4747f3`.
Its current source fingerprints, preserved signing certificate, native policy,
embedded artwork pixels and launcher label **دواك · Local** were verified.
All **44 native libraries** passed static 16 KB LOAD/RELRO checks.
The APK was installed in place on the existing Android API 37 emulator, retaining
the package UID. The first launch during the resource-heavy cold boot showed a
responsiveness dialog; after boot completed, relaunch succeeded and the actual
native app hierarchy displayed **دواك** without that dialog. This is branding and
startup verification, not a new full clinical journey or performance acceptance run.
Native iPhone and physical-phone checks remain separate; this APK is a local preview,
not a store release.

## AM/PM dose-time editor — 0.2.2, 2026-11-05 (Cairo)

The shared medicine editor uses a 12-hour clock with AM/PM. Arabic labels explicitly
show صباحًا/مساءً in the editor, prescription review, medicine list and details.
API schedules and reminders retain their existing 24-hour values and patient timezone.
The browser editor accepts Arabic/Persian digits and rejects incomplete or invalid times.

Validation: TypeScript and **49 mobile tests** passed, including every minute's
12/24-hour round trip, midnight/noon boundaries and distinct morning/evening API
schedule values. The **25 browser snapshots** passed with an evening medicine retained
through review and fictional saving. On the existing Android API 37 emulator, both
AM/PM controls appeared with the system clock explicitly set to 24 hours. Selecting
PM displayed `9:00 مساءً`; cancelling a subsequent AM edit preserved that value.
The original clock preference was restored and the unsaved draft discarded. The
existing signed-in account was retained; no medicine record was submitted. Native
iOS and physical-phone acceptance remain separate checks.

The universal ARM64/x86_64 APK was installed in place as **0.2.2**. It is
**58,117,466 bytes**, SHA-256
`54426f1090f0c9c52c82a0397dfce469dac308d8f09056b2d9a9ac777094f002`.
The preview certificate, native policy, embedded bundle and current source fingerprints
were verified; all **44 native libraries** passed static 16 KB LOAD/RELRO checks.
The local API, database and mail service are healthy. Build snapshots now exclude
generated local-module Gradle/CMake caches so their changes do not invalidate resume;
actual reminder sources and build configuration remain included and regression tested.

## Direct doctor onboarding — 0.2.1, 2026-11-04 (Cairo)

Registration offers Patient / Doctor / Caregiver. A public doctor selection creates
only `doctor_pending`, with no patient or doctor profile and no clinical privileges.
The mobile app opens Doctor account directly: email verification, professional
credentials, then review status. Missing applications show the form; rejection shows
the reason and a correction path. Pending credential submissions keep their session;
converting another dedicated role and administrative approval/revocation still revoke
sessions. Doctor approval and patient consent remain mandatory. No schema migration
or administrative mobile bypass was added.

Validation: **140 Java tests** passed against a fresh disposable PostgreSQL 14 cluster,
with all 204 API source/build files matching the tested copy. TypeScript and all
**45 mobile tests** passed. Browser checks passed **25 snapshots**, including a full
doctor registration → email verification → credential submission → pending status
journey, with no patient navigation and no logout after pending submission. These
fictional browser adapters do not replace native-device or real-provider checks.

The universal ARM64/x86_64 **0.2.1** APK was built and installed in place on the
existing emulator. It is **58,115,918 bytes**, SHA-256
`10648a5231bb4e06ac1a0be3ce53d80a4ce7f388b8e429743d9552280a4e87dc`.
The previous preview certificate is preserved and mobile inputs match the workspace.
All 44 native libraries passed static 16 KB LOAD/RELRO checks. Four UI fonts, native
reminder receiver/backport, permission/transport policy, ZIP alignment and the embedded
JavaScript were verified. The APK source map has 885 entries; the Android/iOS exports
have 1,761 combined entries. Both exclude browser fixtures and advisory build-tool packages.

The local Compose backend was rebuilt without resetting its database volume. The
real-client smoke check in `ops/smoke_doctor_onboarding.mjs` passed direct pending
registration, local Mailpit email proof, professional submission without logout,
self-approval denial and clinical-access denial. It erased only its synthetic account
through mailbox proof. This is real local HTTP/API coverage; full authenticated
native UI journeys, physical notification delivery and native iPhone QA remain separate.

## First redesigned mobile version — 2026-11-04 (Cairo)

The React Native application now implements the independent `product-design/`
visual direction. The previous `design/` export has been removed. The current scope,
API additions and installation steps are in [mobile_first_version.md](../mobile_first_version.md).
Earlier dated increments below are historical and do not describe the current navigation.

- Three role destinations, Arabic/English fonts and controls, a fixed patient context,
  current medicines first, and a persistent prescribing action in the doctor's workspace.
- Three-step prescribing with dose patterns/times inside each medicine's editor.
- Patient-owned medicines, source labels, edit/archive, linked prior plans and finite-end preservation.
- Patient-reported visits, preserved treatment snapshots and readable doctor/caregiver dose reports.
- SecureStore-backed pending commands retain event identity and patient context across
  restarts; durable resolution makes post-commit cleanup failures safe.
- V12/V13 add provenance, visits and committed snapshots without editing the original
  schema baseline. Legacy clinical deletes now cancel/deactivate; privacy erasure remains separate.
- V14 aligns caregiver relationship choices with the mobile form and preserves legacy
  values. API responses hide the patient name before acceptance and after revocation.
- Test data and web review adapters are excluded from both native JavaScript bundles.

Final automated checks on this checkpoint passed TypeScript, **45 mobile tests**,
**743 native recurrence assertions**, **137 Java integration/unit tests** against a
new isolated native PostgreSQL 14 cluster, and Android/iOS Hermes exports. The Java
suite included migration, privilege and backup/restore checks; all 204 source/build
files matched the isolated copy tested. No application database was used. Browser
journey checks passed with **20 snapshots**, including full saves, caregiver requests,
visits, consent loss, 320px layouts and doubled browser text. This uses fictional API
and storage fixtures and is not evidence of native device behavior or a real-server
mobile end-to-end run. Both native source maps were checked: 1,759 entries contained
no browser fixture adapters, `react-native-web`, `react-dom`, `node-forge` or `braces`.
Documented build-tool dependency findings remain open.

The signed local ARM64 APK **0.2.0** was built and verified on this checkpoint:
33,153,507 bytes, SHA-256
`99c7b99b8ef6d42634f1544fa447bd134630243dbc7cecf27a156ad4bf875878`.
The existing preview certificate was preserved. APK inputs match the workspace;
embedded JavaScript matches the checked release bundle. All four UI fonts are
included. Native checks passed for permissions/transport, disabled backup/debugging,
16 KB ZIP alignment, all 22 native libraries' ELF LOAD alignment, Android 7 Java-time
backport and the private reminder receiver/restoration actions. The actual APK source
map's 884 entries also exclude review/browser adapters and the advisory packages.
The JavaScript maps and R8 mapping are retained privately. No Android device was
connected at the final check; no physical installation or notification delivery is claimed.

Physical Android/iOS, TalkBack/VoiceOver, native OS font scaling, actual notification
and firmware delivery, staging providers/operations and representative usability
sessions remain acceptance gates. The first UI version does not provide doctor
aggregate editing with optimistic revisions or automatic historical dose-to-version
binding. Do not interpret the version browser as reconstruction of pre-migration changes.

## Implemented and verified

- Ownership checks for accounts and all medical resources, with database-scoped lists.
- Patient-approved caregiver sharing; immutable resource ownership; protected profile/password DTOs.
- Sanitized API errors, fixed timestamp creation, explicit dose statuses and coherent dose references.
- Isolated PostgreSQL tests, HTTP authorization regression coverage and a GitHub Actions workflow.
- Flyway baseline and incremental migrations, including persistent authentication sessions.
- Fifteen-minute access tokens, hashed rotating refresh tokens, replay detection and database-backed revocation.
- Logout, logout-all, session listing/revocation and immediate credential-change revocation.
- Fresh database initialization, explicit legacy adoption, checksum validation and transactional migration rollback tests.

- Optional administrator bootstrap from server-side environment configuration; no default administrator credentials.
- Doctor applications, revision-checked administrative review, approval/rejection and revocation with audit events.
- Dedicated professional accounts; approval provisions professional profiles and invalidates old sessions.
- Doctor/patient requests requiring the patient's acceptance before clinical access or prescribing.
- Patient revocation removes doctor access; existing prescriptions remain available to the patient.
- Legacy doctor roles and uncontrolled accepted caregiver links are retained but require re-verification in V3.

## Account recovery and delivery

Registration returns `emailVerified: false` and queues an email. Patients can read their
own account while verifying; treatment writes, clinical applications and granting
sharing consent require a verified email. Verification is checked from the live user
record on each authenticated request.

- `POST /auth/request-verification` and `/auth/forgot-password`: `{ "email": "..." }`;
  always return the same generic 202 response for a valid request.
- `POST /auth/verify-email`: `{ "token": "..." }`; consumes a one-use 24-hour token.
- `POST /auth/reset-password`: `{ "token": "...", "newPassword": "..." }`;
  consumes a one-use 20-minute token and revokes all sessions.
- `POST /auth/change-email`: authenticated, `{ "newEmail": "...", "currentPassword": "..." }`;
  sends a confirmation to the new address without changing the current address.
- `POST /auth/confirm-email-change`: `{ "token": "..." }`; confirms the new address
  and revokes all sessions. Direct profile email changes return 409.

Action tokens are hashed in the database. Email bodies are encrypted with AES-GCM
until sent, then cleared. The durable outbox uses leases, bounded retries and safe
error codes. An SMTP provider can occasionally deliver twice after an ambiguous
connection failure; links remain single-use. Credentials and one-time links must
never appear in logs. Configure a dedicated random `DATA_ENCRYPTION_KEY` and retain
it securely across restarts and restore drills; pending messages depend on that key.

Compose includes Mailpit at `http://localhost:8025`; all development emails are
captured there. `PUBLIC_APP_URL` must point to the externally reachable HTTPS origin
in deployment. Links carry tokens in URL fragments and use local English/Arabic
pages with a restrictive CSP, no referrers and deliberate confirmation.

Authentication requests have a shared database-backed IP budget of 250 per five
minutes. Logins also have a ten-attempt email budget per fifteen minutes, cleared on
successful login. Exceeding a budget returns 429 and Retry-After. Client forwarding
headers are not trusted by default. Rate-limit keys are HMACs, not raw IPs/emails.

## Patient experience increment — 2026-10-19 (Cairo)

The mobile source now includes a patient setup checklist linked to account verification,
timezone/profile setup and clinician consent, with useful explanations for empty dose
and treatment lists. Patients can edit optional demographic, medical-history and emergency
contact details; timezone edits preserve the existing profile, and blank optional values
clear explicitly. Unverified accounts are prompted to verify before saving.

Patient dose history provides four seven-day pages, daily status filters and canonical
weekly summaries. Both Today and History materialize the complete summary interval before
reading server counts, instead of calculating percentages from the capped occurrence list.
Queued confirmations remain distinct from synchronized history. The Android Back button
returns from History to Today. Treatment cards filter by course status and expand to
complete instructions, weekdays, as-needed guidance and notes. Pagination resets when
filters change, and screen state remounts when the signed-in account or role changes.

Care team offers a native share sheet for the patient's own ID and consent instructions.
Sharing grants no access; clinician approval and patient acceptance still apply.

Verification: TypeScript and all 21 mobile tests passed. The final Android Hermes export
bundled 730 modules, and its runtime dependency check inspected 723 source entries. The
repeatable `mobile/integration/patient-profile-flow.mjs` also passed against the separate
local test API and Mailpit: verified registration, complete profile round trip, preserving
fields on timezone edits, clearing optional fields, empty-history semantics and mailbox-
confirmed erasure of its synthetic account. No production email provider was used.

The updated universal APK built successfully in 29 minutes 19 seconds. It contains
ARM64 and x86_64 targets, is 53,450,529 bytes, and retains the previous preview signing
certificate. The build verified package identity, permissions, backup/debugging policy,
transport, embedded JavaScript, both ABIs and 16 KB ZIP alignment. All 42 packaged native
libraries passed 16 KB ELF LOAD/RELRO checks. Its source snapshot matches the current
mobile inputs and includes the new patient UI modules.

Current artifact SHA-256:
`3a957204ca847ba07c478e6131fff2952c63472c4a47a04fc40d81ef8a7c1437`.
The APK/checksum/metadata/alignment reports are in `mobile/artifacts/` (ignored by Git).

The APK was installed over the previous test app on an RMX1971 running Android 11,
preserving sign-in. The setup checklist and History entry rendered, History opened and
loaded its weekly summary, and Arabic patient-profile labels rendered. The updated app
process remained alive with no fatal errors observed. USB descriptor errors (-71) were
resolved by changing ports during testing; further automated gestures were blocked by
the phone's shell INJECT_EVENTS restriction. Remaining gestures, profile saves through
the UI, treatment/care-team controls, accessibility, permissions and notification behavior
still require manual device acceptance. No emulator runtime or 16 KB device was tested.

Debug mappings, source maps, symbols and hash-bound evidence were retained privately;
the completed generated native workspace was removed to recover disk space. The manual
Android preview workflow now offers ARM64, x86_64 or both CPU targets. It has not been
triggered by this local work. The checklist cases are in `release_validation.md`.
Invitation links/QR codes, fuller caregiver/clinician interfaces, real provider
configuration and the remaining release gates are still open.

## Continuing reminders increment — 2026-10-20 (Cairo)

The 24-hour local notification horizon has been replaced in source. A verified,
patient-owned `/api/reminder-plan` returns complete timed recurrence rules with
patient timezone, treatment dates, the earlier medication-duration end, adoption/
timezone cutovers and accepted date dismissals. It does not use the capped occurrence
browser or materialize historical doses. No database migration is required.

A local Android Expo module persists a minimal non-backed-up plan, arms one next
exact alarm and re-arms natively when it fires. Boot/update/clock/permission broadcasts
restore it. It does not need daily JavaScript execution or network access for the saved
schedule. Explicit notification/exact-alarm access is required. New native builds are
required; the prior APK does not gain the module through a JavaScript refresh.

The iOS path uses calendar repeats for started open-ended schedules and a complete
set of dated requests for finite courses within a conservative 60-request budget.
Larger/future-start indefinite plans require configured remote push, with explicit
failure if unavailable. Remote session expiry/provider/connectivity rules still apply.
This is not an assertion that all courses can run indefinitely offline on iOS.

Account supports enabling, status/error explanations and disabling; local disabling
works offline. Refresh/profile saves reconcile changed plans. A completed date does
not cancel future repeats. Logout and account rebinding clear local work; generation
checks and serialized operations prevent stale activation. New remote prescription
changes require opening online; the last saved schedule cannot discover remote edits.

Verification: 34 mobile tests and TypeScript checks passed, 743 native recurrence
assertions passed, and all 18 PostgreSQL dose/reminder integration tests passed,
including five new reminder-plan scenarios. The final API pass used an isolated source
copy to avoid interference from the IDE's generated class/resource output.

The Android ARM64 preview built successfully in 12 minutes 34 seconds. Its SHA-256 is
`801a422f0de3e733a637925addee360fa132f45181f65e1e88c77882f961cb7a` (30,374,022 bytes).
Its mobile-source fingerprints match the current source and its signing certificate
matches the previous preview, allowing an update without uninstalling. Binary checks
confirmed Android 7 minimum/API desugaring, notification/exact-alarm/boot permissions,
the private reminder receiver and restore actions, packaged JavaScript, native transport/
backup/debugging policy, 16 KB ZIP alignment and all 21 ELF libraries' LOAD alignment.
R8 mappings and JavaScript source maps were retained privately with the APK hash under
ignored `.local-build/reminder-debug/`. The APK/checksum/metadata are in `mobile/artifacts/`.

No physical device was connected; actual delivery, reboot/update restoration,
permissions, OEM behavior and iOS native behavior still require device acceptance. See
[medication_reminders.md](../medication_reminders.md) for behavior, platform constraints
and the required device acceptance cases. This does not close the remaining release gates.

## Remaining release gates

The backend and mobile implementation below exists locally and is covered by automated
checks. Public release still requires actual staging deployment, provider configuration,
load/recovery validation on the target infrastructure, physical Android/iOS and firmware
QA, final artwork/privacy/operator information, signed builds and publisher accounts.
No service has been deployed and no app has been submitted to a store by this work.

Use [deployment.md](../deployment.md) for configuration, recovery, key rotation and the
release sequence. CI checks source and packaging; it does not publish anything.

## Migration model

The original `src/main/resources/db/smart_medication_schema.sql` is an immutable,
checksummed baseline. Do not refresh it with a new dump after deployment. V1 reads
that single snapshot through a JDBC adapter, excluding psql/session-only directives.
Later changes belong in new files under `src/main/resources/db/migration`.

A new Compose database starts empty. The app runs Flyway before Hibernate validation;
the database container no longer imports a separate initialization SQL script. The
test environment uses the same migration path.

An existing database without Flyway history is rejected by default. Before adopting
one, back it up, compare it to the original baseline and verify the upgrade against a
restored copy. Then run the app once with these explicit arguments:

```bash
./mvnw spring-boot:run -Dspring-boot.run.arguments="--spring.flyway.baseline-on-migrate=true --spring.flyway.baseline-version=1"
```

Configure the intended database credentials first. The arguments mark the verified
existing schema as V1 and apply V2 onward. Remove the arguments afterward. Do not
leave baseline-on-migrate enabled for normal operation, and do not use it to conceal
a schema mismatch. Flyway clean is disabled. Never edit an applied migration.

V3 deliberately requires renewed verification of legacy doctor accounts and
previously accepted caregiver links, because old versions allowed unapproved grants.
It preserves user and prescription records and creates pending relationship requests.

## Session contract

Register/login/refresh return accessToken, tokenType, expiresIn, userId, role,
refreshToken, refreshExpiresIn and emailVerified. The refresh lifetime is bounded at 30 days from
login; rotation does not extend that absolute deadline. Responses are not cacheable.

- `POST /auth/refresh`: `{"refreshToken":"..."}`; returns a new access and refresh pair.
- `POST /auth/logout`: authenticated; revokes the current session.
- `POST /auth/logout-all`: authenticated; revokes all sessions.
- `GET /auth/sessions`: authenticated; lists only the user's active sessions, never token hashes.
- `DELETE /auth/sessions/{id}`: authenticated; revokes only a session owned by the caller.

Clients must serialize refresh requests. Reusing an already consumed refresh token
revokes its session, including access tokens issued by a successful earlier refresh.
Password/email changes, role changes and logout-all require logging in again.
Access tokens issued by versions without persisted sessions are no longer accepted.

## Administrator and professional onboarding

Set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD on the server to provision the
first administrator. The password must contain at least 16 characters and fit within
72 UTF-8 bytes. Existing credentials are never reset; an email already assigned to a
non-administrator causes startup to fail. Remove bootstrap credentials after setup.
Never include them in mobile builds, source control, screenshots or logs.

Public registration now also accepts doctor intent as a restricted `doctor_pending`
account (see the 0.2.1 increment). A dedicated verified account submits
`POST /api/doctor-applications` with licenseNumber, specialty and optional hospitalName/bio.
Its role changes to doctor_pending and its old sessions are revoked. Pending applicants
can correct and resubmit credentials, but cannot read medical records or prescribe.

An administrator reads `GET /api/admin/doctor-applications` and reviews an application:

```http
POST /api/admin/doctor-applications/{id}/review
```

```json
{
  "decision": "approved",
  "reason": "Credentials independently verified",
  "revision": 0
}
```

The revision must match the latest application. Rejection uses decision=rejected.
Approval records the reviewer/reason and creates the professional profile. The doctor
logs in again. Professional credentials cannot be changed through the profile endpoint.
`POST /api/admin/doctors/{userId}/revoke` with a reason revokes approval and sessions.
`GET /api/admin/audit-events` is administrator-only and supports limit/offset.

A doctor requests clinical access with `POST /api/doctor-patient-relations` and patientId.
The patient sees the request in `GET /api/doctor-patient-relations` and responds with
`PUT /api/doctor-patient-relations/{id}` and status=accepted/rejected. Accepted access
can later be revoked. Only the patient can grant consent; knowing a patient UUID does
not grant access. Administrators do not receive general access to medical records.

## Scheduled doses (verified)

`GET /api/dose-occurrences?patientId=...&from=YYYY-MM-DD&to=YYYY-MM-DD` materializes
up to eight dates, within the previous month and next week, and returns at most 500
occurrences. Access follows patient ownership or accepted sharing consent. Daily and
specific-day schedules use the patient's IANA timezone; weekdays are ISO Monday=1
through Sunday=7. As-needed medications do not generate automatic expected doses.

DST gaps shift forward by the gap; overlaps use the earlier offset and generate one
occurrence. Future unconfirmed occurrences follow schedule/timezone changes; completed
and elapsed history stays fixed. Discontinued treatments cancel future occurrences.
V5 starts planning at adoption, preserving legacy self-reported history separately.

`POST /api/dose-occurrences/{id}/confirm` accepts eventId (UUID), status=taken/skipped,
optional takenAt, and notes. Persist the event ID and exact payload for offline retries.
A repeated identical event returns its original result; changed content or a second
completion returns 409. Synchronize within seven days. Only the patient can confirm.
The server derives late status after the configured `app.doses.late-after` period
(default 60 minutes); this is a reporting threshold, not medication-taking advice.

A worker generates in-app reminders and missed-dose records/alerts once per event.
Caregiver alerts require a currently accepted relationship, alert opt-in, an active
account and verified email. A later confirmation updates the same missed-dose record.
Scheduled records cannot be edited/deleted through the legacy manual record endpoint.

`GET /api/adherence-summary?patientId=...&from=...&to=...` calculates counts from
canonical occurrences, with a maximum 91-date period. Evaluated doses are taken,
late, missed and skipped; pending/future and cancelled occurrences do not contribute
to the percentage denominator. Empty denominators return null percentages. Legacy
manually entered reports remain separate and must not be presented as calculated data.

## Account lifecycle and production operation (verified)

Backend verification now includes real PostgreSQL 14/18 migration and restore drills,
concurrent login/confirmation races, provider fakes, trusted-proxy checks and hardware
authentication/ownership. Final verification passed all 123 tests on both PostgreSQL 14 and 18.
The final source results and runtime checks are recorded below.

The public `/account/delete-account.html` page works without the mobile app.
`POST /auth/request-account-deletion` accepts email and returns a generic 202;
`POST /auth/confirm-account-deletion` consumes a 20-minute mailbox-proof token.
It deletes patient medical records, links, sessions, device registrations and the
three unmapped legacy tables in FK order. A clinician's prescriptions for other
patients remain; the author account becomes inactive and loses identifying profile,
contact and sign-in data. The last administrator cannot delete the only operator.
Audit references remain pseudonymous; existing backups follow the operator's separate
retention policy. Publish the final operator identity, contact and retention terms
before launch. The old direct DELETE /users endpoint redirects callers to this flow.

Operational housekeeping removes expired action tokens after one day, expired
sessions after seven days, rate counters after two days and terminal email metadata
after 30 days. Unsent emails older than two days are cancelled and cleared. No medical
records are automatically removed by this housekeeping job.

The production profile fails closed on development signing/encryption keys, missing
migration credentials, a schema-writing runtime user, unencrypted SMTP, public API
documentation and disabled workers/throttling. The tested fixed-role bootstrap lives
in `ops/bootstrap_database.sql`. Flyway grants runtime DML after migration while
withholding schema creation, migration-history access and audit rewrites.

Docker images default to the production profile and a non-root user. Development
Compose explicitly selects local configuration. `compose.production.yaml` binds the
app to loopback for an external HTTPS reverse proxy, mounts a private env file,
limits memory, drops capabilities and uses a read-only filesystem. Configure actual
secrets with `ops/production.env.example`; no real deployment was performed.

`/readyz` includes database readiness; `/livez` checks process availability. Public
health omits details. Metrics require an administrator. JSON bodies are capped at
256 KiB for both declared-length and chunked requests. Existing collection arrays
accept limit=1..100 and offset=0..10000, defaulting to 50, sorted by resource ID.
Patient filters are applied before pagination.

[PostgreSQL's support policy](https://www.postgresql.org/support/versioning/) lists
14.24 as supported only until 2026-11-12. CI now also targets 18.6, supported through 2030. Fresh test clusters use tmpfs for both versions. Existing databases must be
backed up and upgraded explicitly; no local database was upgraded by this work.

## Remote push and authenticated hardware

V8 adds encrypted, session-bound Expo registrations and a durable delivery outbox.
Workers recheck account/session validity, recipient ownership, current consent/alert
opt-in, read state and dose state before sending. They use bounded leases/retries and
check provider receipts; acceptance does not prove phone display. Invalid tokens are
disabled. Generic English/Arabic notification bodies contain no treatment details.
Remote push defaults off and requires provider/build configuration and real device QA.

V9 prevents a timezone change from inventing missed history. User/prescription creation
timestamps use real UTC instants. V10 adds separate hashed hardware credentials,
single-use physical pairing, owner-safe unpairing, revision-bound offline events and
explicit device dose confirmations. V11 adds a provisioned 1..64-slot physical manifest
and unique compartment positions. Legacy hardware needs an operator-set slot count;
no assumed hardware layout is silently applied. User JWTs cannot impersonate devices.
Hardware lid events never imply ingestion. See [hardware_protocol.md](../hardware_protocol.md).

Delivery secrets use tagged AES-GCM envelopes, retained previous keys and an explicitly
enabled bounded rewrapping worker. Legacy untagged envelopes remain readable. The
rotation/recovery procedure is in [deployment.md](../deployment.md); retain keys needed by
backups even after live rewrapping. Rate-limit HMAC buckets reset once on a key change.

## Mobile implementation

`mobile/` contains the Expo/React Native TypeScript app with native secure storage,
single-flight session refresh, a user-scoped offline dose queue, English/Arabic UI,
patient daily doses, complete paginated treatments, caregiver/doctor consent, inbox,
QR/manual smart-box setup, professional review feedback and account/session security. Clinicians create multi-drug,
multi-time and selected-weekday/as-needed treatments through the atomic idempotent
endpoint. Patients assign only eligible medications within provisioned physical slots.
Timezone reads use the patient's direct scoped profile endpoint.

The continuing-reminders increment above supersedes the former foreground-only
24-hour local scheduler. Remote Expo push still requires configured build/server
credentials. The app cancels reminders at sign-out and keeps queued clinical
confirmations scoped to their originating account. Native permission
requests are explicit, camera scans store no photos, and microphone access is disabled.

Type checking, fourteen client/configuration tests, an Android Hermes export and a signed
Android preview build passed with the QR module.
The client tests cover refresh/logout races, offline retry outcomes and complete treatment
payloads/validation. CI now repeats mobile type/tests/export checks alongside the Java 21
PostgreSQL matrix. These checks do not replace signed builds, physical accessibility/
Arabic layout tests, push background testing or firmware QA. See [mobile README](../../mobile/README.md)
and the documented upstream build-tool advisories in [dependency review](../mobile_dependency_review.md).

## Operational script verification

The repository's actual age-encrypted backup/restore scripts were exercised with
throwaway keys and two new PostgreSQL databases copied from the migrated test schema.
The drill recovered Flyway V11 and a sentinel record, verified private backup file
permissions and confirmed that a second restore refuses a nonempty target. It exposed
and corrected the missing explicit pg_restore database argument. The test databases
and keys were removed afterward; no development/production records were accessed.

The complete Docker image built successfully using Java 21 and the non-root medication
user. An isolated production-profile container started with separate migration/runtime
roles, a read-only filesystem, dropped capabilities and private generated test secrets.
Readiness returned UP, unauthenticated metrics returned 401 and disabled OpenAPI returned 404. No real external delivery provider or public deployment was used.

## Final source verification — 2026-10-18

- PostgreSQL 14: all 123 backend tests passed, with zero failures/errors/skips, including
  final physical-slot/assignment checks and encryption-key rotation.
- Mobile: TypeScript passed, eleven tests passed, and the final Android Hermes export
  bundled 723 modules successfully.
- Real HTTP mobile integration: the actual ApiClient/OfflineQueue completed email
  verification, operator clinician review, patient consent, atomic treatment/replay,
  queued dose confirmation/replay and email-confirmed patient/clinician deletion.
  All users were disposable fixtures; no real email/push provider was contacted.
- Actual encrypted backup/restore pipeline passed as described above.
- PostgreSQL 18: all 123 final backend tests passed, with zero failures/errors/skips,
  including real migration, privilege and pg_dump/pg_restore checks.

The real HTTP mobile journey was repeated successfully against the Java 21 production
container and least-privilege runtime database role, with durable workers enabled,
SMTP confined to an unavailable loopback test endpoint and push disabled. Verification,
professional approval/consent, atomic treatment retries, offline confirmation/replay and
email-confirmed erasure all passed. The disposable smoke environment was then removed.

## Preview and staging work — 2026-10-18

The original caches and mobile dependencies were restored to persistent disk after
space became available. Local, staging-preview and production mobile variants now
validate complete origins and isolate their application identities. Only explicit
local/development builds permit private-address HTTP; staging/production native
configurations disable cleartext traffic. Fourteen mobile tests pass, including
production/preview configuration boundary checks.

`ops/smoke_mobile_api.sh` now preserves the actual client clinical journey as a
repeatable repository-owned check. It creates a dedicated disposable database/API,
forces datasource and Flyway URLs to that database, disables external delivery, runs
verification/approval/consent/treatment and confirmation replay/deletion, and cleans
up its environment. The script passed locally and is included in backend CI.
It now refuses occupied or colliding ports before starting services, with bounded
readiness requests. Both refusal checks and the complete HTTP journey passed again.

Production SMTP now requires certificate hostname verification in addition to TLS.
The affected production-configuration tests passed under Java 21. Test configuration
also pins Flyway to the isolated datasource, with a regression check against unrelated
migration credentials/URLs. The complete backend suite was then repeated successfully:
123 tests, zero failures/errors/skips. Final mobile type checking, all fourteen tests,
Hermes export and the 716-source runtime dependency check passed.

Disposable native project generation also passed for HTTPS preview and production
variants using synthetic settings: both generated manifests disable cleartext traffic
and application backup and remove microphone/storage/overlay permissions. This is
configuration evidence; no production package was signed or published.

An isolated native Android preview builder and manual CI workflow are prepared. The
builder uses a separate preview signing key, verifies package/signature/permissions,
and writes artifact checksums and source-snapshot metadata. Native APK results are
recorded after compilation completes. See [mobile previews](../mobile_preview.md) and
the [device acceptance checklist](../release_validation.md).

## Backend dependency patches — 2026-10-18

Spring Boot is now 4.1.1, with Jackson 3.1.8 / 2.21.8 BOMs and Tomcat 11.0.27 patch
overrides for advisories published after the Boot dependency baseline. The complete
Java 21 suite passed against an isolated native PostgreSQL 14.24 cluster: 123 tests,
zero failures/errors/skips. The actual mobile HTTP clinical journey then passed again
against the rebuilt JAR and a separate disposable Docker database.

The packaged-runtime audit identified five affected libraries in the old JAR and
no matching advisories among all 109 libraries in the rebuilt JAR. It verifies artifact
bytes and refuses unidentified libraries or incomplete API results. Six audit-control
tests passed. Backend CI now runs the audit and retains its timestamped/hash-bound
report. This is runtime Maven dependency evidence, not a container/JDK/mobile tooling
security assessment. See [backend dependency review](../backend_dependency_review.md).

The previous PostgreSQL 18 and production Docker-image results above predate these
dependency patches. CI is configured to repeat the database matrix and image build;
neither was repeated locally for this patch set. Rebuild and verify the production
image before deployment.

## Earlier ARM64 preview — 2026-10-19 (Cairo)

This records the first preview, superseded by the universal patient-experience build
described above. At that time the native release build and verifier passed against the
actual APK. The earlier local test artifact was `mobile/artifacts/smart-medication-local-preview.apk`
(30,255,308 bytes), with package identity `dev.smartmedication.localpreview`, arm64-v8a
and API origin `http://127.0.0.1:8080`. Its manifest reports minimum API 24, target API 36
and compile API 37. USB forwarding is described in [mobile previews](../mobile_preview.md).

Artifact SHA-256:
`44d0d948b98bed72f49d653bfcdd542507c9aeb9756fe10f9951ac8c6100fcf3`.

The APK signature matches the retained local preview certificate. Package identity,
architectures, blocked microphone/storage/overlay permissions, disabled debugging and
backup, local-only cleartext policy, embedded JavaScript and 16 KB ZIP alignment all
passed. The manifest contains no network-security override. The verifier handles both
legacy typed booleans and SDK 37 literal booleans/certificate output, and records the
original input snapshot, application input hash and executing verifier hash separately.
The application inputs matched that recorded snapshot at verification time.

All 21 packaged ARM64 native libraries passed LOAD alignment, file/address congruence
and RELRO overlap checks. The native build bundled 723 JavaScript modules; its final
source map passed the 716-entry runtime dependency check. Twelve operations/artifact
control tests passed, and actual NDK-built 16 KB/4 KB ARM64 fixtures were accepted/rejected
as expected. Changed-origin and changed-source resume attempts were also refused.

APK/checksum/build metadata/native alignment reports remain in the ignored artifacts
directory. Private source maps, R8 mappings and native symbols were retained for crash
investigation. The completed isolated workspace was removed and SDK tools restored to
persistent storage. The manual CI workflow now runs the same native alignment checks.

No Android device was connected during that initial build verification, so installation, launch, UI/accessibility, offline
persistence and permission/notification behavior still require phone testing. No iOS
or production store package was built. The two mobile build-tool advisories remain open.
Actual HTTPS staging/provider setup, physical phones/firmware validation, operator
privacy information and controlled store signing/publishing remain release gates.
