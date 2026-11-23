DROP POLICY IF EXISTS "Personas readable by authenticated" ON public.demo_personas;
CREATE POLICY "Personas readable by simulator users" ON public.demo_personas
FOR SELECT TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.demo_sim s WHERE s.user_id = (select auth.uid()))
  OR EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = (select auth.uid()) AND r.role = 'admin'::public.app_role)
);

DROP POLICY IF EXISTS "Avatar images readable by authenticated users" ON storage.objects;
CREATE POLICY "Avatar images readable by authenticated users" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'avatars'
  AND lower(storage.extension(name)) = ANY (ARRAY['jpg','jpeg','png','webp','gif','avif'])
  AND (
    (storage.foldername(name))[1] = (select auth.uid())::text
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE (storage.foldername(objects.name))[1] = p.id::text
        AND p.hide_from_map = false
        AND NOT EXISTS (
          SELECT 1 FROM public.blocks b
          WHERE (b.blocker_id = p.id AND b.blocked_id = (select auth.uid()))
             OR (b.blocked_id = p.id AND b.blocker_id = (select auth.uid()))
        )
    )
  )
);