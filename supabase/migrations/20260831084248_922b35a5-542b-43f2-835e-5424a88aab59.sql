DROP POLICY "Active statuses visible to relevant users" ON public.live_statuses;

CREATE POLICY "Active statuses visible to relevant users"
ON public.live_statuses FOR SELECT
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
      OR private.can_manage_community(community_id, auth.uid())
    )
  )
);