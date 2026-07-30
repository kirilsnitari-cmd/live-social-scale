-- ============ EVENTS: lifecycle ============
do $$ begin
  create type public.event_status as enum ('active','cancelled');
exception when duplicate_object then null; end $$;

alter table public.events
  add column if not exists status public.event_status not null default 'active',
  add column if not exists description text;

drop policy if exists "Public events viewable by authenticated" on public.events;
create policy "Active public events viewable by authenticated"
  on public.events for select to authenticated
  using (host_id = auth.uid() or (visibility = 'public' and status = 'active'));

create policy "Active public events viewable by guests"
  on public.events for select to anon
  using (visibility = 'public' and status = 'active');

grant select on public.events to anon;

create or replace function public.tg_events_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.host_id := auth.uid(); end if;
    new.status := coalesce(new.status, 'active');
    return new;
  end if;
  new.host_id := old.host_id;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists events_guard on public.events;
create trigger events_guard before insert or update on public.events
  for each row execute function public.tg_events_guard();

-- ============ EVENT PARTICIPANTS ============
create table if not exists public.event_participants (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (event_id, user_id)
);

grant select, insert, delete on public.event_participants to authenticated;
grant select on public.event_participants to anon;
grant all on public.event_participants to service_role;

alter table public.event_participants enable row level security;

create policy "Participants of visible events are viewable"
  on public.event_participants for select to authenticated
  using (exists (select 1 from public.events e
                  where e.id = event_id
                    and (e.host_id = auth.uid() or (e.visibility = 'public' and e.status = 'active'))));

create policy "Participants of public events are viewable by guests"
  on public.event_participants for select to anon
  using (exists (select 1 from public.events e
                  where e.id = event_id and e.visibility = 'public' and e.status = 'active'));

create policy "Users can join events"
  on public.event_participants for insert to authenticated
  with check (auth.uid() = user_id
    and exists (select 1 from public.events e
                 where e.id = event_id and e.status = 'active'
                   and (e.visibility = 'public' or e.host_id = auth.uid())));

create policy "Users leave events and hosts remove participants"
  on public.event_participants for delete to authenticated
  using (auth.uid() = user_id
    or exists (select 1 from public.events e where e.id = event_id and e.host_id = auth.uid()));

create or replace function public.tg_event_capacity()
returns trigger language plpgsql security definer set search_path = public as $$
declare _cap integer; _taken integer;
begin
  select capacity into _cap from public.events where id = new.event_id;
  if _cap is not null then
    select count(*) into _taken from public.event_participants where event_id = new.event_id;
    if _taken >= _cap then
      raise exception 'мест больше нет' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists event_capacity_guard on public.event_participants;
create trigger event_capacity_guard before insert on public.event_participants
  for each row execute function public.tg_event_capacity();

-- ============ COMMUNITY MEMBERSHIP ============
alter table public.community_members
  add column if not exists status text not null default 'member';

do $$ begin
  alter table public.community_members
    add constraint community_members_status_check check (status in ('pending','member'));
exception when duplicate_object then null; end $$;

drop policy if exists "Users can join communities" on public.community_members;
drop policy if exists "Users can leave communities" on public.community_members;

create policy "Users can request or join communities"
  on public.community_members for insert to authenticated
  with check (auth.uid() = user_id);

create policy "Members leave and owners remove"
  on public.community_members for delete to authenticated
  using (auth.uid() = user_id
    or exists (select 1 from public.communities c
                where c.id = community_id and c.owner_id = auth.uid()));

create policy "Owners manage membership status"
  on public.community_members for update to authenticated
  using (exists (select 1 from public.communities c
                  where c.id = community_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from public.communities c
                       where c.id = community_id and c.owner_id = auth.uid()));

grant select, insert, update, delete on public.community_members to authenticated;
grant all on public.community_members to service_role;

-- member_count always reflects confirmed members
create or replace function public.tg_community_member_count()
returns trigger language plpgsql security definer set search_path = public as $$
declare _cid uuid := coalesce(new.community_id, old.community_id);
begin
  update public.communities c
     set member_count = (select count(*) from public.community_members m
                          where m.community_id = _cid and m.status = 'member'),
         updated_at = now()
   where c.id = _cid;
  return coalesce(new, old);
end;
$$;

drop trigger if exists community_member_count on public.community_members;
create trigger community_member_count after insert or update or delete on public.community_members
  for each row execute function public.tg_community_member_count();

-- creator becomes owner-member
create or replace function public.tg_community_owner_member()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.community_members (community_id, user_id, role, status)
  values (new.id, new.owner_id, 'owner', 'member')
  on conflict (community_id, user_id) do update set role = 'owner', status = 'member';
  return new;
end;
$$;

do $$ begin
  alter table public.community_members add constraint community_members_unique unique (community_id, user_id);
exception when duplicate_table then null; when duplicate_object then null; end $$;

drop trigger if exists community_owner_member on public.communities;
create trigger community_owner_member after insert on public.communities
  for each row execute function public.tg_community_owner_member();

-- ============ COMMUNITY RPCs ============
create or replace function public.join_community(_community uuid)
returns text language plpgsql security definer set search_path = public as $$
declare _me uuid := auth.uid(); _c public.communities; _status text;
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select * into _c from public.communities where id = _community;
  if not found then raise exception 'сообщество не найдено'; end if;
  _status := case when _c.visibility = 'public' then 'member' else 'pending' end;
  insert into public.community_members (community_id, user_id, role, status)
  values (_community, _me, 'member', _status)
  on conflict (community_id, user_id) do nothing;
  select status into _status from public.community_members
   where community_id = _community and user_id = _me;
  return _status;
end;
$$;

create or replace function public.leave_community(_community uuid)
returns void language plpgsql security definer set search_path = public as $$
declare _me uuid := auth.uid();
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if exists (select 1 from public.communities where id = _community and owner_id = _me) then
    raise exception 'владелец не может выйти — передайте владение или удалите сообщество';
  end if;
  delete from public.community_members where community_id = _community and user_id = _me;
end;
$$;

create or replace function public.respond_community_request(_community uuid, _user uuid, _accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare _me uuid := auth.uid();
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if not exists (select 1 from public.communities where id = _community and owner_id = _me) then
    raise exception 'только владелец управляет заявками';
  end if;
  if _accept then
    update public.community_members set status = 'member'
     where community_id = _community and user_id = _user;
  else
    delete from public.community_members
     where community_id = _community and user_id = _user and status = 'pending';
  end if;
end;
$$;

create or replace function public.remove_community_member(_community uuid, _user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare _me uuid := auth.uid();
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if not exists (select 1 from public.communities where id = _community and owner_id = _me) then
    raise exception 'только владелец удаляет участников';
  end if;
  if _user = _me then raise exception 'нельзя удалить владельца'; end if;
  delete from public.community_members where community_id = _community and user_id = _user;
end;
$$;

create or replace function public.transfer_community_ownership(_community uuid, _user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare _me uuid := auth.uid();
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if not exists (select 1 from public.communities where id = _community and owner_id = _me) then
    raise exception 'только владелец передаёт права';
  end if;
  if not exists (select 1 from public.community_members
                  where community_id = _community and user_id = _user and status = 'member') then
    raise exception 'новый владелец должен быть участником';
  end if;
  update public.communities set owner_id = _user, updated_at = now() where id = _community;
  update public.community_members set role = 'owner' where community_id = _community and user_id = _user;
  update public.community_members set role = 'member' where community_id = _community and user_id = _me;
end;
$$;

-- backfill: existing communities get their owner as a member row
insert into public.community_members (community_id, user_id, role, status)
select c.id, c.owner_id, 'owner', 'member' from public.communities c
on conflict (community_id, user_id) do update set role = 'owner', status = 'member';

-- ============ REALTIME ============
alter table public.places replica identity full;
alter table public.events replica identity full;
alter table public.communities replica identity full;
alter table public.community_members replica identity full;
alter table public.event_participants replica identity full;
alter table public.live_statuses replica identity full;

do $$ begin execute 'alter publication supabase_realtime add table public.places'; exception when duplicate_object then null; end $$;
do $$ begin execute 'alter publication supabase_realtime add table public.events'; exception when duplicate_object then null; end $$;
do $$ begin execute 'alter publication supabase_realtime add table public.communities'; exception when duplicate_object then null; end $$;
do $$ begin execute 'alter publication supabase_realtime add table public.community_members'; exception when duplicate_object then null; end $$;
do $$ begin execute 'alter publication supabase_realtime add table public.event_participants'; exception when duplicate_object then null; end $$;
do $$ begin execute 'alter publication supabase_realtime add table public.live_statuses'; exception when duplicate_object then null; end $$;