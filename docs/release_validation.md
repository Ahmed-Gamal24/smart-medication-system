# Staging and device acceptance

Record the exact source revision, API image digest, schema version, APK hash, device/OS,
firmware version, tester and date for each run. Use synthetic identities and medication
records. Do not mark a scenario passed because an automated build or API unit test passed.
The latest published artifact evidence is in [the 0.8.0 release record](releases/0.8.0.md);
[production readiness](production_readiness.md) lists unresolved gates and links earlier
verification. The historical 0.5.0 checkpoint records API-backed Android API 35 emulator journeys and a limited
Arabic 1.3-font-scale check. Those checks do not complete the physical-device,
iOS, delivery or operational acceptance below.

The APK was published through the website, and the beta's Azure deployment and backup
restoration were verified as recorded in that release. Do not treat the checklist
below as unperformed first-deployment work or as automatically passed acceptance.
Re-execute relevant scenarios against each new artifact and record the result.

| Journey                    | Expected evidence                                                                                                                                                                                                                                                                                                            |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fresh installation         | Starts without Metro; English/Arabic and large text remain usable; no unexpected microphone/storage permission                                                                                                                                                                                                               |
| Native page sizes          | ZIP and ELF LOAD/RELRO reports match the APK hash; install and run on a 16 KB device (`adb shell getconf PAGE_SIZE` returns 16384)                                                                                                                                                                                           |
| App update                 | Upgrade a signed installation with queued synthetic confirmations; account isolation and pending events survive; package identity and signing certificate match                                                                                                                                                              |
| Registration and email     | Generic email requests; one-use verification; real staging SMTP link opens the intended HTTPS page                                                                                                                                                                                                                           |
| Recovery and security      | Reset and email change revoke old sessions; logout and account switches never show prior account data                                                                                                                                                                                                                        |
| Clinician review           | Pending account cannot prescribe; operator approval and patient acceptance are both required; correction reason visible                                                                                                                                                                                                      |
| Treatment                  | Multiple drugs/times, selected weekdays and as-needed instructions match the issued prescription; dates/timezone visible                                                                                                                                                                                                     |
| Patient setup              | Email verification and timezone setup are clear; a personal medicine can be added without a doctor; My space links to sharing and Settings; a box is optional                                                                                                                                                                |
| Patient profile            | Existing fields survive a timezone edit; optional fields clear explicitly; invalid birth date/timezone cannot save; unverified account is prompted to verify                                                                                                                                                                 |
| Dose history               | Four weekly pages, day/status filters, null percentage for no evaluated doses, server counts, patient timezone and queued-record distinction; Back returns to the originating patient context                                                                                                                                |
| Treatment browsing         | Status filter resets pagination; full details show inactive medications, notes and as-needed guidance; calendar dates do not shift across timezones                                                                                                                                                                          |
| Patient ID sharing         | Share sheet contains only own patient ID and consent instructions; cancelling has no side effect; recipient still needs accepted consent                                                                                                                                                                                     |
| Daily doses                | Correct local date and IANA timezone; DST behavior; stopped courses have no future expected doses                                                                                                                                                                                                                            |
| Offline confirmation       | Queue survives closing/reopening; reconnect sends the identical event; acknowledgement removes it; permanent conflicts remain reviewable                                                                                                                                                                                     |
| Shared phone               | Different account cannot read/synchronize old queue or receive old account's reminders/push                                                                                                                                                                                                                                  |
| Caregiver consent          | Read-only records after acceptance; revoke immediately removes access and prevents new caregiver alerts                                                                                                                                                                                                                      |
| Push                       | Denied permission handled; foreground/background/killed-app behavior on real Android and iOS; invalid tokens/expired sessions stop new delivery                                                                                                                                                                              |
| Continuing local reminders | Updated native APK; notification/exact-alarm permissions; daily/weekday delivery without reopening; reboot/update restore; treatment/duration end; DST/timezone; dismiss one date without cancelling tomorrow; local disable offline; changed plan after online sync; logout/account isolation. See medication_reminders.md. |
| iOS reminder capacity      | Started open-ended calendar repeats and complete finite dates; over-budget/future-start indefinite courses require configured remote push; no false successful activation or repeat beyond the treatment end                                                                                                                 |
| Physical box               | Provisioned slot count matches hardware; QR and manual pairing are one-use; foreign/stale binding events rejected                                                                                                                                                                                                            |
| Ingestion confirmation     | Opening a lid creates telemetry only; deliberate human confirmation records one canonical outcome; competing app/device retry has one winner                                                                                                                                                                                 |
| Box reassignment           | Unpair, remove medication, re-pair to another account; old history and queued events never cross owners                                                                                                                                                                                                                      |
| Account deletion           | Public flow works without app; one-use email proof erases owned data; retained clinician references are pseudonymous                                                                                                                                                                                                         |
| Accessibility              | Screen reader labels/focus, keyboard behavior, touch targets, contrast and font scaling on both languages                                                                                                                                                                                                                    |
| Interruption               | Connectivity loss, process kill, device reboot, denied/revoked camera/notification permissions and low battery                                                                                                                                                                                                               |
| Recovery                   | Restore encrypted backup into an empty isolated DB, restore required keyring, verify records/idempotency and measure recovery time                                                                                                                                                                                           |
| Operations                 | HTTPS/proxy identity, restricted diagnostics/admin access, least-privilege DB, alerting, bounded logs and load/capacity on actual staging infrastructure                                                                                                                                                                     |

Additional first-version scenarios:

- Register directly as Doctor; remain outside patient navigation; verify email, submit credentials and follow review without a pending-account logout. Approval and patient consent remain required.
- Refuse professional conversion for patient accounts with profiles, prescriptions or reported visits, and preserve their role and record.

- Add/edit/archive a personal reminder; preserve provenance, original history and a finite remaining end.
- Finish a three-step multi-medicine prescription with the correct fixed patient identity; each medicine includes its schedules.
- Choose AM/PM on Android and iOS, including devices configured for a 24-hour clock. Verify 12:00 AM becomes 00:00 and 12:00 PM becomes 12:00; morning/evening labels must agree in the editor, review and saved details, and reminder times must retain the patient's timezone.
- Kill/restart during a save, retry the identical command, and simulate SecureStore cleanup failure after acceptance without creating duplicates.
- Change the selected patient and verify the previous draft is cleared; resume a saved command only in its original patient context.
- Record a patient-reported past visit in the patient's timezone, link only a same-patient prescription and reject future dates.
- Read committed versions, including a labeled migration baseline; preserve the original after changes and pseudonymize an erased clinician.
- Compare dose report SQL totals with more than 500 underlying details; keep partial detail warnings separate from complete counts.

Every failure needs a reproducible issue, expected/actual result and a regression test
where practical. Keep clinical details, session tokens, pairing secrets and signing keys
out of screenshots, issues and logs. An unresolved acceptance failure or documented
dependency finding must be assessed before public launch.

Android alarm acceptance (0.4.0): verify alarm-stream looping audio/vibration, stop and
five-minute snooze, locked/unlocked screen behavior with full-screen access allowed
and denied, high-importance channel denial, two-minute timeout, ten-second test,
normal process death, reboot restoration, concurrent due medicines, rule removal,
confirmed-dose suppression, disable/logout/account switch, stale action tokens,
no accidental dose confirmation, no clinical lock-screen text, and user volume/DND.
iPhone must continue to label its notification-only capability accurately.

## Doctor discovery acceptance (0.5.0)

- A patient can search by specialty/name/area without granting location. Denial,
  unavailable GPS and no connectivity provide a clear recovery path.
- With two published clinics for one doctor, the list shows one doctor card and the
  map shows two real branch pins. Tapping a branch preserves its address, phone and
  visiting hours in the public profile. Nearby list cards use the server-ranked
  nearest branch even if branch names sort differently.
- Only approved, active, opted-in doctors with published clinics appear. Hide a
  profile, unpublish one clinic or suspend the account; reloading must remove the
  corresponding public result. Public discovery must not grant record access.
- A doctor can privately preview a hidden profile without publishing it. Draft
  branches remain absent from that public-profile preview and from patient searches.
- Add/edit two independent clinics, including an overnight interval, and confirm
  every weekday, AM/PM value and timezone in saved details. A new clinic starts as a
  draft. Deleting/editing one branch must leave other branches unchanged.
- Concurrent edits/deletes must report stale revision rather than overwrite another
  device. Reloading discards the local edit only after an explicit user action.
- Verify foreground location dialogs and the map on Android and iOS, slow/no tile
  delivery, zoom/pan/pin interaction, correct external directions/dialer, attribution,
  TalkBack/VoiceOver and enlarged text. The public tile service is best effort;
  choose capacity/terms appropriate to the intended launch size.

Additional 0.6.0 checks:

- Choose a specialty during professional onboarding and in patient search. Neither
  field accepts arbitrary typed values; Arabic and English labels retain the same code.
- Choose an Egyptian governorate in search and clinic editing. Verify filter-before-page
  behavior, independent branches and a previously unclassified legacy branch.
- A phone configured for Asia/Amman still creates Cairo-time clinic hours. Test an
  Egyptian DST boundary and preserve the intended local opening/closing times.
- Use foreground location for both nearby search and clinic placement: precise fix,
  declined/blocked permission, services off, stale cache, weak accuracy, timeout and
  leaving/retrying the screen. Never save guessed coordinates as a successful GPS fix.
- Cold-start the newly installed native APK. Verify the new launcher/adaptive icon,
  native splash, font/session loading and offline restart without an Expo placeholder.
- Review labeled medicine, prescription and doctor cards in Arabic/English with long
  names and large system text; all instructions and additional medicines remain reachable.

Additional 0.7.0 checks:

- Rebuild the backend and upgrade an existing V17 database to V18 without resetting it.
  Preserve a pending doctor request and verify its backfilled notification belongs to
  the patient and links to that request.
- Create/edit an Arabic clinic with several visiting days and overnight hours. Test a
  copied phone number containing Arabic digits/direction marks, rejected fields,
  a denied account, stale revision and an unavailable/older server. Keep form input.
- Search with two published doctors, consent to only one, and find both. The unrelated
  doctor must still be denied access to the patient's clinical record.
- Enable request notifications on a configured physical phone. Verify a real push with
  the app foregrounded, backgrounded and closed; tapping opens the correct request.
  Review and explicitly accept/decline. Resolve a queued request before transmission
  and verify no outdated push is sent. Disabling medication reminders must retain care
  delivery; the Android channels are separate.
- Synchronize a patient's complete treatment, disconnect the API/internet, close/reopen
  and read medicines, prescription lists and a previously unopened full prescription.
  Display last synchronization time and keep another account's records inaccessible.
- Interrupt local-cache writing and verify the last complete copy survives. Sign out
  and verify both storage slots (including failed writes) and local alarms are removed.
- Enable local medication alarms online, cancel OS scheduling or force-stop, reopen
  offline and verify the persisted plan rearms. Alarms cannot run while Android keeps
  the package force-stopped. Revoked exact-alarm/notification permissions must not be
  labeled as ready. Verify ringing, snooze and existing confirmation outbox on devices.
- Verify reconnection updates the saved copy. After an ambiguous refresh-token delivery,
  retain read-only patient data and alarms, require a separate sign-in and never replay
  the possibly consumed token. Explicit invalid/revoked credentials still end the session.
