-- Reconciliation migration: public.event_participants exists in the live database
-- but was never recorded in migration history. Every statement is guarded so this
-- is a no-op against production and reproduces the exact live behaviour on a
-- fresh database.

CREATE TABLE IF NOT EXISTS public.event_participants (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'going'::text,
  CONSTRAINT event_participants_event_id_user_id_key UNIQUE (event_id, user_id),
  CONSTRAINT event_participants_status_check CHECK (status = ANY (ARRAY['going'::text, 'interested'::text]))
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_participants TO authenticated;
GRANT ALL ON public.event_participants TO service_role;

ALTER TABLE public.event_participants ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'event_participants'
      AND policyname = 'Participants of visible events are viewable'
  ) THEN
    CREATE POLICY "Participants of visible events are viewable"
      ON public.event_participants FOR SELECT TO authenticated
      USING (EXISTS (
        SELECT 1 FROM public.events e
        WHERE e.id = event_participants.event_id
          AND (e.host_id = auth.uid()
               OR (e.visibility = 'public'::event_visibility AND e.status = 'active'::event_status))
      ));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'event_participants'
      AND policyname = 'Users can join events'
  ) THEN
    CREATE POLICY "Users can join events"
      ON public.event_participants FOR INSERT TO authenticated
      WITH CHECK (auth.uid() = user_id AND EXISTS (
        SELECT 1 FROM public.events e
        WHERE e.id = event_participants.event_id
          AND e.status = 'active'::event_status
          AND (e.visibility = 'public'::event_visibility OR e.host_id = auth.uid())
      ));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'event_participants'
      AND policyname = 'Users can update their own participation'
  ) THEN
    CREATE POLICY "Users can update their own participation"
      ON public.event_participants FOR UPDATE TO authenticated
      USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'event_participants'
      AND policyname = 'Users leave events and hosts remove participants'
  ) THEN
    CREATE POLICY "Users leave events and hosts remove participants"
      ON public.event_participants FOR DELETE TO authenticated
      USING (auth.uid() = user_id OR EXISTS (
        SELECT 1 FROM public.events e
        WHERE e.id = event_participants.event_id AND e.host_id = auth.uid()
      ));
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.event_participants'::regclass
      AND tgname = 'event_capacity_guard'
  ) THEN
    CREATE TRIGGER event_capacity_guard
      BEFORE INSERT ON public.event_participants
      FOR EACH ROW EXECUTE FUNCTION public.tg_event_capacity();
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.event_participants'::regclass
      AND tgname = 'tg_event_capacity_ins'
  ) THEN
    CREATE TRIGGER tg_event_capacity_ins
      BEFORE INSERT OR UPDATE OF status ON public.event_participants
      FOR EACH ROW EXECUTE FUNCTION public.tg_event_capacity();
  END IF;
END
$$;