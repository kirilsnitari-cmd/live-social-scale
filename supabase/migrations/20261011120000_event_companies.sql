-- A company is an ordinary user-hosted event, with existing attendance and RLS.
ALTER TABLE public.events
  ADD COLUMN external_event_id uuid REFERENCES public.external_events(id) ON DELETE SET NULL;

CREATE INDEX events_external_event_id_idx ON public.events(external_event_id, starts_at)
  WHERE external_event_id IS NOT NULL;

-- Keep the source attribution separate from user-editable descriptions.
-- Invoker privileges: source lookups respect external_events RLS.
CREATE OR REPLACE FUNCTION public.validate_event_company()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE source_end timestamptz;
BEGIN
  IF NEW.external_event_id IS NULL THEN RETURN NEW; END IF;
  IF NEW.community_id IS NOT NULL OR NEW.visibility <> 'public' OR NOT NEW.show_in_city THEN
    RAISE EXCEPTION 'company_public_personal_only' USING ERRCODE = '23514';
  END IF;
  -- Existing hosts can still cancel/edit their company after the source expires.
  IF TG_OP = 'UPDATE' THEN
    IF NEW.external_event_id IS NOT DISTINCT FROM OLD.external_event_id
       AND NEW.starts_at IS NOT DISTINCT FROM OLD.starts_at THEN RETURN NEW; END IF;
  END IF;
  SELECT coalesce(ends_at, starts_at + interval '2 hours') INTO source_end
    FROM public.external_events
    WHERE id = NEW.external_event_id AND is_published AND status = 'active';
  IF source_end IS NULL OR source_end <= now() OR NEW.starts_at <= now() OR NEW.starts_at >= source_end THEN
    RAISE EXCEPTION 'company_source_unavailable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_event_company() FROM PUBLIC;
CREATE TRIGGER validate_event_company BEFORE INSERT OR UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.validate_event_company();

-- No policy changes: linking an event never grants extra read/write access.
