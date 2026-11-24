# Dawak — current mobile screens

This is the shareable reference for the **current application**, exported from
`mobile/` (React Native 0.88 / Expo 58), rather than a hand-maintained design proposal.
The main interface is Arabic; the catalogue can also open every entry in English.

## Open the review

Extract the shared ZIP, open a terminal inside `dawak-product-design`, then run:

```bash
python3 -m http.server 8773 --bind 127.0.0.1
```

Open **http://127.0.0.1:8773/**. From the project repository, use:

```bash
python3 -m http.server 8773 --bind 127.0.0.1 --directory product-design
```

Start with `index.html`. Choose a role or search for a screen. Each entry has a
working deep link, a source filename, a description and an interactive phone
preview. Scroll **inside** the phone to see the complete page. “Open separately”
opens a screen at the browser's full size. Use the language selector for English.

Serve the files over HTTP; opening `file://` can restrict fonts, assets and imports.
No npm installation, backend, database or sign-in is needed by the recipient.

## Contents

- `index.html`, `catalog.css`, `catalog.js`: role-based screen explorer.
- `screen-catalog.js`, `screens.json`: complete screen/state inventory and deep links.
- `current/`: static HTML/JavaScript export of the actual mobile views; provenance
  records the source revision and export time.
- `platform.html`, `native-reference/`: native-only differences and dated Android
  screenshots from the existing fictional emulator QA.
- `account-pages/`: current email verification, password reset, email change and
  account deletion web pages, with fictional responses in this review only.
- `source-reference/` **in the ZIP**: readable original React Native view/component
  code, navigation, translations and Android alarm sources for another AI to inspect.
- `HANDOFF.md`: scope, important flows and instructions for the reviewing AI.
- `file-manifest.json` **in the ZIP**: SHA-256 for each packaged file.

Only synthetic data is used. The export cannot send emails, write to the live API,
produce real push delivery or schedule a medication alarm. Reloading a deep link
starts a new fictional session. Camera and geolocation have browser-specific
permissions. Map tiles require internet. Read `platform.html` before evaluating
Android/iOS permissions, time pickers, alarms or sharing sheets.

The owner dashboard and public APK download website are separate applications.
This reference covers the mobile app and its linked account pages.

## Regenerate after mobile changes

Use the project's supported **Node 24** with the mobile dependencies installed:

```bash
node product-design/scripts/build-current.mjs
node product-design/scripts/verify-current.mjs
python3 product-design/scripts/package-current.py
```

The browser verification uses a loopback server on port 8773 and a dedicated
Chromium debugging instance on port 9240; its reports go under `.local-build/`.
The export script creates a temporary copy and adds review hooks there. It does
not edit any mobile source, read environment files or use production accounts.
Generated `current/`, `version.js`, `screens.json` and account-page copies are
ignored by Git. Rebuild before packaging; the package script checks source hashes
against the export and rejects stale mobile code.

The resulting archive is `.local-build/dawak-current-product-design.zip`.

## Archived design proposals

`legacy.html` / `app.js` / `assets/mobile.css`, `LEGACY_HANDOFF.md`, and `next/`
are historical proposals retained for context. They are **not** the current
interface and are deliberately excluded from the share ZIP. The root `app.html`
now forwards to the current implementation. Existing tests for the old proposals
remain in their original locations.
