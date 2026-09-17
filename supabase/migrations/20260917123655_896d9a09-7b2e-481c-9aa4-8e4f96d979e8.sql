ALTER TABLE public.external_events
  ADD COLUMN IF NOT EXISTS coord_precision text NOT NULL DEFAULT 'unknown';

CREATE UNIQUE INDEX IF NOT EXISTS external_events_source_key
  ON public.external_events (source, source_event_id);

CREATE TABLE IF NOT EXISTS public.external_event_rejections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_started_at timestamptz NOT NULL,
  source text NOT NULL,
  source_event_id text,
  source_url text,
  title text,
  reason text NOT NULL,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.external_event_rejections TO authenticated;
GRANT ALL ON public.external_event_rejections TO service_role;

ALTER TABLE public.external_event_rejections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read rejections" ON public.external_event_rejections;
CREATE POLICY "Admins read rejections"
  ON public.external_event_rejections
  FOR SELECT
  TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role));

CREATE INDEX IF NOT EXISTS external_event_rejections_recent
  ON public.external_event_rejections (created_at DESC);

DROP POLICY IF EXISTS "Admins read ingestion runs" ON public.external_ingestion_runs;
CREATE POLICY "Admins read ingestion runs"
  ON public.external_ingestion_runs
  FOR SELECT
  TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role));

-- Daily morning sync (06:00 Europe/Nicosia = 03:00 UTC). Overlap is already
-- prevented by the database lease in external_ingest_acquire().
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'external-events-ingest') THEN
    PERFORM cron.unschedule('external-events-ingest');
  END IF;
  PERFORM cron.schedule(
    'external-events-ingest',
    '0 3 * * *',
    $cmd$select public.external_ingest_wake();$cmd$
  );
END $$;