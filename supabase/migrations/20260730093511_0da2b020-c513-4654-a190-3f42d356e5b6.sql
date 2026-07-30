-- ---------- meeting state machine ----------
CREATE TYPE public.meeting_status AS ENUM ('none', 'proposed', 'accepted', 'declined', 'completed');

ALTER TABLE public.connections
  ADD COLUMN meeting_status public.meeting_status NOT NULL DEFAULT 'none',
  ADD COLUMN meeting_at timestamptz,
  ADD COLUMN meeting_proposed_by uuid,
  ADD COLUMN meeting_responded_at timestamptz,
  ADD COLUMN meetings_completed integer NOT NULL DEFAULT 0,
  ADD COLUMN is_permanent boolean NOT NULL DEFAULT false;

-- propose (or re-propose) a meeting
CREATE OR REPLACE FUNCTION public.propose_meeting(
  _connection_id uuid,
  _label text,
  _at timestamptz DEFAULT NULL,
  _lat double precision DEFAULT NULL,
  _lng double precision DEFAULT NULL
) RETURNS public.connections
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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

  update public.connections
     set meeting_status = 'proposed',
         meeting_label = left(btrim(_label), 160),
         meeting_at = _at,
         meeting_lat = _lat,
         meeting_lng = _lng,
         meeting_shared_by = _me,
         meeting_proposed_by = _me,
         meeting_responded_at = null
   where id = _connection_id
   returning * into _row;
  return _row;
end;
$$;
REVOKE ALL ON FUNCTION public.propose_meeting(uuid, text, timestamptz, double precision, double precision) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.propose_meeting(uuid, text, timestamptz, double precision, double precision) TO authenticated;

-- respond to a proposal: only the other side may accept/decline
CREATE OR REPLACE FUNCTION public.respond_meeting(_connection_id uuid, _status public.meeting_status)
RETURNS public.connections
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare
  _me uuid := auth.uid();
  _row public.connections;
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select * into _row from public.connections where id = _connection_id;
  if not found then raise exception 'connection not found'; end if;
  if _me <> _row.user_a and _me <> _row.user_b then raise exception 'not a participant'; end if;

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
         meetings_completed = meetings_completed + case when _status = 'completed' then 1 else 0 end
   where id = _connection_id
   returning * into _row;
  return _row;
end;
$$;
REVOKE ALL ON FUNCTION public.respond_meeting(uuid, public.meeting_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_meeting(uuid, public.meeting_status) TO authenticated;

-- promote a connection to a permanent one
CREATE OR REPLACE FUNCTION public.make_connection_permanent(_connection_id uuid)
RETURNS public.connections
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare
  _me uuid := auth.uid();
  _row public.connections;
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select * into _row from public.connections where id = _connection_id;
  if not found then raise exception 'connection not found'; end if;
  if _me <> _row.user_a and _me <> _row.user_b then raise exception 'not a participant'; end if;

  update public.connections set is_permanent = true where id = _connection_id returning * into _row;
  return _row;
end;
$$;
REVOKE ALL ON FUNCTION public.make_connection_permanent(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.make_connection_permanent(uuid) TO authenticated;

-- auto-complete accepted meetings 3h after the planned time
CREATE OR REPLACE FUNCTION public.complete_past_meetings()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.connections
     SET meeting_status = 'completed',
         meetings_completed = meetings_completed + 1,
         meeting_responded_at = now()
   WHERE meeting_status = 'accepted'
     AND meeting_at IS NOT NULL
     AND meeting_at < now() - interval '3 hours';
$$;
REVOKE ALL ON FUNCTION public.complete_past_meetings() FROM PUBLIC, anon, authenticated;

SELECT cron.schedule(
  'complete-past-meetings',
  '*/15 * * * *',
  $$select public.complete_past_meetings();$$
);