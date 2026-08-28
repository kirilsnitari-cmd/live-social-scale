CREATE OR REPLACE FUNCTION public.community_public_page(_key text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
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
               AND coalesce(ev.ends_at, ev.starts_at + interval '3 hours') > now()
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
$$;

REVOKE ALL ON FUNCTION public.community_public_page(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.community_public_page(text) TO service_role;