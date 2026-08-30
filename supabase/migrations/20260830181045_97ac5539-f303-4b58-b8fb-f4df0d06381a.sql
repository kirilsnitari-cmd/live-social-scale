-- Official community events may only be created/attached by owner/host/admin.
DROP POLICY IF EXISTS "Hosts can create events" ON public.events;
CREATE POLICY "Hosts can create events"
ON public.events FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = host_id
  AND (
    community_id IS NULL
    OR private.can_manage_community(community_id, auth.uid())
  )
);

DROP POLICY IF EXISTS "Hosts can update their events" ON public.events;
CREATE POLICY "Hosts can update their events"
ON public.events FOR UPDATE TO authenticated
USING (auth.uid() = host_id)
WITH CHECK (
  auth.uid() = host_id
  AND (
    community_id IS NULL
    OR private.can_manage_community(community_id, auth.uid())
  )
);
