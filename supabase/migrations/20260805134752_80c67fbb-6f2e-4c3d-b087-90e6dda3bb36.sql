-- 1. Live statuses: authenticated-only visibility (no anonymous location tracking)
DROP POLICY IF EXISTS "Active statuses visible to relevant users" ON public.live_statuses;
CREATE POLICY "Active statuses visible to relevant users"
ON public.live_statuses
FOR SELECT
TO authenticated
USING (
  (auth.uid() = user_id)
  OR (
    ((is_demo = false) OR private.demo_enabled(auth.uid()))
    AND is_active
    AND (expires_at > now())
    AND NOT EXISTS (
      SELECT 1 FROM public.profiles p
       WHERE p.id = live_statuses.user_id AND p.hide_from_map
    )
    AND (
      community_id IS NULL
      OR private.is_community_member(community_id, auth.uid())
      OR EXISTS (
        SELECT 1 FROM public.communities c
         WHERE c.id = live_statuses.community_id
           AND c.visibility = 'public'::public.community_visibility
      )
    )
  )
);

-- 2. Avatars: own files always; other files only when they belong to a real profile folder
DROP POLICY IF EXISTS "Avatar images readable by authenticated users" ON storage.objects;
CREATE POLICY "Avatar images readable by authenticated users"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'avatars'
  AND lower(storage.extension(name)) = ANY (ARRAY['jpg','jpeg','png','webp','gif','avif'])
  AND (
    (storage.foldername(name))[1] = (auth.uid())::text
    OR EXISTS (
      SELECT 1 FROM public.profiles p
       WHERE (storage.foldername(name))[1] = p.id::text
         AND p.hide_from_map = false
    )
  )
);

-- 3. Definer helpers: server-side only (called with the service role)
REVOKE ALL ON FUNCTION public.event_public_card(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.community_public_card(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.event_public_card(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.community_public_card(uuid) TO service_role;

-- 4. Maintenance definer functions: never callable from a browser session
REVOKE ALL ON FUNCTION public.complete_past_meetings() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.expire_connection_requests() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.demo_state(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_past_meetings() TO service_role;
GRANT EXECUTE ON FUNCTION public.expire_connection_requests() TO service_role;
GRANT EXECUTE ON FUNCTION public.demo_state(uuid, uuid) TO service_role;

-- 5. Remove implicit PUBLIC execute from remaining definer functions in public schema
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure::text AS sig
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.prosecdef
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', r.sig);
  END LOOP;
END $$;
