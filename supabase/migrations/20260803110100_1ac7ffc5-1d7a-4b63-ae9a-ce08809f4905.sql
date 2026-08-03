create or replace function public.event_public_card(_event_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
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
    and e.status = 'active'::public.event_status;
$$;

revoke all on function public.event_public_card(uuid) from public;
grant execute on function public.event_public_card(uuid) to anon, authenticated, service_role;