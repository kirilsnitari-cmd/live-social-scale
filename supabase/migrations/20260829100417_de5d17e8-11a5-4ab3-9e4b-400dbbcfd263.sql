-- Community-only events (show_in_city = false + community_id not null) follow the
-- community's access rules instead of being publicly readable by event id.

DROP POLICY IF EXISTS "Active public events viewable by guests" ON public.events;
CREATE POLICY "Active public events viewable by guests"
ON public.events FOR SELECT TO anon
USING (
  visibility = 'public'::public.event_visibility
  AND status = 'active'::public.event_status
  AND (community_id IS NULL OR show_in_city)
);

DROP POLICY IF EXISTS "Active public events viewable by authenticated" ON public.events;
CREATE POLICY "Active public events viewable by authenticated"
ON public.events FOR SELECT TO authenticated
USING (
  host_id = auth.uid()
  OR (
    visibility = 'public'::public.event_visibility
    AND status = 'active'::public.event_status
    AND (
      community_id IS NULL
      OR show_in_city
      OR private.is_community_member(community_id, auth.uid())
      OR private.can_manage_community(community_id, auth.uid())
    )
  )
);

CREATE OR REPLACE FUNCTION public.event_public_card(_event_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'id', e.id,
    'name', e.name,
    'description', e.description,
    'place', e.place,
    'city', e.city,
    'starts_at', e.starts_at,
    'capacity', e.capacity,
    'status', e.status::text,
    'visibility', e.visibility::text,
    'going', (
      select count(*) from public.event_participants p
      where p.event_id = e.id and p.status = 'going'
    ),
    'host_name', pr.display_name
  )
  from public.events e
  left join public.profiles pr on pr.id = e.host_id
  where e.id = _event_id
    and e.visibility = 'public'::public.event_visibility
    and e.status = 'active'::public.event_status
    and (e.community_id is null or e.show_in_city);
$function$;
