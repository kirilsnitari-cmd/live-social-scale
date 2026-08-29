ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS referral_code text,
  ADD COLUMN IF NOT EXISTS referred_by uuid,
  ADD COLUMN IF NOT EXISTS referred_at timestamptz;

CREATE OR REPLACE FUNCTION public.generate_referral_code()
RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  candidate text;
BEGIN
  LOOP
    candidate := substr(md5(random()::text || clock_timestamp()::text), 1, 8);
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE referral_code = candidate) THEN
      RETURN candidate;
    END IF;
  END LOOP;
END;
$$;

UPDATE public.profiles SET referral_code = public.generate_referral_code() WHERE referral_code IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_referral_code_key ON public.profiles (referral_code);

ALTER TABLE public.profiles ALTER COLUMN referral_code SET DEFAULT public.generate_referral_code();
ALTER TABLE public.profiles ALTER COLUMN referral_code SET NOT NULL;

CREATE OR REPLACE FUNCTION public.claim_referral(_code text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  referrer uuid;
BEGIN
  IF auth.uid() IS NULL OR _code IS NULL OR btrim(_code) = '' THEN
    RETURN false;
  END IF;

  SELECT id INTO referrer FROM public.profiles WHERE referral_code = lower(btrim(_code));

  IF referrer IS NULL OR referrer = auth.uid() THEN
    RETURN false;
  END IF;

  UPDATE public.profiles
     SET referred_by = referrer, referred_at = now()
   WHERE id = auth.uid()
     AND referred_by IS NULL;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_referral(text) FROM public;
GRANT EXECUTE ON FUNCTION public.claim_referral(text) TO authenticated;