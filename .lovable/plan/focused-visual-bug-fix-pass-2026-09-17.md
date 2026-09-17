# Focused visual bug-fix pass

## Scope
- Remove unintended framing from every LiveSocial logo instance without changing the artwork.
- Make active-community cards resilient to long names, metadata, next-event text, and compact Join actions.
- Reduce the map to one visible 52–56px circular location control, correctly spaced above navigation and iPhone safe areas.
- Harden shared cards, main screen shells, and bottom sheets against horizontal overflow while preserving the current After Dark styling.
- Resolve the observed Welcome hydration mismatch without changing authentication or onboarding behavior.

## Implementation
- Centralize the logo’s borderless, transparent presentation in the shared brand component and remove wrapper glow styles that produce rectangular shadows.
- Convert the community card’s main row to a constrained responsive grid, add `min-width: 0`, truncation, stable action sizing, and clipping at rounded boundaries.
- Keep Mapbox geolocation as the location engine but hide its native button container robustly; restyle the single app-owned control as a 54px circle at 16px right with safe navigation clearance.
- Add shared overflow constraints to app shells, cards, drawers, sheets, and dialogs where they cannot affect behavior.
- Stabilize first-render session state so `/welcome` produces matching server and client markup.

## Verification
- Inspect rendered DOM for one visible location button and no framed logo wrappers.
- Check Welcome, Map, Discover, Plans, Profile, Communities, Events, and representative bottom sheets at small iPhone widths for horizontal overflow.
- Verify the active community card with long content and visible Join action.
- Run typecheck and the production build; confirm routes and user flows remain unchanged.
