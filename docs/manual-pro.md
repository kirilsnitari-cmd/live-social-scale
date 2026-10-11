# Manual LiveSocial Pro

## Offer and actual scope

- €15, EUR, 30 days from administrator receipt confirmation. No automatic renewal.
- Payment destination: `https://revolut.me/csnitari`, provided by the owner.
- Pro currently unlocks configuration of class payment terms/tracking. It does not advertise recurring schedules, attendance CRM, passes or white label as delivered.
- Existing participant receipt confirmation, booking, cancellation and participant visibility are not paywalled. Students do not pay for Pro to book a class.

## Launch

1. Apply the preceding external-payment migration, then `supabase/migrations/20261011170000_manual_pro.sql` via Lovable's active migration workflow, once. Publish the frontend.
2. The verified operator account must already have the platform `admin` role in `user_roles`; community ownership/admin is insufficient. No user is automatically promoted and no account identity is guessed.
3. In Settings → Pro payment administration, enter seller/payment/refund terms and an actual support contact. Verify the reusable Revolut link accepts the intended payments and the reference can be checked.
4. Enable sales explicitly. Before that, Pro remains interest-only and class payment configuration remains available for testing.
5. Customers create an order, copy `LS-<order UUID>` into the transfer comment, transfer exactly €15, return, and report payment.
6. The platform admin checks the actual transfer, amount and reference independently, then confirms the matching order. Reporting, opening a link or returning from checkout never grants access.

Pausing sales stops new orders, preserves existing orders and does not remove the Pro gate. Existing paid access continues until expiry. New paid confirmations add 30 days to the later of now/current expiry. Repeated confirmation of the same order is idempotent. Declining a reported order neither grants access nor refunds money. Refunds and mistaken administrative confirmations require support reconciliation; this version has no automatic refund/revocation tool.

## Security and acceptance

Own orders/access or platform-admin-only reads; no client writes to offer, orders or access. RPCs validate authenticated identity, administrator role and status transitions on the server. Orders retain snapshots of amount, duration, payment destination, terms and support contact. The database enforces Pro expiry for configuration even if browser state is manipulated.

Run `scripts/security/test-manual-pro.mjs` with separately installed `@electric-sql/pglite` (`PGLITE_MODULE_PATH` may point at its entry point). It creates an isolated in-memory PostgreSQL database; no production connection or real transfers are used.

Staging: verify sales-disabled state, incomplete-terms launch rejection, separate customer/admin accounts, order reference, no access after report alone, admin receipt confirmation, repeated confirmation, renewal, expiry and sales pause. Verify RU/EN and review actual Revolut receipt manually before launch.
