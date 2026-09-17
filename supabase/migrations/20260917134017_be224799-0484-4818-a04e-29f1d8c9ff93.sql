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
    -- Review state is not the submitter's to choose: `public.tg_events_guard`
    -- (which runs after this guard) forces every member submission to pending.
    new.review_status := 'pending';
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.review_reason := null;
  end if;
  return new;
end;
$$;