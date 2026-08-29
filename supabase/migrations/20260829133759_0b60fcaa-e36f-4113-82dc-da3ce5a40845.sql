ALTER TABLE public.connections
  ADD COLUMN IF NOT EXISTS proposal_label text,
  ADD COLUMN IF NOT EXISTS proposal_at timestamptz,
  ADD COLUMN IF NOT EXISTS proposal_lat double precision,
  ADD COLUMN IF NOT EXISTS proposal_lng double precision,
  ADD COLUMN IF NOT EXISTS proposal_by uuid;

CREATE OR REPLACE FUNCTION public.propose_meeting(_connection_id uuid, _label text, _at timestamp with time zone DEFAULT NULL::timestamp with time zone, _lat double precision DEFAULT NULL::double precision, _lng double precision DEFAULT NULL::double precision)
 RETURNS connections
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  _me uuid := auth.uid();
  _row public.connections;
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select * into _row from public.connections where id = _connection_id;
  if not found then raise exception 'connection not found'; end if;
  if _me <> _row.user_a and _me <> _row.user_b then
    raise exception 'not a participant';
  end if;
  if coalesce(btrim(_label), '') = '' then raise exception 'meeting place is required'; end if;

  -- A change requested against an already confirmed meeting is a pending
  -- proposal: the confirmed time/point stays authoritative for both users
  -- until the other participant accepts the change.
  if _row.meeting_status = 'accepted' then
    update public.connections
       set proposal_label = left(btrim(_label), 160),
           proposal_at = _at,
           proposal_lat = _lat,
           proposal_lng = _lng,
           proposal_by = _me
     where id = _connection_id
     returning * into _row;
    return _row;
  end if;

  update public.connections
     set meeting_status = 'proposed',
         meeting_label = left(btrim(_label), 160),
         meeting_at = _at,
         meeting_lat = _lat,
         meeting_lng = _lng,
         meeting_shared_by = _me,
         meeting_proposed_by = _me,
         meeting_responded_at = null,
         proposal_label = null,
         proposal_at = null,
         proposal_lat = null,
         proposal_lng = null,
         proposal_by = null
   where id = _connection_id
   returning * into _row;
  return _row;
end;
$function$;

CREATE OR REPLACE FUNCTION public.respond_meeting(_connection_id uuid, _status meeting_status)
 RETURNS connections
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  _me uuid := auth.uid();
  _row public.connections;
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select * into _row from public.connections where id = _connection_id;
  if not found then raise exception 'connection not found'; end if;
  if _me <> _row.user_a and _me <> _row.user_b then raise exception 'not a participant'; end if;

  -- Pending change against a confirmed meeting: only the other side decides.
  if _row.proposal_by is not null and _status in ('accepted', 'declined') then
    if _row.proposal_by = _me then raise exception 'only the invited side can respond'; end if;

    if _status = 'accepted' then
      update public.connections
         set meeting_label = _row.proposal_label,
             meeting_at = _row.proposal_at,
             meeting_lat = _row.proposal_lat,
             meeting_lng = _row.proposal_lng,
             meeting_proposed_by = _row.proposal_by,
             meeting_shared_by = _row.proposal_by,
             meeting_status = 'accepted',
             meeting_responded_at = now(),
             proposal_label = null,
             proposal_at = null,
             proposal_lat = null,
             proposal_lng = null,
             proposal_by = null
       where id = _connection_id
       returning * into _row;
      return _row;
    end if;

    -- Declining a change never cancels the meeting itself.
    update public.connections
       set proposal_label = null,
           proposal_at = null,
           proposal_lat = null,
           proposal_lng = null,
           proposal_by = null
     where id = _connection_id
     returning * into _row;
    return _row;
  end if;

  if _status in ('accepted', 'declined') then
    if _row.meeting_status <> 'proposed' then return _row; end if;
    if _row.meeting_proposed_by = _me then raise exception 'only the invited side can respond'; end if;
  elsif _status = 'completed' then
    if _row.meeting_status <> 'accepted' then return _row; end if;
  elsif _status = 'none' then
    null;
  else
    raise exception 'unsupported meeting status';
  end if;

  update public.connections
     set meeting_status = _status,
         meeting_responded_at = now(),
         meetings_completed = meetings_completed + case when _status = 'completed' then 1 else 0 end,
         proposal_label = null,
         proposal_at = null,
         proposal_lat = null,
         proposal_lng = null,
         proposal_by = null
   where id = _connection_id
   returning * into _row;
  return _row;
end;
$function$;