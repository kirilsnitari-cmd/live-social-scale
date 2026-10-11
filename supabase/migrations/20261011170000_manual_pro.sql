-- One-time manual payments for 30 days. No processor receipt or auto-renewal.
CREATE TABLE public.pro_offer (
  id boolean PRIMARY KEY DEFAULT true CHECK(id),
  enabled boolean NOT NULL DEFAULT false,
  tools_paywalled boolean NOT NULL DEFAULT false,
  amount_cents integer NOT NULL DEFAULT 1500 CHECK(amount_cents = 1500),
  currency text NOT NULL DEFAULT 'EUR' CHECK(currency = 'EUR'),
  duration_days integer NOT NULL DEFAULT 30 CHECK(duration_days = 30),
  payment_url text NOT NULL DEFAULT 'https://revolut.me/csnitari' CHECK(payment_url = 'https://revolut.me/csnitari'),
  payment_terms text CHECK(length(payment_terms) <= 2000),
  support_contact text CHECK(length(support_contact) <= 200),
  CHECK(NOT enabled OR (payment_terms IS NOT NULL AND length(btrim(payment_terms)) > 0 AND support_contact IS NOT NULL AND length(btrim(support_contact)) > 0))
);
INSERT INTO public.pro_offer(id) VALUES(true);
ALTER TABLE public.pro_offer ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.pro_offer TO authenticated;
GRANT ALL ON public.pro_offer TO service_role;
CREATE POLICY "Signed in users read Pro offer" ON public.pro_offer FOR SELECT TO authenticated USING (id = true);

CREATE TABLE public.pro_payment_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount_cents integer NOT NULL CHECK(amount_cents = 1500),
  currency text NOT NULL CHECK(currency = 'EUR'),
  duration_days integer NOT NULL CHECK(duration_days = 30),
  payment_url text NOT NULL CHECK(payment_url = 'https://revolut.me/csnitari'),
  payment_terms text NOT NULL,
  support_contact text NOT NULL,
  status text NOT NULL DEFAULT 'created' CHECK(status IN ('created','reported','confirmed','declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reported_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  granted_until timestamptz
);
CREATE UNIQUE INDEX pro_one_open_order ON public.pro_payment_orders(user_id) WHERE status IN ('created','reported');
ALTER TABLE public.pro_payment_orders ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.pro_payment_orders TO authenticated;
GRANT ALL ON public.pro_payment_orders TO service_role;
CREATE POLICY "Own Pro orders or platform admin" ON public.pro_payment_orders FOR SELECT TO authenticated
USING(user_id = auth.uid() OR private.has_role(auth.uid(),'admin'::public.app_role));

CREATE TABLE public.pro_access (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  valid_until timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.pro_access ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.pro_access TO authenticated;
GRANT ALL ON public.pro_access TO service_role;
CREATE POLICY "Own Pro access or platform admin" ON public.pro_access FOR SELECT TO authenticated
USING(user_id = auth.uid() OR private.has_role(auth.uid(),'admin'::public.app_role));

CREATE FUNCTION public.set_pro_sales(p_enabled boolean,p_payment_terms text DEFAULT NULL,p_support_contact text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role(auth.uid(),'admin'::public.app_role) OR p_enabled IS NULL THEN RAISE EXCEPTION 'pro_admin_required'; END IF;
  UPDATE public.pro_offer SET enabled = p_enabled,
  tools_paywalled = tools_paywalled OR p_enabled,
  payment_terms = CASE WHEN p_enabled THEN coalesce(p_payment_terms,payment_terms) ELSE payment_terms END,
  support_contact = CASE WHEN p_enabled THEN coalesce(p_support_contact,support_contact) ELSE support_contact END WHERE id;
END;
$$;

CREATE FUNCTION public.create_pro_order()
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE offer public.pro_offer; result uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'pro_sign_in'; END IF;
  SELECT * INTO offer FROM public.pro_offer WHERE id;
  IF NOT FOUND OR NOT offer.enabled THEN RAISE EXCEPTION 'pro_sales_disabled'; END IF;
  INSERT INTO public.pro_payment_orders(user_id,amount_cents,currency,duration_days,payment_url,payment_terms,support_contact)
  VALUES(auth.uid(),offer.amount_cents,offer.currency,offer.duration_days,offer.payment_url,offer.payment_terms,offer.support_contact)
  ON CONFLICT (user_id) WHERE status IN ('created','reported') DO UPDATE SET user_id = excluded.user_id
  RETURNING id INTO result;
  RETURN result;
END;
$$;

CREATE FUNCTION public.report_pro_payment(p_order_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'pro_sign_in'; END IF;
  UPDATE public.pro_payment_orders SET status='reported', reported_at=now()
  WHERE id=p_order_id AND user_id=auth.uid() AND status='created';
  IF NOT FOUND AND NOT EXISTS (SELECT 1 FROM public.pro_payment_orders WHERE id=p_order_id AND user_id=auth.uid() AND status IN ('reported','confirmed')) THEN RAISE EXCEPTION 'pro_order_unavailable'; END IF;
END;
$$;

CREATE FUNCTION public.review_pro_payment(p_order_id uuid,p_confirm boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE item public.pro_payment_orders; expiry timestamptz;
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role(auth.uid(),'admin'::public.app_role) OR p_confirm IS NULL THEN RAISE EXCEPTION 'pro_admin_required'; END IF;
  SELECT * INTO item FROM public.pro_payment_orders WHERE id=p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'pro_order_unavailable'; END IF;
  -- Repeated confirmation never extends the same paid order twice.
  IF item.status='confirmed' AND p_confirm THEN RETURN; END IF;
  IF item.status <> 'reported' THEN RAISE EXCEPTION 'pro_order_unavailable'; END IF;
  IF p_confirm THEN
    INSERT INTO public.pro_access(user_id,valid_until) VALUES(item.user_id,now()+make_interval(days => item.duration_days))
    ON CONFLICT(user_id) DO UPDATE SET valid_until=greatest(pro_access.valid_until,now())+make_interval(days => item.duration_days),updated_at=now()
    RETURNING valid_until INTO expiry;
  END IF;
  UPDATE public.pro_payment_orders SET status=CASE WHEN p_confirm THEN 'confirmed' ELSE 'declined' END,
  reviewed_at=now(),reviewed_by=auth.uid(),granted_until=expiry WHERE id=p_order_id;
END;
$$;

-- Once sales launch, Pro is required to configure payment tracking. Existing
-- receipt confirmations remain available even after Pro expires.
CREATE FUNCTION public.guard_pro_payment_tools()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM public.pro_offer WHERE id AND tools_paywalled)
    AND NOT private.has_role(auth.uid(),'admin'::public.app_role)
    AND NOT EXISTS(SELECT 1 FROM public.pro_access WHERE user_id=auth.uid() AND valid_until > now())
    THEN RAISE EXCEPTION 'pro_required'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER require_pro_payment_tools BEFORE INSERT OR UPDATE ON public.event_payment_terms FOR EACH ROW EXECUTE FUNCTION public.guard_pro_payment_tools();

REVOKE ALL ON FUNCTION public.set_pro_sales(boolean,text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_pro_order() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.report_pro_payment(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.review_pro_payment(uuid,boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.guard_pro_payment_tools() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_pro_sales(boolean,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_pro_order() TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_pro_payment(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_pro_payment(uuid,boolean) TO authenticated;
