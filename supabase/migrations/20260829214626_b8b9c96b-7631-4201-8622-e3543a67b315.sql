-- 1. Community public page: align the null-ends_at fallback with the app's 2h rule.
CREATE OR REPLACE FUNCTION public.community_public_page(_key text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN c.visibility = 'public'::public.community_visibility THEN jsonb_build_object(
      'id', c.id,
      'slug', c.slug,
      'name', c.name,
      'description', c.description,
      'category', c.category,
      'city', c.city,
      'cover_url', c.cover_url,
      'visibility', c.visibility::text,
      'join_policy', c.join_policy::text,
      'discoverability', c.discoverability::text,
      'teaser', false,
      'member_count', c.member_count,
      'owner_id', c.owner_id,
      'owner_name', pr.display_name,
      'owner_avatar', pr.avatar_url,
      'created_at', c.created_at,
      'live_now', (
        SELECT count(*) FROM public.live_statuses ls
         WHERE ls.community_id = c.id
           AND ls.is_active
           AND ls.expires_at > now()
      ),
      'upcoming', coalesce((
        SELECT jsonb_agg(e ORDER BY e->>'starts_at')
          FROM (
            SELECT jsonb_build_object(
                     'id', ev.id,
                     'name', ev.name,
                     'place', ev.place,
                     'city', ev.city,
                     'starts_at', ev.starts_at,
                     'ends_at', ev.ends_at,
                     'cover_url', ev.cover_url,
                     'going', (SELECT count(*) FROM public.event_participants p
                                WHERE p.event_id = ev.id AND p.status = 'going')
                   ) AS e
              FROM public.events ev
             WHERE ev.community_id = c.id
               AND ev.status = 'active'::public.event_status
               AND ev.visibility = 'public'::public.event_visibility
               AND coalesce(ev.ends_at, ev.starts_at + interval '2 hours') > now()
             ORDER BY ev.starts_at
             LIMIT 6
          ) s
      ), '[]'::jsonb)
    )
    ELSE jsonb_build_object(
      'id', c.id,
      'slug', c.slug,
      'name', c.name,
      'description', left(coalesce(c.description, ''), 240),
      'category', c.category,
      'city', c.city,
      'cover_url', c.cover_url,
      'visibility', c.visibility::text,
      'join_policy', c.join_policy::text,
      'discoverability', c.discoverability::text,
      'teaser', true,
      'member_count', c.member_count,
      'owner_id', c.owner_id,
      'owner_name', NULL,
      'owner_avatar', NULL,
      'created_at', c.created_at,
      'live_now', 0,
      'upcoming', '[]'::jsonb
    )
  END
  FROM public.communities c
  LEFT JOIN public.profiles pr ON pr.id = c.owner_id
  WHERE (c.slug = lower(_key) OR c.id::text = lower(_key));
$function$;

-- 2. Public event card: a stale event must stop producing a public share card.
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
    and (e.community_id is null or e.show_in_city)
    and coalesce(e.ends_at, e.starts_at + interval '2 hours') > now();
$function$;

-- 3. Community event change notifications must respect the `important` preference.
CREATE OR REPLACE FUNCTION private.tg_event_change_notify()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  _going uuid[];
begin
  -- For community events, members who switched "Important" off for that
  -- community are excluded. Personal events ignore community preferences.
  select array_agg(p.user_id) into _going
    from public.event_participants p
    left join public.community_notification_prefs cp
      on cp.community_id = new.community_id and cp.user_id = p.user_id
   where p.event_id = new.id
     and p.status = 'going'
     and (new.community_id is null or coalesce(cp.important, true));
  if _going is null or array_length(_going, 1) = 0 then return new; end if;

  if new.status = 'cancelled' and old.status <> 'cancelled' then
    perform private.notify(_going, 'event_cancelled', 'critical',
      'Событие отменено',
      new.name || ' — организатор отменил событие.',
      new.id, new.community_id, null, new.host_id, null);
    return new;
  end if;

  if new.starts_at is distinct from old.starts_at then
    perform private.notify(_going, 'event_time_changed', 'critical',
      'Время изменилось',
      new.name || ' теперь начинается ' ||
      to_char(new.starts_at at time zone 'UTC', 'DD.MM HH24:MI') || ' UTC.',
      new.id, new.community_id, null, new.host_id, null);
  end if;

  if new.place is distinct from old.place
     or new.lat is distinct from old.lat
     or new.lng is distinct from old.lng then
    perform private.notify(_going, 'event_location_changed', 'critical',
      'Место изменилось',
      new.name || ' пройдёт: ' || coalesce(new.place, 'новое место') || '.',
      new.id, new.community_id, null, new.host_id, null);
  end if;

  return new;
end;
$function$;