-- Schedule summaries use caller RLS, including event distribution and payment privacy.
CREATE FUNCTION public.community_schedule(p_community_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public AS $$
DECLARE summary jsonb;
BEGIN
SELECT coalesce(jsonb_agg(item ORDER BY item->>'starts_at'),'[]'::jsonb) INTO summary FROM (
  SELECT jsonb_build_object('id',e.id,'name',e.name,'place',e.place,'city',e.city,'starts_at',e.starts_at,'ends_at',e.ends_at,'capacity',e.capacity,
    'going',NULL,'mine',false,
    'amount_cents',terms.amount_cents) AS item
  FROM public.events e LEFT JOIN public.event_payment_terms terms ON terms.event_id=e.id
  WHERE e.community_id=p_community_id AND e.status='active' AND e.review_status='approved'
    AND coalesce(e.ends_at,e.starts_at+interval '2 hours')>now()
    AND EXISTS(SELECT 1 FROM public.communities c WHERE c.id=p_community_id)
  ORDER BY e.starts_at LIMIT 50
) upcoming;
-- Guests have no SELECT grant on attendance. Never query that table for them.
IF auth.uid() IS NOT NULL THEN
  SELECT coalesce(jsonb_agg(item || jsonb_build_object(
    'going',(SELECT count(*) FROM public.event_participants p WHERE p.event_id=(item->>'id')::uuid AND p.status='going'),
    'mine',EXISTS(SELECT 1 FROM public.event_participants p WHERE p.event_id=(item->>'id')::uuid AND p.user_id=auth.uid() AND p.status='going')
  ) ORDER BY item->>'starts_at'),'[]'::jsonb) INTO summary FROM jsonb_array_elements(summary) item;
END IF;
RETURN summary;
END;
$$;
REVOKE ALL ON FUNCTION public.community_schedule(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.community_schedule(uuid) TO anon,authenticated;

ALTER TABLE public.community_announcements ADD COLUMN needs_help boolean NOT NULL DEFAULT false;
ALTER TABLE public.community_announcements ADD COLUMN helper_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.community_announcements ADD COLUMN resolved_at timestamptz;
ALTER TABLE public.community_announcements ADD CONSTRAINT announcement_title_length CHECK(length(btrim(title)) BETWEEN 1 AND 120) NOT VALID;
ALTER TABLE public.community_announcements ADD CONSTRAINT announcement_body_length CHECK(body IS NULL OR length(body)<=600) NOT VALID;

DROP POLICY "announcements readable by audience" ON public.community_announcements;
CREATE POLICY "announcements readable by audience" ON public.community_announcements FOR SELECT TO authenticated USING (
  private.can_manage_community(community_id,auth.uid())
  OR (audience='members' AND private.is_community_member(community_id,auth.uid()))
  OR (audience='event_attendees' AND EXISTS(SELECT 1 FROM public.event_participants p JOIN public.events e ON e.id=p.event_id WHERE p.event_id=community_announcements.event_id AND e.community_id=community_announcements.community_id AND p.user_id=auth.uid() AND p.status='going'))
);

CREATE FUNCTION public.guard_community_message()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND (NEW.author_id<>auth.uid() OR NOT private.can_manage_community(NEW.community_id,auth.uid())) THEN RAISE EXCEPTION 'message_not_allowed'; END IF;
  -- Serialize sends within a community, then apply a small broadcast rate limit.
  PERFORM id FROM public.communities WHERE id=NEW.community_id FOR UPDATE;
  NEW.created_at=now(); NEW.updated_at=now();
  IF (SELECT count(*) FROM public.community_announcements WHERE community_id=NEW.community_id AND author_id=NEW.author_id AND created_at>now()-interval '10 minutes')>=6 THEN RAISE EXCEPTION 'message_rate_limit'; END IF;
  IF NEW.helper_id IS NOT NULL OR NEW.resolved_at IS NOT NULL THEN RAISE EXCEPTION 'message_not_allowed'; END IF;
  IF NEW.audience='members' AND NEW.event_id IS NOT NULL THEN RAISE EXCEPTION 'message_event_mismatch'; END IF;
  IF NEW.audience='event_attendees' AND NOT EXISTS(SELECT 1 FROM public.events WHERE id=NEW.event_id AND community_id=NEW.community_id AND status='active' AND review_status='approved' AND coalesce(ends_at,starts_at+interval '2 hours')>now()) THEN RAISE EXCEPTION 'message_event_mismatch'; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_community_message() FROM PUBLIC;
CREATE TRIGGER guard_community_message BEFORE INSERT ON public.community_announcements FOR EACH ROW EXECUTE FUNCTION public.guard_community_message();

CREATE OR REPLACE FUNCTION private.tg_announcement_notify()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE recipients uuid[]; community_name text;
BEGIN
  SELECT name INTO community_name FROM public.communities WHERE id=NEW.community_id;
  IF NEW.audience='event_attendees' THEN
    SELECT array_agg(p.user_id) INTO recipients FROM public.event_participants p
    LEFT JOIN public.community_notification_prefs prefs ON prefs.community_id=NEW.community_id AND prefs.user_id=p.user_id
    WHERE p.event_id=NEW.event_id AND p.status='going' AND coalesce(prefs.announcements,true);
  ELSE
    SELECT array_agg(m.user_id) INTO recipients FROM public.community_members m
    LEFT JOIN public.community_notification_prefs prefs ON prefs.community_id=m.community_id AND prefs.user_id=m.user_id
    WHERE m.community_id=NEW.community_id AND m.status='member' AND coalesce(prefs.announcements,true);
  END IF;
  PERFORM private.notify(recipients,'community_announcement','discovery',coalesce(community_name,'Community')||': '||NEW.title,NEW.body,NEW.event_id,NEW.community_id,NULL,NEW.author_id,'announcement:'||NEW.id::text);
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.claim_community_help(p_announcement_id uuid,p_help boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE item public.community_announcements; helper_name text; community_name text;
BEGIN
  SELECT * INTO item FROM public.community_announcements WHERE id=p_announcement_id FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS NULL OR p_help IS NULL OR NOT item.needs_help OR item.resolved_at IS NOT NULL OR item.author_id=auth.uid() THEN RAISE EXCEPTION 'request_not_available'; END IF;
  IF NOT(private.can_manage_community(item.community_id,auth.uid()) OR (item.audience='members' AND private.is_community_member(item.community_id,auth.uid())) OR (item.audience='event_attendees' AND EXISTS(SELECT 1 FROM public.event_participants WHERE event_id=item.event_id AND user_id=auth.uid() AND status='going'))) THEN RAISE EXCEPTION 'message_not_allowed'; END IF;
  IF p_help AND item.audience='event_attendees' AND NOT EXISTS(SELECT 1 FROM public.events WHERE id=item.event_id AND community_id=item.community_id AND status='active' AND review_status='approved' AND coalesce(ends_at,starts_at+interval '2 hours')>now()) THEN RAISE EXCEPTION 'request_not_available'; END IF;
  IF p_help THEN
    IF item.helper_id IS NOT NULL AND item.helper_id<>auth.uid() THEN RAISE EXCEPTION 'request_already_claimed'; END IF;
    UPDATE public.community_announcements SET helper_id=auth.uid() WHERE id=p_announcement_id;
    SELECT display_name INTO helper_name FROM public.profiles WHERE id=auth.uid();
    SELECT name INTO community_name FROM public.communities WHERE id=item.community_id;
    IF NOT EXISTS(SELECT 1 FROM public.community_notification_prefs WHERE community_id=item.community_id AND user_id=item.author_id AND NOT announcements) THEN
    PERFORM private.notify(ARRAY[item.author_id],'community_announcement','discovery',community_name||': '||item.title,coalesce(helper_name,'🙋')||' 🙋',item.event_id,item.community_id,NULL,auth.uid(),'announcement:'||item.id::text||':help:'||auth.uid()::text);
    END IF;
  ELSE
    IF item.helper_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'message_not_allowed'; END IF;
    UPDATE public.community_announcements SET helper_id=NULL WHERE id=p_announcement_id;
  END IF;
END;
$$;
CREATE FUNCTION public.resolve_community_request(p_announcement_id uuid,p_resolved boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE item public.community_announcements;
BEGIN
  SELECT * INTO item FROM public.community_announcements WHERE id=p_announcement_id FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS NULL OR p_resolved IS NULL OR NOT private.can_manage_community(item.community_id,auth.uid()) THEN RAISE EXCEPTION 'message_not_allowed'; END IF;
  UPDATE public.community_announcements SET resolved_at=CASE WHEN p_resolved THEN now() ELSE NULL END WHERE id=p_announcement_id;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_community_help(uuid,boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.resolve_community_request(uuid,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_community_help(uuid,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_community_request(uuid,boolean) TO authenticated;

-- The server-rendered public share payload must not leak member-only or draft classes.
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
               AND ev.review_status = 'approved'::public.event_review_status
               AND ev.show_in_city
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

REVOKE ALL ON FUNCTION public.community_public_page(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.community_public_page(text) TO service_role;