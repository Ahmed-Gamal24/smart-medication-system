# Production-readiness work

This document tracks the implementation toward a tested backend, React Native app,
and distributable release. Work continues through the stages below. A successful
build alone does not mean that a live service or app-store submission is ready.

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

## Remaining release gates

The backend and mobile implementation below exists locally and is covered by automated
checks. Public release still requires actual staging deployment, provider configuration,
load/recovery validation on the target infrastructure, physical Android/iOS and firmware
QA, final artwork/privacy/operator information, signed builds and publisher accounts.
No service has been deployed and no app has been submitted to a store by this work.

Use [deployment.md](deployment.md) for configuration, recovery, key rotation and the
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

Public registration remains patient/caregiver only. A dedicated account submits
`POST /api/doctor-applications` with licenseNumber, specialty and optional hospitalName/bio.
Its role changes to doctor_pending and its old sessions are revoked. Pending applicants
can correct and resubmit credentials, but cannot read medical records or prescribe.

An administrator reads `GET /api/admin/doctor-applications` and reviews an application:

```http
POST /api/admin/doctor-applications/{id}/review
```

```json
{"decision":"approved","reason":"Credentials independently verified","revision":0}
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
14.24 as supported only until 2026-11-12. CI now also targets 18.6, supported through
2030. Fresh test clusters use tmpfs for both versions. Existing databases must be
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
Hardware lid events never imply ingestion. See [hardware_protocol.md](hardware_protocol.md).

Delivery secrets use tagged AES-GCM envelopes, retained previous keys and an explicitly
enabled bounded rewrapping worker. Legacy untagged envelopes remain readable. The
rotation/recovery procedure is in [deployment.md](deployment.md); retain keys needed by
backups even after live rewrapping. Rate-limit HMAC buckets reset once on a key change.

## Mobile implementation

`mobile/` contains the Expo/React Native TypeScript app with native secure storage,
single-flight session refresh, a user-scoped offline dose queue, English/Arabic UI,
patient daily doses, complete paginated treatments, caregiver/doctor consent, inbox,
QR/manual smart-box setup, professional review feedback and account/session security. Clinicians create multi-drug,
multi-time and selected-weekday/as-needed treatments through the atomic idempotent
endpoint. Patients assign only eligible medications within provisioned physical slots.
Timezone reads use the patient's direct scoped profile endpoint.

Local reminders rearm when foregrounded; remote Expo push can be enabled separately
when the build and server are configured. The app cancels reminders at sign-out and
keeps queued clinical confirmations scoped to their originating account. Native permission
requests are explicit, camera scans store no photos, and microphone access is disabled.

Type checking, fourteen client/configuration tests, an Android Hermes export and a signed
Android preview build passed with the QR module.
The client tests cover refresh/logout races, offline retry outcomes and complete treatment
payloads/validation. CI now repeats mobile type/tests/export checks alongside the Java 21
PostgreSQL matrix. These checks do not replace signed builds, physical accessibility/
Arabic layout tests, push background testing or firmware QA. See [mobile README](../mobile/README.md)
and the documented upstream build-tool advisories in [dependency review](mobile_dependency_review.md).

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
Readiness returned UP, unauthenticated metrics returned 401 and disabled OpenAPI returned
404. No real external delivery provider or public deployment was used.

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
recorded after compilation completes. See [mobile previews](mobile_preview.md) and
the [device acceptance checklist](release_validation.md).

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
security assessment. See [backend dependency review](backend_dependency_review.md).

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
and compile API 37. USB forwarding is described in [mobile previews](mobile_preview.md).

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
