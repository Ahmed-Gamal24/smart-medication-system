# Patient sharing and prescription choices

Behavior introduced in mobile 0.3.0 and retained in 0.8.0. Migration and test details
below are historical checkpoints; see [the current release](releases/0.8.0.md) for
publication and [the mobile guide](../mobile/README.md) for current navigation.

## Simple user journeys

1. The patient opens **My sharing QR** from Today or My space. The doctor or caregiver
   opens **Add a patient → Scan patient QR**, then explicitly sends the prepared request.
2. The patient approves or declines in **My space → Doctors and family**. Scanning alone
   discloses no record and grants no permission. Revocation follows existing access rules.
3. A doctor's new prescription appears under **My medicines → My prescriptions**.
   Its medicines and instructions are readable immediately, with **Reminders off**.
4. The patient opens that prescription's **⋮ → Turn medicines into reminders**, reviews
   the choice and confirms. Phone notification/exact-alarm setup is requested as needed.
   Selection is saved on the server; denial of a phone permission is reported separately.
5. The same menu can stop reminders for only that prescription, or **Share → PDF**.
   The operating system lists installed compatible apps; WhatsApp appears when available.

Patient medicines and clinical instructions remain available even when reminders are off.
Search controls appear when lists have enough items to need them. The care-team page
shows a QR shortcut rather than a large code ahead of incoming requests. Doctors open
prescriptions from each accepted patient's treatment record. Pending connections use a short request
reference while continuing to withhold the patient's name before approval.
Doctor/caregiver views are read-only for the patient's reminder selection. Clinical
prescription editing retains the existing prescribing-doctor rules. Personal reminder
creation is already an explicit patient choice and therefore starts selected.

## QR contract

`smartmedication://patient/<UUID>` is the complete payload. The parser also accepts a
plain UUID for pasted/manual entry. It rejects arbitrary URLs, extra paths, query strings,
fragments and oversized payloads. The QR contains no name, medication or authorization
secret. The existing app scheme is unchanged. Scanning uses the camera only on the scan
screen and latches the first code until retry/back. A denied camera permission still
allows manual entry. Do not treat possession of this locator as consent.

## Reminder API and migration

`Treatment` responses include `remindersEnabled: boolean`.

```http
PUT /api/treatments/{prescriptionId}/reminders
Authorization: Bearer <verified patient token>
Content-Type: application/json

{"enabled": true}
```

Response: `{prescriptionId, enabled, enabledAt}`. Repeating the same selection is
idempotent. Only the verified patient owner may write; another patient receives 404,
and clinical/admin/caregiver roles cannot make the choice. Empty/invalid bodies receive
400. Enabling a stopped/expired or solely as-needed course receives 409. Future courses
are allowed, with the original course dates and medicine durations respected.

V15 adds `prescriptions.reminders_enabled` (default false) and `reminders_enabled_at`.
Existing personal plans are selected, existing doctor prescriptions are unselected,
pending occurrences for unselected courses are cancelled, and unsent related push jobs
are cancelled. Completed dose history and prescription/medicine rows are preserved.
The consent columns are not writable through legacy JPA clinical entities.

Selection takes the same per-patient dose-planning lock and records an audit event.
Enabling starts at the selection instant: it creates no fabricated historical misses.
No prescription, medicine or schedule is copied. Disabling cancels all pending
occurrences and unsent linked jobs. Planner, reminder snapshots, lifecycle processing
and push eligibility all enforce selection; caregiver alerts follow selected courses.
A queued job rechecks eligibility before sending. A notification already delivered to
an OS or push provider cannot be recalled by an API operation.

The selecting phone clears old local alarms before refreshing after opt-out. Other
devices replace their cached plan on an online foreground refresh. An offline phone
cannot learn a remote change until reconnection. Deploy backend V15 with mobile 0.3.0
and open the updated app online to replace old automatic snapshots. Recurrence does
not require daily app opening once a selected plan has been saved with permissions.
Existing Android/iOS delivery limits are documented in [medication reminders](medication_reminders.md).

## PDF export

The app fetches the currently authorized full prescription and treatment timezone,
then renders self-contained HTML locally with a bundled Arabic font. Patient-controlled
fields are HTML-escaped; external scripts, fonts and images are blocked. Export includes
patient, prescribing doctor or patient-reported source, diagnosis, course dates, all
medicines, dose instructions, weekday/AM/PM schedules, medicine end dates, record ID and
export time. Personal plans are explicitly labeled as patient-entered. The PDF is a
copy of the record and carries no digital signature.

No public document URL or conversion server is created. The app checks the account
session before sharing. Temporary PDFs are stored in application cache and retained
while the receiving app reads them; files older than 24 hours are removed at the next
export. OS cache cleanup can remove them earlier. Shared copies belong to the recipient
and are not revoked with a clinical sharing relationship. Cancellation of the share
sheet does not change the prescription or reminder preference.

Native print/share modules require an updated installed build; this action is not
supported by the disposable web review. iOS source/export verification does not replace
an iOS device test. The camera's physical scan and receiving-app handoff should also be
checked on the actual phones used for release.
