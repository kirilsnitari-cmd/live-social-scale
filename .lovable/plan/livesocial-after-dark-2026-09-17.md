# LiveSocial After Dark

## Goal
Unify the app around the existing Neon Sunset map identity without changing routes, data, permissions, publishing safeguards, or event behavior.

## Design system
- Promote the requested indigo, dark-surface, purple, coral, orange, pink, cyan, cream, lavender, and dark-on-cream colors into shared semantic tokens.
- Replace pale page chrome with a dark, subtly atmospheric app canvas and consistent translucent navigation/header surfaces.
- Keep warm cream for featured content and selected sheets; use dark elevated surfaces for supporting content.
- Standardize larger icons, glow restraint, active states, shadows, form controls, cards, empty states, drawers, dialogs, and sheets.
- Keep the purple LiveSocial logo unchanged and use the same large purple-to-coral create button everywhere.

## Screen updates
- **Discover:** larger image-led event cards, premium search, stronger LIVE treatment, and clear Tonight / Near you / People you may meet grouping using existing feed data.
- **Plans:** compact Tonight / Upcoming / Your plans / History hierarchy, a prominent first upcoming event, and the requested emotional empty state.
- **Profile:** dark cover header, larger glowing avatar, colorful interests, prominent Live status, image-led communities, and clear role styling.
- **Community and event details:** carry the same dark canvas, warm feature cards, image hierarchy, role/status colors, and action emphasis.
- **Creation and Copilot:** restyle existing event/community wizards and Community Copilot with the same dark surfaces, premium inputs, cream review cards, and unchanged manual-review safety.
- **Notifications and overlays:** update notification groups, all shared modals, dialogs, drawers, and bottom sheets through reusable primitives so the visual language remains consistent.

## Technical approach
- Add a scoped `after-dark` app theme and shared utilities in the global stylesheet rather than duplicating raw colors in screens.
- Apply the theme at the shared app shell and standalone community/event surfaces.
- Update shared card, form, overlay, and navigation primitives first, then refine the primary screens where their hierarchy needs screen-specific treatment.
- Reuse existing data for all sections; no new queries, tables, roles, policies, or routes.

## Verification
- Check Discover, Plans, Profile, Community, Event details, Create Event, Create Community, Community Copilot, Notifications, dialogs, and sheets on a phone viewport.
- Verify iPhone safe areas, sheet scrolling, keyboard-safe actions, text contrast, no overflow, and one consistent bottom navigation.
- Run the project typecheck and production build after the visual pass.
