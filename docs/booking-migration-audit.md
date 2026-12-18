# Drizzle booking migration audit

Audit performed against `main` commit `31e8be108b9f151289d9760e8d8a8aa026bb2729`.

## Finding

The two files sharing the `0007` prefix are not both registered in Drizzle's migration ledger:

- `0007_complete_court_booking_schema.sql` is registered at journal index 7 in `drizzle/migrations/meta/_journal.json`.
- `0007_booking_requests.sql` is present in the directory but is **not** registered in the journal.

The repository config points Drizzle at `drizzle/migrations`; the ordered journal is `drizzle/migrations/meta/_journal.json`. The available evidence therefore does not support treating both files as sequential migrations applied by Drizzle. The unjournaled file remains a hazardous source of operator confusion and must not be applied manually.

The registered migration defines `booking_requests.user_id` referencing `public.profiles(id)`, with an insert policy requiring the authenticated user to own the row. The unjournaled alternative references `auth.users` and contains a permissive insert policy. Do not use the latter as a migration.

## Guard added

`scripts/security/check-drizzle-migrations.mjs` verifies unique and aligned journal indexes/tags, corresponding SQL files, and rejects unexpected unjournaled SQL. The known legacy file is an explicit documented exception.

This is a static repository check only. It does not inspect a live database, apply migrations, prove the database's migration history, or replace isolated staging validation.

## Remaining booking/Ping work

PR #30 still needs reconciliation against current `main`. Inspect its sports migrations with the registered booking schema and validate the combined sequence against a disposable staging database before integration. No production database changes are authorized.
