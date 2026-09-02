-- External public events ingestion (additive; никак не влияет на events/live/communities)

CREATE TABLE public.external_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL,
  source_event_id text NOT NULL,
  source_url text NOT NULL,
  title text NOT NULL,
  description text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  timezone text NOT NULL DEFAULT 'Europe/Nicosia',
  is_all_day boolean NOT NULL DEFAULT false,
  venue_name text,
  address text,
  city text,
  lat double precision,
  lng double precision,
  category text NOT NULL DEFAULT 'other',
  source_image_url text,
  price_min numeric,
  price_max numeric,
  currency text,
  is_free boolean,
  status text NOT NULL DEFAULT 'upcoming',
  fingerprint text NOT NULL,
  source_refs jsonb NOT NULL DEFAULT '[]'::jsonb,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  source_updated_at timestamptz,
  import_confidence numeric NOT NULL DEFAULT 1,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT external_events_source_unique UNIQUE (source, source_event_id),
  CONSTRAINT external_events_status_check
    CHECK (status IN ('upcoming', 'active', 'ended', 'cancelled', 'stale')),
  CONSTRAINT external_events_coords_check
    CHECK ((lat IS NULL AND lng IS NULL) OR (lat IS NOT NULL AND lng IS NOT NULL)),
  CONSTRAINT external_events_ends_after_start CHECK (ends_at IS NULL OR ends_at >= starts_at)
);

-- Кросс-источниковая дедупликация: один реальный ивент — одна строка.
CREATE UNIQUE INDEX external_events_fingerprint_key ON public.external_events (fingerprint);
CREATE INDEX external_events_city_starts_idx
  ON public.external_events (city, starts_at)
  WHERE is_published;
CREATE INDEX external_events_status_starts_idx ON public.external_events (status, starts_at);
CREATE INDEX external_events_geo_idx
  ON public.external_events (lat, lng)
  WHERE is_published AND lat IS NOT NULL;

GRANT SELECT ON public.external_events TO anon;
GRANT SELECT ON public.external_events TO authenticated;
GRANT ALL ON public.external_events TO service_role;

ALTER TABLE public.external_events ENABLE ROW LEVEL SECURITY;

-- Публичные факты о городских событиях: только опубликованные и ещё не закрытые.
CREATE POLICY "Published external events are public"
  ON public.external_events
  FOR SELECT
  TO anon, authenticated
  USING (is_published AND status IN ('upcoming', 'active'));

CREATE TABLE public.external_ingestion_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  status text NOT NULL DEFAULT 'running',
  fetched_count integer NOT NULL DEFAULT 0,
  inserted_count integer NOT NULL DEFAULT 0,
  updated_count integer NOT NULL DEFAULT 0,
  deduped_count integer NOT NULL DEFAULT 0,
  skipped_count integer NOT NULL DEFAULT 0,
  error_count integer NOT NULL DEFAULT 0,
  error_summary text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT external_ingestion_runs_status_check
    CHECK (status IN ('running', 'ok', 'partial', 'failed', 'skipped'))
);

CREATE INDEX external_ingestion_runs_source_started_idx
  ON public.external_ingestion_runs (source, started_at DESC);

GRANT SELECT ON public.external_ingestion_runs TO authenticated;
GRANT ALL ON public.external_ingestion_runs TO service_role;

ALTER TABLE public.external_ingestion_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can read ingestion runs"
  ON public.external_ingestion_runs
  FOR SELECT
  TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role));

CREATE TABLE public.external_geocode_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lookup_key text NOT NULL UNIQUE,
  query text NOT NULL,
  lat double precision,
  lng double precision,
  provider text NOT NULL DEFAULT 'mapbox',
  resolved_label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.external_geocode_cache TO service_role;
ALTER TABLE public.external_geocode_cache ENABLE ROW LEVEL SECURITY;
-- Кэш геокодинга — только для серверного импорта, политик для клиентов нет.

CREATE TRIGGER external_events_set_updated_at
  BEFORE UPDATE ON public.external_events
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER external_geocode_cache_set_updated_at
  BEFORE UPDATE ON public.external_geocode_cache
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();