REVOKE ALL ON FUNCTION public.external_ingest_wake() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.external_ingest_wake() TO postgres, service_role;