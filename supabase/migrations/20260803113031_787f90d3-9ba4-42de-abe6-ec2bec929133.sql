create or replace function public.community_public_card(_community_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $function$
  select jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'description', c.description,
    'category', c.category,
    'city', c.city,
    'visibility', c.visibility::text,
    'member_count', c.member_count,
    'owner_name', pr.display_name
  )
  from public.communities c
  left join public.profiles pr on pr.id = c.owner_id
  where c.id = _community_id
    and c.visibility = 'public'::public.community_visibility;
$function$;

revoke all on function public.community_public_card(uuid) from public;
revoke all on function public.community_public_card(uuid) from anon;
grant execute on function public.community_public_card(uuid) to authenticated;
grant execute on function public.community_public_card(uuid) to service_role;