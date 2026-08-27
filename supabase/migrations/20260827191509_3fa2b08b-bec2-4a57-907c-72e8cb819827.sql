-- 1. Exact live coordinates: column-level SELECT, no table-level SELECT.
REVOKE SELECT ON public.live_statuses FROM authenticated;
GRANT SELECT (
  id, user_id, intention, category, place_id, community_id,
  expires_at, created_at, updated_at, approx_lat, approx_lng,
  is_demo, radius_m, started_at, is_active
) ON public.live_statuses TO authenticated;

-- 2. Private device coordinates on profiles are not readable through the API.
REVOKE SELECT ON public.profiles FROM authenticated;
REVOKE SELECT ON public.profiles FROM anon;
GRANT SELECT (
  id, username, display_name, avatar_url, bio, city, account_type,
  created_at, updated_at, interests, onboarding_completed, hide_from_map, is_demo
) ON public.profiles TO authenticated;

-- 3. Membership requires an approved membership; owner is always authorized.
CREATE OR REPLACE FUNCTION private.is_community_member(_community_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _community_id IS NOT NULL AND _user_id IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.communities c
             WHERE c.id = _community_id AND c.owner_id = _user_id)
    OR EXISTS (SELECT 1 FROM public.community_members m
                WHERE m.community_id = _community_id
                  AND m.user_id = _user_id
                  AND m.status = 'member')
  )
$$;

-- Manager authority. Today only owner is a fully enforced manager role;
-- Pass 2 will extend this to host/moderator in one place.
CREATE OR REPLACE FUNCTION private.can_manage_community(_community_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _community_id IS NOT NULL AND _user_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.communities c
     WHERE c.id = _community_id AND c.owner_id = _user_id
  )
$$;

-- 4. events.community_id may only be set by a community manager.
CREATE OR REPLACE FUNCTION private.assert_event_community()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
begin
  if new.community_id is not null
     and auth.uid() is not null
     and (tg_op = 'INSERT' or new.community_id is distinct from old.community_id)
     and not private.can_manage_community(new.community_id, auth.uid())
  then
    raise exception 'только владелец сообщества может публиковать события сообщества'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

DROP TRIGGER IF EXISTS events_community_guard ON public.events;
CREATE TRIGGER events_community_guard
BEFORE INSERT OR UPDATE ON public.events
FOR EACH ROW EXECUTE FUNCTION private.assert_event_community();

-- 5. live_statuses.community_id requires approved membership (or ownership).
CREATE OR REPLACE FUNCTION private.assert_live_community()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
begin
  if new.community_id is not null
     and auth.uid() is not null
     and (tg_op = 'INSERT' or new.community_id is distinct from old.community_id)
     and not private.is_community_member(new.community_id, auth.uid())
  then
    raise exception 'Live-статус в сообществе доступен только его участникам'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

DROP TRIGGER IF EXISTS live_statuses_community_guard ON public.live_statuses;
CREATE TRIGGER live_statuses_community_guard
BEFORE INSERT OR UPDATE ON public.live_statuses
FOR EACH ROW EXECUTE FUNCTION private.assert_live_community();

-- 6. Approved members (and the owner) can read their community row.
DROP POLICY IF EXISTS "Members can view their communities" ON public.communities;
CREATE POLICY "Members can view their communities"
ON public.communities FOR SELECT TO authenticated
USING (private.is_community_member(id, auth.uid()));

-- 7. Community owners moderate events attached to their community only.
DROP POLICY IF EXISTS "Community owners manage community events" ON public.events;
CREATE POLICY "Community owners manage community events"
ON public.events FOR UPDATE TO authenticated
USING (private.can_manage_community(community_id, auth.uid()))
WITH CHECK (private.can_manage_community(community_id, auth.uid()));

DROP POLICY IF EXISTS "Community owners delete community events" ON public.events;
CREATE POLICY "Community owners delete community events"
ON public.events FOR DELETE TO authenticated
USING (private.can_manage_community(community_id, auth.uid()));