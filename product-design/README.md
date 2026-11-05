# دواك — Dawak · original mobile direction

A new, independently implemented mobile UX proposal. No HTML, styles, generator,
components or scripts are imported from the old `design/` export, which was removed
at the owner's request.
This is a local interactive design reference. The API-connected React Native
implementation is in `mobile/`; see [first-version status](../docs/mobile_first_version.md).

```bash
python3 -m http.server 8766 --bind 127.0.0.1 --directory product-design
```

Open [the review page](http://127.0.0.1:8766/). Patient, doctor and caregiver entry
points are available in Arabic and English. Inside a phone screen, use the small
external Preview menu to change role/language, enlarge text, simulate offline mode,
end consent or reset the fictional state. Embedded review frames hide those tools.

The prototype uses session storage for fictional draft/interaction data. Role
previews are independent; these are not separate clients connected to shared data.
No credentials are retained. No API requests, emails, system permissions, camera,
hardware actions or real medication reminders run. Use sample data only.

- `app.html`, `app.js`: accessible route-based mobile reference and local journeys.
- `assets/mobile.css`: independent visual tokens, layouts and responsive behavior.
- `assets/fonts/`: unmodified local Noto Arabic UI/Latin fonts; redistribution notice
  and license text are included in `NOTICE.txt`.
- `HANDOFF.md`: rationale, task flows, API boundaries and remaining release work.
- `report-data.mjs`: complete fictional dose occurrences, periods and summaries.
- `report-data.test.mjs`: summary reconciliation and accepted/queued/empty cases.
- `verify.mjs`: local Chromium rendering and connected-journey checks.

Review the updated [caregiver entry](http://127.0.0.1:8766/app.html?role=caregiver&lang=ar),
[Add a patient](http://127.0.0.1:8766/app.html?role=caregiver&lang=ar#request-access),
and [doctor/caregiver dose report](http://127.0.0.1:8766/app.html?role=doctor&lang=ar#dose-history).
The same report is reachable through a caregiver's accepted patient. Its medicine
cards and daily rows open detailed doses, with a status filter and source prescription.
Review-only states: `#dose-loading`, `#dose-error`, `#dose-partial`. Today shows a
pending-only period; the previous week shows an empty period in the fixtures.

Do not copy this HTML into React Native or treat local browser state as an
authorization mechanism. Reuse the existing API client, ownership/consent checks,
timezone/confirmation rules and offline queue when implementing the native design.

For optional browser verification, keep the preview server running, start a
dedicated Chromium instance, then use Node 24:

```bash
chromium --headless --disable-gpu --no-first-run --remote-debugging-address=127.0.0.1 --remote-debugging-port=9239 --user-data-dir=/tmp/smart-medication-original-mobile-check about:blank
node product-design/verify.mjs
```

Keep the debugging port on loopback. The check closes its dedicated browser and
writes reports/screenshots under ignored `.local-build/original-mobile-design/`.

Run the fixture invariants without a browser:

```bash
node --test --test-isolation=none product-design/report-data.test.mjs
```
