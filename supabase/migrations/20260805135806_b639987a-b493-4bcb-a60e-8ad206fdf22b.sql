REVOKE ALL ON public.live_statuses FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.live_statuses TO authenticated;
GRANT ALL ON public.live_statuses TO service_role;