-- 1) Clean public community URLs: /c/<slug>
CREATE OR REPLACE FUNCTION public.community_slugify(_text text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT trim(both '-' from regexp_replace(
    lower(translate(
      coalesce(_text, ''),
      'абвгдеёжзийклмнопрстуфхцчшщъыьэюяАБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ',
      'abvgdeezziyklmnoprstufhccssyyeuaABVGDEEZZIYKLMNOPRSTUFHCCSSYYEUA'
    )),
    '[^a-z0-9]+', '-', 'g'));
$$;

CREATE OR REPLACE FUNCTION public.tg_community_slug()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  base text;
  candidate text;
  n int := 0;
BEGIN
  IF NEW.slug IS NOT NULL AND length(trim(NEW.slug)) > 0 THEN
    NEW.slug := public.community_slugify(NEW.slug);
  ELSE
    NEW.slug := public.community_slugify(NEW.name);
  END IF;

  base := NULLIF(NEW.slug, '');
  IF base IS NULL THEN
    base := 'community';
  END IF;
  base := left(base, 48);
  candidate := base;

  WHILE EXISTS (
    SELECT 1 FROM public.communities c WHERE c.slug = candidate AND c.id <> NEW.id
  ) LOOP
    n := n + 1;
    candidate := base || '-' || n::text;
  END LOOP;

  NEW.slug := candidate;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS community_slug ON public.communities;
CREATE TRIGGER community_slug
BEFORE INSERT OR UPDATE OF name, slug ON public.communities
FOR EACH ROW EXECUTE FUNCTION public.tg_community_slug();

-- Backfill slugs for existing communities
UPDATE public.communities SET slug = slug WHERE slug IS NULL;

-- 2) Events can belong to a community layer
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS community_id uuid REFERENCES public.communities(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS events_community_idx ON public.events(community_id);
CREATE INDEX IF NOT EXISTS live_statuses_community_idx ON public.live_statuses(community_id);

-- 3) Public community page payload (slug or uuid), including live-now count
CREATE OR REPLACE FUNCTION public.community_public_page(_key text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'id', c.id,
    'slug', c.slug,
    'name', c.name,
    'description', c.description,
    'category', c.category,
    'city', c.city,
    'cover_url', c.cover_url,
    'visibility', c.visibility::text,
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
  FROM public.communities c
  LEFT JOIN public.profiles pr ON pr.id = c.owner_id
  WHERE c.visibility = 'public'::public.community_visibility
    AND (c.slug = lower(_key) OR c.id::text = lower(_key));
$$;

REVOKE ALL ON FUNCTION public.community_public_page(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.community_public_page(text) TO service_role;
REVOKE ALL ON FUNCTION public.community_slugify(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.tg_community_slug() FROM PUBLIC, anon, authenticated;