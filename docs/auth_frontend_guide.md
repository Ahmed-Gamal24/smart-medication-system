# Authentication and mobile integration

Public registration accepts patient, caregiver and doctor intent. A `role: "doctor"`
request returns a restricted `doctor_pending` account, never an approved doctor.
Doctor applications require email verification, operator approval and patient consent.
There is no public administrator registration or client-editable approval field.

## Sessions

`POST /auth/register`, `/auth/login` and `/auth/refresh` return:

```json
{
  "accessToken": "...",
  "tokenType": "Bearer",
  "expiresIn": 900,
  "userId": "uuid",
  "role": "patient",
  "emailVerified": false,
  "refreshToken": "...",
  "refreshExpiresIn": 2592000
}
```

Lifetimes are bounded by server configuration and remaining session time. Send the
access token as `Authorization: Bearer ...`. Access lasts at most 15 minutes; refresh
sessions expire 30 days from login. Tokens and one-time links must never enter logs,
URLs/query strings, analytics, source control or public build-time variables.

Refresh with `{"refreshToken":"..."}`. Persist the new pair before dependent requests
continue, and serialize refresh requests. A consumed refresh token revokes the whole
session on reuse, including newly issued access tokens. The supplied mobile client
implements a single refresh flight and avoids replay after an ambiguous network failure.

Protected session endpoints:

- `POST /auth/logout`: revoke this session.
- `POST /auth/logout-all`: revoke every session and require sign-in again.
- `GET /auth/sessions`: list only the caller's active sessions.
- `DELETE /auth/sessions/{id}`: revoke a session owned by the caller.

Inactive accounts, expired/revoked sessions, changed credentials and changed roles
invalidate access immediately through live database checks. Store mobile credentials
in native SecureStore; the supplied app keeps offline confirmations there too.

## Email proof and recovery

Registering queues a verification email and returns emailVerified=false. Own account
reads are available while verifying; clinical writes and granting sharing consent
require a verified address. Read `/users/{ownId}` to refresh the current verification
state after confirming a link. Existing access tokens observe verification immediately.

| Endpoint                            | JSON body                 | Result                                              |
| ----------------------------------- | ------------------------- | --------------------------------------------------- |
| POST /auth/request-verification     | email                     | Generic 202                                         |
| POST /auth/forgot-password          | email                     | Generic 202                                         |
| POST /auth/verify-email             | token                     | 204, one use, 24 hours                              |
| POST /auth/reset-password           | token, newPassword        | 204, one use, 20 minutes; all sessions revoked      |
| POST /auth/change-email             | newEmail, currentPassword | Authenticated; 202, confirmation at the new address |
| POST /auth/confirm-email-change     | token                     | 204; all sessions revoked                           |
| POST /auth/request-account-deletion | email                     | Generic 202                                         |
| POST /auth/confirm-account-deletion | token                     | 204; email-confirmed account erasure                |

Forgot/verification/deletion requests return the same generic response for unknown
addresses. Per-IP and per-email budgets return 429/Retry-After or suppress excess
email while retaining the generic response. Development messages are captured by Mailpit.

Email links use URL fragments and same-origin pages under `/account/`. The app's
public deletion link works without installation. Configure PUBLIC_APP_URL on the server;
never construct account links from an untrusted request Host header.

## Account and clinical flows

`PUT /users/{ownId}` changes profile fields only. Direct email changes return 409;
use mailbox confirmation. `PUT /users/{ownId}/password` requires currentPassword and
newPassword. Roles, active status, password hashes and server timestamps are rejected
as unknown profile fields. Passwords must fit within 72 UTF-8 bytes, not merely characters.

`POST /api/doctor-applications` submits licenseNumber, specialty and optional hospitalName/bio.
A patient/caregiver-to-professional role change revokes sessions, so sign in again.
An already-pending doctor can submit/update credentials without being logged out.
Pending applicants cannot prescribe.
An administrator reviews the latest application revision, and an approved clinician
signs in again. Approval alone does not grant a patient's records.

The clinician requests `/api/doctor-patient-relations`; the patient accepts/rejects or
revokes that relation. A caregiver requests `/caregivers`; only the patient grants
acceptance and alert opt-in. Caregiver access is read-only and follows live consent.

Create a complete treatment with `POST /api/treatments`, including a stable eventId,
patientId, startDate, optional endDate/diagnosis, and medications with dosage/instructions
and schedules. It commits atomically. Retry the same event and payload after a network
failure; changed content with an existing event ID returns 409.

Use `/api/dose-occurrences` for scheduled doses and `/{id}/confirm` with a stable eventId
for patient confirmations. Keep queued events pending until acknowledged; a permanent
rejection needs review. Never synthesize hardware confirmations or adherence percentages.
Calculated adherence is `/api/adherence-summary`; legacy manual reports remain distinct.

Existing collection arrays accept bounded limit/offset. Handle 400 invalid input,
401 reauthentication, 403 denied access, 404 missing resource, 409 state conflicts,
413 request size and 429 throttling. Do not display raw server diagnostics to users.

## Complete treatment and device reads

`GET /api/treatments?patientId=...&status=active&limit=20&offset=0` returns prescription
pages with patient/doctor names and complete medication children. Each child includes
active, assignable and schedules with ISO weekday values. This prevents independently
paged medication lists from dropping children. Use `/patients/by-user/{userId}` for
that patient's actual timezone; do not search only the first profile page. Arrays
remain bounded and scoped to live consent. `GET /api/box-compartments?boxId=...` applies
the box filter before pagination. See [hardware protocol](hardware_protocol.md) for
single-use pairing, physical slot bounds and separate device authentication.

`GET /api/push-devices/capabilities` reports whether the server enables remote push.
Register an Expo token with `POST /api/push-devices` and `{token,platform}` after
permission; it binds to the current verified session. Never log or export the opaque
token. GET returns registration metadata only, DELETE /{id} removes an owned binding,
and DELETE on the collection removes this session's bindings. The server rechecks
session/consent/current dose state before sending generic notifications. Push receipt
acceptance is not proof of display or ingestion. Development defaults to disabled push.

## Local doctor-onboarding smoke check

With the local API and Mailpit running, Node 24 can verify the complete pending
registration/verification/submission flow and the approval guards:

```bash
MAILPIT_ORIGIN=http://127.0.0.1:18025 \
node --experimental-strip-types ops/smoke_doctor_onboarding.mjs
```

Use your configured `MAIL_UI_PORT` (the default is 8025); `SMOKE_API_ORIGIN` can
override the API origin. Both origins must be loopback HTTP. The check creates one
synthetic account, reads only its own test emails and erases that account through
mailbox proof. It does not approve a doctor or change existing accounts.
