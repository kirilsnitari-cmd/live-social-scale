ALTER TABLE public.external_event_intents
  DROP CONSTRAINT external_event_intents_user_id_fkey;

ALTER TABLE public.external_event_intents
  ADD CONSTRAINT external_event_intents_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;