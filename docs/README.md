# Dawak documentation

Documentation reconciled on **9 December 2026**, after integration of the 0.8.0 and
private database-access work into `main`. This is a source/documentation review date;
it does not mean every deployment or device test was repeated on that date.

## Start here

| Need | Reference |
| --- | --- |
| Understand the app and run it locally | [Project README](../README.md) |
| See the latest recorded publication | [Dawak 0.8.0 limited beta](releases/0.8.0.md) |
| Understand what still blocks a wider launch | [Production readiness](production_readiness.md) |
| Develop or build the mobile app | [Mobile README](../mobile/README.md), [APK builds](mobile_preview.md) |
| Browse current screens or share them with a designer | [Current-screen reference](../product-design/README.md) |
| Operate the existing Azure deployment | [Active VM runbook](azure_vm_staging.md) |
| Open the live database in DBeaver | [Database access](database_access.md) |

## Current source and recorded deployment

| Component | Baseline |
| --- | --- |
| Mobile source | React Native 0.88 / Expo 58, version 0.8.0, Android versionCode 8 |
| Latest recorded Android publication | Signed preview 0.8.0, package `dev.smartmedication.preview`, distributed through the [download website](https://ahmed-gamal24.github.io/dawak-app/) |
| API | Java 21 / Spring Boot 4.1.1; exact deployed revision in the release record |
| Schema | Flyway V1–V19; immutable original SQL snapshot plus additive migrations |
| Active beta topology | Belgium Central Azure VM, separate API/PostgreSQL 18.6/Caddy containers, SMTP delivery and encrypted Blob backups |
| Local development | Docker Compose: API, PostgreSQL 14.24 and Mailpit; no live application records or imported directory snapshot |
| Repository | `main` includes the previously reviewed deployment, directory and DBeaver branches through PR #6 |

Source, deployed backend and published APK revisions can differ. Use the artifact-bound
[release record](releases/0.8.0.md), not the latest Git commit, to identify what users
received. Merging documentation or code does not automatically deploy or publish it.

## Behavior and API contracts

| Topic | Reference |
| --- | --- |
| Authentication, recovery and client integration | [Authentication guide](auth_frontend_guide.md) |
| Roles, approval, consent and resource access | [Security/access contract](security_access.md) |
| Patient QR, prescription reminder selection and PDF sharing | [Sharing and prescriptions](patient_sharing_and_prescriptions.md) |
| Continuing Android/iOS reminders and alarm actions | [Medication reminders](medication_reminders.md) |
| Doctor workspace, patient search and dose summaries | [Workspace and alarms](doctor_workspace_and_alarms.md) |
| Clinic validation, request notifications and offline snapshots | [Clinics and offline care](clinic_requests_and_offline_care.md) |
| Registered/public doctor directory, source limits and imports | [Public directory](public_doctor_directory.md), [dated data-quality report](directory_data_quality.json) |
| Optional physical medication box | [Hardware protocol](hardware_protocol.md) |
| Owner dashboard | [Administration guide](administration_dashboard.md) |

Contract documents retain dated migration/artifact sections where relevant. Those
sections explain an upgrade or prior verification; they are not the latest APK locator.

## Operations, release and maintenance

- [Azure VM operation, updates and recovery](azure_vm_staging.md) is the active deployment guide.
- [Azure deployment background](azure_staging.md) preserves the earlier App Service
  alternative and allocation history, explicitly separated from the active VM.
- [Generic deployment/recovery](deployment.md) covers a separate self-managed host,
  database adoption and encryption-key rotation; do not bootstrap the existing VM again.
- [DBeaver access](database_access.md) and [owner administration](administration_dashboard.md)
  explain private operator connections.
- [Release acceptance](release_validation.md) separates artifact, emulator, physical-device
  and live-service evidence.
- [Backend dependency review](backend_dependency_review.md) and
  [mobile dependency review](mobile_dependency_review.md) contain dated findings and
  verification scope; rerun their checks before a release.
- [Brand assets](dawak_brand.md) documents the current green vector/PNG icon and splash.

## Historical design and implementation

These files preserve requirements and checkpoints. They do not define today's delivered scope.

- [Implementation/verification log](history/implementation_log.md): original October–November entries.
- [First-mobile-version checkpoint](mobile_first_version.md): 0.7.0 and earlier increments.
- [Original UX brief](mobile_ux_design_brief.md), [simpler UX proposal](simple_ux_direction.md)
  and [patient-record requirements](patient_medication_record_requirements.md): product/design history.
- [Design status](mobile_design_review.md) explains the current exported screens versus archived proposals.

## Keeping this reference accurate

When changing behavior, update its contract and the relevant README in the same PR.
For a publication, add an artifact-bound record under `releases/` and update the current
baseline here. Keep dated evidence intact; do not replace old test totals with today's
totals. Record new evidence separately. Never include credentials, patient records,
database dumps, signing keys or private operational reports in documentation commits.
