# External event ingestion lease RPC incident — 2026-12-22

## Observed impact

The scheduled Refresh external events workflow run on 2026-12-22
(50938399735) reached the authenticated ingestion endpoint, but the endpoint
returned HTTP 500 with {"error":"Ingestion unavailable"}.

The failing job was Import Cyprus events (157248021436). Its log shows the
OIDC-token request completed and the POST to /api/public/ingest-external-events
returned 500. This is not evidence of an OIDC authentication failure.

## Code path

In src/routes/api/public/ingest-external-events.ts, after authentication,
the handler calls supabaseAdmin.rpc("external_ingest_acquire",
{ _ttl_seconds: 900 }). A non-null leaseError is logged as
[ingest] lease error and mapped to the generic HTTP 500 response.
The import pipeline is not entered when this RPC fails.

## Safe diagnostic sequence

1. Inspect server-side logs for the same request window and capture the
   Postgres/PostgREST error code and message. Never expose credentials, bearer
   tokens, connection strings, or service-role keys in issue comments.
2. Inspect migration history in the connected staging database and verify
   that the migration defining external_ingest_acquire was applied.
3. Inspect the function signature and schema exposure. Confirm the RPC name,
   argument name/type (_ttl_seconds), return type, and execution grants for
   the role used by the server-side Supabase client.
4. Inspect the lease table and function body in staging. Check for missing
   relation/function, schema mismatch, permission denial, or incompatible
   migration state. Do not clear or modify production lease rows as a shortcut.
5. Reproduce the handler against staging with a valid test identity and verify
   acquired and already-running paths, plus release/expiry behavior.
6. Only after staging evidence identifies the cause, prepare a narrow fix and
   add a regression test for that specific failure.

## What is not established

The HTTP 500 alone does not identify whether the cause is a missing function,
missing table, grant/role issue, schema cache issue, or another database
exception. No production database inspection or mutation was performed.

## Acceptance criteria

- Staging RPC succeeds with the expected argument and return shape.
- A second concurrent acquisition is safely rejected as already running.
- Lease release and TTL recovery are covered by tests.
- Scheduled workflow no longer fails at lease acquisition.
- Authentication and single-flight behavior remain intact; no public bypass
  or production publishing toggle is introduced.
