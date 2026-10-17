# Smart Medication App

REST backend for users, doctor and patient profiles, caregivers, prescriptions,
medications and schedules, smart boxes, dose records, notifications, adherence
reports, and mobile device registrations.

Built with Java 21, Spring Boot 4.1.0, Maven, and PostgreSQL.

## Start with Docker

Install Docker with Docker Compose, then run from the repository root:

```bash
docker compose up --build
```

Compose starts separate app and PostgreSQL 14.24 containers. PostgreSQL imports
the checked-in schema on the first startup. All 18 tables match the verified
local schema snapshot and start without application records. The app waits for
PostgreSQL initialization and validates the schema with Hibernate.

No local PostgreSQL, Java, Maven, or data backup is needed for this workflow.

| Service | Address |
| --- | --- |
| API | http://localhost:8080 |
| Swagger UI | http://localhost:8080/swagger-ui/index.html |
| PostgreSQL from your computer | 127.0.0.1:5433 |

Create accounts through `POST /auth/register`.

## Configuration

Optionally copy [.env.example](.env.example) to `.env` and edit its values:

```bash
cp .env.example .env
```

| Variable | Local default |
| --- | --- |
| APP_PORT | 8080 |
| DB_PORT | 5433 |
| POSTGRES_DB | smart_medication |
| POSTGRES_USER | postgres |
| POSTGRES_PASSWORD | smart-medication-local-password |

The default database password and JWT signing secret are for local development.
Set your own values for shared deployments; `JWT_SECRET` must contain at least
32 bytes.

The app connects to `db:5432` inside Docker. PostgreSQL's host port is bound to
`127.0.0.1:5433`, allowing an existing local PostgreSQL server to keep using
port 5432. Changing `APP_PORT` or `DB_PORT` only changes the exposed host ports.

Database credentials are set when a new volume is initialized. Changing
`POSTGRES_USER`, `POSTGRES_DB`, or `POSTGRES_PASSWORD` in `.env` does not
reconfigure an existing database.

## Stop, inspect, or reset the database

```bash
docker compose ps
docker compose logs --follow app db
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

At the PostgreSQL prompt, use `\dt public.*` to list tables and `\q` to exit.

```bash
docker compose down
```

Stopping the stack preserves records in the named `postgres_data` volume.
Starting it again reuses that volume. The Docker database is separate from any
PostgreSQL installation on your computer.

The initialization SQL runs only for an empty volume. Editing the SQL or
rebuilding the app does not update an existing database. To deliberately delete
the Docker database and recreate it from the schema:

```bash
# Deletes all records in this Compose project's database volume.
docker compose down --volumes
docker compose up --build
```

## Run the app from an IDE

Start only the Docker database:

```bash
docker compose up --detach --wait db
```

Install Java 21, then configure the local app with the Compose credentials:

```bash
export DATABASE_URL=jdbc:postgresql://localhost:5433/smart_medication
export DB_USERNAME=postgres
export DB_PASSWORD=smart-medication-local-password
./mvnw spring-boot:run
```

Use your own values if you changed `.env`. If the app container is already
running, stop it with `docker compose stop app` before running Java on the same
API port. When running Java directly, `PORT` controls its HTTP port.

## Database schema and manual setup

[smart_medication_schema.sql](src/main/resources/db/smart_medication_schema.sql)
is the single bootstrap schema. It contains all 18 tables, constraints, indexes,
defaults, and the `pgcrypto` extension from the verified local PostgreSQL
snapshot, without application records. It was checked against the local
database on 2026-10-17.

To use PostgreSQL without Docker, install PostgreSQL with `pgcrypto` and a
compatible `psql` client. PostgreSQL 14.24 matches the export. Create a new,
empty database and import the schema from the repository root:

```bash
createdb -h localhost -p 5432 -U postgres --template=template0 smart_medication
psql -X -h localhost -p 5432 -U postgres -d smart_medication \
  --set=ON_ERROR_STOP=1 --single-transaction \
  --file=src/main/resources/db/smart_medication_schema.sql
```

Use your own PostgreSQL credentials. If the database already exists, choose
another name instead of importing over it. Point the app's `DATABASE_URL`,
`DB_USERNAME`, and `DB_PASSWORD` at that database. The SQL contains `psql`
commands and should be imported using `psql`.

Docker initializes new databases from this schema; no automatic migration runner
is configured. Keep `ddl-auto=validate` enabled so the application checks its
entity mappings without modifying the database. Changes to an existing database
require explicit SQL updates, or a deliberate reset of a disposable development
volume as described above.

To refresh the bootstrap schema from the source database:

```bash
pg_dump -h localhost -p 5432 -U postgres -d smart_medication \
  --format=plain --schema-only --no-owner --no-privileges --no-tablespaces \
  --file=src/main/resources/db/smart_medication_schema.sql
```

Use a `pg_dump` version at least as new as the source server's major version.

## Frontend integration

- Generated OpenAPI document: http://localhost:8080/v3/api-docs
- [Authentication guide](docs/auth_frontend_guide.md)
- [Postman example collection](docs/postman_collection.json)

Register at `POST /auth/register` or log in at `POST /auth/login`. Send the
returned access token as `Authorization: Bearer <accessToken>` on protected
requests. All `/prescriptions` endpoints currently require the doctor role.
Request DTOs and controllers in `src/main/java` define the implemented contract.

The mobile frontend runs separately and calls the exposed API. A physical phone
needs a reachable address for the computer running Docker.

## Build and tests

```bash
./mvnw -DskipTests package
```

The Maven wrapper scripts support local builds and tests; use `mvnw.cmd` on
Windows. Run `./mvnw test` against a disposable PostgreSQL database with the
schema installed. The auth integration test creates a user in the configured
database.

## Render and Neon deployment

Create a Render Web Service using the Dockerfile and configure:

| Variable | Value |
| --- | --- |
| SPRING_DATASOURCE_URL | jdbc:postgresql://<Neon-host>/<database>?sslmode=require |
| SPRING_DATASOURCE_USERNAME | Your Neon database username |
| SPRING_DATASOURCE_PASSWORD | Your Neon database password |
| JWT_SECRET | Your own signing secret of at least 32 bytes |

Initialize the empty target database with the bootstrap schema before starting
the app, then confirm Hibernate validation succeeds. Render supplies `PORT`.
Keep credentials outside version control; rotate any real credentials that were
previously committed.
