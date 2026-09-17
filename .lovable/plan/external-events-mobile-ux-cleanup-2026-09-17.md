# External events mobile UX cleanup

## Scope
- Change only imported/external event presentation and per-user intent state.
- Preserve ingestion, deduplication, ranking, Map architecture, navigation, community events, and user-hosted events.

## Build
1. Make Discover imported-event rows mobile-safe: 56px media, two-line title, one-line date/venue, compact indicator, no description, full-row tap target, and `min-w-0`/width constraints through the external section.
2. Add a reusable compact external-event drawer with an initial mobile height near 60dvh, internal scrolling, compact image/title/date/place, collapsed description with “More,” intent and utility actions, and visible attribution.
3. Open that drawer from imported-event cards in Discover and imported search results; keep Map using the same shared content inside its existing marker drawer. Keep `/x/{id}` as the shareable page, with compact mobile presentation and normal desktop containment.
4. Add `external_event_intents` with one row per user/event, `interested` or `going`, explicit grants, RLS limited to each user’s own row, and count-only public RPC output so identities are never exposed.
5. Add optimistic intent hooks. Signed-out taps go through the existing auth route with `/x/{id}` as the safe return destination.
6. Directions prefer trusted coordinates, otherwise use the existing venue/address text without geocoding or invented coordinates. Reuse the existing calendar export.
7. Add RU/EN labels and the non-RSVP disclaimer.

## Verification
- Apply and verify the migration.
- Run focused tests/typecheck/build through the project harness.
- Use browser checks at 375px and 390px for overflow, long Greek titles, drawer height/scrolling, direct URL behavior, auth return, persistence after refresh, directions, calendar, and official-source links.
