ALTER TABLE public.external_events
  ADD COLUMN interested_count integer NOT NULL DEFAULT 0,
  ADD COLUMN going_count integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.tg_external_event_intent_counts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_event_id uuid;
BEGIN
  target_event_id := COALESCE(NEW.external_event_id, OLD.external_event_id);

  UPDATE public.external_events event
  SET interested_count = (
        SELECT count(*)::integer
        FROM public.external_event_intents intent
        WHERE intent.external_event_id = target_event_id
          AND intent.status = 'interested'
      ),
      going_count = (
        SELECT count(*)::integer
        FROM public.external_event_intents intent
        WHERE intent.external_event_id = target_event_id
          AND intent.status = 'going'
      )
  WHERE event.id = target_event_id;

  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION public.tg_external_event_intent_counts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_external_event_intent_counts() TO service_role;

CREATE TRIGGER external_event_intents_refresh_counts
  AFTER INSERT OR UPDATE OR DELETE ON public.external_event_intents
  FOR EACH ROW EXECUTE FUNCTION public.tg_external_event_intent_counts();

DROP FUNCTION public.external_event_intent_counts(uuid);