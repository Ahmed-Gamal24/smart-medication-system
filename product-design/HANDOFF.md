# Dawak: current UI handoff for another AI

## What to review

This package is a visual and code reference of the current mobile application,
not a future design proposal. Open `index.html` through a local HTTP server (see
README). Explore every entry in the screen catalogue, scroll each page and click
its actions. `screens.json` gives the role, route, fixture parameters, source path
and deep link. `current/provenance.json` records the source revision/export time.

The interactive pages render the actual React Native view code through React
Native Web. Only the data, storage, route entry hooks and browser representation
of native Alert dialogs are review-specific. The sources under `source-reference/`
are the original mobile files, not hand-translated HTML. Production sources are
not modified by building this package.

All names, medicines, relationships, clinics and dose records are fictional.
Treat these as visual examples, never treatment advice or evidence of clinical
accuracy. No credentials, backend configuration or patient data are included.

## Roles and primary flows

- **Patient**: Today → current dose / instructions → record intake; My medicines
  → prescriptions → prescription options → enable or stop reminders / share PDF.
  A patient can add a personal reminder without a doctor. A prescription is a
  record; opting into its reminders is the patient's choice.
- **Doctor**: Patients → search by name → patient dashboard → treatment record,
  health information, dose report or new prescription. There is no standalone
  main prescriptions tab. Medicine details and dose schedules are entered in the
  same composer step. The doctor manages multiple clinics with independent
  locations, visiting hours and publication status.
- **Caregiver**: accepted patients → read-only dashboard, treatment record and
  dose report. Access is requested by QR or shared ID and starts only after the
  patient's approval. A caregiver cannot prescribe or record the patient's dose.
- **Doctor awaiting approval**: verify email → professional details with a
  specialty selection → waiting/rejection review state. Approved doctors can
  appear in public search if their profile and clinics are published.
- **Discovery**: a patient can search the public directory without having shared
  their health record with those doctors. Search supports specialty/governorate
  selections and nearby clinics; a doctor may have several branches.

## Important UI details

Prescription cards separate doctor, specialty, diagnosis and medication details.
The treatment record retains original prescribers. The dose report starts with
an overall summary, then medication summaries, then optional day/dose details.
It shows patient-reported intake, rather than proving that medicine was swallowed.
Personal reminders remain separate from doctor-issued prescriptions.

Sharing is explicit. A doctor/caregiver requests access; the patient accepts or
rejects it and can later revoke it. A patient QR identifies whom to request; it
is not permission to read their record. Some request notifications depend on
server push configuration; this static package cannot demonstrate delivery.

Saved medicine/prescription records and local reminder plans support offline use
in the actual app after synchronization. The browser fixtures do not establish
native alarm reliability. Reload resets fictional account data; the review
storage only retains limited synthetic cached care data within the tab.

## Native/platform boundaries

Read `platform.html`. The browser uses text/date/time fields where the phone
opens native pickers, and uses labelled browser dialogs for native Alert calls.
Android alarm controls, system permissions and sharing sheets cannot be inferred
from a browser screenshot. The dated Android screenshots are supplementary
existing emulator evidence, not new screenshots generated with this export.
The current iPhone branch uses reminder notifications instead of the Android
repeating alarm activity. Native-only settings may differ from this web render.

The four linked account web pages are copies of the current backend-hosted
pages with a review-only fetch stub. They demonstrate layouts without sending
mail, resetting passwords or deleting real accounts.

## Prompt you can give the receiving AI

> This ZIP represents the current Dawak mobile app. Serve it locally and start
> with index.html. Explore all screen-catalogue entries, their scrollable content,
> forms, option menus and role-specific flows in Arabic; inspect English where
> needed. Use screens.json and source-reference/ to understand the implementation.
> Distinguish the current UI from proposed improvements, synthetic fixture data,
> and native-only elements documented in platform.html. First assess usability
> for older patients, ordinary doctors and caregivers; then propose a coherent
> set of improvements grounded in the actual screens. Do not assume a prototype
> interaction proves backend security, delivery or medical correctness.
