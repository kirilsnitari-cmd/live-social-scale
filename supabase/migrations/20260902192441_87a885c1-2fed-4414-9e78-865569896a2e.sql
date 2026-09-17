-- 1. run log: published counter
ALTER TABLE public.external_ingestion_runs
  ADD COLUMN IF NOT EXISTS published_count integer NOT NULL DEFAULT 0;

-- 2. single-flight lease (service-role only; no client access)
CREATE TABLE IF NOT EXISTS public.external_ingest_lease (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  locked_at timestamptz,
  expires_at timestamptz,
  last_finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.external_ingest_lease TO service_role;
ALTER TABLE public.external_ingest_lease ENABLE ROW LEVEL SECURITY;
-- No policies: only service_role / security-definer functions may touch it.

INSERT INTO public.external_ingest_lease (id) VALUES (true)
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE TRIGGER external_ingest_lease_updated_at
  BEFORE UPDATE ON public.external_ingest_lease
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. lease acquire / release
CREATE OR REPLACE FUNCTION public.external_ingest_acquire(_ttl_seconds integer DEFAULT 900)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ok boolean := false;
BEGIN
  UPDATE public.external_ingest_lease
     SET locked_at = now(),
         expires_at = now() + make_interval(secs => GREATEST(60, LEAST(_ttl_seconds, 3600)))
   WHERE id = true
     AND (expires_at IS NULL OR expires_at < now())
  RETURNING true INTO v_ok;
  RETURN COALESCE(v_ok, false);
END;
$$;

CREATE OR REPLACE FUNCTION public.external_ingest_release()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.external_ingest_lease
     SET locked_at = NULL,
         expires_at = NULL,
         last_finished_at = now()
   WHERE id = true;
END;
$$;

REVOKE ALL ON FUNCTION public.external_ingest_acquire(integer) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.external_ingest_release() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.external_ingest_acquire(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.external_ingest_release() TO service_role;

-- 4. vault-backed secret setter (service_role only)
CREATE OR REPLACE FUNCTION public.external_ingest_set_secret(_secret text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF _secret IS NULL OR length(_secret) < 24 THEN
    RAISE EXCEPTION 'secret too short';
  END IF;
  SELECT id INTO v_id FROM vault.secrets WHERE name = 'external_ingest_secret';
  IF v_id IS NULL THEN
    PERFORM vault.create_secret(_secret, 'external_ingest_secret', 'Shared secret for the external events ingestion endpoint');
  ELSE
    PERFORM vault.update_secret(v_id, _secret);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.external_ingest_set_secret(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.external_ingest_set_secret(text) TO service_role;

-- 5. scheduled wake: fires the ingestion endpoint with the vault secret
CREATE OR REPLACE FUNCTION public.external_ingest_wake()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_secret text;
  v_busy boolean;
BEGIN
  SELECT (expires_at IS NOT NULL AND expires_at > now()) INTO v_busy
    FROM public.external_ingest_lease WHERE id = true;
  IF COALESCE(v_busy, false) THEN
    RETURN; -- a run is still in flight; never start a second concurrent import
  END IF;

  SELECT decrypted_secret INTO v_secret
    FROM vault.decrypted_secrets WHERE name = 'external_ingest_secret';
  IF v_secret IS NULL THEN RETURN; END IF;

  PERFORM net.http_post(
    url := 'https://livesocial.app/api/public/ingest-external-events',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-ingest-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
END;
$$;

-- 6. recurring schedule every 6 hours
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'external-events-ingest') THEN
    PERFORM cron.unschedule('external-events-ingest');
  END IF;
  PERFORM cron.schedule(
    'external-events-ingest',
    '0 0,6,12,18 * * *',
    $cmd$select public.external_ingest_wake();$cmd$
  );
END;
$$;