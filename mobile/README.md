# Smart Medication mobile

React Native / Expo SDK 58 with TypeScript. The app includes patient daily doses,
secure offline confirmations, treatments, patient-controlled caregiver/doctor sharing,
notifications, local reminders, professional applications and account/session security.
Patients have a getting-started checklist, editable patient and emergency-contact details,
and four weeks of dose history with daily status filters and server-calculated weekly
summaries. Treatment cards support status filters and expandable medication instructions.
Doctors can create complete treatments with multiple medications/times, selected weekdays
or as-needed schedules atomically after patient consent. Patients pair a provisioned
physical box by QR or manual temporary code and assign active medications to its
verified physical compartments. Inbox/treatment/care-team/box lists expose pagination.

## Development

Use Node 24, then:

```bash
cd mobile
npm ci
cp .env.example .env
npm start
```

Start the backend with the root Compose instructions. Android emulators reach the
host API at `http://10.0.2.2:8080`. For a phone, use your computer's LAN IP and allow
port 8080 on your trusted development network. An iOS simulator can use localhost.
The phone must be able to reach the configured origin. Docker imposes no mobile
framework restriction. Native tokens stay in SecureStore, never in `.env` or a public
Expo variable. Development email links are visible in Mailpit at localhost:8025.

The app supports English and Arabic text/layout. Test both on physical Android and
iOS devices before release. Web is not currently a supported deployment target.
For QR scanning, native reminder testing and remote push integration, use a development
build with the required platform notification configuration; Expo Go has limitations.

## Patient experience

On **Today**, the setup checklist links to email verification, patient timezone setup,
and clinician consent. Treatment is created by an approved clinician after the patient
accepts their request. **Care team → Share my patient ID** opens the native share sheet
with the patient's ID and consent instructions. It grants no access by itself; the
recipient submits a request and the patient accepts or rejects it. Invitation links/QR
codes are a future improvement. Reminders and the physical box are optional.

**Account** edits timezone, birth date, sex, blood type, medical history and emergency
contact details. Only timezone is required. Saving requires verified email; blank optional
fields clear the stored value. The emergency contact is informational, not an automatic
calling or emergency-dispatch feature. A timezone change affects future doses while
preserving completed history.

**Today → View dose history** opens four seven-day pages ending today, using the patient's
timezone. Each day has separate status filters and a read-only list of synchronized
records. The weekly summary comes from the API after that week's doses are materialized;
pending and cancelled doses do not contribute to its percentage. An empty denominator
displays no percentage. Locally queued confirmations appear only after server acceptance.
Daily lists warn when the API's 500-record limit may omit records. The Android Back button
returns from history to Today. Caregiver history remains the existing daily view.

**Treatment** filters all/active/completed/cancelled courses. Expand a card to see the
complete medication instructions, selected weekdays, as-needed guidance and treatment
notes. Dates are calendar dates and do not shift with the device timezone.

These changes are source-level improvements. The previously generated preview APK does
not update automatically; rebuild and install it before testing the new screens.

## Verification

```bash
npm run typecheck
npm test
EXPO_PUBLIC_API_URL=https://api.your-domain.example npm run bundle
```

Tests exercise refresh concurrency, sign-out/account-switch races, user-scoped offline
retries and complete treatment payload validation. The actual client was also exercised
through verification, clinician approval, consent, prescribing, queued confirmation/replay
and account deletion against the production-profile Java 21 image with isolated data.
The Android export validates JavaScript/Hermes bundling; it is not a signed installable
APK/AAB and does not replace physical device tests. API authorization and clinical
flows are tested by the Java integration suite against a disposable PostgreSQL server.

For an additional real HTTP check against a local disposable API and Mailpit (both must
already be running), use Node 24 from the repository root:

```bash
node --experimental-strip-types mobile/integration/patient-profile-flow.mjs
```

The script accepts loopback HTTP origins only. It creates a synthetic patient, verifies
its email through Mailpit, checks profile create/update/clear and empty-history requests,
then erases that account through email confirmation. It does not erase other accounts
or read their messages. `SMOKE_API_ORIGIN` and `MAILPIT_ORIGIN` override the local ports.

A queued confirmation is displayed as pending until the server acknowledges it.
A rejected confirmation remains available for review; never silently replace its event
ID or claim it was synchronized. Offline confirmations must sync within seven days.
On an ambiguous refresh network failure the app asks for sign-in again rather than
replaying a possibly consumed refresh token. The queue stays scoped to its account.

Local notification content is generic. Reminders are scheduled for the next 24 hours
when enabled, refreshed when the app returns to the foreground, and cancelled on confirmed doses/sign-out; they do not provide a reliable
server push channel or automatically update while the app is closed. Remote push uses an opt-in, session-bound Expo registration only when both the server
and EAS build are configured; local and remote modes are kept separate. Provider
receipts are checked by the server. Physical hardware integration must still be tested
on real firmware using the protocol in `docs/hardware_protocol.md`.

## Release preparation

`eas.json` separates development, internal preview and production. Preview APKs use
an HTTPS staging API; ordinary development clients can use the local HTTP origin. Production refuses
to build without an HTTPS `EXPO_PUBLIC_API_URL` and a permanent `MOBILE_APPLICATION_ID`.
Set those in your EAS environment and use your organization's Expo project ID and
platform publisher accounts. Public Expo variables contain no backend signing keys,
database credentials, encryption keys, SMTP credentials or administrator passwords.

Replace/approve the template launcher artwork, validate the operator's published privacy
policy and retention terms, and test deletion through the public web flow before store
submission. The public deletion page lives at `/account/delete-account.html` on the API
origin, or a separately configured `EXPO_PUBLIC_ACCOUNT_ORIGIN` with the same routes.
Do not submit to a store until the release gates in `docs/production_readiness.md` pass.

Dependency review found unpatched upstream advisories affecting build tooling in
node-forge and braces (see `docs/mobile_dependency_review.md`). The patched UUID
version is pinned by an override. Recheck advisories before every release; do not
use `npm audit fix --force` to downgrade Expo to an incompatible SDK.

The included Expo template LICENSE retains its upstream notice; it does not choose a
licence for this project. Review third-party notices and final artwork before publishing.
Camera access is requested only when scanning a pairing QR; microphone access is disabled.
The app scans the temporary code only and does not save or upload photos.

## Installable previews

See [mobile_preview.md](../docs/mobile_preview.md) for a signed Android APK that runs
without Metro or an Expo account. HTTPS staging and explicit local test builds have
separate package identities and transport policies. The manual Android preview CI
workflow generates verified APK/checksum/metadata artifacts without store credentials.

Run `./ops/smoke_mobile_api.sh` from the repository root (Node 24, Java 21, Docker) to
repeat the actual mobile client clinical journey against its own disposable API/database.
It does not use your local PostgreSQL database or contact real email/push providers.
