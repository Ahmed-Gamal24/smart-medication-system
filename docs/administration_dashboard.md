# دواك — لوحة صاحب المنصة

The administration application is served by the existing Java API at
**http://localhost:8080/admin/**. It ships inside the same Docker image; no Node
server, separate hosting account or additional database is required.

## First local sign-in

There are no shared/default administrator credentials. Create a private bootstrap file:

```bash
python3 ops/create_admin_bootstrap.py --email owner@example.com
docker compose --env-file .env --env-file .local-build/admin-bootstrap.env up -d --build app
```

Open `/admin/` and enter the email and generated password from the private
`.local-build/admin-bootstrap.env` file. The helper sets file permissions to `0600`,
does not print the password, refuses to overwrite a file and only writes under the
Git/Docker-ignored `.local-build/` directory. Use an email address you control for
account recovery. The application's existing bootstrap validates the password,
creates a verified admin only when the email is unused and never changes an
existing account's password or promotes an ordinary account.

After provisioning, start the app with its usual configuration to remove bootstrap
values from its runtime environment; the administrator remains in PostgreSQL:

```bash
docker compose --env-file .env up -d app
```

Keep the generated password in your password manager. Do not commit or share the
bootstrap file. The local account prepared during development uses `owner@dawak.local`
and its own private file `.local-build/dawak-owner.env`; this is a development address,
not a production recovery mailbox.

## Administration tasks

- **Overview:** account counts, pending reviews, seven daily registration counts
  in UTC and operating indicators. Counts describe records, not active monthly users.
- **Doctor applications:** search and filter pending/approved/rejected requests;
  read the professional details and previous decision. Approval/rejection requires
  a reason and explicit acknowledgement. Independently verify identity/licensing
  before approval. A request revision prevents approving credentials edited while
  you were reviewing. Approval invalidates the doctor's sessions; they sign in again.
  Patient consent is still required for clinical access.
- **Accounts:** search/filter/paginate accounts and inspect administrative metadata.
  Suspend/reactivate or end all sessions with a reason. Version checks prevent stale
  actions. Suspension invalidates access and refresh credentials immediately;
  reactivation does not revive old sessions. Suspending a patient does not erase
  medical records or guarantee cancellation of reminders already on an offline phone.
  Administrator accounts are protected from these operations. Approved doctors can
  have their clinical approval revoked using the existing audited revocation flow.
- **Devices:** inspect provisioned hardware and its last contact, add devices with
  the physical slot count, rotate credentials or revoke device access. New device
  keys appear once in a modal and are never persisted in browser storage. A lost
  or uncertain response requires rotating the key; inventory never returns keys.
- **Activity:** searchable, paginated audit history with actor/target names when
  the accounts still exist, timestamps and recorded reasons. No edit/delete controls.
- **Operations:** database connectivity demonstrated by the current query, worker
  configuration and email/Push queue counts. These are not external-provider health
  probes or proof of delivery to a person. Mail bodies, recovery links and tokens
  are not exposed. Failed recovery messages cannot be replayed from this UI.

There is no owner access to patient diagnoses or prescriptions in this dashboard,
no impersonation, bulk messaging, direct role grants or arbitrary data deletion.
Account erasure and patient sharing continue through their existing consent flows.

## Browser and API security

All data endpoints remain under `/api/admin/**` and enforce the live `admin` role.
The static login shell itself contains no private data. `/auth/admin-login` accepts
only verified active administrators and records successful sign-ins. Ordinary role
attempts do not leave a newly issued session. Existing IP/email rate limits apply.

Access and rotating refresh tokens live only in JavaScript memory, sent in explicit
Bearer headers with cookies omitted. They are not placed in URLs, cookies, localStorage
or sessionStorage. Reload/close requires a new login. Refresh is single-flight and
an uncertain rotation is discarded instead of replayed. Logout revokes the current
server session; closing a tab discards local credentials but does not itself revoke
the database session. Late responses cannot restore a cleared session or render a
previous session's data. This uses the existing stateless Bearer API; no cookie-based
authentication or CSRF exemption was introduced for administration.

The UI uses local fonts/artwork, an external-script-only CSP, escaped data rendering,
no-store responses, accessible labels/dialogs, RTL layout and mobile/tablet layouts.
Changes need explicit reasons and confirmation. Unknown mutation outcomes require
refreshing before trying again; success is not inferred from the browser alone.

## Production access

The active Azure VM uses the additional `azure` profile together with `prod`.
`OPERATOR_ALLOWED_NETWORKS` restricts the dashboard, administrator login/API and
diagnostic endpoints to explicit operator networks before normal authentication.
An empty allowlist denies these routes. Open the existing beta dashboard with
`python3 ops/azure/vm_owner.py`, keep the helper running and use
`http://localhost:18080/admin/`. See [the active VM runbook](azure_vm_staging.md)
for changed-IP recovery and private credentials. SCM publishing restrictions apply
only to the historical App Service alternative in [Azure background](azure_staging.md).

The supplied `ops/Caddyfile` blocks `/admin`, `/admin/*`, `/auth/admin-login` and
`/api/admin/*` from the public host. Keep this boundary when deploying. Reach the
dashboard through a private network or an SSH tunnel, for example:

```bash
ssh -N -L 18080:127.0.0.1:8080 operator@your-server
```

Then use `http://localhost:18080/admin/`. The API and assets share the tunneled
origin, so no CORS changes are needed. Provision production administrators through
your private server configuration/secret manager using a real recovery mailbox.
If a public administrative domain is introduced later, add dedicated private access
controls and MFA rather than exposing these routes through the patient-facing proxy.

## Verification

Backend integration tests are part of `./mvnw -B verify` against an isolated test
database. Browser session concurrency/race tests run with:

```bash
node --test --test-isolation=none ops/tests/admin_client.test.mjs
```

The live browser smoke helper in `ops/verify_admin_dashboard.mjs` uses an isolated
local test API and synthetic accounts; it does not load patient records or modify
real users. It expects a pre-provisioned disposable API, a running Chromium CDP
endpoint and `ADMIN_REVIEW_FIXTURES` pointing to a private manifest. The manifest
contains `marker: "dawak-disposable-admin-review"`, `origin`, `cdpOrigin`, the
synthetic `owner` email/password, and `patient`, `doctor`, `secondDoctor`, `xss`
records with email/password/id (the doctors also need `applicationId`). The owner
must be `dashboard-review-owner@example.com`; normal port 8080 is explicitly refused.
The fixture accounts must have verified emails and the two doctors must have pending
applications. Run it only against a new disposable database: it intentionally
changes those accounts and doctor/device states. See `production_readiness.md`
for the executed verification results.
