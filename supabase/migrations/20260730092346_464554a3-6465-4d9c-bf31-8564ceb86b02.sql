-- ---------- enums ----------
CREATE TYPE public.request_kind AS ENUM ('hi', 'join');
CREATE TYPE public.request_status AS ENUM ('pending', 'accepted', 'declined', 'cancelled', 'expired');

-- ---------- blocks ----------
CREATE TABLE public.blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id uuid NOT NULL,
  blocked_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
GRANT SELECT, INSERT, DELETE ON public.blocks TO authenticated;
GRANT ALL ON public.blocks TO service_role;
ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users see their own blocks" ON public.blocks FOR SELECT TO authenticated USING (auth.uid() = blocker_id);
CREATE POLICY "Users can block" ON public.blocks FOR INSERT TO authenticated WITH CHECK (auth.uid() = blocker_id);
CREATE POLICY "Users can unblock" ON public.blocks FOR DELETE TO authenticated USING (auth.uid() = blocker_id);

CREATE OR REPLACE FUNCTION private.is_blocked(_a uuid, _b uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.blocks
    WHERE (blocker_id = _a AND blocked_id = _b) OR (blocker_id = _b AND blocked_id = _a)
  );
$$;
REVOKE ALL ON FUNCTION private.is_blocked(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- ---------- reports ----------
CREATE TABLE public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL,
  reported_id uuid NOT NULL,
  reason text NOT NULL,
  details text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (reporter_id <> reported_id)
);
GRANT SELECT, INSERT ON public.reports TO authenticated;
GRANT ALL ON public.reports TO service_role;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users see their own reports" ON public.reports FOR SELECT TO authenticated USING (auth.uid() = reporter_id);
CREATE POLICY "Users can report" ON public.reports FOR INSERT TO authenticated WITH CHECK (auth.uid() = reporter_id);

-- ---------- connections ----------
CREATE TABLE public.connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_a uuid NOT NULL,
  user_b uuid NOT NULL,
  meeting_label text,
  meeting_lat double precision,
  meeting_lng double precision,
  meeting_shared_by uuid,
  last_message_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_a, user_b),
  CHECK (user_a < user_b)
);
GRANT SELECT, UPDATE ON public.connections TO authenticated;
GRANT ALL ON public.connections TO service_role;
ALTER TABLE public.connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Participants can view connection" ON public.connections FOR SELECT TO authenticated
  USING (auth.uid() = user_a OR auth.uid() = user_b);
CREATE POLICY "Participants can share meeting point" ON public.connections FOR UPDATE TO authenticated
  USING (auth.uid() = user_a OR auth.uid() = user_b)
  WITH CHECK (auth.uid() = user_a OR auth.uid() = user_b);
CREATE TRIGGER connections_updated_at BEFORE UPDATE ON public.connections
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION private.are_connected(_a uuid, _b uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.connections
    WHERE user_a = least(_a, _b) AND user_b = greatest(_a, _b)
  );
$$;
REVOKE ALL ON FUNCTION private.are_connected(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.is_connection_member(_connection_id uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.connections c
    WHERE c.id = _connection_id AND (c.user_a = _user OR c.user_b = _user)
  );
$$;
REVOKE ALL ON FUNCTION private.is_connection_member(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- ---------- requests ----------
CREATE TABLE public.connection_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL,
  recipient_id uuid NOT NULL,
  kind public.request_kind NOT NULL DEFAULT 'hi',
  status public.request_status NOT NULL DEFAULT 'pending',
  live_status_id uuid REFERENCES public.live_statuses(id) ON DELETE SET NULL,
  message text,
  responded_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (sender_id <> recipient_id)
);
CREATE UNIQUE INDEX connection_requests_unique_pending
  ON public.connection_requests (sender_id, recipient_id, kind)
  WHERE status = 'pending';
CREATE INDEX connection_requests_recipient_idx ON public.connection_requests (recipient_id, status, created_at DESC);
CREATE INDEX connection_requests_sender_idx ON public.connection_requests (sender_id, status, created_at DESC);

GRANT SELECT ON public.connection_requests TO authenticated;
GRANT ALL ON public.connection_requests TO service_role;
ALTER TABLE public.connection_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Participants can view requests" ON public.connection_requests FOR SELECT TO authenticated
  USING (auth.uid() = sender_id OR auth.uid() = recipient_id);
CREATE TRIGGER connection_requests_updated_at BEFORE UPDATE ON public.connection_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- accepted request -> connection
CREATE OR REPLACE FUNCTION private.on_request_accepted()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
begin
  if new.status = 'accepted' and (tg_op = 'INSERT' or old.status is distinct from 'accepted') then
    insert into public.connections (user_a, user_b)
    values (least(new.sender_id, new.recipient_id), greatest(new.sender_id, new.recipient_id))
    on conflict (user_a, user_b) do nothing;
  end if;
  return new;
end;
$$;
REVOKE ALL ON FUNCTION private.on_request_accepted() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER connection_requests_accept
  AFTER INSERT OR UPDATE OF status ON public.connection_requests
  FOR EACH ROW EXECUTE FUNCTION private.on_request_accepted();

-- ---------- messages ----------
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id uuid NOT NULL REFERENCES public.connections(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);
CREATE INDEX messages_connection_idx ON public.messages (connection_id, created_at);
GRANT SELECT, INSERT, UPDATE ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Participants can read messages" ON public.messages FOR SELECT TO authenticated
  USING (private.is_connection_member(connection_id, auth.uid()));
CREATE POLICY "Participants can send messages" ON public.messages FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = sender_id AND private.is_connection_member(connection_id, auth.uid()));
CREATE POLICY "Recipients can mark read" ON public.messages FOR UPDATE TO authenticated
  USING (private.is_connection_member(connection_id, auth.uid()) AND auth.uid() <> sender_id)
  WITH CHECK (private.is_connection_member(connection_id, auth.uid()));

CREATE OR REPLACE FUNCTION private.touch_connection()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
begin
  update public.connections set last_message_at = new.created_at where id = new.connection_id;
  return new;
end;
$$;
REVOKE ALL ON FUNCTION private.touch_connection() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER messages_touch_connection AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION private.touch_connection();

-- ---------- rpc ----------
CREATE OR REPLACE FUNCTION public.send_connection_request(
  _recipient uuid,
  _kind public.request_kind DEFAULT 'hi',
  _live_status_id uuid DEFAULT NULL,
  _message text DEFAULT NULL
) RETURNS public.connection_requests
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare
  _me uuid := auth.uid();
  _incoming public.connection_requests;
  _row public.connection_requests;
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if _me = _recipient then raise exception 'cannot send a request to yourself'; end if;
  if not exists (select 1 from public.profiles where id = _recipient) then
    raise exception 'recipient not found';
  end if;
  if private.is_blocked(_me, _recipient) then
    raise exception 'interaction is not available' using errcode = 'P0001';
  end if;

  -- already pending from me -> return it (idempotent, kills double taps)
  select * into _row from public.connection_requests
   where sender_id = _me and recipient_id = _recipient and kind = _kind and status = 'pending';
  if found then return _row; end if;

  -- mutual: they already said hi/asked to join -> accept instead of creating a duplicate
  select * into _incoming from public.connection_requests
   where sender_id = _recipient and recipient_id = _me and status = 'pending'
   order by created_at desc limit 1;
  if found then
    update public.connection_requests
       set status = 'accepted', responded_at = now()
     where id = _incoming.id
     returning * into _row;
    return _row;
  end if;

  insert into public.connection_requests (sender_id, recipient_id, kind, live_status_id, message)
  values (_me, _recipient, _kind, _live_status_id, nullif(btrim(_message), ''))
  returning * into _row;
  return _row;
end;
$$;
REVOKE ALL ON FUNCTION public.send_connection_request(uuid, public.request_kind, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_connection_request(uuid, public.request_kind, uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.respond_connection_request(_id uuid, _status public.request_status)
RETURNS public.connection_requests
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare
  _me uuid := auth.uid();
  _row public.connection_requests;
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select * into _row from public.connection_requests where id = _id;
  if not found then raise exception 'request not found'; end if;
  if _row.status <> 'pending' then return _row; end if;

  if _status in ('accepted', 'declined') then
    if _row.recipient_id <> _me then raise exception 'only the recipient can respond'; end if;
  elsif _status = 'cancelled' then
    if _row.sender_id <> _me then raise exception 'only the sender can cancel'; end if;
  else
    raise exception 'unsupported status';
  end if;

  update public.connection_requests
     set status = _status, responded_at = now()
   where id = _id
   returning * into _row;
  return _row;
end;
$$;
REVOKE ALL ON FUNCTION public.respond_connection_request(uuid, public.request_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_connection_request(uuid, public.request_status) TO authenticated;

CREATE OR REPLACE FUNCTION public.expire_connection_requests()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.connection_requests
     SET status = 'expired'
   WHERE status = 'pending' AND expires_at < now();
$$;
REVOKE ALL ON FUNCTION public.expire_connection_requests() FROM PUBLIC, anon, authenticated;

SELECT cron.schedule(
  'expire-connection-requests',
  '*/10 * * * *',
  $$select public.expire_connection_requests();$$
);

-- ---------- realtime ----------
ALTER TABLE public.messages REPLICA IDENTITY FULL;
ALTER TABLE public.connection_requests REPLICA IDENTITY FULL;
ALTER TABLE public.connections REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.connection_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE public.connections;