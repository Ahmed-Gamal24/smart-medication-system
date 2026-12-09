# Production readiness

Documentation reconciled with the repository on **9 December 2026**. This page is a
readiness assessment, not a fresh live-service, security or physical-device test.

## Current baseline

The latest recorded publication is **Dawak 0.8.0**, a limited public Android beta
published on 24 November 2026. The API and PostgreSQL run on the Azure Belgium VM;
the APK is distributed through the download website. It is not a Google Play release.
Exact deployed revisions, artifact hashes and completed checks are in
[the release record](releases/0.8.0.md). Source is integrated into `main` through
PR #6; merging source does not redeploy Azure or publish another APK.

| Area | Implemented behavior | Evidence and practical limits |
| --- | --- | --- |
| Accounts and access | Email verification/recovery/deletion, revocable sessions, doctor approval and patient consent | [Access contract](security_access.md); approval and consent remain separate |
| Patient treatment | Personal reminders, prescriptions, visits, preserved treatment versions and dose reports | [Mobile guide](../mobile/README.md); records cover information entered in this service |
| Prescription choices | Patient-selected reminders, patient QR access requests and local PDF sharing | [Contract](patient_sharing_and_prescriptions.md); prescriptions do not automatically enable reminders |
| Android reminders | Persistent native recurrence, bounded ringing, snooze and explicit intake actions | [Reminder behavior](medication_reminders.md); permissions, force-stop and OEM restrictions apply |
| Offline patient care | Account-scoped saved medicines/prescriptions and queued confirmations | [Offline contract](clinic_requests_and_offline_care.md); initial sync required, remote changes need reconnection |
| iOS | React Native screens and notification adapter | JavaScript export evidence exists; native iPhone acceptance and store distribution remain open |
| Doctor discovery | Registered published practices plus imported public listings, multiple clinics and nearest-branch search | [Directory runbook](public_doctor_directory.md); source coverage is incomplete |
| Doctor requests | Patient-owned inbox notifications and request-specific navigation | Phone push also needs configured platform/provider credentials and device acceptance |
| Owner operations | Private administrator portal and optional DBeaver data access | [Azure runbook](azure_vm_staging.md), [database access](database_access.md) |
| Infrastructure | Separate app/PostgreSQL/Caddy containers, database TLS and encrypted off-host backups | [Live verification](releases/0.8.0.md#completed-live-verification); one VM, no high availability |
| Optional smart box | Authenticated pairing, manifests and explicit confirmations | [Hardware protocol](hardware_protocol.md); physical firmware acceptance remains separate |

## Remaining gates for a wider launch

These are evidence gaps or operational work; implementing a screen does not close them.

| Gate | Required completion |
| --- | --- |
| Physical Android reliability | Test the distributed APK on representative phones: ringing/audio, lock screen, denied permissions, reboot, power saving, offline reads, intake replay and install-over updates |
| iPhone distribution | Produce a signed native build and test permissions, notification capacity, DST, offline behavior and account switching on actual iPhones before offering iOS |
| Remote push | Verify EAS/build identifiers, FCM/APNs credentials, backend settings and actual background/cold-start request and medication delivery; email connectivity is not push evidence |
| Usability and accessibility | Observe patients, older users, caregivers and doctors completing core tasks; test Arabic/English, large text and screen readers |
| Capacity and operations | Establish a measured concurrency/load baseline, monitoring and incident ownership; repeat recovery drills with current backups and retained keys |
| Dependency maintenance | Rerun backend/mobile advisory reviews and review OS/JDK/container updates; dated audits are not current security certification |
| Development PostgreSQL | Local Compose/CI still pin 14.24 alongside CI 18.6. The documented PostgreSQL 14 support period has ended; plan a tested development upgrade separately. Live uses 18.6 |
| Release governance | Confirm operator identity, privacy/retention terms, contact/deletion routes, licenses, signing custody and publisher accounts for store submission |
| Directory quality | Review correction requests, import age and geographic/specialty coverage; source listings are not verified physician accounts |

The beta's encrypted backup/restore checks and Azure restart recovery are completed
historical evidence, not outstanding first-deployment work. Repeat them periodically.
A single VM and successful automated tests do not establish availability targets or
medical-device certification.

## Verification references

- [Published 0.8.0 evidence](releases/0.8.0.md): APK/backend/catalog revisions,
  migration V19, isolated tests and live promotion checks.
- [Acceptance checklist](release_validation.md): scenarios to record per artifact,
  device and date. It is not a list of automatically passed checks.
- [Backend dependency audit](backend_dependency_review.md) and
  [dated mobile dependency review](mobile_dependency_review.md): scope and repeat commands.
- [Historical implementation log](history/implementation_log.md): earlier test totals,
  emulator checks and decisions. Results apply to their recorded revisions.

## Migration model

The immutable original baseline is
[`smart_medication_schema.sql`](../src/main/resources/db/smart_medication_schema.sql).
V1 imports that snapshot; changes belong in new versioned migrations. The current
migration set ends at **V19**. Flyway runs before Hibernate validation. Fresh local
Compose databases start without application records or the imported public catalog.
Never separately import the baseline into a Flyway-managed database.

An existing database without Flyway history is rejected by default. Adoption is only
for a database independently verified to match the original V1 schema: back it up,
compare it with the baseline, and test all upgrades on a restored disposable copy.
With credentials explicitly targeting that verified database, one-time adoption is:

```bash
./mvnw spring-boot:run -Dspring-boot.run.arguments="--spring.flyway.baseline-on-migrate=true --spring.flyway.baseline-version=1"
```

Remove those arguments afterwards. They mark the verified existing schema as V1 and
apply V2 onward; they must not conceal schema drift or be used on the already-migrated
Azure database. Flyway clean is disabled. Never edit an applied migration. V3 renews
legacy clinician verification and caregiver consent; review the
[historical migration notes](history/implementation_log.md#migration-model) when adopting
an older database.
