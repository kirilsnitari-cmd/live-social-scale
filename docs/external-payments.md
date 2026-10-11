# External class payments and Pro interest

## Delivered

- Signed-in event hosts configure EUR price, reusable Revolut/PayPal/Stripe checkout link or payment on site, recipient and mandatory payment/cancellation instructions from event details.
- Visitors see terms before booking. Going participants can open checkout and report completed payment; opening checkout never changes payment status.
- Only the event host confirms receipt or marks a payment unconfirmed. Community administrators who are not the event host do not gain financial access.
- Financial records are readable by the participant and event host only. Terms inherit ordinary event visibility; no elevated public event read is introduced.
- Reports keep a snapshot of terms; configuration is locked after the first record. Event deletion cascades records. Cancellation/leaving does not refund or erase a payment record.
- LiveSocial Pro initially accepts interest requests. The follow-up manual Pro migration adds an optional €15/30-day offer requiring an explicit platform-admin launch; see `docs/manual-pro.md`. No automatic renewal or processor verification is implied.
- All system copy is RU/EN.

## Deployment

Apply `supabase/migrations/20261011160000_external_payments.sql` through the project's Lovable database migration workflow, then publish frontend. The project also contains Drizzle configuration; ask Lovable to register/apply this SQL in its active migration system once. Do not run it twice or regenerate the existing schema from the intentionally blank Drizzle schema file.

GitHub sync alone does not apply database changes. Existing booking works without the migration; payment details show an unavailable notice instead of inventing a free/paid state.

## Acceptance on staging

1. Host configures a EUR price, recipient, reusable payment link and cancellation policy; guest sees terms before authentication.
2. Join with account B; checkout opens separately and status does not change. B reports payment, host verifies receipt and confirms. B cannot confirm itself, see C's financial records or reset its confirmed record by calling report again.
3. Host can correct an erroneous confirmation to unconfirmed; B can report again. The buttons explain that no money/refund is initiated.
4. With payment on site, host can confirm a going participant. No external checkout or participant report is shown.
5. After reporting, host cannot change price/recipient/link. Cancelled/ended classes cannot receive new reports. Existing confirmations can still be reconciled.
6. Host sees every going participant, including more than 24; report IDs remain visible for former participants. Attendees are loaded independently of the public avatar preview.
7. Settings: one Pro request per user, no billing/access activation. Check both RU and EN.

## Next step for real Pro billing

Tests: run `npx vitest run src/lib/__tests__/payment-links.test.ts` and `node scripts/security/test-event-payments.mjs` with a separately installed `@electric-sql/pglite` (or `PGLITE_MODULE_PATH` pointing to its entry point). The PostgreSQL test uses an isolated in-memory database and never connects to production.

Requires the owner's payment account, final price, product definition and billing/cancellation terms. For automatic subscriptions use server-created checkout and signed, idempotent provider webhooks to grant/revoke access based on actual payment/subscription state. A successful redirect or client-written record must never grant paid access.

External checkout links must be reusable, support the organiser's use case and charge the configured amount. LiveSocial cannot verify provider-side link amount, expiry or recipient and does not collect card data or process refunds.
