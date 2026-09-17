create or replace function public.discover_communities(_cities text[] default null, _limit integer default 30)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(row order by member_count desc), '[]'::jsonb) from (
    select jsonb_build_object(
             'id', c.id,
             'slug', c.slug,
             'name', c.name,
             'description', left(coalesce(c.description, ''), 240),
             'category', c.category,
             'city', c.city,
             'cover_url', c.cover_url,
             'lat', c.lat,
             'lng', c.lng,
             'member_count', c.member_count,
             'join_policy', c.join_policy::text,
             'discoverability', c.discoverability::text,
             'live_now', (
               select count(*) from public.live_statuses ls
                where ls.community_id = c.id
                  and ls.is_active
                  and ls.expires_at > now()
             ),
             'next_event', (
               select jsonb_build_object('id', ev.id, 'name', ev.name, 'starts_at', ev.starts_at)
                 from public.events ev
                where ev.community_id = c.id
                  and ev.status = 'active'
                  and coalesce(ev.ends_at, ev.starts_at + interval '3 hours') > now()
                order by ev.starts_at
                limit 1
             )
           ) as row,
           c.member_count
      from public.communities c
     where c.discoverability = 'visible_in_city'
       and (_cities is null or exists (
             select 1 from unnest(_cities) alias
              where c.city is not null and lower(c.city) like '%' || lower(alias) || '%'))
     order by c.member_count desc
     limit greatest(1, least(coalesce(_limit, 30), 60))
  ) s;
$$;

grant execute on function public.discover_communities(text[], integer) to anon, authenticated, service_role;