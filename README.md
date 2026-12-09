# دواك — Dawak

<img src="mobile/assets/dawak-icon.png" width="96" alt="دواك — Dawak" />

أدويتك ومتابعتك في مكان واحد. Your medicines and care, in one place.

Spring Boot / Java 21 API, PostgreSQL schema migrations, and a React Native / Expo
mobile app for patients, caregivers and approved clinicians.

## Current status

The latest recorded publication is **0.8.0**, a limited public Android beta published
on 24 November 2026. Download it from the
[Dawak website](https://ahmed-gamal24.github.io/dawak-app/). The backend and PostgreSQL
run on the Azure Belgium VM. This is not a Google Play release; native iPhone and
physical-device acceptance remain separate work.

Start with the [documentation index](docs/README.md),
[published artifacts and verification](docs/releases/0.8.0.md), and
[remaining release gates](docs/production_readiness.md). Documentation was reconciled
on 9 December 2026; this does not claim a fresh deployment or device test.

Patients can use personal reminders, choose which prescriptions generate reminders,
share prescription PDFs and read synchronized treatment records offline. Doctors
manage consented patient records, prescriptions and multiple clinics. Caregivers
follow accepted patients. Doctor search combines registered published practices with
reviewed public listings; directory search never grants access to medical records.

The source is organized into Java domain packages under `src/main/java/`, mobile
application/core/feature/platform modules under `mobile/src/`, database migrations
under `src/main/resources/db/migration/`, and operator tooling under `ops/`.

Owner dashboard: open `/admin/` on the local API server. It includes doctor approvals,
account administration, device credentials, audit history and operating indicators.
See [administrator setup and private deployment](docs/administration_dashboard.md).
The live dashboard requires the [private Azure tunnel](docs/azure_vm_staging.md);
live SQL access uses the [DBeaver helper](docs/database_access.md).

Public doctor/clinic directory architecture, source quality and import workflow:
[public directory](docs/public_doctor_directory.md).

## Run locally

Install Docker with Compose, clone this repository, then:

```bash
cp .env.example .env
docker compose up --build
```

Compose starts separate application, PostgreSQL 14.24 and Mailpit containers. The app
uses Flyway to create the verified baseline schema and apply upgrades before Hibernate
validates the Java mappings. New databases start without application records.
This local image is retained for compatibility; its documented support period has
ended. The live VM uses PostgreSQL 18.6. Plan a tested local image upgrade separately;
never change a major-version image against an existing data directory.

| Service                     | Local address                               |
| --------------------------- | ------------------------------------------- |
| API                         | http://localhost:8080                       |
| Swagger                     | http://localhost:8080/swagger-ui/index.html |
| Captured development emails | http://localhost:8025                       |
| Database                    | 127.0.0.1:5433                              |
| Readiness / liveness        | http://localhost:8080/readyz and /livez     |

Register a patient, caregiver or pending doctor, then open the verification email in Mailpit. No real
email provider is used by local Compose. Clinicians use dedicated verified accounts
and an operator-reviewed application; clinical access also requires patient consent.
See [authentication](docs/auth_frontend_guide.md) and [access rules](docs/security_access.md).

The containers use `db:5432` internally. Your existing local PostgreSQL instance on
5432 is independent. `.env` contains local overrides and must stay out of Git. Changing
PostgreSQL credentials in `.env` does not reconfigure an existing initialized volume.

```bash
docker compose ps
docker compose logs --follow app db mailpit
docker compose down
```

The named database volume survives `down`. For an intentionally disposable local
installation only, `docker compose down --volumes` deletes its database permanently.

The mobile application is implemented in `mobile/`. The
[current-screen reference](product-design/README.md) exports the actual views with
synthetic data for browser review; older prototypes are archived separately.

## Mobile development

Use Node 24. In a second terminal:

```bash
cd mobile
npm ci
cp .env.example .env
npm start
```

Android emulators use `http://10.0.2.2:8080`. For a phone, set EXPO_PUBLIC_API_URL to
your computer's LAN address and allow port 8080 on your trusted development network.
For an iOS simulator, localhost can be used. The API is independent of the mobile
framework. Details, security behavior and release preparation are in [mobile/README.md](mobile/README.md).

For an installable Android test package that runs without Metro, follow
[Android previews](docs/mobile_preview.md). The builder supports an HTTPS staging API
or an explicit local package using USB forwarding.

## Backend development and tests

Java 21 and the included Maven wrapper are sufficient; Maven does not need a global
installation. For backend development against the Compose database, configure
DATABASE_URL, DB_USERNAME, DB_PASSWORD and JWT_SECRET before running `./mvnw spring-boot:run`.
The development profile is local; the production profile adds deployment checks.

Integration tests run only against a separately provisioned PostgreSQL database:

```bash
docker compose -f compose.test.yaml up -d --wait
./mvnw verify
docker compose -f compose.test.yaml down --volumes
```

Tests default to port 15436 and override the normal application datasource. They cover
ownership, consent, clinical approval, rotating/revocable sessions, recovery, deletion,
concurrent confirmations/logins, DST, migrations, privilege separation and backup/restore.
The test service uses tmpfs and contains no local application records. CI is configured
for PostgreSQL 14.24 and 18.6 and Java 21.

For a separately initialized native PostgreSQL test cluster, set TEST_DATABASE_URL,
TEST_DB_USERNAME, TEST_DB_PASSWORD and TEST_POSTGRES_BIN_DIR. For a differently named
Docker test project, set TEST_POSTGRES_PROJECT so the restore drill uses the right server.

After packaging, `python3 ops/audit_backend_dependencies.py` checks every packaged
runtime library against current OSV advisories. CI runs the same check; see
[backend dependency review](docs/backend_dependency_review.md) for scope and patch versions.

## Schema and deployment

`src/main/resources/db/smart_medication_schema.sql` is the immutable original schema
snapshot. Do not edit it after migration adoption or import it separately into a
Flyway-managed database. Schema changes belong in new migrations. An existing database
without migration history fails closed until explicitly verified, backed up and adopted.
The adoption procedure is in [production_readiness.md](docs/production_readiness.md).

The Docker image defaults to the production profile and a non-root user; local Compose
explicitly selects development settings. [compose.production.yaml](compose.production.yaml)
uses a private env file and a loopback port for an external HTTPS reverse proxy.
[ops/production.env.example](ops/production.env.example) and the tested database-role
bootstrap describe required configuration. Production secrets, database records, signing
credentials and backups must not be committed.

For the existing beta, follow the [Azure VM runbook](docs/azure_vm_staging.md), including
in-place updates and backup/restore. The [generic deployment runbook](docs/deployment.md)
is for a separately prepared host. Do not rerun initial bootstrap against the live VM.

The public email-confirmed deletion flow is `/account/delete-account.html`.
[Production readiness](docs/production_readiness.md) separates completed beta deployment
from wider-launch requirements: provider/device push acceptance, physical Android/iOS
QA, load testing, privacy/operator review and store signing/publication.

Clinic submission, global discovery, request notifications and offline patient care are
described in the [0.7 update and verification guide](docs/clinic_requests_and_offline_care.md).

## Git workflow

`main` is the integration branch. Prepare changes in short-lived `feat/...`,
`fix/...` or `docs/...` branches and open pull requests into `main`. Keep commits
focused on one change, with the relevant validation in the pull request description.
Backend and mobile checks run on pushes and pull requests; verify them before merging.

The accumulated 0.7.0/0.8.0, Azure deployment and DBeaver changes are integrated into
`main` through PR #6. Historical feature/release branches are checkpoints; start new
tasks from an updated `main`. Merging a PR does not redeploy Azure or replace the APK.
Delete a completed work branch only
after confirming that its commits are reachable from `main`. Keep secrets, signing
keys, database copies and local APK artifacts out of Git; use the existing preview
build instructions or the manual Android preview workflow to generate an APK.
