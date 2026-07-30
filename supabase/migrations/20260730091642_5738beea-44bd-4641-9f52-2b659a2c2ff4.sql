CREATE OR REPLACE FUNCTION private.fuzz_live_coords()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
declare
  seed bigint;
  angle double precision;
  dist double precision;
begin
  if new.lat is null or new.lng is null then
    new.approx_lat := null;
    new.approx_lng := null;
    return new;
  end if;
  seed := ('x' || substr(md5(new.id::text), 1, 8))::bit(32)::bigint;
  angle := (seed % 360) * pi() / 180;
  dist := 0.08 + ((seed / 360) % 170) / 1000.0;
  new.approx_lat := round((new.lat + (dist / 111.0) * sin(angle))::numeric, 4);
  new.approx_lng := round((new.lng + (dist / (111.0 * cos(radians(new.lat)))) * cos(angle))::numeric, 4);
  return new;
end;
$$;

REVOKE ALL ON FUNCTION private.fuzz_live_coords() FROM PUBLIC, anon, authenticated;

REVOKE SELECT (lat, lng) ON public.live_statuses FROM authenticated, anon;