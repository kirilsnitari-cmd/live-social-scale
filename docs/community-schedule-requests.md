# Community schedule and operational messages

This release extends the existing community page, announcements and notification pipeline. It does not add a second chat system or a new payment processor. All new interface copy is available in English and Russian.

## Experience

- **Share schedule** opens native sharing or copies a permanent `/c/<slug-or-id>?view=schedule` link. The same link stays useful when classes change.
- Schedule cards group classes by date, show local time (with an explicit timezone), place, configured EUR price and availability for signed-in viewers. Cards lead to the existing event details and booking flow. Initial view covers the next seven calendar days; expand for up to 50 upcoming classes.
- Hosts, community admins and the owner can send a short message to all members or the going participants of one upcoming/ongoing class. Guests and ordinary members cannot publish broadcasts.
- An optional **I can help** button lets one eligible recipient volunteer. Only that person can withdraw. Managers can resolve and reopen a request; cancelled/ended class requests cannot be claimed again.
- Messages remain in the community. Broadcasts and first helper responses create durable notifications, respecting community announcement preferences. Notification and push links open and highlight the specific message, including older messages outside the latest 20.

## Deployment in Lovable

1. Sync the connected `main` branch.
2. Apply `supabase/migrations/20261011180000_community_schedule_requests.sql` **after** `20261011160000_external_payments.sql` and the existing notification/push migrations. Schedule prices depend on `event_payment_terms`; this release does not enable Pro sales or add a new paywall.
3. Publish the frontend/server changes together. A code sync alone does not apply SQL to the hosted database.
4. Verify with a coach and two participant accounts: share schedule, open as guest, book via an event, publish a class-only water request, claim it, confirm the second participant cannot claim it, withdraw and resolve.
5. On a real phone, enable app notifications and community announcements, send a message from the coach's account, and tap the delivered push. Existing VAPID keys, dispatch secret, browser subscription/service worker and dispatch scheduler must be configured. This change reuses that infrastructure; local tests do not prove delivery to a physical device.

## Access and limits

`community_schedule` is a SECURITY INVOKER RPC using the caller's existing community, event and payment-term RLS. It omits unpublished, cancelled and ended events. It returns no attendee identities, coordinates or private payment reports. Anonymous callers never read `event_participants`; attendee counts and availability are intentionally withheld until sign-in. Community-only events stay behind the existing membership rules. The legacy server-rendered `community_public_page` payload is also restricted to approved, city-visible classes so its metadata cannot bypass the new schedule permissions.

Announcements now enforce their actual audience in SELECT RLS. Event-targeted inserts require the class to belong to the same community and be active, approved and not ended. Server-owned helper/resolution fields cannot be set on insert or updated directly by clients. Volunteer changes lock the announcement row, and repeat claims deduplicate the author notification. Sends lock the community row and limit each author to six broadcasts per ten minutes; client-supplied timestamps cannot bypass the limit. Titles are limited to 120 characters, bodies to 600. Legacy oversized messages remain readable.

The new helper RPC is named `claim_community_help`, preserving the existing membership-approval RPC `respond_community_request`.

No auto-generated recurring classes, waitlist, subscriptions to activity plans, attendance CRM or white-label branding are included in this release.

## Verification

```sh
npx tsc --noEmit
npx vitest run src/lib/community-schedule-links.test.ts src/lib/__tests__/payment-links.test.ts src/lib/__tests__/event-companies.test.ts src/lib/__tests__/event-company.test.ts
PGLITE_MODULE_PATH=/path/to/@electric-sql/pglite/dist/index.js node scripts/security/test-community-schedule-requests.mjs
node scripts/security/check-migrations.mjs
node scripts/security/check-client-secrets.mjs
npm run build
```

The disposable PostgreSQL test uses the real baseline announcement policies, notification fanout and push enqueue trigger. It tests public/member visibility, audience isolation, preference suppression, one-helper claims, idempotency, resolution, cancellation, direct-update denial and the timestamp/rate-limit guard. External push waking is stubbed; it never calls production.
