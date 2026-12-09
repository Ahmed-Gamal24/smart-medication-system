# Security and access contract

The server checks the current account, role, email verification, session and security
version on every authenticated request. JWT possession alone does not retain access
following revocation. See [authentication flows](auth_frontend_guide.md) and
[production operations](production_readiness.md) for request examples and rollout rules.

| Resource | Readers | Writers |
| --- | --- | --- |
| Accounts and credentials | Current account | Current account; mailbox proof for email changes and deletion |
| Patient profile and treatments | Patient, accepted caregiver, currently approved and consenting clinician | Patient profile: patient; treatment: approved issuing clinician with current patient consent |
| Dose occurrences and calculated adherence | Same patient readers | Server generates outcomes; patient explicitly confirms; a bound hardware credential can explicitly confirm its assigned compartment |
| Legacy dose records | Authorized patient readers | Patient; canonical occurrence records cannot be rewritten through legacy routes |
| Smart boxes, compartments, logs | Patient or accepted caregiver | Patient configures; authenticated hardware supplies telemetry; hardware logs cannot be rewritten by users |
| Caregiver relationships | Participants | Caregiver requests; patient alone accepts/rejects/revokes and grants alert permission |
| Clinician relationships | Participants | Approved clinician requests; patient alone grants/revokes consent |
| Notifications | Recipient | Server creates; recipient changes read state or deletes |
| Push registrations | Current user | Current verified user/session; opaque token stored encrypted, never returned |
| Professional approval, hardware provisioning, audit | Operator | Audited operator actions; no general operator access to medical records |

Administrative API routes are blocked at the example public HTTPS proxy. Operators use
an authenticated private tunnel. Register/login never grants doctor or operator roles.
A dedicated, verified account submits a professional application; a revision-checked
operator review grants approval. Migration V3 downgrades legacy unverified doctor roles
and requires renewed caregiver consent. Do not grant roles with ad hoc SQL.

Access lists are scoped before pagination. Arrays generally accept limit=1..100 and
offset=0..10000. Doctor/patient relationships and treatment pages order by recent
creation with an ID tie-breaker; generic resource arrays use ID order. A foreign
resource returns 403 and a missing resource 404. `GET /api/treatments` returns complete
medication/schedule children per prescription page. Use `/patients/by-user/{userId}`
to retrieve the correct treatment timezone. Neither endpoint grants new access.
Parent and owner IDs are immutable. Accepted caregivers have read access; they cannot
confirm a dose or alter treatment. Revoking a relationship removes access on the next
request. Caregiver alert delivery additionally checks the current alert opt-in.

Access tokens expire after 15 minutes. Refresh tokens rotate and have a 30-day absolute
session deadline. Only hashes are stored. Reuse revokes the entire session, including
new access tokens; clients must serialize refresh. Logout, session revocation, password
changes, confirmed email changes and approval changes invalidate sessions. Password
reset, verification and deletion tokens are one-use and bounded in time. Public email
requests return generic 202 responses. Request and recipient budgets return 429 with
Retry-After and store HMAC identifiers rather than raw email/IP counters.

Profile updates accept fullName, email (unchanged), phone, preferredLanguage and
profilePictureUrl. Privileged fields are rejected. Email changes use the dedicated
mailbox confirmation flow. Password changes require the current password. Passwords
must meet length validation and fit within bcrypt's 72 UTF-8 bytes. JSON bodies are
limited to 256 KiB, including chunked input, and unknown fields return 400.

Errors use sanitized Problem Details: 400 invalid requests, 401 invalid authentication,
403 forbidden, 404 absent, 409 state/idempotency conflict, 413 size and 429 throttling.
Clients must tolerate an empty authentication error body. Responses never expose SQL,
constraint contents, password hashes, session hashes or encrypted delivery secrets.

Hardware uses a separate opaque-credential security chain. User JWTs cannot call
`/api/hardware/**`; device credentials cannot call user APIs. Provisioned physical
slot counts constrain assignments. Pairing requires a single-use ten-minute ticket
issued by the device, followed by a verified patient claim. Unpairing preserves the
old patient's private history and increments the binding revision, preventing an old
offline event from crossing owners. A lid-open event is telemetry, not proof of
medication ingestion. See [hardware protocol](hardware_protocol.md).

Tests run against dedicated disposable PostgreSQL databases. Never point
TEST_DATABASE_URL at a development or production database. The full test commands
and migration adoption process are in [README](../README.md). The CI workflows check
Java 21/PostgreSQL 14 and 18 and the Expo TypeScript/tests/Android export; they do not
deploy or publish the application.

## Doctor directory and legacy profiles

Authenticated directory search with `catalogVersion=2` combines registered practices
and published imported public entries. Registered results require an active approved
doctor who enabled visibility and has a published clinic. Imported listings are not
platform-approved accounts and do not grant clinical access. Older clients without
catalog version 2 receive registered practices only. Public projections omit
licence numbers, email and patient relationships. Profile visibility and each
branch's publication are independent choices. Clinical consent remains separate.

The legacy `/doctors` listing and profile reads also enforce visibility. Own profiles,
administrative reads and an accepted patient's linked clinician identity remain
accessible. Removing that relationship removes this exception. Licence numbers are
returned only to the profile owner or an administrator, including on legacy routes.
The mobile treatment record continues to show its existing prescriber attribution
without requiring a public-directory lookup.
