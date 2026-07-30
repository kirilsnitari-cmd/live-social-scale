-- 1. Profile fields
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS interests text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS onboarding_completed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS hide_from_map boolean NOT NULL DEFAULT false;

-- 2. Approximate coordinates on live statuses
ALTER TABLE public.live_statuses
  ADD COLUMN IF NOT EXISTS approx_lat double precision,
  ADD COLUMN IF NOT EXISTS approx_lng double precision;

CREATE OR REPLACE FUNCTION private.fuzz_live_coords()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
declare
  seed double precision;
  angle double precision;
  dist double precision;
begin
  if new.lat is null or new.lng is null then
    new.approx_lat := null;
    new.approx_lng := null;
    return new;
  end if;
  -- deterministic per-row offset between 80 and 250 metres
  seed := ('x' || substr(md5(new.id::text), 1, 8))::bit(32)::bigint;
  angle := (seed % 360) * pi() / 180;
  dist := 0.08 + ((seed / 360)::bigint % 170) / 1000.0;
  new.approx_lat := round(((new.lat + (dist / 111.0) * sin(angle)))::numeric, 4);
  new.approx_lng := round(((new.lng + (dist / (111.0 * cos(radians(new.lat)))) * cos(angle)))::numeric, 4);
  return new;
end;
$$;

REVOKE ALL ON FUNCTION private.fuzz_live_coords() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_fuzz_live_coords ON public.live_statuses;
CREATE TRIGGER trg_fuzz_live_coords
  BEFORE INSERT OR UPDATE OF lat, lng ON public.live_statuses
  FOR EACH ROW EXECUTE FUNCTION private.fuzz_live_coords();

UPDATE public.live_statuses SET lat = lat WHERE lat IS NOT NULL;

-- exact coordinates must never leave the database for other users
REVOKE SELECT (lat, lng) ON public.live_statuses FROM authenticated, anon;

-- 3. Hidden users disappear from the map
DROP POLICY IF EXISTS "Active statuses visible to relevant users" ON public.live_statuses;
CREATE POLICY "Active statuses visible to relevant users"
ON public.live_statuses FOR SELECT TO authenticated
USING (
  auth.uid() = user_id
  OR (
    expires_at > now()
    AND NOT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = live_statuses.user_id AND p.hide_from_map
    )
    AND (
      community_id IS NULL
      OR private.is_community_member(community_id, auth.uid())
      OR EXISTS (
        SELECT 1 FROM public.communities c
        WHERE c.id = live_statuses.community_id AND c.visibility = 'public'
      )
    )
  )
);

-- 4. Auto-expire check-ins
CREATE EXTENSION IF NOT EXISTS pg_cron;

SELECT cron.unschedule('purge-expired-live-statuses')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'purge-expired-live-statuses');

SELECT cron.schedule(
  'purge-expired-live-statuses',
  '*/10 * * * *',
  $$DELETE FROM public.live_statuses WHERE expires_at < now() - interval '5 minutes'$$
);