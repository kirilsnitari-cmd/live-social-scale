CREATE TABLE public.external_event_intents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_event_id uuid NOT NULL REFERENCES public.external_events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT external_event_intents_user_event_key UNIQUE (external_event_id, user_id),
  CONSTRAINT external_event_intents_status_check CHECK (status IN ('interested', 'going'))
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.external_event_intents TO authenticated;
GRANT ALL ON public.external_event_intents TO service_role;

ALTER TABLE public.external_event_intents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read their own external event intent"
  ON public.external_event_intents
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own external event intent"
  ON public.external_event_intents
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.external_events event
      WHERE event.id = external_event_id
        AND event.is_published
        AND event.status IN ('upcoming', 'active')
    )
  );

CREATE POLICY "Users can update their own external event intent"
  ON public.external_event_intents
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.external_events event
      WHERE event.id = external_event_id
        AND event.is_published
        AND event.status IN ('upcoming', 'active')
    )
  );

CREATE POLICY "Users can delete their own external event intent"
  ON public.external_event_intents
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX external_event_intents_event_status_idx
  ON public.external_event_intents (external_event_id, status);

CREATE TRIGGER external_event_intents_set_updated_at
  BEFORE UPDATE ON public.external_event_intents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.external_event_intent_counts(_event_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'interested_count', count(*) FILTER (WHERE status = 'interested'),
    'going_count', count(*) FILTER (WHERE status = 'going')
  )
  FROM public.external_event_intents
  WHERE external_event_id = _event_id;
$$;

REVOKE ALL ON FUNCTION public.external_event_intent_counts(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.external_event_intent_counts(uuid) TO anon, authenticated, service_role;