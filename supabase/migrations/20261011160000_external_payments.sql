-- External payments are host-confirmed records, never processor receipts.
CREATE TABLE public.event_payment_terms (
  event_id uuid PRIMARY KEY REFERENCES public.events(id) ON DELETE CASCADE,
  amount_cents integer NOT NULL CHECK (amount_cents > 0 AND amount_cents <= 10000000),
  currency text NOT NULL DEFAULT 'EUR' CHECK (currency = 'EUR'),
  method text NOT NULL CHECK (method IN ('link', 'on_site')),
  payment_url text CHECK (length(payment_url) <= 2000),
  recipient text NOT NULL CHECK (length(btrim(recipient)) BETWEEN 1 AND 100),
  instructions text NOT NULL CHECK (length(btrim(instructions)) BETWEEN 1 AND 500),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((method = 'on_site' AND payment_url IS NULL) OR (method = 'link' AND payment_url ~ '^https://(revolut\.me|paypal\.me|www\.paypal\.com|paypal\.com|buy\.stripe\.com|checkout\.revolut\.com)/[^[:space:]]+$'))
);
ALTER TABLE public.event_payment_terms ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.event_payment_terms TO anon, authenticated;
GRANT ALL ON public.event_payment_terms TO service_role;
CREATE POLICY "Visible event payment terms" ON public.event_payment_terms FOR SELECT TO anon, authenticated
USING (EXISTS (SELECT 1 FROM public.events e WHERE e.id = event_id));

CREATE TABLE public.event_payment_reports (
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('reported', 'confirmed', 'declined')),
  amount_cents integer NOT NULL,
  currency text NOT NULL,
  method text NOT NULL,
  payment_url text,
  recipient text NOT NULL,
  instructions text NOT NULL,
  reported_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz,
  confirmed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  PRIMARY KEY (event_id, user_id)
);
ALTER TABLE public.event_payment_reports ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.event_payment_reports TO authenticated;
GRANT ALL ON public.event_payment_reports TO service_role;
CREATE POLICY "Own payment reports or event host" ON public.event_payment_reports FOR SELECT TO authenticated
USING (user_id = auth.uid() OR EXISTS (SELECT 1 FROM public.events e WHERE e.id = event_id AND e.host_id = auth.uid()));

CREATE FUNCTION public.configure_event_payment(p_event_id uuid, p_amount_cents integer, p_method text, p_payment_url text, p_recipient text, p_instructions text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE host uuid;
BEGIN
  SELECT host_id INTO host FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF auth.uid() IS NULL OR host IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'payment_not_allowed'; END IF;
  -- Event lock serializes configuration and reports: never rewrite promised terms.
  IF EXISTS (SELECT 1 FROM public.event_payment_reports WHERE event_id = p_event_id) THEN RAISE EXCEPTION 'payment_terms_locked'; END IF;
  IF p_amount_cents IS NULL THEN
    DELETE FROM public.event_payment_terms WHERE event_id = p_event_id;
  ELSE
    INSERT INTO public.event_payment_terms(event_id, amount_cents, method, payment_url, recipient, instructions)
    VALUES (p_event_id, p_amount_cents, p_method, CASE WHEN p_method = 'link' THEN p_payment_url ELSE NULL END, btrim(p_recipient), btrim(p_instructions))
    ON CONFLICT (event_id) DO UPDATE SET amount_cents = excluded.amount_cents, method = excluded.method, payment_url = excluded.payment_url, recipient = excluded.recipient, instructions = excluded.instructions, updated_at = now();
  END IF;
END;
$$;

CREATE FUNCTION public.report_event_payment(p_event_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE terms public.event_payment_terms; host uuid; event_state text; event_end timestamptz;
BEGIN
  SELECT host_id, CASE WHEN review_status = 'approved' THEN status::text ELSE 'unavailable' END, coalesce(ends_at, starts_at + interval '2 hours') INTO host, event_state, event_end FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF auth.uid() IS NULL OR host = auth.uid() OR host IS NULL OR event_state <> 'active' OR event_end <= now()
    OR NOT EXISTS (SELECT 1 FROM public.event_participants WHERE event_id = p_event_id AND user_id = auth.uid() AND status = 'going')
    THEN RAISE EXCEPTION 'payment_not_allowed'; END IF;
  SELECT * INTO terms FROM public.event_payment_terms WHERE event_id = p_event_id;
  IF NOT FOUND OR terms.method <> 'link' THEN RAISE EXCEPTION 'payment_not_allowed'; END IF;
  INSERT INTO public.event_payment_reports(event_id, user_id, status, amount_cents, currency, method, payment_url, recipient, instructions)
  VALUES (p_event_id, auth.uid(), 'reported', terms.amount_cents, terms.currency, terms.method, terms.payment_url, terms.recipient, terms.instructions)
  ON CONFLICT (event_id, user_id) DO UPDATE SET status = 'reported', reported_at = now(), confirmed_at = NULL, confirmed_by = NULL
  WHERE event_payment_reports.status = 'declined';
END;
$$;

CREATE FUNCTION public.review_event_payment(p_event_id uuid, p_user_id uuid, p_confirm boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE host uuid; terms public.event_payment_terms;
BEGIN
  SELECT host_id INTO host FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF auth.uid() IS NULL OR host IS DISTINCT FROM auth.uid() OR p_user_id = host OR p_confirm IS NULL THEN RAISE EXCEPTION 'payment_not_allowed'; END IF;
  SELECT * INTO terms FROM public.event_payment_terms WHERE event_id = p_event_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'payment_not_allowed'; END IF;
  IF terms.method = 'on_site' AND p_confirm AND EXISTS (SELECT 1 FROM public.event_participants WHERE event_id = p_event_id AND user_id = p_user_id AND status = 'going') THEN
    INSERT INTO public.event_payment_reports(event_id, user_id, status, amount_cents, currency, method, recipient, instructions, confirmed_at, confirmed_by)
    VALUES (p_event_id, p_user_id, 'confirmed', terms.amount_cents, terms.currency, terms.method, terms.recipient, terms.instructions, now(), auth.uid())
    ON CONFLICT (event_id, user_id) DO UPDATE SET status = 'confirmed', confirmed_at = now(), confirmed_by = auth.uid();
  ELSE
    UPDATE public.event_payment_reports SET status = CASE WHEN p_confirm THEN 'confirmed' ELSE 'declined' END,
    confirmed_at = CASE WHEN p_confirm THEN now() ELSE NULL END, confirmed_by = auth.uid()
    WHERE event_id = p_event_id AND user_id = p_user_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'payment_report_missing'; END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.configure_event_payment(uuid, integer, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.report_event_payment(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.review_event_payment(uuid, uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.configure_event_payment(uuid, integer, text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_event_payment(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_event_payment(uuid, uuid, boolean) TO authenticated;

-- Interest only: this table cannot activate paid access or create a subscription.
CREATE TABLE public.pro_interest_requests (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.pro_interest_requests ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.pro_interest_requests TO authenticated;
GRANT ALL ON public.pro_interest_requests TO service_role;
CREATE POLICY "Own Pro request" ON public.pro_interest_requests FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Request Pro for yourself" ON public.pro_interest_requests FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
