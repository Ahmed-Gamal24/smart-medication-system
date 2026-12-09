# Patient-owned medicines and a longitudinal treatment record

Accepted product direction, 19 October 2026. This extends the original mobile UX
brief. Implementation has since progressed in Java/PostgreSQL and React Native.
This document retains the broader historical target scope; it is not evidence that
every requirement has shipped. See [the mobile guide](../mobile/README.md),
[publication record](releases/0.8.0.md) and [readiness assessment](production_readiness.md)
for implemented behavior and current evidence gaps.

## Intended outcome

A patient can use personal medication reminders without an in-app doctor connection.
With patient consent, a new doctor can review prescriptions from earlier doctors,
their diagnoses, medicines, instructions, planned dates and preserved changes in a
readable patient workspace. Visit records can be linked without equating a
prescription timestamp with a visit date.

The record covers information entered into this service. It does not automatically
retrieve hospital, pharmacy, paper, or other-app records. It is a medication/treatment
record with visit context, not a claim to a complete certified external medical chart.

## 1. Personal medication plans

- A verified patient can add a medicine they already use: name, entered dose,
  instructions, start/end dates, schedule and treatment timezone.
- Daily/weekday plans can create reminders; as-needed plans do not create expected
  scheduled doses or timed reminders. Optional end dates never imply indefinite use
  is clinically endorsed.
- This is recording existing instructions, not autonomous prescribing or advice
  from the application. The application does not choose a medicine or calculate a dose.
- Preserve `patient_reported` provenance and the actual account that created the
  entry. An optional doctor name copied from paper remains an unverified assertion.
  Never attach a verified doctor's author ID based on a typed name.
- Keep doctor-authored prescriptions and patient-owned plans distinct in storage,
  authorization, read models, cards, summaries and exports. A fake doctor account
  or disabling existing prescription ownership checks is not an acceptable shortcut.
- A patient may edit/archive their own plan, with history preserved. They cannot
  overwrite the source prescription of a doctor through a personal-reminder editor.
- Doctor review must not silently relabel patient data as a doctor prescription.
  If the doctor issues a related prescription, preserve both sources and an explicit
  relationship. Reconcile duplicate reminder schedules deliberately.
- Confirmation retries, queue isolation, reminder cancellation and consent rules
  must cover the new plan type without sharing another patient's records.
- Accepted doctor/caregiver reads show clear source labels. Caregivers remain
  read-only. No additional sharing is implied by creating a reminder.

## 2. Readable clinician patient workspace

The doctor's patient record is an organized workspace, not an unrestricted list of
all readable patients or a wall of raw fields. Every request must be bound to the
selected patient, with accepted consent and current professional approval.

The default view contains:

1. Persistent patient identity and treatment timezone. Age derives from birth date
   when available; missing data stays missing. Do not invent a hospital record number.
2. Quiet consent/freshness context; counts belong in details rather than a KPI row.
3. Current medicines grouped/labeled by provenance, with dose, prescriber/source,
   timing, and a clear full-detail route.
4. The last prescription and a clear route to all prescriptions, visits and changes,
   each showing source and actual event date.
5. Information to review, such as a patient-entered medicine or missing profile
   data. These are data-quality prompts, not invented interaction/risk diagnoses.
6. A period-labeled canonical dose-confirmation summary available on request. It
   is not a health score, proof of ingestion, or evidence of treatment effectiveness.

The revised simplicity direction replaces the initial four tabs with current
medicines first, a full-history link, and optional patient/dose detail disclosures.
Keep the app's three main role destinations. Put advanced record filters behind a
clear disclosure while keeping search visible. Use a two-column workspace on wider
screens and a predictable reading order on phones. Prescription history comes
before its additional visit/change context. See `simple_ux_direction.md` and brief
section 25; the redesign does not remove historical detail or access controls.

Current records can expose doctor, diagnosis if entered, medication details and
planned dates. New visit/version/self-plan/freshness details require actual API
support before appearing as live data. No-data, not-loaded, partial and no-consent
states must be distinguishable.

## 3. Prescription provenance and versions

- Treat a prescription as an identity with immutable clinical versions and a current
  projection, rather than only mutable resource rows.
- Each committed version preserves medicines, doses, full instructions, schedules,
  diagnosis/notes, planned dates, prescriber attribution and timezone context.
- Record the actor, recorded timestamp, effective timestamp/date, revision and
  change reason. Keep the original, current and prior versions readable.
- Use expected-revision checks and idempotent commands so an old editor or network
  retry cannot overwrite a later version or create a duplicate prescription.
- Commit multi-medicine/multi-schedule changes atomically and reconcile only eligible
  future occurrences. Completed dose history retains the applicable snapshot/version.
- Reading another doctor's prescription is allowed with consent; changing it remains
  restricted to its authorized prescribing owner. A new doctor's replacement plan
  must not rewrite a previous doctor's history.
- Operational audit records remain useful but do not substitute for complete clinical
  snapshots and patient-readable version history.

## 4. Archive and lifecycle

Normal completion, cancellation, stopping a medicine or ending a personal reminder
must preserve readable historical records and stop the relevant future reminders.
Expose the lifecycle state rather than deleting the evidence of a prior course.

Planned duration, declared stop date and accepted dose confirmations are distinct
facts. Never claim the patient took a full course merely because its end date passed.

Archiving is a normal product lifecycle operation. It does not replace the separate
account-deletion/privacy/retention process or promise permanent storage irrespective
of that process. Migration and release work must address existing hard-delete paths
and cascading relationships before claiming durable clinical history.

## 5. Visits

- Store visit date/time separately from entry time, prescription creation time and
  prescription effective time.
- Allow an optional doctor assertion, clinic/place, visit reason/notes and explicit
  prescription links. A prescription may exist without a visit record; a visit may
  exist without a prescription.
- Preserve who recorded the visit and whether a doctor identity/attendance has
  actually been verified. A patient's typed doctor name is not verified authorship.
- Links may reference only records belonging to the same patient and permitted to
  the actor. Review authorization for every read/update.
- This is visit documentation, not a new appointment-booking or telemedicine service.

## 6. Long-term record and search

Provide a patient-scoped, paginated timeline across years with record type, source,
doctor, lifecycle and date filters. Offer search over authorized recorded data only.
The patient can read their own record; accepted clinicians can read shared historical
prescriptions, including those authored by other doctors.

The existing last-28-days mobile dose browser and bounded occurrence-planning API
cannot simply be stretched to generate a year's scheduled doses on every page load.
Historical prescription/version/visit queries and recorded-dose history need bounded
read APIs with clear coverage and completeness. Summaries remain canonical; never
compute clinical totals from capped lists or locally queued events.

Names/source attribution need deliberate historical handling when an account is
renamed or deleted, consistent with the chosen privacy policy. Do not promise an
unchanging full doctor name if the operator's deletion policy requires pseudonymization.

## 7. Design artifacts and implementation sequence

The current independent visual reference is `product-design/`. The previous
`design/` export was deleted. The first implementation uses the actual React Native
application and the new provenance/visit/version migrations; see
[mobile_first_version.md](mobile_first_version.md) for coverage and test evidence.

The wider requirements above remain the target. In particular, the first mobile
version does not provide doctor aggregate editing with expected-revision checks or
automatically link every historical dose to a clinical version. Historical changes
before version capture began cannot be reconstructed. Device, consent and long-term
record validation remain release gates.
