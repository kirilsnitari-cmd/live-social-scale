# Weekly community classes

After publishing an approved community event, its host can choose **Repeat weekly** on the success screen or in the event actions. Select weekdays, 1–12 weeks and the class timezone. Review every additional date and the copied payment terms before confirming. The original date is not duplicated; the window covers the next `weeks × 7` calendar days after it, with a maximum of 40 additional classes.

The backend computes authoritative dates using PostgreSQL timezone data. Local start time is preserved across daylight saving changes; elapsed class duration is preserved. Nonexistent spring-forward times produce an error instead of silently shifting the class. For ambiguous autumn clock times, PostgreSQL selects the standard-time occurrence; review the displayed offset/time before confirming.

Every date is a normal, independently editable/cancellable event. Name, description, venue coordinates, cover, capacity, community, visibility, city distribution and configured payment terms are copied. Attendees, check-ins and payment reports are never copied. Series-wide editing/cancellation and endless automatic renewal are not part of this release.

Only the original host who currently manages the community can repeat an active approved class. Personal/imported-company events, pending/rejected/cancelled/ended classes and ordinary member submissions cannot be used. Existing Pro payment guards still apply when copying configured payment terms; any failed payment guard rolls back the entire batch.

Preview revisions detect source/event-payment changes before creation. A request UUID makes network retries idempotent. A source-row lock and private occurrence index prevent overlapping batches from duplicating dates from the same source. Internal batch tables have RLS, no client grants or policies, and are not exposed through the Data API. A batch emits one community schedule notification, respecting `new_events` preferences, rather than one push per date. Its notification and push links open the schedule. Existing individual event reminders and bookings continue to work.

## Lovable release

Sync the connected branch, apply `supabase/migrations/20261011190000_weekly_classes.sql` after the previous external-payment, Pro, community and notification migrations, then publish the code. Verify on two accounts: create a community class, configure its payment terms if needed, repeat on two weekdays, inspect dates across the Cyprus clock change, book one date, and cancel a different date. Payment/link changes on one copied class do not automatically update the others. Device push delivery still needs the existing configured dispatcher and an enabled subscription.

## Checks

```sh
PGLITE_MODULE_PATH=/path/to/@electric-sql/pglite/dist/index.js node scripts/security/test-weekly-classes.mjs
node scripts/security/test-migration-parser.mjs
node scripts/security/check-migrations.mjs
node scripts/security/check-client-secrets.mjs
npx tsc --noEmit
npm run build
```

Tests use a disposable local PostgreSQL database, real payment/Pro guards and notification fanout. They verify authorization, Cyprus DST, revision checks, atomic rollback, retries, overlap detection, copied visibility/payment terms, separate bookings and preference-aware notification counts. They never send production notifications or change the hosted database. The migration checker now distinguishes explicit private-schema tables from unqualified public tables named `private`.
