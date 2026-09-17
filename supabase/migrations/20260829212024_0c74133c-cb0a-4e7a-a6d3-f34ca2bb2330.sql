CREATE OR REPLACE FUNCTION public.get_my_referral_code()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.referral_code
  FROM public.profiles p
  WHERE auth.uid() IS NOT NULL AND p.id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.get_my_referral_code() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_referral_code() TO authenticated, service_role;