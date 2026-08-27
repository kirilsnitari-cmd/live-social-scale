-- ============ types ============
create type public.notification_kind as enum (
  'meeting_proposed','meeting_accepted','meeting_declined',
  'event_time_changed','event_location_changed','event_cancelled',
  'event_reminder','community_request_approved','community_announcement',
  'community_event_created','community_member_live'
);

create type public.notification_priority as enum ('critical','reminder','discovery');

-- ============ notifications ============
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  kind public.notification_kind not null,
  priority public.notification_priority not null default 'critical',
  title text not null,
  body text,
  event_id uuid references public.events(id) on delete cascade,
  community_id uuid references public.communities(id) on delete cascade,
  connection_id uuid references public.connections(id) on delete cascade,
  actor_id uuid,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

grant select, update, delete on public.notifications to authenticated;
grant all on public.notifications to service_role;

alter table public.notifications enable row level security;

create policy "own notifications readable" on public.notifications
  for select to authenticated using (user_id = auth.uid());
create policy "own notifications updatable" on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own notifications deletable" on public.notifications
  for delete to authenticated using (user_id = auth.uid());

create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create unique index notifications_dedupe_idx on public.notifications (user_id, dedupe_key)
  where dedupe_key is not null;

create trigger notifications_updated_at before update on public.notifications
  for each row execute function public.set_updated_at();

alter publication supabase_realtime add table public.notifications;

-- ============ community notification preferences ============
create table public.community_notification_prefs (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null,
  important boolean not null default true,
  event_reminders boolean not null default true,
  new_events boolean not null default true,
  announcements boolean not null default true,
  member_live boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (community_id, user_id)
);

grant select, insert, update, delete on public.community_notification_prefs to authenticated;
grant all on public.community_notification_prefs to service_role;

alter table public.community_notification_prefs enable row level security;

create policy "own community prefs" on public.community_notification_prefs
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create trigger community_notification_prefs_updated_at before update
  on public.community_notification_prefs
  for each row execute function public.set_updated_at();

-- ============ community announcements ============
create table public.community_announcements (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  author_id uuid not null,
  title text not null,
  body text,
  audience text not null default 'members',
  event_id uuid references public.events(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint community_announcements_audience_check
    check (audience in ('members','event_attendees'))
);

grant select, insert, update, delete on public.community_announcements to authenticated;
grant all on public.community_announcements to service_role;

alter table public.community_announcements enable row level security;

create policy "announcements readable by audience" on public.community_announcements
  for select to authenticated using (
    exists (
      select 1 from public.communities c
       where c.id = community_id
         and (c.visibility = 'public'::public.community_visibility
              or private.is_community_member(community_id, auth.uid())
              or c.owner_id = auth.uid())
    )
  );

create policy "announcements writable by hosts" on public.community_announcements
  for insert to authenticated with check (
    author_id = auth.uid()
    and (
      exists (select 1 from public.communities c where c.id = community_id and c.owner_id = auth.uid())
      or exists (select 1 from public.community_members m
                  where m.community_id = community_announcements.community_id
                    and m.user_id = auth.uid()
                    and m.status = 'member'
                    and m.role in ('owner','host','admin'))
    )
  );

create policy "announcements removable by author or owner" on public.community_announcements
  for delete to authenticated using (
    author_id = auth.uid()
    or exists (select 1 from public.communities c where c.id = community_id and c.owner_id = auth.uid())
  );

create index community_announcements_community_idx
  on public.community_announcements (community_id, created_at desc);

create trigger community_announcements_updated_at before update
  on public.community_announcements
  for each row execute function public.set_updated_at();

-- ============ notify helper ============
create or replace function private.notify(
  _users uuid[],
  _kind public.notification_kind,
  _priority public.notification_priority,
  _title text,
  _body text default null,
  _event uuid default null,
  _community uuid default null,
  _connection uuid default null,
  _actor uuid default null,
  _dedupe text default null
) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare _n integer := 0;
begin
  if _users is null then return 0; end if;
  insert into public.notifications
    (user_id, kind, priority, title, body, event_id, community_id, connection_id, actor_id, dedupe_key)
  select u, _kind, _priority, _title, _body, _event, _community, _connection, _actor,
         case when _dedupe is null then null else _dedupe end
    from unnest(_users) as u
   where u is not null and (_actor is null or u <> _actor)
  on conflict do nothing;
  get diagnostics _n = row_count;
  return _n;
end;
$$;

revoke all on function private.notify(uuid[], public.notification_kind, public.notification_priority, text, text, uuid, uuid, uuid, uuid, text) from public;

-- ============ event change / cancel notifications ============
create or replace function private.tg_event_change_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  _going uuid[];
  _cname text;
begin
  select array_agg(user_id) into _going
    from public.event_participants
   where event_id = new.id and status = 'going';
  if _going is null or array_length(_going, 1) = 0 then return new; end if;

  select c.name into _cname from public.communities c where c.id = new.community_id;

  if new.status = 'cancelled' and old.status <> 'cancelled' then
    perform private.notify(_going, 'event_cancelled', 'critical',
      'Событие отменено',
      new.name || ' — организатор отменил событие.',
      new.id, new.community_id, null, new.host_id, null);
    return new;
  end if;

  if new.starts_at is distinct from old.starts_at then
    perform private.notify(_going, 'event_time_changed', 'critical',
      'Время изменилось',
      new.name || ' теперь начинается ' ||
      to_char(new.starts_at at time zone 'UTC', 'DD.MM HH24:MI') || ' UTC.',
      new.id, new.community_id, null, new.host_id, null);
  end if;

  if new.place is distinct from old.place
     or new.lat is distinct from old.lat
     or new.lng is distinct from old.lng then
    perform private.notify(_going, 'event_location_changed', 'critical',
      'Место изменилось',
      new.name || ' пройдёт: ' || coalesce(new.place, 'новое место') || '.',
      new.id, new.community_id, null, new.host_id, null);
  end if;

  return new;
end;
$$;

create trigger event_change_notify after update on public.events
  for each row execute function private.tg_event_change_notify();

-- ============ new community event -> members ============
create or replace function private.tg_community_event_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare _members uuid[]; _cname text;
begin
  if new.community_id is null then return new; end if;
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

create trigger community_event_notify after insert on public.events
  for each row execute function private.tg_community_event_notify();

-- ============ join request approved ============
create or replace function private.tg_membership_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare _cname text;
begin
  if new.status = 'member' and old.status = 'pending' then
    select name into _cname from public.communities where id = new.community_id;
    perform private.notify(array[new.user_id], 'community_request_approved', 'critical',
      'Заявка принята',
      'Вы теперь участник «' || coalesce(_cname, 'сообщества') || '».',
      null, new.community_id, null, null, null);
  end if;
  return new;
end;
$$;

create trigger membership_notify after update on public.community_members
  for each row execute function private.tg_membership_notify();

-- ============ meeting lifecycle ============
create or replace function private.tg_meeting_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare _actor uuid; _peer uuid; _name text;
begin
  if new.meeting_status is not distinct from old.meeting_status then return new; end if;

  if new.meeting_status = 'proposed' then
    _actor := new.meeting_proposed_by;
    _peer := case when new.user_a = _actor then new.user_b else new.user_a end;
    select display_name into _name from public.profiles where id = _actor;
    perform private.notify(array[_peer], 'meeting_proposed', 'critical',
      'Приглашение на встречу',
      coalesce(_name, 'Участник') || ' предлагает встретиться' ||
      coalesce(': ' || new.meeting_label, '') || '.',
      null, null, new.id, _actor, null);
  elsif new.meeting_status = 'accepted' then
    _actor := case when new.meeting_proposed_by = new.user_a then new.user_b else new.user_a end;
    _peer := new.meeting_proposed_by;
    select display_name into _name from public.profiles where id = _actor;
    perform private.notify(array[_peer], 'meeting_accepted', 'critical',
      'Встреча подтверждена',
      coalesce(_name, 'Участник') || ' согласился встретиться.',
      null, null, new.id, _actor, null);
  elsif new.meeting_status = 'declined' then
    _actor := case when new.meeting_proposed_by = new.user_a then new.user_b else new.user_a end;
    _peer := new.meeting_proposed_by;
    perform private.notify(array[_peer], 'meeting_declined', 'critical',
      'Приглашение отклонено',
      'Предложите другое время или активность.',
      null, null, new.id, _actor, null);
  end if;
  return new;
end;
$$;

create trigger meeting_notify after update on public.connections
  for each row execute function private.tg_meeting_notify();

-- ============ announcements fan-out ============
create or replace function private.tg_announcement_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare _users uuid[]; _cname text;
begin
  select name into _cname from public.communities where id = new.community_id;

  if new.audience = 'event_attendees' and new.event_id is not null then
    select array_agg(user_id) into _users
      from public.event_participants
     where event_id = new.event_id and status = 'going';
  else
    select array_agg(m.user_id) into _users
      from public.community_members m
      left join public.community_notification_prefs p
        on p.community_id = m.community_id and p.user_id = m.user_id
     where m.community_id = new.community_id
       and m.status = 'member'
       and coalesce(p.announcements, true);
  end if;

  perform private.notify(_users, 'community_announcement', 'critical',
    coalesce(_cname, 'Сообщество') || ': ' || new.title,
    new.body, new.event_id, new.community_id, null, new.author_id, null);
  return new;
end;
$$;

create trigger announcement_notify after insert on public.community_announcements
  for each row execute function private.tg_announcement_notify();

-- ============ event reminders ============
create or replace function public.dispatch_event_reminders()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  _total integer := 0;
  _r record;
  _going uuid[];
begin
  for _r in
    select e.id, e.name, e.place, e.starts_at, e.community_id,
           case
             when e.starts_at - now() <= interval '15 minutes' then 'start'
             when e.starts_at - now() <= interval '75 minutes' then 'hour'
             else 'day'
           end as slot
      from public.events e
     where e.status = 'active'::public.event_status
       and e.starts_at > now()
       and e.starts_at - now() <= interval '26 hours'
  loop
    -- The day-before reminder only fires inside a sane window.
    if _r.slot = 'day' and (_r.starts_at - now()) < interval '20 hours' then
      continue;
    end if;

    select array_agg(p.user_id) into _going
      from public.event_participants p
      left join public.community_notification_prefs cp
        on cp.community_id = _r.community_id and cp.user_id = p.user_id
     where p.event_id = _r.id
       and p.status = 'going'
       and (_r.community_id is null or coalesce(cp.event_reminders, true));

    if _going is null then continue; end if;

    _total := _total + private.notify(
      _going, 'event_reminder', 'reminder',
      case _r.slot
        when 'day' then 'Событие завтра'
        when 'hour' then 'Событие через час'
        else 'Событие начинается'
      end,
      _r.name || coalesce(' · ' || _r.place, ''),
      _r.id, _r.community_id, null, null,
      'event-reminder:' || _r.id::text || ':' || _r.slot
    );
  end loop;

  return _total;
end;
$$;

revoke all on function public.dispatch_event_reminders() from public;
revoke all on function public.dispatch_event_reminders() from anon;
revoke all on function public.dispatch_event_reminders() from authenticated;
grant execute on function public.dispatch_event_reminders() to service_role;

select cron.schedule(
  'live-social-event-reminders',
  '*/10 * * * *',
  $cron$select public.dispatch_event_reminders();$cron$
);