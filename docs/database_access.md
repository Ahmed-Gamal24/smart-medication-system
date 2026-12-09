# Live PostgreSQL in DBeaver

This connects to the existing Azure database `smart_medication_prod`, through a private
SSH tunnel. It does not open PostgreSQL to the Internet or recreate any app/database
containers. DBeaver Community is installed locally outside Git. No paid Azure resource
or DBeaver license is required.

## Normal use

These commands assume the operator workstation retains its private Azure/SSH state
and prepared database login. This workstation's DBeaver installation is under
`.local-tools/dbeaver/dbeaver/`, outside Git. A fresh clone alone does not provide
the application, credentials or VM access. For another installation, follow
[manual client settings](#other-dbeaver-installations) after authorized setup.

From the project directory:

```bash
python3 ops/azure/vm_database.py --launch
```

Keep the helper running while using DBeaver. It opens a dedicated workspace and the
`Dawak LIVE` connection. Closing DBeaver closes this helper's SSH tunnel; Azure keeps
running. The account can inspect public-schema tables and insert/update/delete data.
Schema creation, role administration, audit rewrites and Flyway-history rewrites are
not granted. Direct data edits bypass application business rules; commit intentionally.
The connection starts in manual-commit mode, with Commit/Rollback controls.

Use **SQL Editor → New SQL Script** or double-click a table under
**Schemas → public → Tables → Data**. For an initial non-sensitive query:

```sql
SELECT current_database(), current_user;
SELECT COUNT(*) FROM directory_providers;
```

If your public Internet address changed:

```bash
python3 ops/azure/vm_database.py --refresh-ip --launch
```

This refreshes only the existing single-address Azure SSH allow rule. It never opens
database access publicly. Azure sign-in must still be valid for that optional action.

## Other DBeaver installations

Start only the tunnel and keep the terminal open:

```bash
python3 ops/azure/vm_database.py
```

Create a PostgreSQL connection with:

| Setting | Value |
| --- | --- |
| Host | `127.0.0.1` |
| Port | `15432` |
| Database | `smart_medication_prod` |
| Username | `medication_owner` |
| Password | From local `.local-build/azure-staging/database-owner.json` |
| Driver property `sslmode` | `verify-ca` |
| Driver property `sslrootcert` | Absolute path to `.local-build/azure-staging/database-ca.crt` |
| SSH tab | Disabled; the helper already provides the pinned SSH tunnel |
| Auto-commit | Disabled |

PostgreSQL's existing certificate identifies internal host `db`; the desktop uses
loopback forwarding. `verify-ca` verifies the private database CA while the pinned SSH
host key authenticates the specific VM/destination. The backend retains `verify-full`.
Never select a non-validating SSL factory or disable SSH host-key checking.

## One-time operator setup and recovery

```bash
python3 ops/azure/vm_database.py prepare
```

The helper generates a separate local password once and uploads only its SCRAM verifier.
It provisions `medication_owner` without superuser/create-role/create-database privileges,
then allows SSH forwarding to exactly the database container's current private IP/5432
in addition to the existing owner-dashboard destination. Configuration is checked before
SSH reload and restored if validation fails. No public listener is created.

Local credentials, certificate, variable file, logs and DBeaver workspace stay ignored
under `.local-build/azure-staging/`, with private file/directory permissions. The DBeaver
launcher passes a variable-file path instead of a password in command-line arguments.
The connection also saves credentials in DBeaver's own encrypted credential store inside
this private workspace, so reconnecting from the navigator does not prompt repeatedly.
Keep a protected copy of `database-owner.json`; do not regenerate it for an existing role.
If state is missing or differs, setup refuses to reset an existing database password.

Rerun `prepare` after recreating the PostgreSQL container if its private IP changes, and
after schema migrations to grant editing of new tables. Future tables initially receive
read access only. This optional account is not needed by the app; after database recovery,
rerun setup from retained private state. Existing application credentials are unchanged.

To suspend this login, an operator can run `ALTER ROLE medication_owner NOLOGIN` through
the server's administrative psql connection. Restore the reviewed pre-access SSH config
from `/opt/dawak/sshd-before-database-access.conf` only after checking any subsequent SSH
changes, validate with `sshd -t`, then reload SSH. No database volume should be removed.

References: [DBeaver command-line options](https://dbeaver.com/docs/dbeaver/Command-Line/),
[PostgreSQL JDBC SSL modes](https://jdbc.postgresql.org/documentation/ssl/).
