# AI Booking Operator — technical foundation

## Current application constraints

- Existing app stack: React + TanStack Start, Supabase/Postgres, React Query, Mapbox, and existing courts/map queries.
- `public.courts` is the current map-facing venue/court inventory. Preserve its IDs and map integration.
- `public.booking_requests` has conflicting definitions in the Drizzle migration history: `0007_booking_requests.sql` and `0007_complete_court_booking_schema.sql` differ in user foreign key and RLS behavior. Do not add a second booking table or build automation on top of this ambiguity.
- PR #30 contains the sports profiles and Ping tables/RPCs, but it is still an open branch based on an older `main` commit. Reconcile it with the current main branch before depending on those tables or merging it.
- No live database migration, provider credential, or production deployment is part of this foundation.

## Target architecture

```
Channel adapters (web / Telegram / WhatsApp Business / future MAX)
                   |
          inbound webhook gateway
                   |
       identity + consent + idempotency
                   |
       conversation / request orchestrator
                   |
      intent extraction + clarification
                   |
      venue search + deterministic matcher
                   |
          booking request service
                   |
        partner dispatch / inbox
                   |
        venue offer + confirmation
                   |
       customer response + audit trail
```

AI is used to understand free text and draft responses. Authorization, matching eligibility, price arithmetic, offer expiry, state transitions, and booking confirmation are deterministic server-side operations.

## Suggested domain entities

Reuse `courts` as the venue/court listing layer initially. Add narrowly scoped entities only after the existing booking schema is reconciled:

- `venue_partner_contacts`: venue ID, contact name/role, channel, destination, enabled flag, consent/provenance, last verified timestamp.
- `booking_intents`: requester/contact, sport, city/area, requested time window, duration, budget, surface/indoor preference, status, source channel, idempotency key.
- `booking_intent_targets`: intent, venue, dispatch status, sent/received timestamps, delivery attempts.
- `booking_offers`: intent, venue, exact slot, duration, price/currency, offer expiry, source, status, venue confirmation reference.
- `channel_conversations` and `channel_messages`: provider-neutral conversation identity, direction, external message ID, safe message metadata, delivery status. Avoid storing unnecessary message contents or secrets.
- `booking_audit_events`: append-only state transition and operator action history.

Do not create all of these blindly. The final migration should align with the reconciled booking schema and existing profile/auth conventions.

## Booking state machine

`new -> clarifying -> matching -> contacting_partners -> collecting_offers -> awaiting_customer -> awaiting_venue_confirmation -> confirmed`

Terminal or exception states: `no_match`, `expired`, `cancelled`, `failed`, `needs_human`.

Rules:
- An offer is not a reservation.
- Customer selection is not venue confirmation.
- Only a partner booking API or an authorized venue operator can confirm a slot.
- Offers expire; expired offers cannot be selected.
- Duplicate inbound webhook deliveries must not create duplicate intents or partner messages.
- Every outbound partner message must be traceable to a request and a consented/configured destination.

## Matching v1

Hard filters:
- sport compatibility;
- active/verified venue;
- city/area and maximum travel radius;
- requested date/time window;
- indoor/outdoor and surface requirements when specified;
- budget ceiling when a verified price exists.

Ranking signals:
- distance;
- partner response reliability;
- data freshness;
- price fit;
- previous successful bookings.

Never infer slot availability from a venue listing, opening hours, reviews, or a stale schedule snapshot.

## Data acquisition and Yandex

Use official, contractually permitted Yandex APIs or licensed exports for discovery and geospatial enrichment. Before importing or retaining any field, confirm the applicable API terms and storage/attribution rules. Keep source, source record ID/URL where permitted, retrieved timestamp, and verification status.

Treat Yandex as a discovery/enrichment source, not as the booking system of record. Prefer venue-submitted and operator-verified contact, pricing, schedule, and availability data. Do not bulk-copy the full Maps catalogue or scrape pages in ways that bypass access controls or contractual restrictions.

Suggested venue data quality statuses: `discovered`, `contacted`, `claimed`, `verified`, `stale`, `rejected`.

## Messaging and regional rollout

Keep channel adapters separate from booking logic. A channel adapter implements inbound verification, outbound send, delivery status, and provider-specific opt-in/template rules.

For a Russia-first pilot, do not make WhatsApp a single point of failure. Start with a web intake/operator inbox and a locally viable messaging channel after confirming current legal and provider requirements. Add WhatsApp Business where it is available and permitted. Never use unofficial WhatsApp Web automation or consumer-account scraping for production messaging.

## Security and privacy

- Provider credentials live only in server-side secrets.
- Verify webhook signatures/tokens and reject replayed events.
- Use service-role access only inside server-side handlers; never expose it to the browser.
- RLS protects customer requests and contact data; partner contacts are not public.
- Collect explicit user messaging consent and partner operational-contact permission; retain the consent source and timestamp.
- Minimize retention of message bodies and personal data; support deletion/retention policies.
- Rate-limit inbound and outbound traffic; prevent unsolicited bulk outreach.
- Keep an operator override and immutable audit trail for manual decisions.

## Implementation sequence

1. Reconcile the duplicate booking migrations and confirm the canonical booking table/schema.
2. Reconcile PR #30 with current main and review sports profile/Ping migrations, RLS, and RPCs.
3. Add a provider-neutral booking-intent/offer model and deterministic matching tests.
4. Build an operator inbox and manual partner-response workflow; validate real demand before automation.
5. Add one inbound/outbound messaging adapter and webhook idempotency.
6. Add AI intent extraction with schema validation and human fallback.
7. Add licensed venue discovery/enrichment and partner onboarding tools.
8. Add automated confirmation only when partner integrations or reliable operator confirmation exist.
