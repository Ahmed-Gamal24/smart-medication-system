# دواك — Dawak

<img src="mobile/assets/dawak-icon.png" width="96" alt="دواك — Dawak" />

أدويتك ومتابعتك في مكان واحد. Your medicines and care, in one place.

Spring Boot / Java 21 API, PostgreSQL schema migrations, and a React Native / Expo
mobile app for patients, caregivers and approved clinicians.

Owner dashboard: open `/admin/` on the API server. It includes doctor approvals,
account administration, device credentials, audit history and operating indicators.
See [administrator setup and private deployment](docs/administration_dashboard.md).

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

The redesigned first mobile version is implemented in `mobile/`; `product-design/` is
the separate interactive reference. See [version 0.7.0 and installation](docs/mobile_first_version.md)
and [doctor workspace, dose reports and Android alarm verification](docs/doctor_workspace_and_alarms.md).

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

The public email-confirmed deletion flow is `/account/delete-account.html`. Final
operator identity, privacy/retention terms, provider credentials, physical device QA
and signed store builds must be completed before public launch. See the [deployment and recovery runbook](docs/deployment.md) and
[hardware protocol](docs/hardware_protocol.md). Current implementation,
verification and remaining work are tracked in [production_readiness.md](docs/production_readiness.md).

Clinic submission, global discovery, request notifications and offline patient care are
described in the [0.7 update and verification guide](docs/clinic_requests_and_offline_care.md).

## Git workflow

`main` is the integration branch. Prepare changes in short-lived `feat/...`,
`fix/...` or `docs/...` branches and open pull requests into `main`. Keep commits
focused on one change, with the relevant validation in the pull request description.
Backend and mobile checks run on pushes and pull requests; verify them before merging.

`release/0.7.0` brings together the mobile redesign, Egyptian doctor/clinic discovery,
request notifications and offline care. It preserves the existing commits and merges
main's earlier cleanup without changing the verified application source. The earlier
feature branches remain available until this release is integrated; avoid starting new
work from those historical checkpoints.

Keep the existing history when integrating this accumulated release. After it is
merged, start each new task from an updated `main`. Delete a completed work branch only
after confirming that its commits are reachable from `main`. Keep secrets, signing
keys, database copies and local APK artifacts out of Git; use the existing preview
build instructions or the manual Android preview workflow to generate an APK.
