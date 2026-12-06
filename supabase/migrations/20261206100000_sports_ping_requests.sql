-- Private, targeted sports requests (Ping System).
CREATE TABLE IF NOT EXISTS public.sports_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sport text NOT NULL CHECK (sport IN ('tennis', 'padel')),
  request_type text NOT NULL CHECK (request_type IN ('training', 'sparring')),
  city text NOT NULL,
  preferred_at timestamptz NOT NULL,
  skill_level text,
  budget numeric(10,2) CHECK (budget IS NULL OR budget >= 0),
  notes text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'matched', 'cancelled', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sports_request_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.sports_requests(id) ON DELETE CASCADE,
  provider_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  message text,
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, provider_user_id)
);

CREATE INDEX IF NOT EXISTS sports_requests_requester_created_idx
  ON public.sports_requests (requester_id, created_at DESC);
CREATE INDEX IF NOT EXISTS sports_request_recipients_provider_idx
  ON public.sports_request_recipients (provider_user_id, status, created_at DESC);

ALTER TABLE public.sports_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sports_request_recipients ENABLE ROW LEVEL SECURITY;

GRANT SELECT, UPDATE ON public.sports_requests TO authenticated;
GRANT SELECT, UPDATE ON public.sports_request_recipients TO authenticated;
GRANT ALL ON public.sports_requests, public.sports_request_recipients TO service_role;

CREATE POLICY sports_requests_read_participants ON public.sports_requests
  FOR SELECT TO authenticated
  USING (
    requester_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.sports_request_recipients r
      WHERE r.request_id = sports_requests.id AND r.provider_user_id = (SELECT auth.uid())
    )
  );
CREATE POLICY sports_requests_update_owner ON public.sports_requests
  FOR UPDATE TO authenticated
  USING (requester_id = (SELECT auth.uid()))
  WITH CHECK (requester_id = (SELECT auth.uid()));

CREATE POLICY sports_recipients_read_participants ON public.sports_request_recipients
  FOR SELECT TO authenticated
  USING (
    provider_user_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.sports_requests q
      WHERE q.id = sports_request_recipients.request_id AND q.requester_id = (SELECT auth.uid())
    )
  );
CREATE POLICY sports_recipients_update_provider ON public.sports_request_recipients
  FOR UPDATE TO authenticated
  USING (provider_user_id = (SELECT auth.uid()))
  WITH CHECK (provider_user_id = (SELECT auth.uid()));

-- Matching and creation happen atomically on the server. The request is never
-- broadcast publicly: only the requester and matched recipients can read it.
CREATE OR REPLACE FUNCTION public.create_sports_ping(
  p_sport text,
  p_request_type text,
  p_city text,
  p_preferred_at timestamptz,
  p_skill_level text DEFAULT NULL,
  p_budget numeric DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS TABLE(request_id uuid, matched_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_request_id uuid;
  v_role text;
  v_count integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_sport NOT IN ('tennis', 'padel') THEN RAISE EXCEPTION 'Invalid sport'; END IF;
  IF p_request_type NOT IN ('training', 'sparring') THEN RAISE EXCEPTION 'Invalid request type'; END IF;
  IF length(trim(coalesce(p_city, ''))) = 0 OR length(p_city) > 80 THEN RAISE EXCEPTION 'Invalid city'; END IF;
  IF p_preferred_at IS NULL OR p_preferred_at < now() THEN RAISE EXCEPTION 'Choose a future date and time'; END IF;
  IF p_budget IS NOT NULL AND p_budget < 0 THEN RAISE EXCEPTION 'Invalid budget'; END IF;
  v_role := CASE WHEN p_request_type = 'training' THEN 'coach' ELSE 'player' END;

  INSERT INTO public.sports_requests
    (requester_id, sport, request_type, city, preferred_at, skill_level, budget, notes)
  VALUES
    (auth.uid(), p_sport, p_request_type, trim(p_city), p_preferred_at, p_skill_level, p_budget, nullif(trim(p_notes), ''))
  RETURNING id INTO v_request_id;

  INSERT INTO public.sports_request_recipients (request_id, provider_user_id)
  SELECT v_request_id, sp.user_id
  FROM public.sports_profiles sp
  WHERE sp.user_id <> auth.uid()
    AND sp.is_available = true
    AND sp.role = v_role
    AND p_sport = ANY(sp.sports)
    AND lower(trim(coalesce(sp.city, ''))) = lower(trim(p_city))
  ON CONFLICT (request_id, provider_user_id) DO NOTHING;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN QUERY SELECT v_request_id, v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.create_sports_ping(text, text, text, timestamptz, text, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_sports_ping(text, text, text, timestamptz, text, numeric, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_sports_requests_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;
CREATE TRIGGER sports_requests_updated_at BEFORE UPDATE ON public.sports_requests
FOR EACH ROW EXECUTE FUNCTION public.set_sports_requests_updated_at();
