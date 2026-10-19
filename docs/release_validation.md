# Staging and device acceptance

Record the exact source revision, API image digest, schema version, APK hash, device/OS,
firmware version, tester and date for each run. Use synthetic identities and medication
records. Do not mark a scenario passed because an automated build or API unit test passed.
The current automated verification is recorded in production_readiness.md.

| Journey | Expected evidence |
| --- | --- |
| Fresh installation | Starts without Metro; English/Arabic and large text remain usable; no unexpected microphone/storage permission |
| Native page sizes | ZIP and ELF LOAD/RELRO reports match the APK hash; install and run on a 16 KB device (`adb shell getconf PAGE_SIZE` returns 16384) |
| App update | Upgrade a signed installation with queued synthetic confirmations; account isolation and pending events survive; package identity and signing certificate match |
| Registration and email | Generic email requests; one-use verification; real staging SMTP link opens the intended HTTPS page |
| Recovery and security | Reset and email change revoke old sessions; logout and account switches never show prior account data |
| Clinician review | Pending account cannot prescribe; operator approval and patient acceptance are both required; correction reason visible |
| Treatment | Multiple drugs/times, selected weekdays and as-needed instructions match the issued prescription; dates/timezone visible |
| Patient setup | Checklist distinguishes verified email, saved profile and active treatment; links reach Account/Care team; a box is optional |
| Patient profile | Existing fields survive a timezone edit; optional fields clear explicitly; invalid birth date/timezone cannot save; unverified account is prompted to verify |
| Dose history | Four weekly pages, day/status filters, null percentage for no evaluated doses, server counts, patient timezone and queued-record distinction; Android Back returns to Today |
| Treatment browsing | Status filter resets pagination; expandable details show inactive medications, notes and as-needed guidance; calendar dates do not shift across timezones |
| Patient ID sharing | Share sheet contains only own patient ID and consent instructions; cancelling has no side effect; recipient still needs accepted consent |
| Daily doses | Correct local date and IANA timezone; DST behavior; stopped courses have no future expected doses |
| Offline confirmation | Queue survives closing/reopening; reconnect sends the identical event; acknowledgement removes it; permanent conflicts remain reviewable |
| Shared phone | Different account cannot read/synchronize old queue or receive old account's reminders/push |
| Caregiver consent | Read-only records after acceptance; revoke immediately removes access and prevents new caregiver alerts |
| Push | Denied permission handled; foreground/background/killed-app behavior on real Android and iOS; invalid tokens/expired sessions stop new delivery |
| Local reminders | Opt-in schedules generic notifications; confirmations/logout cancel; foreground refresh updates the next 24 hours |
| Physical box | Provisioned slot count matches hardware; QR and manual pairing are one-use; foreign/stale binding events rejected |
| Ingestion confirmation | Opening a lid creates telemetry only; deliberate human confirmation records one canonical outcome; competing app/device retry has one winner |
| Box reassignment | Unpair, remove medication, re-pair to another account; old history and queued events never cross owners |
| Account deletion | Public flow works without app; one-use email proof erases owned data; retained clinician references are pseudonymous |
| Accessibility | Screen reader labels/focus, keyboard behavior, touch targets, contrast and font scaling on both languages |
| Interruption | Connectivity loss, process kill, device reboot, denied/revoked camera/notification permissions and low battery |
| Recovery | Restore encrypted backup into an empty isolated DB, restore required keyring, verify records/idempotency and measure recovery time |
| Operations | HTTPS/proxy identity, restricted diagnostics/admin access, least-privilege DB, alerting, bounded logs and load/capacity on actual staging infrastructure |

Every failure needs a reproducible issue, expected/actual result and a regression test
where practical. Keep clinical details, session tokens, pairing secrets and signing keys
out of screenshots, issues and logs. An unresolved acceptance failure or documented
dependency finding must be assessed before public launch.
