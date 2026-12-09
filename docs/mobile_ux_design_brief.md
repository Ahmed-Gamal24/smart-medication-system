# دواك — Dawak · complete mobile UI/UX design brief

> Historical requirements/design brief with dated additions. “Current,” proposed
> screens, source paths and implementation gaps below refer to their original stage.
> For today's implemented UI, use [the actual-screen handoff](../product-design/HANDOFF.md)
> and [mobile guide](../mobile/README.md). Publication and unresolved release gates
> belong to [the release record](releases/0.8.0.md) and
> [production readiness](production_readiness.md). This brief is not the current app specification.

Prepared against the current project on 19 October 2026.

Brand update, 5 November 2026: the public name is **دواك / Dawak**, with the tagline
**أدويتك ومتابعتك في مكان واحد.** The approved icon is
`mobile/assets/dawak-icon.png`. Use the identity and exact image documented in
`docs/dawak_brand.md` for subsequent design and implementation work.

Current visual direction, 20 October 2026: `product-design/HANDOFF.md` and the
independent mobile prototype in `product-design/`. The project owner requested a
fresh design rather than further adapting the earlier `design/` reference. See
section 26; earlier visual proposals remain historical, while business rules apply.

Scope update: sections 24 and 25 record the subsequently accepted personal-reminder,
longitudinal-record and simpler interaction requirements. They take precedence over earlier release-scope
restrictions where explicitly stated; it does not relabel proposed capabilities
as implemented backend behavior.

Give this entire document to the design LLM. It is a self-contained design prompt;
repository access is optional. The product rules below describe the current code,
while the proposed navigation and interaction patterns are design requirements to
explore and validate. A generated design still needs usability testing with people.

---

## 1. Your assignment

Act as a senior mobile product designer with experience in accessible healthcare
interfaces, Arabic/English products, and React Native applications.

Design a complete, exceptionally simple mobile experience for **Dawak / دواك**.
Patients and doctors must understand the app even if they have limited experience
with smartphones or health applications. Include the caregiver experience without
making the patient experience more complicated.

We already have a working backend and a functional React Native mobile application.
We are pausing feature development to redesign the experience before continuing.
The existing screens expose too many controls, long forms, and technical details.
You may reorganize the interface substantially while preserving the business rules.

Produce a design specification and a clickable prototype if your tools support one.
If they do not, provide linked screen specifications and detailed wireframes with
interaction annotations. Do not describe a static illustration as an interactive
prototype. Do not implement production application code as the primary deliverable.

Use the following order of importance when making decisions:

1. Correct understanding of medication records, consent, and patient identity.
2. Independent task completion by people with different abilities and backgrounds.
3. Clear navigation and a small number of decisions at each step.
4. Readable, accessible English and Arabic interfaces.
5. Consistent visual quality and realistic implementation effort.

Make reasonable design assumptions and record them. Keep working through all the
requested deliverables; avoid requiring a long discovery questionnaire first.
Explicitly flag unresolved clinical or product decisions instead of inventing rules.

## 2. What the application does

Dawak helps patients follow treatments prescribed by approved doctors.
It brings together medication instructions, scheduled doses, patient confirmations,
dose history, and optional sharing with doctors and caregivers. It can also connect
to a physical smart medication box.

The central patient question is:

> What is my next scheduled medicine, what are its prescribed instructions, and
> how do I record that I have taken it?

The central doctor question is:

> Which patient am I working with, what treatment are they following, what has
> been confirmed, and how do I prescribe a clear treatment plan?

The central caregiver question is:

> Which patient am I viewing, what information have they agreed to share, and
> are there doses whose intake has not been confirmed?

An adherence record reflects confirmations in the system. It does not establish
that medication was physically swallowed. A dose without confirmation does not
establish that the patient did not take it.

This release is a medication-management product. Appointments, payments, pharmacy
orders, chat, telemedicine, diagnosis generation, and automated prescribing are
outside this brief. Do not add them to the primary navigation or prototype flows.

## 3. Users and context

Design for adults with varied education, health literacy, technical confidence,
vision, dexterity, and attention. Include older adults, people taking several
medicines, busy clinicians, and family caregivers. Do not assume every patient is
elderly or unable to use technology.

Assume use on ordinary Android phones, including small screens and intermittent
internet. The final design must also translate to iOS. Arabic and English are
equally important. Arabic screens need a complete right-to-left layout.

Do not assume a patient owns a smart box, has a caregiver, or has notifications
enabled. The core treatment and dose experience must work without these options.

These user descriptions are starting assumptions, not completed user research.
Include a plan to validate them with actual patients and doctors.

## 4. Current implementation and design freedom

The application uses React Native, Expo, and TypeScript. The backend uses Java,
Spring Boot, and PostgreSQL. Native Android previews already run on a real phone;
an iOS release and public production deployment are still pending.

The current patient navigation has six tabs: Today, Treatment, Smart box, Care team,
Inbox, Account. Dose history opens from Today. The doctor has Treatment, Care team,
Inbox, Account. Several screens contain long collections of unrelated controls.

You may change screen organization, names, layouts, and interaction patterns.
Keep existing useful capabilities reachable through progressive disclosure.
Do not assume a new screen requires a new server feature, and do not assume an
attractive new interaction is already supported by the API.

Use these labels in your handoff:

| Label               | Meaning                                                                  |
| ------------------- | ------------------------------------------------------------------------ |
| Existing capability | Supported by the current app/backend, even if its UI needs redesign.     |
| UI work             | Can be built using existing data and operations, with frontend changes.  |
| Integration gap     | Requires an API, platform, provider, or cross-screen integration change. |
| Future idea         | Optional expansion outside the release being designed.                   |

Produce a feature-to-screen matrix using these labels. Never present a future idea
as an existing working capability.

## 5. Roles, access, and consent

### Patient

- Creates a personal account and verifies their email.
- Views their own prescribed treatment, scheduled doses, and history.
- Records their own dose as taken or skipped, subject to server timing rules.
- Edits their own patient profile and treatment timezone.
- Accepts, rejects, or revokes doctor and caregiver access.
- Separately controls whether an accepted caregiver can receive missed-dose alerts.
- Can optionally enable reminders and pair/configure their own smart box.
- Cannot prescribe medication or edit a doctor's prescribed dose or schedule.

### Approved doctor

- Uses a dedicated professional account, with verified email and operator approval.
- Requests access to a patient and waits for that patient's acceptance.
- Reads shared patient information, treatment, and dose/adherence information while
  consent remains active.
- Creates complete treatments for accepted patients.
- Can modify prescriptions/medications they own through existing lower-level APIs;
  a complete treatment-editing mobile workflow still needs design and integration.
- Cannot record a patient dose as taken through the patient's confirmation action.
- Cannot access every patient in the database or edit another doctor's treatment.

### Caregiver

- Registers as a caregiver and verifies their email.
- Requests access and waits for the patient's acceptance.
- Selects among patients who have accepted their request.
- Reads their shared medication schedule, treatment, and dose information.
- Receives missed-dose alerts only if the patient separately allows them and the
  delivery channel is available.
- Can leave a relationship. Cannot prescribe, edit treatment, or confirm doses for
  the patient in this release.

### Pending professional applicant

- Can view application status, account controls, and permitted resubmission actions.
- Cannot access patient records or prescribe while approval is pending/rejected/revoked.
- Sees a clear explanation of what happens next. Do not promise a review deadline
  or support contact that the operator has not established.

### Operator/administrator

Professional review, hardware provisioning, and audit operations exist in backend
administration APIs. A complete administrator mobile UI is outside this assignment.
Do not mix operator controls into patient or doctor navigation. If an administrator
signs into the consumer app, show an appropriate restricted account experience.

### Consent and account rules that must survive the redesign

- Knowing or sharing a patient identifier does not grant access.
- Only the patient accepts or rejects an incoming sharing request.
- Accepted access can be revoked. Remove access and handle open screens gracefully.
- A doctor's professional approval and the patient's consent are separate gates.
- Revoking a doctor does not erase the patient's existing prescriptions.
- Sharing consent is not a blanket permission to change account or profile details.
- Verification is required for protected writes, professional applications, and
  granting consent. Unverified patients can read permitted own-account information.
- Explain why an unavailable action is blocked and provide the appropriate next step.
- The account model uses one current role. Do not invent an instant patient/doctor
  role switch or merge personal and professional accounts.

## 6. Essential product data

Design around these actual concepts. Show human-readable names rather than
database IDs in ordinary use.

| Object                     | Relevant information                                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Account                    | Full name, email, optional phone, role, email verification, English/Arabic preference.                                          |
| Patient profile            | Treatment timezone; optional birth date, sex field, blood type, medical history, emergency-contact name and phone.              |
| Doctor application/profile | License number, specialty, optional hospital and bio; application status and review reason when supplied.                       |
| Treatment/prescription     | Patient, prescribing doctor, optional diagnosis/notes, start date, optional end date, active/completed/cancelled status.        |
| Medication                 | Prescribed name, dosage text, optional instructions, optional duration, active state, schedules.                                |
| Schedule                   | Time and daily/specific-weekdays/as-needed frequency; selected weekdays when relevant.                                          |
| Scheduled dose             | Medication and instructions, scheduled date/time and timezone, status, taken time when available.                               |
| Sharing relationship       | People involved, pending/accepted/rejected/revoked state; caregiver alert permission.                                           |
| Notification               | Title, message, type, timestamp, read/unread state.                                                                             |
| Smart box                  | Optional name, serial, paired state, online state, last-seen time when available, verified physical slot count and assignments. |
| Session                    | Creation/expiry information and revoke action; current data does not include reliable device names or locations.                |

Do not invent structured allergy, vital-sign, pill-inventory, medication-photo,
interaction-checking, or pharmacy-catalog data. Medical history is currently free
text and must not be presented as a complete structured clinical record.

The existing optional sex field stores male/female or no value. Any expanded
identity/clinical data model needs a separate product/API decision; do not silently
collect values that the current model cannot store.

## 7. Proposed information architecture

Use the following as the starting structure. You may propose a better arrangement
with a clear task-based explanation, but do not reproduce six crowded patient tabs.

### Patient: three main destinations

1. **Today** — next relevant dose, the rest of the day's schedule, confirmation state.
2. **My medicines** — active treatment and complete prescribed instructions.
3. **More** — care team, dose history, optional smart box, reminders, profile/settings,
   security/privacy, and help information approved by the operator.

Provide a prominent History entry from Today as well. Notifications can use a
consistently labeled header entry with an unread indicator. Important sharing
requests must also be visible in Care team; do not make them depend on push delivery.

Show a compact, actionable setup prompt only when something important is incomplete.
Avoid a permanent multi-item checklist competing with the next dose on every visit.

### Doctor: three main destinations

1. **Patients** — accepted patients and clearly separated access requests.
2. **Treatments** — own prescribed treatments and a New treatment entry.
3. **More** — professional status/profile, notifications, language, account/security.

Open a selected patient into a dedicated patient context with Overview, Treatment,
and Dose history/adherence sections. Keep patient identity visible throughout
treatment creation. Do not mix data from different patients on one ambiguous screen.

Searching/filtering a loaded patient list is UI work. A complete server-side patient
directory/search endpoint is not currently established. Flag pagination/search
integration needs; never search the public database for unconsented medical records.

### Caregiver: three main destinations

1. **Patients** — accepted patients; each opens a read-only daily overview.
2. **Alerts** — available notifications, with an explicit reminder of their scope.
3. **More** — connection requests, relationship management, language/account/security.

The selected patient's name must remain visible. A multi-patient view must never
make it possible to mistake one patient's schedule for another's.

## 8. Authentication and onboarding screens

Specify these screens and all connecting transitions:

- Language choice or an immediately visible English/Arabic switch.
- Welcome/sign in: email, password, show/hide password, sign in, forgot password,
  and a clear create-account entry. Password managers and paste must work.
- Account creation: full name, email, password, patient/doctor/caregiver choice, language.
  Keep optional profile information out of this form. Explain actual password rules:
  at least eight characters, maximum 72 UTF-8 bytes; avoid invented complexity rules.
- Professional entry: a clearly named path for doctors, with dedicated-account and
  approval expectations explained before application submission.
- Email verification: check inbox, resend, correct address/account controls as
  appropriate, and a way to refresh verification state. Keep response wording generic
  where the API intentionally avoids revealing whether an email exists.
- Forgot/reset password: request email, generic sent state, expired/used link state,
  new password, success, and sign in again.
- Account recovery/verification currently use secure browser pages from email links.
  Do not assume universal/app links or a native OTP flow already exist. Include
  browser-to-app return guidance without assuming automatic handoff.
- Patient timezone setup: propose device timezone, display a friendly city/region
  label, allow correction. Store the underlying IANA timezone without making users
  type it. This picker is UI work. Do not silently change an existing treatment
  timezone when the phone travels or its settings change.
- Optional profile details: allow skipping and returning later.
- First treatment state: explain that an approved doctor creates treatment after
  the patient accepts their request. Give the connection entry and existing options.
- Optional reminders and optional box setup: offer at the relevant moment rather
  than blocking the user's first useful screen.

Public registration accepts patient/caregiver roles and doctor intent (stored as
`doctor_pending`). A verified dedicated
account submits a professional application and becomes doctor_pending; the role
transition invalidates its sessions. Approval also requires signing in again. You
may design one smooth professional onboarding journey around these operations, but
flag orchestration work. Never grant doctor access by choosing a signup button.

Professional application fields are license number, specialty, optional hospital,
and optional bio. The backend does not currently provide a document-upload workflow.
Show pending, approved, rejected, and revoked outcomes, including an available review
reason and only the resubmission actions the state actually permits.

## 9. Patient Today and dose recording

This is the most important part of the design. Give it the greatest attention.

### Information hierarchy

1. A simple heading and today's date in the patient's treatment timezone.
2. A clear next/current dose area: prescribed medication name, dosage text, scheduled
   time, relevant instructions, and status. Long names and instructions must remain
   readable and have an obvious way to show the full text.
3. A primary **I took this dose** action only for an eligible dose.
4. A secondary **Record as skipped** action with a deliberate confirmation step.
5. The rest of today's doses, separated into understandable upcoming/completed groups.
6. A small History entry and any relevant setup or connection information.

When several medicines are due at the same time, grouping may improve readability,
but retain a separate confirmation for each dose. A bulk "take all" operation is
not an established product capability. Do not invent one in the release flow.

### Recording interaction

- The wording describes a record of an action the patient has already taken.
- Make the selected medicine, dosage, and scheduled time clear at the point of action.
- Do not instruct the patient to take a dose early, double a dose, or compensate
  for an unconfirmed dose. Eligibility to record is not clinical advice.
- Protect against double taps and show progress while submitting.
- Show an accepted result clearly, with the recorded status and time if available.
- Distinguish a device-saved pending confirmation from a server-accepted record.
- Do not add a cosmetic Undo action that cannot reverse the server record safely.
  Correction/undo needs a separate API and clinical workflow decision.
- History is read-only in the current mobile product. Retrospective timestamp entry
  and editing completed records are not established mobile flows.

### Actual dose states

| Server state | Meaning the interface must preserve                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------ |
| pending      | A scheduled occurrence without a completed confirmation; it may be upcoming or currently due.          |
| taken        | A taken confirmation classified within the server's configured timing window.                          |
| late         | A taken confirmation classified after that window.                                                     |
| missed       | The confirmation window passed without a confirmation; the patient may still be eligible to record it. |
| skipped      | The patient explicitly recorded the dose as skipped.                                                   |
| cancelled    | The occurrence is cancelled and cannot be confirmed.                                                   |

Use plain-language labels without changing these meanings. "Not confirmed" may be
more accurate patient-facing wording for missed than an accusation that the person
did not take their medication. Explain details on demand.

The existing server permits confirmations for pending/missed occurrences up to one
hour before their scheduled time, and rejects occurrences scheduled more than seven
days ago. Taken timestamps have additional validation. The current default grace
period is 60 minutes, but it is configurable. Do not let the UI independently decide
that a dose is taken/late/missed or hard-code timing as medical guidance.

If an eligible occurrence is older or not currently confirmable, explain why the
action is unavailable. Do not show a working-looking button for completed/cancelled
or too-early doses. Refresh if state changes on another device or the physical box.

### Required Today variants

- Loading; connection error; retry; no treatment yet.
- Active treatment with no scheduled doses today.
- Future treatment that has not started; as-needed medicines only.
- One due dose; several due together; a long list; next dose later today.
- All scheduled doses recorded; doses not confirmed; cancelled occurrences.
- Unverified email or incomplete timezone setup.
- Pending offline confirmation; synchronization failed; session expired.
- Notification permission denied; optional box offline without blocking medicine use.

Empty states must explain their cause. "Nothing here" is insufficient, and an empty
schedule must not incorrectly celebrate that all doses were taken.

## 10. Offline behavior and synchronization

The existing app has a secure account-scoped confirmation queue. It does not provide
complete offline access to every screen or promise a cached treatment will be present.
Design an honest limited offline experience.

- A confirmation saved on this device is visibly **Waiting to sync**.
- Server-accepted history and adherence totals do not include queued items yet.
- Show the number of pending items and provide an understandable details/retry route.
- Do not require a technical synchronization screen for every normal confirmation.
- Background behavior is limited; retries occur through the app's available lifecycle.
- Some errors can retry automatically; conflicting or permanently rejected records
  need explicit review. Show the affected medicine/time where available, rather than
  raw UUIDs, HTTP codes, or generic technical text. Enriching queue display metadata
  requires frontend work; the current queue does not store medication labels.
- Do not silently discard a failed record, create a new event to force acceptance,
  or instruct the patient to take the medicine again because syncing failed.
- Confirmations must reach the server within the existing seven-day window.
- The current local queue holds at most 40 entries per account. Design a clear
  capacity-reached state with synchronization/review actions; never show a new
  confirmation as saved if it could not be queued.
- Explain the consequence before discarding an unsynchronized local entry.
- Reauthentication or switching accounts must not expose another account's queue.
- A phone/box duplicate or changed record may return a conflict: refresh and explain
  the current known state without overwriting it or claiming success incorrectly.

## 11. Medicines, treatment details, and history

### My medicines

- Default to active medicines/treatments; keep past/completed/cancelled courses in
  a secondary filter or separate history area.
- Medication rows show name, prescribed dosage, and understandable timing.
- Details show complete instructions, selected weekdays, start/end dates, optional
  duration, prescribing doctor's name, and diagnosis/notes when actually available.
- Preserve inactive-medication and completed/cancelled labels.
- Explain as-needed instructions without generating automatic scheduled doses for
  as-needed schedules. Do not invent a PRN dose-recording control in this release.
- Do not infer meal rules, pill counts, strength, or clinical advice from a drug name.
- Patients and caregivers have read-only prescribed treatment views.
- Calendar start/end dates must not shift when converted between device timezones.

### Dose history and adherence

The current patient mobile history provides the last 28 calendar dates in four
seven-day windows, with day selection and status filters. It displays synchronized
records and server-calculated weekly summaries. The schedule API currently permits
at most eight dates per request, within the past 31 days and next seven days, and
returns at most 500 occurrences per request. The summary endpoint has a different
range limit; it does not itself ensure all occurrences have been generated.

Design a simple weekly/day navigation experience within the existing scope. A
longer history, unrestricted calendar, export, or fully paginated occurrence browser
must be marked as an integration gap. Do not silently imply complete unlimited data.

Show scheduled time, medicine, dosage, status, recorded intake time if present, and
instructions on demand. Default filters should be simple; advanced filters can open
in a sheet rather than making seven equal controls compete at the top.

Use the canonical server summary:

- Evaluated = taken + late + missed + skipped.
- Confirmed percentage = (taken + late) / evaluated × 100.
- Pending and cancelled occurrences do not count in that denominator.
- An empty denominator means no percentage; display an explanatory empty state.
- Do not calculate totals from a truncated list or include queued local entries.

Prefer a clear count such as "8 of 10 recorded as taken" before a complex chart.
Any graph needs text equivalents and meaningful labels. Treat adherence as recorded
behavior, not a clinical outcome, risk score, or a competition.

The caregiver currently has a read-only daily patient view. Doctor/caregiver weekly
summary screens can use authorized APIs but need frontend integration; label that work.

## 12. Care team, requests, and sharing

Design a Care team overview with separate Doctors and Caregivers sections, understandable
relationship states, and a clearly visible Requests area when action is needed.

The current connection method is:

1. The patient shares their patient ID using the phone's native share sheet.
2. An approved doctor or caregiver enters/pastes that ID and submits a request.
3. The patient sees who is requesting access and accepts or rejects it.
4. Accepted access can later be revoked by the patient.

Replace raw IDs on everyday lists with names. Keep the existing identifier available
in an intentional sharing/details flow with copy/share and input validation.

Patient invitation QR codes, short invitation codes, and invitation deep links would
improve this experience, but are not currently implemented. You may show a separate
proposed invitation flow labeled **Integration gap**, with identity/consent and expiry
requirements, alongside the release-compatible ID flow. Do not conflate a patient
invitation with the existing hardware-pairing QR code.

Before the patient accepts, explain what the requester can read/do. Keep doctor
clinical access distinct from caregiver read-only access. Explain that revocation
ends access and does not delete the patient's retained treatment records.

Caregiver missed-dose alerts are a separate patient-controlled permission, defaulting
off when a relationship is first accepted. Caregivers cannot grant it to themselves.

Handle rejected/revoked requests, duplicate requests, invalid identifiers, unverified
accounts, no connections, request pending, loading, pagination, and access lost while
a screen is open. Do not expose medical information in a pending request preview.

## 13. Doctor workflows

### Patient list and patient overview

- Separate accepted patients from pending requests.
- Show the patient name and available, appropriate identifying details to reduce
  mistaken selection. Do not invent a hospital medical-record number or require a photo.
- Keep the selected patient visible in every clinical screen and the final review.
- Overview includes available profile information, active treatment, and clearly
  labeled confirmation/adherence information with the period and last refresh context.
- Show missing information as missing. Do not turn absent structured allergies into
  "No known allergies" or interpret free-text history as a verified diagnosis list.
- Show an access-request flow if there is no accepted relationship.
- If consent or approval is lost, stop protected actions and explain the next step.

### New treatment: guided workflow

Design a short step sequence, adapting grouping if tests show a simpler arrangement:

1. **Patient and dates:** patient, start date, optional end date, optional diagnosis.
2. **Medicines:** name, prescribed dosage text, optional instructions, optional duration;
   add another medicine without displaying ten empty forms.
3. **Schedule:** daily, selected weekdays, or as needed; use native time pickers,
   clear weekday choices, and multiple times when applicable.
4. **Review:** patient identity, timezone context, all medication/dose/instruction
   details, dates, and schedule; each section has an Edit action.
5. **Save result:** explicit success or recoverable failure; prevent duplicate submission.

Keep entered values when moving back or after validation/network errors. Warn before
discarding meaningful unsaved work. Persistent local drafts across restarts and
account changes are additional work and must not be assumed.

Current creation constraints:

- One complete treatment request creates 1–10 medicines atomically.
- Each medicine has 1–6 schedules with unique times within that medicine.
- Name and dosage are required; both have 255-character API limits.
- Medication instructions are optional, up to 4,000 characters.
- Optional duration is an integer from 1 to 3,650 days.
- Specific-weekday schedules require at least one day; other frequencies do not
  accept weekday selections. Weekdays map Monday=1 through Sunday=7 internally.
- End date, if present, cannot precede start date.
- Diagnosis is optional, up to 255 characters.
- The combined create command currently has no prescription-level notes field;
  notes exist in the broader prescription model/read view. Adding notes to this wizard
  needs integration rather than silently dropping the value.
- The current as-needed schedule record still contains a time, but it does not
  generate scheduled dose occurrences. Flag how to simplify that legacy field
  rather than presenting it as a mandatory time to take an as-needed medicine.
- Medication names/dosages are entered by the clinician; no verified drug catalog,
  prescribing suggestions, interaction checks, or dose calculator is established.
- Idempotent retries must preserve the same logical operation; ambiguous network
  outcomes must not encourage creating a second treatment.

Native controls and sensible input formatting are UI work. Do not silently choose
a clinical dosage, treatment end date, as-needed frequency, or patient's timezone.

### Existing-treatment changes

Design the intended review/edit/cancel experience as a separately annotated extension.
The backend has individual prescription/medication/schedule operations, while the
complete mobile editor and an atomic aggregate update contract are not implemented.
Record the required integration and consistency decisions. Never imply that editing
several medicines/schedules is already an all-or-nothing operation.

Do not offer editing for another doctor's prescription. Completing/cancelling a
course must explain its effect on future schedules while preserving completed history.
Avoid a hard-delete treatment action as the main clinical workflow.

## 14. Notifications and reminders

Design an Inbox/Notifications list with read/unread states, timestamps, empty/loading/
error states, and a clear Mark as read action. It is an in-app notification feed,
not a doctor-patient chat system.

Opening a notification to the relevant dose/request/patient is desirable but requires
routing work; the current inbox does not establish complete contextual deep linking.
Flag missing record metadata and safe fallback destinations.

Ask for notification permission at the relevant moment, explain the purpose, and
allow refusal. Show permission-denied recovery without repeated intrusive prompts.
Do not show an enabled toggle when the platform/provider is unavailable.

Existing local reminders cover only a rolling next-24-hour window, refreshed when
the app becomes active; currently at most 40 upcoming reminders are scheduled.
They are cancelled on confirmed doses/sign-out. Remote push requires server and
native-build/provider configuration and explicit opt-in. The current implementation
keeps local and remote modes separate to avoid duplicates.

Do not promise continuous background reminders or guaranteed delivery. Show the
actual configured mode and useful recovery actions. Full snooze, quiet-hours,
per-medication notification preferences, and persistent background rescheduling are
not established features; label them separately if proposed.

Lock-screen content should be generic and avoid exposing medication names, diagnosis,
or another person's health information. In-app details require the appropriate access.
Some current server messages are English; complete Arabic notification content needs
integration and must not be assumed from the translated interface alone.

## 15. Optional smart-box experience

Keep box setup out of the critical path for people who do not own hardware.
Offer a clear **Set up my smart box** entry from More and a compact status only
when a box is connected and the information is relevant.

Design these steps and screens:

1. Explain that a compatible, provisioned physical box is needed.
2. Ask the user to initiate pairing physically on the box; do not invent exact
   button names, Bluetooth discovery, or Wi-Fi setup that firmware has not defined.
3. Scan the box's temporary QR code; request camera permission only here.
4. Offer manual entry as a fallback: the current ticket is 22 characters, not a
   six-digit OTP. It expires after ten minutes and is single-use.
5. Optional box name, pair action, progress, success, or specific recoverable failure.
6. Box overview: friendly name, paired/online/offline state, available last-seen time.
7. Compartment overview matching the device's verified physical slot numbers.
8. Assign an eligible prescribed medicine to a selected compartment; review before
   saving and provide a clear way to remove the assignment.
9. Unpair with a consequence confirmation and instruction to clear medicine before
   transferring hardware. Retain private history for the previous owner.

Physical devices may have 1–64 slots. Do not invent slots or display a fixed four-slot
box as the only possible hardware. Assignment options come from eligible active,
unexpired treatment medicines; future-start courses may be loaded in advance.

The app does not currently provide remote dispensing, quantity tracking, guaranteed
locking controls, or a fully designed remote open/close function. A slot's stored
lock flag is not proof that the physical lock has just actuated.

Most importantly, opening a compartment does not mean the dose was taken. A deliberate
human confirmation is required. Online/offline is based on server heartbeat state,
not a guarantee that a reminder was seen or medication was taken. Firmware still
needs real-device validation.

Cover invalid/expired/used tickets, permission denial, no eligible medicines,
unavailable slot manifest, stale pairing, offline box, and connection errors.

## 16. Profile, settings, security, and privacy

Split the current long Account page into short, clearly named subpages.

- **Personal details:** account name/contact information supported by the relevant
  update operations; do not combine ordinary profile edits with email security changes.
- **Patient details:** timezone and optional birth date, sex field, blood type,
  medical history, emergency-contact name/phone. Only timezone is required in this
  profile. Clearing an optional saved value must have the intended effect.
- **Language:** English/Arabic, immediately understandable in either language.
- **Reminders:** actual capability, permission status, available local/remote mode.
- **Care team:** requests, accepted connections, consent/alert settings.
- **Security:** change password, change email, active sessions, sign out, sign out all.
- **Privacy:** published policy when configured and account deletion.
- **Professional account:** application/profile status only on the relevant path.

Emergency-contact details are informational. There is no automatic emergency calling,
dispatch, monitoring center, or guaranteed caregiver response. Do not imply one.

Changing timezone affects future planning while completed history stays intact.
Explain this before saving a change. Friendly timezone labels must retain the actual
stored zone; device travel must not silently move the prescribed schedule.

Password change requires the current password and ends existing sessions. Email
change requires the current password and confirmation at the new address; it does
not immediately replace the old address. Confirmation ends sessions. Design the
sign-in-again and pending-email states clearly.

Active sessions can be revoked. Show the metadata actually available; do not invent
"Ahmed's Samsung in Cairo" from a creation timestamp. Handle revoking the current
session and failed sign-out without making another account's data visible.

Account deletion currently uses a public browser flow with email confirmation.
Explain the consequence, email step, and expired/used-link cases. Do not present
a one-tap native deletion as implemented. Any retained-data explanation must use
operator-approved policy; do not invent legal retention periods.

Separate destructive actions from normal navigation and require meaningful
confirmation for revoking sharing, unpairing, discarding unsynced data, or deleting
an account. Do not add confirmation dialogs to every harmless action.

## 17. Visual design and accessibility requirements

Choose a calm, readable visual direction suitable for health information. The current
app uses teal and off-white; these may inform the palette but are not fixed branding.
Avoid decorative dashboards, dense metrics, tiny charts, generic stock-doctor artwork,
or large greetings that push the next dose below the fold. Do not require new
illustrations to make a screen understandable.

Provide design tokens for color, typography, spacing, radii, borders, elevation, icon
size, touch targets, and component states. Explain how each supports readability.

- Use at least 48 × 48 logical units for primary interactive touch areas, targeting
  comfortable spacing and 52–56-unit main buttons where practical. This is a product
  target informed by Android accessibility guidance, not a claim that all platforms
  use identical physical units.
- Aim for body text around 18 scalable units as a starting design choice, then verify
  density and readability. Important medication information must not use tiny text.
- Support system font scaling, including testing at 200%, without clipping instructions
  or hiding actions. Do not shrink text automatically to force a layout to fit.
- Use at least 4.5:1 contrast for normal text and 3:1 for large text; provide adequate
  contrast for essential control boundaries and meaningful icons. Validate final pairs.
- Never use color alone for status, required fields, errors, or selection.
- Pair important icons with visible labels. Avoid gesture-only essential actions.
- Provide screen-reader labels, logical focus/reading order, selected/disabled/busy
  semantics, and appropriate announcement of results/errors.
- Keep keyboard focus visible; fields/actions must remain reachable above the keyboard.
- Prefer familiar native date/time selection, clear labels, inline validation, and
  errors next to fields. Placeholders are examples, not the only field labels.
- Make the primary action obvious; subordinate actions should not look equally urgent.
- Support small screens, long Arabic strings, long medicine names, and safe areas.
- Respect reduced-motion preferences. Do not rely on animations for comprehension.

Accessibility references:

- [Android: make apps more accessible](https://developer.android.com/guide/topics/ui/accessibility/apps)
- [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/)

Use these as design and testing guidance. Do not claim accessibility compliance from
mockups alone; native TalkBack/VoiceOver and real-device verification remain necessary.

## 18. English, Arabic, and microcopy

Use familiar, concise language. Prefer "Medicine", "Doctor", "Care team", and
"Waiting to sync" over database or infrastructure terminology. In clinician views,
professional terms can be used when they improve precision.

Provide real English and Arabic copy for the core screens and reusable messages.
Arabic below is a starting draft for review by Arabic-speaking users:

| Purpose              | English              | Arabic draft            |
| -------------------- | -------------------- | ----------------------- |
| Patient home         | Today                | اليوم                   |
| Medicines            | My medicines         | أدويتي                  |
| Secondary navigation | More                 | المزيد                  |
| Doctor home          | My patients          | مرضاي                   |
| Care team            | Care team            | فريق الرعاية            |
| Taken action         | I took this dose     | تناولت هذه الجرعة       |
| Skip action          | Record as skipped    | تسجيل عدم تناول الجرعة  |
| Pending queue        | Waiting to sync      | بانتظار المزامنة        |
| Not confirmed        | Intake not confirmed | لم يُؤكَّد تناول الجرعة |
| History              | Dose history         | سجل الجرعات             |
| Permission           | Allow access         | السماح بالوصول          |
| Revoke permission    | Stop sharing         | إيقاف المشاركة          |

Mirror navigation structure and directional icons appropriately. Keep emails,
identifiers, phone numbers, and Latin drug names readable with correct bidirectional
handling. Do not mirror every nondirectional icon.

Support localized dates/times and a deliberate numeral policy tested with users.
Preserve medication names and prescribed instructions exactly as entered; do not
machine-translate clinical content or change a dose unit automatically. The interface
can translate labels around that content.

Provide message patterns for validation, verification, permission denial, no data,
request pending, access revoked, connection failure, unsynced record, conflict,
and successful completion. Keep wording respectful and specific; do not shame
patients for missed confirmations or reward them with misleading clinical claims.

## 19. Required screen inventory and state coverage

Create a numbered screen inventory and link it to user flows. At minimum cover:

| Group              | Screens/flows                                                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Shared entry       | Language/welcome, sign in, registration, verification, forgot/reset password, expired links.                                     |
| Patient setup      | Timezone, optional patient details, first-treatment/connection guidance, reminder invitation.                                    |
| Patient daily use  | Today, dose details, taken result, skip confirmation/result, next/all-recorded/no-schedule variants.                             |
| Patient record     | Medicines, treatment details, weekly/day history, summary, filters.                                                              |
| Sharing            | Care team, patient-ID sharing, incoming request details, accept/reject, revoke, caregiver alert permission.                      |
| Doctor access      | Professional application/status, accepted patients, pending access requests, patient overview.                                   |
| Doctor prescribing | Guided creation steps, review/edit-before-save, save progress, success, ambiguous/error outcome.                                 |
| Doctor extension   | Existing-treatment edit/complete/cancel concepts annotated with integration requirements.                                        |
| Caregiver          | Accepted patients, selected-patient daily overview, treatment details, alerts, leave relationship.                               |
| Hardware           | Box entry/list, physical-pairing guidance, QR/manual entry, permission denial, pairing result, compartments, assignment, unpair. |
| Messaging          | Notification list, read/unread, contextual navigation or safe fallback.                                                          |
| Account            | Profile, patient details, language, reminders, security, sessions, privacy/deletion handoff, sign out.                           |
| Recovery           | Offline queue, retry/review, session expiry, blocked access, revoked consent/approval.                                           |

For each applicable screen, specify loading, empty, populated, error/retry, disabled,
submitting, success, and permission/access states. Use reusable component variants
for repetition; demonstrate exceptional states explicitly. A gallery of ideal
populated screens alone is incomplete.

For each screen provide:

1. Screen ID, intended role, purpose, and entry points.
2. Content order and visible data.
3. Primary and secondary actions, with destination/result.
4. Default, alternate, and recovery states.
5. English/Arabic copy and localization behavior.
6. Data/API dependencies and implementation label.
7. Accessibility and back-navigation/focus notes.

## 20. Prototype journeys and realistic sample content

Use fictional people and explicitly fictional medication examples. Do not use real
patient information, actual credentials, live pairing tickets, or production links.
Medicine names/dose text are UI samples, not prescribing recommendations.

Include a patient with several medicines and a doctor with several accepted patients,
plus pending/rejected/revoked relationships. Include long names/instructions, a
missing optional profile, an as-needed medicine, a completed course, and an offline box.

Demonstrate these connected prototype journeys:

1. New patient registers, verifies through the email/browser flow, sets timezone,
   skips optional fields, shares their patient ID, and accepts a doctor's request.
2. Returning patient finds the relevant dose, records taking it, understands success,
   and later checks history.
3. Patient records a dose while connectivity fails, recognizes Waiting to sync,
   reconnects, and sees a server-accepted result. Include a rejected/conflicting case.
4. Patient records a skipped dose and understands the resulting status.
5. Patient with no doses today distinguishes that state from all doses confirmed.
6. Patient reads medication instructions, then revokes a caregiver's access and
   understands that existing own treatment remains available.
7. Dedicated doctor account applies, sees pending status, receives approval, signs
   in again, requests patient access, and waits for acceptance.
8. Approved doctor selects the correct accepted patient, creates a treatment with
   several medicines and selected weekdays, reviews, saves, and handles a retry safely.
9. Caregiver selects the correct patient, reads an unconfirmed-dose alert, and
   understands both read-only permissions and the uncertainty of the record.
10. Patient optionally pairs a real-compatible box, assigns a prescribed medicine
    to an actual slot, handles offline status, and unpairs deliberately.
11. An Arabic-speaking patient completes the central dose and sharing journeys
    in RTL, including a long Latin medication name.

Use a declared treatment timezone, such as Africa/Cairo, for sample schedules.
Show a scenario where the device timezone differs, with completed history preserved.
Never imply the patient's schedule follows the viewing doctor's local timezone.

## 21. Usability validation and acceptance criteria

Propose a practical first round with, for example, 4–6 patients and 2–3 doctors,
plus a small caregiver group. These are starting sample sizes, not proof of
universal usability. Recruit across technical confidence, literacy, language, and
relevant accessibility needs. Use synthetic information and realistic tasks.

Observe without coaching. Record task completion, assistance required, critical
errors, hesitation/backtracking, understanding of labels, and qualitative feedback.
Compare the new design with the current experience on the same core tasks when useful.

Key acceptance questions:

- Can a returning patient identify the relevant medicine and prescribed instructions
  without opening several unrelated screens?
- Can they distinguish a recorded dose from an upcoming, skipped, unconfirmed,
  cancelled, or waiting-to-sync dose?
- Do they understand that recording a dose means they already took it?
- Can they recover from a failed request without recording/taking a dose twice?
- Can a patient explain who will gain access before accepting and later stop sharing?
- Can a doctor select the right patient, enter several schedules, find a mistake in
  review, and correct it before saving?
- Does the clinician understand what the adherence measure includes and excludes?
- Can a caregiver identify the patient and describe their read-only permissions?
- Can a user complete the core flow without notifications or a smart box?
- Can Arabic speakers and users of large text/screen readers follow the same flows?
- Can users decline optional setup and return later without losing progress?

Treat mistaken patient identity, misleading success for unsynced records, unintended
consent, hidden dosage information, and accidental duplicate recording as critical
findings that require redesign. Agree measurable task/time targets after observing
a baseline; do not manufacture successful usability results.

## 22. Deliverables and handoff order

Return the work in this order:

1. **Product understanding:** a concise summary, prioritized user jobs, assumptions,
   and the important existing behavior that the design preserves.
2. **Information architecture:** role-specific navigation and a complete screen map.
3. **User flows:** connected paths, permissions, decision points, and recovery paths.
4. **Low-fidelity wireframes:** cover the complete core journeys before visual polish.
5. **Design system:** tokens, components, states, responsive/RTL/font-scaling behavior.
6. **High-fidelity designs:** core patient and doctor flows first, followed by caregiver,
   settings, optional hardware, and exceptional states. Include English and Arabic.
7. **Clickable prototype:** connected journeys when tooling permits; otherwise a
   clearly labeled wireflow with navigation and interaction annotations.
8. **Screen specification:** the per-screen details required in section 19.
9. **Implementation matrix:** existing/UI work/integration gap/future idea, with API
   dependencies and unresolved product decisions. Keep the first release realistic.
10. **Validation plan:** participants, tasks, observations, success criteria, and
    iteration priorities. Do not claim tests were performed if they were not.
11. **Developer handoff:** component names, spacing/type tokens, assets and licensing
    notes, state/interaction tables, and an implementation sequence suitable for
    incremental React Native changes.

The first reviewable milestone is the role-specific screen map and low-fidelity
patient/doctor journeys. High-fidelity styling follows after those decisions are
reviewed. If you can generate all stages, clearly separate them so navigation can
be revised without discarding an entire polished design.

Finish with a traceability table mapping each requirement group in this document
to the screens, component states, and prototype journey that satisfy it. Explicitly
list any requirement that remains uncovered.

## 23. Source-of-truth notes for a designer with repository access

This brief was checked against the following project areas. The rules in running
server authorization and canonical dose logic take precedence over visual examples.
Any proposed change to them must be explicitly recorded and reviewed.

- `mobile/App.tsx` and `mobile/src/core/navigation.ts`: current navigation/roles.
- `mobile/src/screens/`: current implemented screen behavior.
- `mobile/src/core/types.ts`: mobile read models.
- `mobile/src/core/treatment.ts`: current treatment payload and validation.
- `mobile/src/core/offlineQueue.ts`: account-scoped confirmation queue.
- `mobile/src/platform/reminders.ts` and `push.ts`: actual reminder capabilities.
- `mobile/src/components/PatientProfileEditor.tsx`: profile fields and save behavior.
- `src/main/java/dev/smart/medication/app/auth/security/AccessPolicy.java`: access rules.
- `src/main/java/dev/smart/medication/app/clinical/`: professional review and consent.
- `src/main/java/dev/smart/medication/app/doses/`: planning, confirmation, summaries.
- `src/main/java/dev/smart/medication/app/treatments/`: aggregated read/create contract.
- `src/main/java/dev/smart/medication/app/prescriptions/` and `medications/`: individual
  resource operations; these do not imply an implemented aggregate editor.
- `docs/hardware_protocol.md`: pairing, physical slot, telemetry, confirmation rules.
- `docs/production_readiness.md`, `docs/release_validation.md`, and `mobile/README.md`:
  current delivery scope, verification evidence, and remaining release work.

Do not assume the project has already completed production deployment, store
submission, formal usability research, or accessibility certification.

## 24. Accepted extension: independent reminders and a clinician patient workspace

The owner has accepted all of the following additions, including the dashboard
redesign. Read `docs/patient_medication_record_requirements.md` for the detailed
requirements and `product-design/HANDOFF.md` for the current visual reference.

1. A verified patient can record existing medicines for personal reminders without
   connecting to a doctor. Preserve patient-entered provenance. This is not granting
   patients authority to write doctor-authored prescriptions or receive automatic
   prescribing advice. A name copied from a paper prescription is not a verified
   in-app prescriber identity.
2. Add a longitudinal treatment record across years, with doctor, diagnosis when
   entered, medicine/dose/instructions, planned period and source for every recorded
   prescription. Keep patient-entered information visibly distinct.
3. Preserve complete immutable prescription versions, author/actor, recorded and
   effective dates, change reasons and prior details. Do not mistake a mutable
   current row or operational audit event for a complete version history.
4. Complete/archive/stop normal treatment without erasing its historical record.
   Preserve completed dose snapshots. Planned duration and actual confirmations are
   separate facts. Account deletion and retention remain separate policy processes.
5. Add visit documentation with its own visit date, source/verification status,
   optional doctor/place/reason and prescription links. This is not appointment
   booking; prescription entry time does not prove a physical visit occurred.
6. Redesign the clinician patient view as an organized workspace: persistent patient
   identity/timezone, profile/consent/freshness, current medicines, source-aware
   recent events, record-quality prompts and a canonical period-labeled dose summary.
   Provide Overview, Current medicines, Prescriptions & visits and Patient details.
7. Keep search obvious and advanced filters optional. Support date, doctor, source,
   record type and lifecycle filters. Use a readable phone layout and two columns
   where screen width permits. No invented health-risk scores or normal-value
   assumptions for missing clinical data.
8. Accepted clinicians can read earlier prescriptions from other doctors. Editing
   remains restricted to the original authorized prescriber. Sharing revocation,
   patient isolation and verified professional access apply to all new resources.

These require backend/schema, authorization, command, historical-read and mobile
implementation work. The current bounded dose-history browser is not a year-long
medical-record API. The design prototype illustrates the new behavior with fictional
data and must not be presented as an already implemented production feature.

## 25. Simplicity revision after reviewing the first dashboard

The project owner found the initial design too complex for patients and doctors,
especially older adults. This section supersedes the four-tab dashboard and
default KPI-card presentation, while preserving every business/authorization rule.
See `docs/simple_ux_direction.md` for the Arabic rationale and usability tasks.

- Patient Today: a clearly identified current medicine, prescribed dose, full readable
  instructions and one primary confirmation action. Put the next dose afterwards.
  No statistics, setup checklist or competing primary tasks above that action.
- Patient navigation stays Today / My medicines / More. More has five familiar
  destinations; less-frequent account/hardware controls live inside Settings.
  Dose history, sharing management and existing capabilities remain reachable.
- Independent reminders use three short steps. Extra source/instruction fields
  and optional date adjustments use labeled disclosures. Preserve all entered text.
- Clinician patient view: fixed identity, current medicines with prescriber/source,
  one New prescription action, then the last prescription and full historical record.
  No four-section subnavigation or row of dashboard counts before the medicines.
  Profile and dose-summary details open on request. Unknown allergies stay visible.
- Prescription history shows prescriptions first. Visits and changes have their
  own expandable section; active search/filtering reveals those records as well.
- Use a consistent quiet visual system, readable type, generous touch targets and
  words beside icons. Do not identify real medicines by a decorative pill icon.
  Never simplify by omitting clinical instructions, patient identity, provenance,
  consent consequences or important error states.
- The current local review starts at `product-design/index.html`. Preview controls
  and developer notes are not app UI. The previous `design/` export was deleted.

This is an updated design direction, not an implemented React Native redesign or
proof of production usability. Validate representative tasks with older patients
and clinicians, plus device, large-text and screen-reader checks, before release.

## 26. Independent mobile design from scratch

The owner rejected continuing the earlier visual direction. Use the independent
`product-design/` prototype and `product-design/HANDOFF.md` for the current review.
No screen HTML, styling or generator is imported from the previous `design/` folder.
The earlier folder has since been removed. Native implementation and related Java/
schema additions are tracked in `docs/mobile_first_version.md`.

The new direction uses bundled Arabic/Latin type, a neutral/cobalt visual system,
and phone-first task flows for patients, doctors and caregivers. Patient roots are
Today / My medicines / My space. Doctor roots are Patients / My prescriptions /
My space. Details and forms use clear Back navigation instead of keeping global
tabs beside every task. A selected patient has Overview and Treatment record,
with a fixed contextual prescribing action. All prescribed instructions, sources,
prior doctors and authorized historical reads remain available.

The prototype connects dose/queue handling, personal reminders, longitudinal
prescription/visit/version reading, multi-medicine prescribing and sharing decisions
with fictional local data. It illustrates the accepted new capabilities without
claiming they exist in the current API. Native implementation must retain the
existing backend permissions, timing, queue, idempotency and timezone rules.

This is a reviewable design proposal. Production acceptance still requires native
implementation, real provider behavior, accessibility and user task validation.

### Prescribing-flow revision — 20 October 2026

The owner selected this visual direction for the first app version and requested
that dose scheduling be entered with each medicine's details. Use three steps:
patient/dates/diagnosis; medicine details plus its frequency/weekdays/times (repeat
for additional medicines); then full prescription review and save. Do not collect
all medicine names first and postpone their schedules to a separate step. Validate
each medicine's schedule before advancing; editing one medicine from review must
preserve the other medicines and their schedules. This change currently lives in
the interactive prototype, pending the native implementation.

### Caregiver requests and readable dose reports — 20 October 2026

The owner requested a visible way for a caregiver to add a patient, and a readable,
detailed report shared by clinicians and caregivers. Keep the current visual direction.

- Caregiver Patients has one visible Add a patient action. Enter the patient's shared
  ID and relationship (family/nurse/other), then send a pending request. Explain where
  the patient finds that ID. Keep pending requests separate from accepted patients;
  no name, clinical links or access for a new patient before consent. Preserve the
  entered ID on failed/offline submission, prevent duplicate pending requests, and
  leave alert permission off. Sharing remains read-only; the patient records doses.
- Patient ID sharing instructions explicitly include doctors and caregivers.
- Dose follow-up opens for the selected patient, with a labeled date range and
  timezone. Start with “8 of 10 recorded as taken”, a percentage of confirmations,
  and four named counts: on time, late, unconfirmed after the recording deadline,
  and explicitly recorded as not taken. Distinguish the last two; absence of a
  confirmation does not establish that the patient skipped the dose.
- Exclude pending and cancelled occurrences from the denominator, show their counts,
  and show no percentage when there are no evaluated doses. Queued local intents
  do not count before server acceptance. Never claim that these records prove
  ingestion, effectiveness or a clinical risk level.
- Follow the summary with medicine cards separated by prescription course and
  prescriber, then a day-by-day list. Open a medicine/day for individual scheduled
  times, accepted taken times when available, status explanations, and a source
  prescription link. A detail-status filter does not change that scope's totals.
- Include loading, unavailable, empty, pending-only, partial-detail and lost-consent
  states. A failed read never becomes a zero score. A complete canonical summary
  can coexist with partial details, but partial lists must not generate medicine
  or daily aggregate claims.
- The reference offers today and four seven-day windows within the latest 28 dates.
  Dose browsing is distinct from the longitudinal prescription record. As-needed
  plans have no expected timed doses; missing occurrence data is not a poor score.

This revision is implemented in `product-design/` with internally reconciled fictional
occurrences. The caregiver request API already exists; native wiring uses pending
`/caregivers` requests and patient-owned approval. Native History currently targets
only the signed-in patient: it must gain authorized patient selection for clinicians
and caregivers. Production totals come from `/api/adherence-summary`. Per-course/day
aggregations require complete bounded reads or server aggregation; the capped dose
list is not a replacement for a canonical summary. See `product-design/HANDOFF.md`.

### Continuing medication reminders — 20 October 2026

The owner requires daily/weekday reminders to continue for the saved treatment
without reopening the app every day. A rolling 24-hour list is insufficient.
The user opts in once, grants the required OS permissions, and can explicitly
stop reminders. Respect the actual treatment/medicine end, start dates, patient
timezone, as-needed exclusion, and the difference between a reminder and a recorded
confirmation. Confirming one dose must preserve later reminders.

The React Native implementation now uses a persisted native Android recurrence
scheduler, including restart/update restoration and account isolation. Preserve the
existing Android 7 minimum through Java-time desugaring and guarded channel APIs.
iOS uses started open-ended calendar repeats or the full finite course within its
local request budget; larger/future-start indefinite courses require configured
remote delivery. Never label a partial or unsupported schedule as fully enabled.

Changed prescriptions made elsewhere still require online synchronization; the
saved schedule's continued delivery does not imply that it received a remote change.
Show permission, activation and synchronization failures clearly. New native builds
and physical notification/boot/DST testing are required. See
`docs/medication_reminders.md` for the implemented contract and remaining acceptance.
The browser design reference does not send real notifications.

## 29. First native implementation checkpoint — 4 November 2026

The visual direction is now implemented in the React Native app in `mobile/`,
including role navigation, personal plans, clinical patient context, prescribing
with per-medicine schedules, visits, preserved versions and readable dose reports.
`product-design/` remains the separate fictional reference. The old `design/` export
was removed. See [the implementation matrix](mobile_first_version.md) for actual
API support, automated evidence, known limits and physical-device acceptance.


## Accepted implementation update — 6 November 2026

This update supersedes the earlier ID-only invitation and automatic prescription-reminder descriptions. Patient sharing now uses a local QR locator with an optional manual UUID fallback. Scanning prepares an access request; patient acceptance remains mandatory. My medicines has two labeled views, Medicines and Prescriptions. Each patient's own prescription exposes a vertical three-dot menu: explicitly turn medicines into reminders, stop that prescription's reminders, or share a locally rendered PDF through the operating system. Personal plans remain patient-entered reminders. Doctor-created prescriptions begin without reminders. Existing recurrence, course-end and timezone behavior applies only after selection.
