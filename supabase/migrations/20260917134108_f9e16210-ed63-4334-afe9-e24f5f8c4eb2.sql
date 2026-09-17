DROP POLICY IF EXISTS "Active public events viewable by guests" ON public.events;
CREATE POLICY "Active public events viewable by guests"
ON public.events FOR SELECT
TO anon
USING (
  visibility = 'public'::public.event_visibility
  AND status = 'active'::public.event_status
  AND review_status = 'approved'::public.event_review_status
  AND (community_id IS NULL OR show_in_city)
);

DROP POLICY IF EXISTS "Active public events viewable by authenticated" ON public.events;
CREATE POLICY "Active public events viewable by authenticated"
ON public.events FOR SELECT
TO authenticated
USING (
  host_id = auth.uid()
  OR submitted_by = auth.uid()
  OR (community_id IS NOT NULL AND private.can_manage_community(community_id, auth.uid()))
  OR (
    visibility = 'public'::public.event_visibility
    AND status = 'active'::public.event_status
    AND review_status = 'approved'::public.event_review_status
    AND (
      community_id IS NULL
      OR show_in_city
      OR private.is_community_member(community_id, auth.uid())
    )
  )
);

DROP POLICY IF EXISTS "Hosts can create events" ON public.events;
CREATE POLICY "Hosts can create events"
ON public.events FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = host_id
  AND (
    community_id IS NULL
    OR private.can_manage_community(community_id, auth.uid())
    OR private.can_submit_community_event(community_id, auth.uid())
  )
);

DROP POLICY IF EXISTS "Hosts can update their events" ON public.events;
CREATE POLICY "Hosts can update their events"
ON public.events FOR UPDATE
TO authenticated
USING (auth.uid() = host_id)
WITH CHECK (
  auth.uid() = host_id
  AND (
    community_id IS NULL
    OR private.can_manage_community(community_id, auth.uid())
    OR private.can_submit_community_event(community_id, auth.uid())
  )
);