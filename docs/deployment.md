# Deployment and recovery runbook

For the existing Azure for Students beta, use the
[active VM runbook](azure_vm_staging.md) and [0.8.0 publication record](releases/0.8.0.md).
The host/Compose instructions below are for a separately prepared self-managed server;
do not rerun initial database bootstrap on the existing Azure VM.

This prepares a deployment; it does not provision a host, send real notifications,
create publisher accounts or publish the app. Use a dedicated staging environment
before production and retain the exact Git revision, image digest and migration version
for each release. Keep production records and secrets outside the checkout.

## Database and credentials

Use a maintained PostgreSQL release and provider backups/PITR. The test matrix covers
PostgreSQL 14 and 18. PostgreSQL 14 reached end of support on **12 November 2026**;
use a supported major such as PostgreSQL 18 with its current minor updates for a new
deployment. See the [official support policy](https://www.postgresql.org/support/versioning/).
The published beta uses PostgreSQL 18.6, with recorded V18/V19 restoration drills.
Local Compose still pins 14.24 and CI also covers 18.6. Run the full current suite
and restore drill against the intended server before a new release. Do not
point production at the local development Compose database. Upgrade existing databases
through a tested dump/restore or provider major-version procedure, never by changing
a container tag on an existing data directory.

Run [bootstrap_database.sql](../ops/bootstrap_database.sql)
using the cluster operator account connected to a maintenance database. Read the
script first: it creates smart_medication_prod and the fixed roles medication_migrator
and medication_runtime and assigns schema ownership. Supply migration_password and
runtime_password as private psql variables from your secret manager. The script
intentionally refuses pre-existing roles/database. Restrict their
network access to the application host. Use the provider CA and sslmode=verify-full;
never relax certificate checks to fix an endpoint mismatch.

The runtime must not own or create schema objects, alter Flyway history, or rewrite
security audit events. The migration role owns the schema. Flyway grants runtime
permissions after each migration. Startup validates both mappings and role privileges.
For a legacy database, back it up and test the explicit adoption procedure from
production_readiness.md against a restored copy first. Automatic baselining is disabled.

## Server configuration and HTTPS

Copy [production.env.example](../ops/production.env.example) to a private absolute path
outside the repository; chmod 600. Populate database roles/passwords, public HTTPS
origin, a verified SMTP sender and provider credentials. Generate a dedicated JWT
secret with at least 48 random bytes and a separate 32-byte Base64 encryption key.
Keep both in the deployment secret manager. Never place them in EXPO_PUBLIC variables.
Configure authenticated STARTTLS SMTP with certificate hostname verification enabled.
Production startup rejects disabled SMTP hostname verification. Local Mailpit is for
development only.

For first operator setup, set BOOTSTRAP_ADMIN_EMAIL and a strong password of at least
16 characters, start once, then remove bootstrap values and recreate the service.
An existing non-operator email makes bootstrap fail; it never promotes an arbitrary
existing account. Review real clinician credentials independently through the private
operator API and keep the review reason in the audit trail.

```bash
export PRODUCTION_ENV_FILE=/absolute/private/path/production.env
docker compose -f compose.production.yaml config --quiet
docker compose -f compose.production.yaml up -d --build
curl --fail http://127.0.0.1:8080/readyz
```

Install an HTTPS reverse proxy on the host and adapt [Caddyfile](../ops/Caddyfile).
Configure PUBLIC_HOST and DNS for the public domain. Expose only HTTPS/HTTP for TLS
provisioning and restricted administrative SSH. The app binds loopback; PostgreSQL
must not be internet-accessible. Caddy replaces X-Forwarded-For with the actual peer.
The production bridge uses gateway 172.30.80.1 and Tomcat trusts that gateway plus
loopback. If the network architecture changes, set TRUSTED_PROXY_PATTERN to the exact
proxy source addresses and re-run forwarding/rate-limit tests. Never use `.*`.

The public proxy blocks `/api/admin/**`, metrics/info and API documentation. Operators
connect through an authenticated SSH tunnel to host loopback, then use an operator JWT
against the local forwarded port. Do not expose an operator password or token in a
command history, CI log, screenshot or exported Postman collection.

## Delivery and monitoring

Keep PUSH_ENABLED=false until the Expo project, APNs/FCM credentials and enhanced push
security token are configured. Enable it with a server-only EXPO_ACCESS_TOKEN and
corresponding EAS project configuration in the mobile build. Push text is generic;
clinical detail requires authenticated API access. The worker checks provider receipts,
current sessions, consent and dose state. Provider acceptance does not prove the phone
received or displayed a notification. Do not depend on reminders for emergency care.

Monitor readiness, process restarts, HTTP 5xx/429, request latency, database pool/lock
pressure, backup freshness, and `medication.delivery.pending` / `medication.delivery.failed`
gauges through the authenticated metrics endpoint. Use the channel=email/push tags to distinguish delivery types. Alert on sustained failed jobs and
old pending delivery, and investigate provider error codes without logging message bodies.
Production SQL/bind logging is disabled. Set logs to a bounded retention policy.

Jobs must be enabled in production. Dose generation, email/push delivery and retention
are durable and bounded. Medical history is not automatically purged by operational
housekeeping. Establish the operator's retention/export/deletion and incident response
procedures before accepting real users.

## Encrypted backup and restore

Install a PostgreSQL client matching or newer than the server, plus age. Configure
private PGSERVICEFILE/PGPASSFILE files outside the checkout; chmod 600. The backup
service should use the provider's appropriately scoped backup role. Supply an age
**public recipient** to the backup host and keep its private identity separately.

```bash
export PGSERVICEFILE=/private/pg_service.conf
export PGPASSFILE=/private/pgpass
export PGSERVICE=medication_backup
export BACKUP_OUTPUT_DIR=/private/encrypted-backups
export BACKUP_AGE_RECIPIENT=age1YOUR_PUBLIC_RECIPIENT
./ops/backup_database.sh
```

Copy encrypted backups off-host with access restrictions and a documented retention
period. Preserve the application encryption-key history separately: a database dump
cannot decrypt pending emails/push tokens without those keys. Preserve the required
application release/migration files, role bootstrap and provider configuration too.

For a drill, create a **new empty disposable database**, configure a separate pg service
for it and run:

```bash
export PGSERVICE=medication_restore_drill
export RESTORE_BACKUP_FILE=/private/encrypted-backups/selected.dump.age
export RESTORE_AGE_IDENTITY=/private/offline-backup-identity
./ops/restore_database.sh
```

The script refuses a target with application tables and restores in one transaction.
Restore as the migration role or establish equivalent schema ownership, reapply runtime
grants, and validate Flyway history, FK relations, a login, an idempotent confirmation
retry and encrypted-secret recovery. Never send restored delivery jobs to live users
while testing: use a test SMTP sink and disable push/jobs until reviewed. Record drill
duration and achieved recovery point. Automated integration tests exercise real
pg_dump/pg_restore and row recovery. The actual beta's encrypted Blob upload/readback
and disposable restoration are recorded in [live verification](releases/0.8.0.md#completed-live-verification).
Validate key custody and off-host recovery for any new environment and repeat drills periodically.

## Encryption-key rotation

New encrypted envelopes carry a non-secret key fingerprint and retain UUID-associated
AES-GCM authentication. Untagged legacy envelopes remain readable. Never replace the
current key without retaining keys required by live data and backups.

1. Deploy this keyring-aware release to every instance using the original current key.
2. Generate a new random 32-byte Base64 key. Set it as DATA_ENCRYPTION_KEY and put the
   old key in PREVIOUS_DATA_ENCRYPTION_KEYS (comma-separated, at most three). During a
   rolling change, first make every instance able to read the upcoming key as a
   retained key; then switch the current key. Keep KEY_REWRAP_ENABLED=false during rollout.
3. Once all instances use the new current key, set KEY_REWRAP_ENABLED=true. The bounded
   maintenance worker re-encrypts 100 email and 100 push rows per minute, using row locks
   and skipping competing workers. It preserves IDs, session bindings and delivery state.
4. Verify no nonempty live ciphertext uses an older fingerprint, including failed email
   rows. Keep a current encrypted backup and test restoration with the required keyring.
   Then disable rewrapping and remove old keys from the live configuration when no live
   rows depend on them. Retain old keys securely for the entire backup retention period.

Rotating the current encryption key also changes HMAC rate-limit buckets, restarting
those budgets once. JWT key rotation invalidates existing access tokens; clients can
use valid refresh tokens on the new release. A mixed JWT-key rollout requires a
coordinated cutover rather than assuming old/new access tokens both validate.

## Release validation

Run the backend PostgreSQL matrix and mobile CI from a clean checkout. In staging,
exercise registration/verification/reset/deletion, clinician review and patient consent,
treatment setup, timezone changes, offline confirmation retry, push receipt failures,
shared-phone account changes and hardware unpair/reassignment. Test English/Arabic,
large text, screen readers, denied camera/notification permissions and low connectivity
on physical Android/iOS devices. Complete load/capacity and recovery drills against
the actual infrastructure and data sizes. Do not use test throughput as a capacity claim.

Prepare signed internal EAS builds first. Store signing credentials in publisher/EAS
accounts, validate the final app identity/artwork/privacy/contact/deletion URLs and
platform data disclosures, then distribute a private beta. Publication requires the
operator's publisher accounts and real device approval; no store submission is performed
by these repository changes. Never roll back across a destructive schema migration by
simply running an older binary; restore or write a forward fix after testing it.

Age installation and release integrity guidance: [official age releases](https://github.com/FiloSottile/age/releases).
The encrypted local drill used the official 1.3.2 Linux archive with its published SHA-256 verified.
