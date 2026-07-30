-- Exact GPS must never leave the database: grant SELECT column-by-column,
-- omitting lat/lng. Writes still accept them (fuzzing happens server-side).
revoke select on public.live_statuses from authenticated;
grant select (id, user_id, intention, category, place_id, community_id,
              approx_lat, approx_lng, expires_at, created_at, updated_at, is_demo)
  on public.live_statuses to authenticated;
grant insert, update, delete on public.live_statuses to authenticated;
grant all on public.live_statuses to service_role;