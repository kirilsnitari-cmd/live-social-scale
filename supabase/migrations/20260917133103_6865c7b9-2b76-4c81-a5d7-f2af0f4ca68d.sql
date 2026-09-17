-- 1. Community publishing policy -------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.community_event_policy AS ENUM ('managers_only', 'approved_members', 'all_members_moderated');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.communities
  ADD COLUMN IF NOT EXISTS event_publish_policy public.community_event_policy NOT NULL DEFAULT 'managers_only';

ALTER TABLE public.community_members
  ADD COLUMN IF NOT EXISTS can_publish_events boolean NOT NULL DEFAULT false;

-- 2. Event review lifecycle --------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.event_review_status AS ENUM ('draft', 'pending', 'approved', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS review_status public.event_review_status NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS submitted_by uuid,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS review_reason text;

CREATE INDEX IF NOT EXISTS events_community_review_idx
  ON public.events (community_id, review_status, starts_at);

UPDATE public.events SET submitted_by = host_id WHERE submitted_by IS NULL;

-- 3. Who may submit an event into a community -------------------------------
CREATE OR REPLACE FUNCTION private.can_submit_community_event(_community uuid, _user uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _community IS NOT NULL AND _user IS NOT NULL AND (
    private.can_manage_community(_community, _user)
    OR EXISTS (
      SELECT 1
        FROM public.communities c
        JOIN public.community_members m
          ON m.community_id = c.id AND m.user_id = _user AND m.status = 'member'
       WHERE c.id = _community
         AND (
           (c.event_publish_policy = 'approved_members' AND m.can_publish_events)
           OR c.event_publish_policy = 'all_members_moderated'
         )
    )
  )
$$;

REVOKE ALL ON FUNCTION private.can_submit_community_event(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.can_submit_community_event(uuid, uuid) TO authenticated;

-- 4. Guards: submissions are always pending, review state is manager-only ---
CREATE OR REPLACE FUNCTION public.tg_events_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
declare
  _me uuid := auth.uid();
  _manages boolean;
begin
  if tg_op = 'INSERT' then
    if _me is not null then new.host_id := _me; end if;
    new.status := coalesce(new.status, 'active');
    new.submitted_by := coalesce(new.submitted_by, new.host_id);

    if new.community_id is null or _me is null then
      new.review_status := coalesce(new.review_status, 'approved');
      if new.community_id is null then new.review_status := 'approved'; end if;
      return new;
    end if;

    _manages := private.can_manage_community(new.community_id, _me);
    if _manages then
      -- A manager may deliberately keep a proposal as a draft.
      if new.review_status is distinct from 'draft' then
        new.review_status := 'approved';
        new.reviewed_by := _me;
        new.reviewed_at := now();
      end if;
    else
      new.review_status := 'pending';
      new.reviewed_by := null;
      new.reviewed_at := null;
      new.review_reason := null;
    end if;
    return new;
  end if;

  new.host_id := old.host_id;
  new.submitted_by := old.submitted_by;
  new.updated_at := now();

  if new.review_status is distinct from old.review_status then
    _manages := new.community_id is not null
                and _me is not null
                and private.can_manage_community(new.community_id, _me);
    if not _manages then
      -- The submitter may only hand a draft over for review; nothing else.
      if not (old.review_status = 'draft'
              and new.review_status = 'pending'
              and old.submitted_by = _me) then
        new.review_status := old.review_status;
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- Community submissions are allowed, but only as pending rows.
CREATE OR REPLACE FUNCTION private.assert_event_community()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
begin
  if new.community_id is not null
     and auth.uid() is not null
     and (tg_op = 'INSERT' or new.community_id is distinct from old.community_id)
     and not private.can_manage_community(new.community_id, auth.uid())
  then
    if not private.can_submit_community_event(new.community_id, auth.uid()) then
      raise exception 'публиковать события сообщества может владелец, модератор или участник по правилам сообщества'
        using errcode = '42501';
    end if;
    if new.review_status is distinct from 'pending' then
      raise exception 'событие участника отправляется на модерацию'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- Members are only told about events that are actually published.
CREATE OR REPLACE FUNCTION private.tg_community_event_notify()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
declare _members uuid[]; _cname text;
begin
  if new.community_id is null then return new; end if;
  if new.review_status is distinct from 'approved' then return new; end if;
  select c.name into _cname from public.communities c where c.id = new.community_id;

  select array_agg(m.user_id) into _members
    from public.community_members m
    left join public.community_notification_prefs p
      on p.community_id = m.community_id and p.user_id = m.user_id
   where m.community_id = new.community_id
     and m.status = 'member'
     and m.user_id <> new.host_id
     and coalesce(p.new_events, true);

  perform private.notify(_members, 'community_event_created', 'discovery',
    coalesce(_cname, 'Сообщество') || ': новое событие',
    new.name, new.id, new.community_id, null, new.host_id, null);
  return new;
end;
$$;

-- 5. Visibility: only approved events are discoverable ----------------------
DROP POLICY IF EXISTS "Active public events viewable by guests" ON public.events;
CREATE POLICY "Active public events viewable by guests"
ON public.events FOR SELECT
USING (
  visibility = 'public'::public.event_visibility
  AND status = 'active'::public.event_status
  AND review_status = 'approved'::public.event_review_status
  AND (community_id IS NULL OR show_in_city)
);

DROP POLICY IF EXISTS "Active public events viewable by authenticated" ON public.events;
CREATE POLICY "Active public events viewable by authenticated"
ON public.events FOR SELECT
USING (
  host_id = auth.uid()
  OR submitted_by = auth.uid()
  OR (community_id IS NOT NULL AND private.can_manage_community(community_id, auth.uid()))
  OR (
    visibility = 'public'::public.event_visibility
    AND status = 'active'::public.event_status
    AND review_status = 'approved'::public.event_review_status
    AND (
      community_id IS NULL
      OR show_in_city
      OR private.is_community_member(community_id, auth.uid())
    )
  )
);

-- 6. Submissions may be written and edited by their author ------------------
DROP POLICY IF EXISTS "Hosts can create events" ON public.events;
CREATE POLICY "Hosts can create events"
ON public.events FOR INSERT
WITH CHECK (
  auth.uid() = host_id
  AND (
    community_id IS NULL
    OR private.can_manage_community(community_id, auth.uid())
    OR private.can_submit_community_event(community_id, auth.uid())
  )
);

DROP POLICY IF EXISTS "Hosts can update their events" ON public.events;
CREATE POLICY "Hosts can update their events"
ON public.events FOR UPDATE
USING (auth.uid() = host_id)
WITH CHECK (
  auth.uid() = host_id
  AND (
    community_id IS NULL
    OR private.can_manage_community(community_id, auth.uid())
    OR private.can_submit_community_event(community_id, auth.uid())
  )
);

-- 7. Moderation RPC ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.review_community_event(
  _event uuid,
  _decision text,
  _reason text DEFAULT NULL
)
RETURNS public.events
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
declare
  _me uuid := auth.uid();
  _row public.events;
  _cname text;
  _next public.event_review_status;
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select * into _row from public.events where id = _event;
  if not found then raise exception 'событие не найдено'; end if;
  if _row.community_id is null
     or not private.can_manage_community(_row.community_id, _me) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if _decision not in ('approved', 'rejected', 'pending') then
    raise exception 'unknown decision %', _decision;
  end if;
  _next := _decision::public.event_review_status;

  update public.events
     set review_status = _next,
         reviewed_by = _me,
         reviewed_at = now(),
         review_reason = case when _next = 'rejected' then left(coalesce(btrim(_reason), ''), 280) else null end
   where id = _event
   returning * into _row;

  select c.name into _cname from public.communities c where c.id = _row.community_id;

  if _next = 'approved' and _row.submitted_by is not null and _row.submitted_by <> _me then
    perform private.notify(array[_row.submitted_by], 'community_event_approved', 'critical',
      coalesce(_cname, 'Сообщество') || ': событие одобрено', _row.name,
      _row.id, _row.community_id, null, _me, 'community-event-approved:' || _row.id::text);
  elsif _next = 'rejected' and _row.submitted_by is not null and _row.submitted_by <> _me then
    perform private.notify(array[_row.submitted_by], 'community_event_rejected', 'critical',
      coalesce(_cname, 'Сообщество') || ': событие не одобрено',
      nullif(_row.review_reason, ''),
      _row.id, _row.community_id, null, _me, 'community-event-rejected:' || _row.id::text);
  end if;

  return _row;
end;
$$;

REVOKE ALL ON FUNCTION public.review_community_event(uuid, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.review_community_event(uuid, text, text) TO authenticated;