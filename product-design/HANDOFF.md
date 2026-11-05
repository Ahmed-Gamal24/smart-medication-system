# Independent mobile product design

Prepared 20 October 2026. This replaces the previous visual direction for review.
It is implemented independently in `product-design/`; nothing is imported from
`design/`. The earlier export has since been deleted at the owner's request.

This document and the clickable prototype define a proposed mobile experience.
The implemented first React Native version and its Java/schema changes are tracked
in [the implementation checkpoint](../docs/mobile_first_version.md). This prototype
remains a separate reference and does not validate usability with real patients/doctors.

## Product framing

| Person    | First question                                      | First useful information/action                                                                |
| --------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Patient   | What medicine is due, and how do I record it?       | Time, medicine, dose, instructions, one confirmation action.                                   |
| Doctor    | What is this patient taking, and who prescribed it? | Fixed identity, current medicines/schedules/authors, treatment record, one prescribing action. |
| Caregiver | What can I see for the person who shared with me?   | Selected patient, read-only confirmation status and record; no dose-writing controls.          |

The patient experience does not require an in-app doctor or optional hardware to
make sense. A personal reminder records existing instructions. It does not give
the app authority to choose a medicine or calculate a dose.

The clinician experience is designed for a phone first. A desktop screenshot is
not the source layout for the mobile application. A selected patient's identity
stays in the task header. The source of an item is part of its normal reading order.

## Information architecture

Patient roots: **Today / My medicines / My space**. My space contains health
information, treatment record, doctors/family, settings and help. Notifications
open from Today. Optional hardware lives within Settings.

Doctor roots: **Patients / My prescriptions / My space**. Opening a patient leaves
the root tabs behind and enters the patient context. Two local destinations,
Overview and Treatment record, remain inside that context. Prescribing has one
fixed action and a three-step task, rather than an expanded form inside a list.

Caregiver roots: **Patients / Alerts / My space**. Patients has a fixed Add a patient
button and separate pending requests. Enter the shared patient ID and relationship,
then wait for patient approval; a pending request reveals no patient name or record.
The patient finds their ID in My space → Doctors and family → Share my patient ID.
A selected patient's daily view and record are read-only. Clinical access and
unconfirmed-dose alert permission remain distinct; no emergency response or
automatic contact is implied. New caregiver requests have alerts off.

Detail and form screens have a visible, labeled Back control. The task's main
action is at the bottom, with the selected patient's name in the prescribing
header. Global navigation does not compete with every task. Returning users should
restore their authenticated role; the prototype's role selector is a review tool.

## Visual system

This is an independent neutral/cobalt direction, with deliberate typography and
spacing rather than reusing the old teal dashboard styles.

| Token            | Value / rule                                                                        |
| ---------------- | ----------------------------------------------------------------------------------- |
| Main text        | `#172c48`                                                                           |
| Secondary text   | `#58677b`                                                                           |
| Primary          | `#225bd1`; hover `#17479f`                                                          |
| Canvas / surface | `#f6f7fb` / white                                                                   |
| Divider          | `#dce3ed`                                                                           |
| Quiet blue       | `#edf2fd`                                                                           |
| Success          | text `#216849`, surface `#ebf5ee`                                                   |
| Attention        | text `#785219`, surface `#fbf4e6`                                                   |
| Destructive      | `#aa343e`                                                                           |
| Typography       | Bundled Noto Sans Arabic UI and Noto Sans, regular/bold, with included font notice. |
| Base type        | 18 CSS pixels in the reference; important secondary text targets 16.2 or more.      |
| Touch targets    | Main buttons 60 minimum; ordinary application actions 48 minimum.                   |
| Spacing          | Screen 22; block gaps 18–22; card padding 18–22.                                    |
| Corners          | Cards 20–22; primary controls 16; small supporting labels 8.                        |

Use semantic React Native tokens rather than copying web pixel measurements.
Respect system text scale. At 200%, controls and sections may grow and scroll;
instructions must not be clipped or shrunk to preserve a screenshot.

Icons are code-native SVGs with words beside essential controls. A decorative pill
symbol is not a picture of a real pill and must not identify medication by shape
or color. Latin medicine names and values are isolated inside Arabic content.
Mirrored arrows follow reading direction. No clinical meaning relies on color.

No remote fonts, images or assets are fetched by the reference. The review page
and preview controls are outside the application experience.

## Main connected journeys

1. **Dose confirmation:** Today → Taken → Saved → Today/history. Only the patient
   acts. A future dose has no confirmation action. Skipping requires a distinct
   confirmation. There is no bulk action or undo. Queued intake and queued skip
   preserve their respective intent when retried and are absent from accepted
   history until acknowledged.
2. **Independent reminder:** Medicine/dose → Repeat/time/dates → Full review → Save.
   Additional instructions and claimed paper-doctor attribution are optional.
   Selected weekdays and as-needed schedules are distinct. As-needed creates no
   timed reminders. Editing/archive belongs to the patient, and archive retains
   the historical entry. No entered name becomes a verified in-app prescriber.
3. **Clinical reading:** Patient → Overview/Record → Prescription → Versions →
   Preserved original. Diagnosis, author, date and medicine are visible in record
   cards. The complete prescription shows all medicines and full instructions.
   Previous-doctor records stay read-only. Visits are separately patient-reported.
4. **Prescribing:** Patient/dates/diagnosis → Each medicine's details and dose times
   together → Full review → Save. Complete and validate the current medicine's
   frequency, weekdays and times before adding another. Review allows editing a
   selected medicine and its schedule without changing the others. There is no
   separate batch scheduling step. The prototype illustrates up to 10 medicines and 6 unique
   times per medicine. Unknown save outcomes preserve the draft and logical
   command identity; retry must not create another prescription.
5. **Sharing:** Patient ID → Request → Patient decision → Shared access → Explicit
   revocation. The named connection is preserved, including when revoking a prior
   doctor. Family alert permission remains separate and can be stopped with access.
6. **Visit record:** Date, asserted doctor, optional place/notes and same-patient
   prescription link → Patient-reported visit. This is neither appointment booking
   nor a verified attendance/doctor signature.

Account, recovery, profile, notification, optional-box and read-only caregiver
examples are included for context. No actual credentials, emails, system permissions,
device pairing or physical box commands run in the prototype.

## Backend boundaries checked against code

| Proposed UI                                | Current integration / required work                                                                                                                                                                                                                                     |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Current prescriptions and previous authors | `TreatmentController` / `TreatmentReadModel`, patient-scoped permitted reads. Accepted doctors can read earlier doctors' prescriptions; this is already supported.                                                                                                      |
| Access and ownership                       | `AccessPolicy`, `DoctorPatientRelations`, verified roles, patient consent. Browser guards only illustrate the presentation; server authorization remains mandatory.                                                                                                     |
| Confirmation and offline state             | `DoseOccurrences`, existing client/offline queue. Preserve original event/payload, timing eligibility, deduplication, seven-day acceptance and account isolation.                                                                                                       |
| Summary                                    | Use the canonical server summary through the existing mobile hook. Never derive production totals from a capped local list or pending records. The prototype derives its fictional totals from a complete occurrence fixture.                                           |
| Caregiver request                          | Existing `/caregivers` create: authenticated caregiver ID, patient ID, relation type, pending status and alerts off. Only the patient accepts/rejects/revokes; the caregiver cannot grant itself access. The browser outcome is simulated.                              |
| Shared dose report                         | Native `HistoryScreen` currently targets only the signed-in patient. Add explicit, authorized patient context for clinicians/caregivers. The summary API already checks `requirePatientRead`. Details need complete bounded reads or new per-course/day aggregate APIs. |
| Profile                                    | Existing patient profile fields: timezone, birth date, sex, blood type, medical history and emergency contact. Missing allergy data is unknown, not clinically normal.                                                                                                  |
| Treatment create                           | Existing aggregate create command with stable event ID. Review every medication and schedule before sending.                                                                                                                                                            |
| Personal plan                              | Accepted new scope. Needs patient-owned provenance/storage/commands and reminder integration; do not post through doctor-only prescription writes.                                                                                                                      |
| Immutable versions / archives              | Accepted new scope. Current mutable APIs/audit events do not provide complete clinical snapshots or safe lifecycle semantics by themselves.                                                                                                                             |
| Visits and multi-year record               | Accepted new scope. Needs bounded historical read/source APIs; occurrence planning and the last-28-days dose screen are separate.                                                                                                                                       |

Prescription author IDs and patient IDs come from authenticated, permitted data,
not a free-text label. A new patient response must never reuse the previous
patient's visible record during loading or switching. Ended consent clears access
and sensitive content rather than showing an old successful response.

The prototype's common schedule editor applies one repeat pattern to the selected
medicine's displayed times. Native integration must also preserve existing mixed
schedule patterns exactly; offer additional-pattern editing as a secondary task.
Do not flatten or silently discard valid existing schedules. The current API's
legacy time field on as-needed schedules needs explicit contract handling, without
showing a fictitious time to take an as-needed drug.

## Dose follow-up reading order

1. Patient identity → selected dates → Cairo timezone. The default example is
   13–19 October 2026. Today and the preceding four seven-day windows remain within
   the existing 28-day dose browser, separate from longitudinal prescriptions.
2. “8 of 10 recorded as taken” → 80% confirmation rate → labeled status counts:
   6 on time, 2 late, 1 unconfirmed, 1 explicitly not taken. The latter two remain
   distinct. Pending (3) and cancelled (3) do not enter the denominator. The
   explanation is available in a disclosure, including the limit that confirmations
   are not proof of ingestion or treatment effectiveness.
3. Medicine cards keep prescription courses and prescribers separate. Open one
   for its scheduled dose rows. Day-by-day entries open the same readable details
   for a selected date. A status filter changes visible rows, preserving scope totals.
4. Every dose shows scheduled time, medicine/dose, status, recorded taken time if
   available, and source prescription. Late examples show elapsed minutes after
   the scheduled time; no missing skip reason or cancelled reason is invented.
5. No-evaluated, empty, loading, failed, partial-detail and consent-loss states
   avoid presenting unavailable data as 0%. The partial reference retains a complete
   fictional canonical summary but suppresses medicine/day aggregates from the
   incomplete detail list. Do not aggregate a capped production list as if complete.

The complete fictional set in `report-data.mjs` reconciles scheduled, evaluated,
confirmed, pending and cancelled counts across days and prescription courses.
RX-1024 owns the earlier Samplecillin occurrences (13–18 October); RX-1036 starts
19 October and does not acquire historical doses from the prior course. The new
fixture is included in the prescription record so every report source opens the
correct author and dates. Locally queued intake/skip is excluded until accepted.
These are design fixtures, not an example dosing recommendation or medical advice.

Production integration must plan each bounded occurrence window before reading
its canonical summary, reuse the authenticated patient's timezone, and guard all
patient changes and consent loss. The occurrence endpoint permits at most eight
dates per request and caps results at 500; the summary permits up to 91 dates.
That does not establish completeness for per-day/medicine detail groups. Introduce
server aggregates or an explicitly complete retrieval strategy for high-volume
periods. Treat errors/record gaps as unknown; never silently trim data or fabricate
an adherence score. Use server status/takenAt values rather than browser thresholds.

## Production implementation and validation

1. Rebuild the primitives in the existing `mobile/src/components/ui.tsx` and extend
   existing navigation deliberately. Keep `AppContext`, the API client, offline
   queue and native reminder/security handling. Do not embed the prototype in a WebView.
2. Implement patient Today/medicine details first, then sharing/account, then
   clinician reading and aggregate creation. Add the new schema/API capabilities
   before binding personal-plan/visit/version screens to live data.
3. Resolve native keyboard avoidance, Android Back, system text scale, accessible
   labels, TalkBack/VoiceOver, RTL initialization and font assets on both platforms.
4. Preserve and design the existing queue-conflict, expiry/capacity/discard,
   timezone-cutover, session and provider-specific recovery paths. The simplified
   normal path does not remove these rules. Match actual notification/push/hardware
   capabilities and permissions; no browser preview outcome proves delivery.
5. Use the operator's published privacy/deletion policy and real support destination
   before release. No retention schedule, doctor credential verification claim,
   clinical risk score or external record completeness is invented by this design.
6. Observe representative older patients and doctors completing tasks without
   coaching. Test reading a dose, confirming one medicine, identifying a queued
   record, adding an existing medicine, stopping sharing, finding a previous
   doctor's diagnosis and prescribing for the correct patient. Revise where users
   hesitate or misunderstand. Browser layout checks cannot establish this success.

Fictional fixtures are anchored to 19 October 2026 so screenshots and schedules
remain reproducible. Different role previews use independent session storage;
they are not a multi-client integration test or an authoritative shared medical record.

## Verification evidence

The caregiver/report revision passed 292 Chromium phone layouts across patient,
doctor and caregiver routes in Arabic and English, including 320px width and 200%
text cases. Three independent fixture tests also passed: cross-day/course count
reconciliation, accepted intake versus skip/queued intent, and undefined percentages
for pending-only/cancelled-only/empty periods. All fixture doses belong within the
start/end dates of their source prescription course.

Connected report checks cover pending-request privacy, offline request preservation,
duplicate prevention, alerts off by default, correct caregiver Back navigation,
per-course and daily details, recorded late times, filtering without changing totals,
source prescription attribution, empty/loading/error/partial results and consent loss.
The earlier baseline covered 222 layouts before these additions.
No reported runtime errors, horizontal overflow, hidden fixed navigation/actions,
missing field labels or undersized checked application actions remained.

Connected checks passed for taken/skipped confirmations, offline intake and skip
intent, accepted-history exclusion before sync, exact personal instructions,
weekday/date validation, archive history, previous-doctor attribution, two-medicine
prescribing, duplicate-time errors, as-needed scheduling, unchanged-command retry,
consent loss, the selected doctor's revocation and physical compartment numbering.

The combined medicine editor also passed checks that missing weekdays or duplicate
times prevent adding the next medicine, new medicines start with their own schedule,
and review edits preserve the other medicines. Old `rx-schedule` bookmarks open the
combined editor. Prescribing now has three steps, with no separate schedule screen.

Patient Today, patient lists, record pages, the mobile clinician view, enlarged
text and the two-phone review page were captured. Patient/clinician/review images
were inspected. New caregiver entry/pending screens, dose report overview, medicine
cards and individual daily dose details were also captured and visually inspected. Text/status palette pairs checked against their flat backgrounds
exceed 4.5:1 (the checked text pairs have a minimum of 5.39:1). Input and choice
boundaries use a separate stronger control color. Final search hints, control
borders and additional role-route restrictions received syntax/static checks.

Reports and screenshots are local artifacts under ignored
`.local-build/original-mobile-design/`. Browser checks do not establish native
screen-reader behavior, clinician task success, older-adult usability or readiness
to publish. No backend, database or React Native production code was modified.
