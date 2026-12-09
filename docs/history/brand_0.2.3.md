# Historical Dawak identity — 0.2.3

> Superseded blue identity from November 2026. The prompt and dimensions below
> describe the earlier generated asset, not the current files. See
> [the current green brand guide](../dawak_brand.md).

Public Arabic name: **دواك**. English name: **Dawak**.

Tagline: **أدويتك ومتابعتك في مكان واحد.** / **Your medicines and care, in one place.**

The icon represents a medicine capsule and a recorded-dose check. The blue, white and mint palette fits the existing mobile interface. The image has no baked-in lettering so Arabic and English names remain real, accessible UI text.

## Asset and use

- Final image: [mobile/assets/dawak-icon.png](../../mobile/assets/dawak-icon.png), opaque RGB PNG, 1254 × 1254 pixels.
- Used for the iOS/Android app icon, the Android adaptive-icon foreground, the mobile header and the font-loading view. Expo generates the platform-specific sizes during native builds.
- The opaque blue square intentionally fills the adaptive foreground; the centered capsule fits within the launcher's safe mask area. Outer corner rounding is handled by the operating system.
- The application version for this identity is **0.2.3**. Existing package identifiers, Expo slug, deep-link scheme, secure-storage keys, Java namespaces and database names stay stable so branding does not create a different installation or data store.
- Built-in **image_gen** mode through the **imagegen** skill was used. No API-key CLI workflow was used. The final generated image was copied into this repository; runtime references never depend on an external generation folder.

## Final asset prompt

```text
Use case: logo-brand. Asset type: production mobile application icon for Dawak (دواك), an accessible medication reminder and treatment-follow-up app for patients, doctors and caregivers. Create one polished square 1024x1024 icon, straight-on artwork, not a mockup. Full-bleed solid cobalt blue background #225BD1, completely opaque, square corners. A single bold friendly geometric medicine capsule angled from bottom-left to top-right; white upper capsule half and soft mint #83E0C1 lower half, divided by a clean narrow cobalt seam. A simple white check mark is integrated into the mint half, showing recorded medication follow-up. Smooth, generously rounded geometry, crisp clean edges, very high contrast and strong legibility at 48 pixels, flat contemporary visual identity, calm trustworthy and approachable. Center the entire capsule/check symbol inside the middle 58 percent of the square with ample uninterrupted blue margin on every side, safe for circular and rounded-square launcher masks. No text, no lettering, no Arabic wordmark, no border, no frame, no baked rounded outer corners, no shadows, no gradients, no 3D, no tiny details, no medical cross, no watermark. Output only the finished icon image.
```
