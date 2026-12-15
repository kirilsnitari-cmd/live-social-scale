# LiveSocial AI Booking Operator

## Product goal

Turn a plain-language request into a confirmed sports booking. LiveSocial remains the map-first discovery and marketplace product; messaging is an additional entry point, not a replacement for the app.

The first vertical is tennis and padel court rental in Moscow and nearby cities. Coach and sparring requests reuse the existing Ping marketplace once its branch is reconciled with current `main`.

## MVP user journey

1. A player sends a message: "Find an indoor tennis court in Dolgoprudny tomorrow around 19:00 for 90 minutes, up to 2,500 RUB."
2. The intake layer extracts sport, city/area, date/time, duration, indoor/outdoor preference, budget, and contact channel. If a required field is missing, it asks one concise follow-up.
3. The matcher searches LiveSocial's verified venue inventory. It must not present a venue as available merely because a listing exists.
4. The system creates a request and contacts opted-in venue partners through their configured channel.
5. A venue or an authorized booking integration returns a time-bound offer. The offer records price, slot, expiry, and confirmation source.
6. The customer chooses an offer. The system asks the venue to hold/confirm it if the venue has not already issued a binding reservation.
7. Only an explicit venue confirmation changes the booking to `confirmed`. The customer receives confirmation and cancellation details.

## Product principles

- **Outcome, not directory:** optimize for a confirmed reservation, not clicks to phone numbers.
- **Truthful availability:** distinguish `unknown`, `requested`, `offered`, `held`, and `confirmed`.
- **Human fallback:** route ambiguous requests, stale offers, cancellations, and failed partner delivery to an operator.
- **Channel-neutral:** one conversation and booking state machine; Telegram, web chat, WhatsApp Business, and other channels are adapters.
- **Map remains central:** venues and courts continue to appear in the existing universal map; the booking operator deep-links to those records.
- **Consent and provenance:** store where venue data came from, when it was verified, and the basis for contacting a person. Do not treat a public phone number as consent for automated promotional messaging.

## MVP scope

### In scope
- Search and manage verified tennis/padel venues.
- Capture rental requests from a messaging channel and web form.
- Match requests against venue attributes and geography.
- Send structured availability requests to opted-in venue contacts.
- Collect offers, expiry times, and explicit confirmation.
- Operator inbox and complete request history.
- Russian and English message templates.

### Out of scope for the first pilot
- Claiming real-time inventory from public map listings.
- Automatically charging customers or paying clubs.
- Unattended cancellation/refund decisions.
- Bulk scraping or republishing the entire Yandex Maps catalogue.
- WhatsApp as the only channel or a dependency for the Russian pilot.

## Success metrics for the pilot

- Request-to-first-human/venue-response time.
- Percentage of requests receiving at least one valid offer.
- Offer-to-confirmed-booking conversion.
- Median time from request to confirmed booking.
- Partner response rate and stale-offer rate.
- Repeat booking rate and operator minutes per completed booking.

The first pilot should prove that a small network of responsive clubs can reliably confirm bookings before expanding the venue catalogue.
