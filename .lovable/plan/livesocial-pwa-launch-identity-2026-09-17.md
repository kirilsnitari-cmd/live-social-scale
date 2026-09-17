# LiveSocial PWA Launch Identity

## Goal
Replace the old white poster-style installed-app artwork with the existing clean LiveSocial gradient pin on the After Dark indigo canvas, without changing routing, authentication, onboarding, or app behavior.

## Changes
- Rebuild the 192px and 512px PWA icons from the unchanged transparent LiveSocial pin.
- Create separate regular and maskable assets on `#11152E`; keep the pin centered, uncropped, and inside Android’s adaptive-icon safe zone.
- Rebuild the Apple touch icon from the same pin and indigo background so iPhone Home Screen matches Android.
- Update the manifest and document icon links to the new versioned assets, with correct `any` and `maskable` purposes and matching `#11152E` theme/background colors.
- Update notification icon references so no current installed-app surface points to the obsolete side-wave artwork.
- Add a short first-paint launch handoff: centered 96–120px pin, transparent container, subtle purple/coral glow, and smooth fade/scale entrance. It will respect reduced-motion settings and disappear immediately into the current screen.
- Keep Android status/navigation surfaces on the existing indigo theme through the manifest and theme metadata.

## Technical notes
- Android’s operating-system splash itself is manifest-driven and cannot run a custom web animation. The native phase will show the corrected adaptive icon and indigo background; the animated handoff begins at the app’s first rendered frame.
- Existing offline/update behavior, routes, authentication, and data logic remain unchanged.

## Verification
- Validate PNG dimensions, transparency/background, safe-zone placement, manifest paths, and icon accessibility.
- Check the launch handoff at phone sizes and with reduced motion.
- Check installed/standalone behavior on Android Chrome and iPhone-style browser conditions.
- Confirm typecheck and production build results from the project harness.
