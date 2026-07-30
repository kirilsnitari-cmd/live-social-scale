-- Missing EXECUTE grants: these helpers are called from RLS policies, so the
-- signed-in role must be able to run them (chat history was unreadable).
grant usage on schema private to authenticated;
grant execute on all functions in schema private to authenticated;

create or replace function private.demo_apply_scenario(_owner uuid, _demo uuid, _scenario text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _conn uuid;
  _persona public.demo_personas;
begin
  select * into _persona from public.demo_personas where id = _demo;
  perform private.demo_clear_pair(_owner, _demo);

  if _scenario = 'none' then
    return;

  elsif _scenario = 'outgoing_hi' then
    insert into public.connection_requests (sender_id, recipient_id, kind, status, is_demo)
    values (_owner, _demo, 'hi'::public.request_kind, 'pending'::public.request_status, true);

  elsif _scenario = 'incoming_hi' then
    insert into public.connection_requests (sender_id, recipient_id, kind, status, message, is_demo)
    values (_demo, _owner, 'hi'::public.request_kind, 'pending'::public.request_status,
            'Привет! Увидел(а) твой статус рядом.', true);

  elsif _scenario = 'join_pending' then
    insert into public.connection_requests (sender_id, recipient_id, kind, status, is_demo)
    values (_owner, _demo, 'join'::public.request_kind, 'pending'::public.request_status, true);

  elsif _scenario = 'join_declined' then
    insert into public.connection_requests (sender_id, recipient_id, kind, status, responded_at, is_demo)
    values (_owner, _demo, 'join'::public.request_kind, 'declined'::public.request_status, now(), true);

  elsif _scenario = 'expired' then
    insert into public.connection_requests (sender_id, recipient_id, kind, status, expires_at, is_demo)
    values (_owner, _demo, 'hi'::public.request_kind, 'expired'::public.request_status,
            now() - interval '1 hour', true);

  elsif _scenario = 'cancelled' then
    insert into public.connection_requests (sender_id, recipient_id, kind, status, responded_at, is_demo)
    values (_owner, _demo, 'hi'::public.request_kind, 'cancelled'::public.request_status, now(), true);

  elsif _scenario = 'blocked' then
    insert into public.blocks (blocker_id, blocked_id) values (_owner, _demo)
    on conflict do nothing;

  elsif _scenario = 'reported' then
    insert into public.reports (reporter_id, reported_id, reason, details)
    values (_owner, _demo, 'Демо-сценарий: жалоба', 'Создано симулятором');

  else
    insert into public.connection_requests (sender_id, recipient_id, kind, status, responded_at, is_demo)
    values (_demo, _owner,
            (case when _scenario = 'join_accepted' then 'join' else 'hi' end)::public.request_kind,
            'accepted'::public.request_status, now(), true);

    select id into _conn from public.connections
     where (user_a = _owner and user_b = _demo) or (user_a = _demo and user_b = _owner) limit 1;

    if _scenario = 'meeting_proposed_them' then
      update public.connections set meeting_status = 'proposed', meeting_proposed_by = _demo,
        meeting_label = 'Кофейня Deja Vu, Anexartisias 82', meeting_at = now() + interval '2 hours',
        meeting_lat = 34.6810, meeting_lng = 33.0440, meeting_shared_by = _demo where id = _conn;

    elsif _scenario = 'meeting_proposed_me' then
      update public.connections set meeting_status = 'proposed', meeting_proposed_by = _owner,
        meeting_label = 'Molos Promenade, вход у скульптур', meeting_at = now() + interval '3 hours',
        meeting_lat = 34.6714, meeting_lng = 33.0432, meeting_shared_by = _owner where id = _conn;

    elsif _scenario = 'meeting_accepted' then
      update public.connections set meeting_status = 'accepted', meeting_proposed_by = _demo,
        meeting_label = 'Old Port, у входа', meeting_at = now() + interval '90 minutes',
        meeting_lat = 34.6667, meeting_lng = 33.0389, meeting_shared_by = _demo,
        meeting_responded_at = now() where id = _conn;

    elsif _scenario = 'meeting_declined' then
      update public.connections set meeting_status = 'declined', meeting_proposed_by = _owner,
        meeting_responded_at = now() where id = _conn;

    elsif _scenario = 'meeting_completed' then
      update public.connections set meeting_status = 'completed', meeting_proposed_by = _demo,
        meeting_label = 'Tennis Academy Limassol', meeting_at = now() - interval '1 day',
        meeting_lat = 34.6997, meeting_lng = 33.0712, meeting_shared_by = _demo,
        meeting_responded_at = now() - interval '20 hours', meetings_completed = 1 where id = _conn;

    elsif _scenario = 'chat' then
      insert into public.messages (connection_id, sender_id, body, is_demo, created_at) values
        (_conn, _demo,  'Привет! Рада, что списались 🙂', true, now() - interval '20 minutes'),
        (_conn, _owner, 'Взаимно! Ты сейчас в парке?',    true, now() - interval '15 minutes'),
        (_conn, _demo,  coalesce(_persona.reply, 'Да, гуляю рядом.'), true, now() - interval '10 minutes');
      update public.connections set last_message_at = now() - interval '10 minutes' where id = _conn;
    end if;
  end if;
end;
$$;