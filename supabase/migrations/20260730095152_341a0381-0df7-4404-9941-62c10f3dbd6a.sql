-- =========================================================
-- 1. Demo flags
-- =========================================================
alter table public.profiles            add column if not exists is_demo boolean not null default false;
alter table public.live_statuses       add column if not exists is_demo boolean not null default false;
alter table public.connection_requests add column if not exists is_demo boolean not null default false;
alter table public.connections         add column if not exists is_demo boolean not null default false;
alter table public.messages            add column if not exists is_demo boolean not null default false;

create index if not exists profiles_is_demo_idx on public.profiles(is_demo) where is_demo;
create index if not exists live_statuses_is_demo_idx on public.live_statuses(is_demo) where is_demo;

-- =========================================================
-- 2. Demo identities have no auth.users row -> relax FKs,
--    keep the invariant for real users via triggers.
-- =========================================================
alter table public.profiles      drop constraint if exists profiles_id_fkey;
alter table public.live_statuses drop constraint if exists live_statuses_user_id_fkey;

create or replace function private.assert_real_or_demo_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_demo then return new; end if;
  if not exists (select 1 from auth.users u where u.id = new.id) then
    raise exception 'profile % has no auth user', new.id;
  end if;
  return new;
end;
$$;

create trigger profiles_require_auth_user
before insert or update on public.profiles
for each row execute function private.assert_real_or_demo_profile();

create or replace function private.assert_real_or_demo_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_demo then return new; end if;
  if not exists (select 1 from auth.users u where u.id = new.user_id) then
    raise exception 'live status owner % has no auth user', new.user_id;
  end if;
  return new;
end;
$$;

create trigger live_statuses_require_auth_user
before insert or update on public.live_statuses
for each row execute function private.assert_real_or_demo_status();

-- =========================================================
-- 3. Simulator session + event log
-- =========================================================
create table if not exists public.demo_sim (
  user_id    uuid primary key,
  enabled    boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.demo_sim to authenticated;
grant all on public.demo_sim to service_role;
alter table public.demo_sim enable row level security;
create policy "Own simulator session" on public.demo_sim
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create trigger demo_sim_updated_at before update on public.demo_sim
for each row execute function public.set_updated_at();

create table if not exists public.demo_events (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null,
  actor      text not null,
  actor_id   uuid,
  target_id  uuid,
  action     text not null,
  prev_state text,
  next_state text,
  record     text,
  created_at timestamptz not null default now()
);
create index if not exists demo_events_owner_idx on public.demo_events(owner_id, created_at desc);
grant select, delete on public.demo_events to authenticated;
grant all on public.demo_events to service_role;
alter table public.demo_events enable row level security;
create policy "Own simulator log" on public.demo_events
  for select to authenticated using (auth.uid() = owner_id);
create policy "Clear own simulator log" on public.demo_events
  for delete to authenticated using (auth.uid() = owner_id);

-- =========================================================
-- 4. Persona catalog (the 20 demo citizens)
-- =========================================================
create table if not exists public.demo_personas (
  id            uuid primary key,
  sort          int  not null,
  display_name  text not null,
  bio           text not null,
  avatar_url    text not null,
  interests     text[] not null default '{}',
  activity      text not null,
  activity_label text not null,
  intention     text not null,
  lat           double precision not null,
  lng           double precision not null,
  duration_min  int  not null,
  scenario      text not null,
  behavior      text not null,
  reply         text not null,
  created_at    timestamptz not null default now()
);
grant select on public.demo_personas to authenticated;
grant all on public.demo_personas to service_role;
alter table public.demo_personas enable row level security;
create policy "Personas readable by authenticated" on public.demo_personas
  for select to authenticated using (true);

insert into public.demo_personas
(id, sort, display_name, bio, avatar_url, interests, activity, activity_label, intention, lat, lng, duration_min, scenario, behavior, reply) values
('d0000000-0000-4000-8000-000000000001',1,'Мария Д.','Продуктовый дизайнер, обожаю утренний флэт-уайт.','https://api.dicebear.com/9.x/avataaars/svg?seed=Maria',array['coffee','art','books'],'coffee','Кофе','Ищу компанию на кофе',34.6795,33.0435,90,'none','instant','Привет! Я тут рядом, буду через 10 минут ☕'),
('d0000000-0000-4000-8000-000000000002',2,'Алекс П.','Играю в теннис 4 раза в неделю, ищу спарринг.','https://api.dicebear.com/9.x/avataaars/svg?seed=Alex',array['tennis','gym'],'tennis','Теннис','Нужен партнёр на корт',34.6862,33.0521,120,'outgoing_hi','delayed','Давай сыграем! Корт свободен в 18:00 🎾'),
('d0000000-0000-4000-8000-000000000003',3,'Нина К.','Гуляю по набережной каждый вечер.','https://api.dicebear.com/9.x/avataaars/svg?seed=Nina',array['travel','pets','music'],'walk','Прогулка','Иду вдоль моря',34.6721,33.0388,60,'incoming_hi','accept','С радостью прогуляюсь вместе 🌊'),
('d0000000-0000-4000-8000-000000000004',4,'Дмитрий Р.','Основатель финтех-стартапа, открыт к знакомствам.','https://api.dicebear.com/9.x/avataaars/svg?seed=Dmitry',array['startups','networking'],'networking','Нетворкинг','Открыт к знакомству',34.7071,33.0226,240,'mutual','accept','Отличная идея, обсудим за кофе.'),
('d0000000-0000-4000-8000-000000000005',5,'София Л.','Фронтенд-разработчица, работаю из коворкинга.','https://api.dicebear.com/9.x/avataaars/svg?seed=Sofia',array['startups','coffee'],'coworking','Коворкинг','Работаю, можно присоединиться',34.6884,33.0447,180,'join_pending','delayed','Присоединяйся, тут есть свободный стол.'),
('d0000000-0000-4000-8000-000000000006',6,'Павел М.','Люблю обеды в новых местах города.','https://api.dicebear.com/9.x/avataaars/svg?seed=Pavel',array['food','travel'],'lunch','Обед','Иду обедать, есть место',34.6748,33.0462,90,'join_accepted','instant','Столик на двоих уже занял 🍽️'),
('d0000000-0000-4000-8000-000000000007',7,'Елена В.','Бармен-энтузиаст, знаю все коктейльные бары.','https://api.dicebear.com/9.x/avataaars/svg?seed=Elena',array['nightlife','music'],'drinks','Бар','Собираюсь на коктейль',34.6702,33.0421,150,'join_declined','decline','Сегодня не получится, но давай в другой раз.'),
('d0000000-0000-4000-8000-000000000008',8,'Игорь С.','Тренируюсь по утрам, кроссфит и штанга.','https://api.dicebear.com/9.x/avataaars/svg?seed=Igor',array['gym','running'],'gym','Спортзал','Тренировка, нужен напарник',34.6931,33.0604,120,'meeting_proposed_them','accept','Встречаемся у входа в зал 💪'),
('d0000000-0000-4000-8000-000000000009',9,'Катя Н.','Бегаю 10 км вдоль моря каждое утро.','https://api.dicebear.com/9.x/avataaars/svg?seed=Katya',array['running','yoga'],'running','Бег','Пробежка по набережной',34.6689,33.0333,45,'meeting_proposed_me','delayed','Буду вовремя, беру воду на двоих.'),
('d0000000-0000-4000-8000-000000000010',10,'Марк О.','Хожу на все городские концерты и митапы.','https://api.dicebear.com/9.x/avataaars/svg?seed=Mark',array['music','art','networking'],'events','События','Иду на музыкальный вечер',34.6768,33.0447,240,'meeting_accepted','instant','Я уже на месте, ищи у сцены 🎶'),
('d0000000-0000-4000-8000-000000000011',11,'Лиза Т.','Пишу тексты в кофейнях старого города.','https://api.dicebear.com/9.x/avataaars/svg?seed=Liza',array['coffee','books','cinema'],'coffee','Кофе','Работаю за кофе',34.6752,33.0405,60,'meeting_declined','decline','Извини, планы поменялись.'),
('d0000000-0000-4000-8000-000000000012',12,'Артём Ж.','Теннис и падел, играю на любом уровне.','https://api.dicebear.com/9.x/avataaars/svg?seed=Artem',array['tennis','travel'],'tennis','Теннис','Свободен на игру',34.6997,33.0712,180,'meeting_completed','instant','Было круто, давай повторим!'),
('d0000000-0000-4000-8000-000000000013',13,'Оля Г.','Гуляю с собакой в парке у моря.','https://api.dicebear.com/9.x/avataaars/svg?seed=Olya',array['pets','walk','books'],'walk','Прогулка','Гуляю в парке',34.6811,33.0378,30,'chat','message','Кстати, тут открыли новую пекарню 🥐'),
('d0000000-0000-4000-8000-000000000014',14,'Тимур А.','Инвестирую в раннюю стадию, живу нетворкингом.','https://api.dicebear.com/9.x/avataaars/svg?seed=Timur',array['networking','startups'],'networking','Нетворкинг','Кофе-митинг',34.7043,33.0301,120,'expired','ignore','—'),
('d0000000-0000-4000-8000-000000000015',15,'Вера Ш.','Иллюстратор, работаю из антикафе.','https://api.dicebear.com/9.x/avataaars/svg?seed=Vera',array['art','coffee'],'coworking','Коворкинг','Рисую, рада компании',34.6866,33.0489,150,'cancelled','ignore','—'),
('d0000000-0000-4000-8000-000000000016',16,'Руслан Б.','Обед и разговоры о технологиях.','https://api.dicebear.com/9.x/avataaars/svg?seed=Ruslan',array['food','startups'],'lunch','Обед','Ищу компанию на ланч',34.6774,33.0561,90,'blocked','ignore','—'),
('d0000000-0000-4000-8000-000000000017',17,'Дана Ф.','Люблю вечерние бары и живую музыку.','https://api.dicebear.com/9.x/avataaars/svg?seed=Dana',array['nightlife','music'],'drinks','Бар','Иду за бокалом вина',34.6713,33.0455,120,'reported','ignore','—'),
('d0000000-0000-4000-8000-000000000018',18,'Кирилл Е.','Функциональные тренировки и плавание.','https://api.dicebear.com/9.x/avataaars/svg?seed=Kirill',array['gym','surf'],'gym','Спортзал','Тренируюсь, зову напарника',34.6952,33.0388,60,'none','instant','Привет! Готов тренироваться вместе.'),
('d0000000-0000-4000-8000-000000000019',19,'Полина Ю.','Марафонец-любитель, бегаю по вечерам.','https://api.dicebear.com/9.x/avataaars/svg?seed=Polina',array['running','yoga','travel'],'running','Бег','Вечерняя пробежка',34.6731,33.0294,45,'none','delayed','Отвечу чуть позже — сейчас на пробежке 🏃‍♀️'),
('d0000000-0000-4000-8000-000000000020',20,'Georgios K.','Local guide, знаю лучшие места Лимассола.','https://api.dicebear.com/9.x/avataaars/svg?seed=Georgios',array['travel','food','music'],'events','События','Городской фестиваль',34.6784,33.0512,240,'none','ignore','—')
on conflict (id) do nothing;

-- =========================================================
-- 5. Visibility: demo rows only for developers with sim on
-- =========================================================
create or replace function private.demo_enabled(_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.demo_sim s where s.user_id = _user and s.enabled)
$$;

drop policy if exists "Profiles are viewable by authenticated users" on public.profiles;
create policy "Profiles are viewable by authenticated users" on public.profiles
  for select to authenticated
  using (is_demo = false or id = auth.uid() or private.demo_enabled(auth.uid()));

drop policy if exists "Active statuses visible to relevant users" on public.live_statuses;
create policy "Active statuses visible to relevant users" on public.live_statuses
  for select to authenticated
  using (
    (auth.uid() = user_id)
    or (
      (is_demo = false or private.demo_enabled(auth.uid()))
      and expires_at > now()
      and not exists (select 1 from public.profiles p where p.id = live_statuses.user_id and p.hide_from_map)
      and (
        community_id is null
        or private.is_community_member(community_id, auth.uid())
        or exists (select 1 from public.communities c where c.id = live_statuses.community_id and c.visibility = 'public')
      )
    )
  );

-- =========================================================
-- 6. Missing link: accepting a request creates the connection
-- =========================================================
create unique index if not exists connections_pair_uidx
  on public.connections (least(user_a, user_b), greatest(user_a, user_b));

create or replace function public.tg_connection_from_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'accepted' and (tg_op = 'INSERT' or old.status is distinct from 'accepted') then
    insert into public.connections (user_a, user_b, is_demo)
    values (least(new.sender_id, new.recipient_id), greatest(new.sender_id, new.recipient_id), new.is_demo)
    on conflict (least(user_a, user_b), greatest(user_a, user_b)) do nothing;
  end if;
  return new;
end;
$$;

create trigger connection_requests_create_connection
after insert or update on public.connection_requests
for each row execute function public.tg_connection_from_request();

-- =========================================================
-- 7. State inspection
-- =========================================================
create or replace function public.demo_state(_owner uuid, _demo uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  _c public.connections;
  _r public.connection_requests;
begin
  if exists (select 1 from public.blocks b where b.blocker_id = _owner and b.blocked_id = _demo) then
    return 'blocked';
  end if;
  select * into _c from public.connections
   where (user_a = _owner and user_b = _demo) or (user_a = _demo and user_b = _owner) limit 1;
  if found then
    if _c.meeting_status = 'proposed' then
      return case when _c.meeting_proposed_by = _owner then 'meeting_awaiting_peer' else 'meeting_proposed' end;
    elsif _c.meeting_status = 'accepted'  then return 'meeting_accepted';
    elsif _c.meeting_status = 'completed' then return 'meeting_completed';
    else return 'mutual_connection';
    end if;
  end if;
  select * into _r from public.connection_requests
   where status = 'pending'
     and ((sender_id = _owner and recipient_id = _demo) or (sender_id = _demo and recipient_id = _owner))
   order by created_at desc limit 1;
  if found then
    if _r.sender_id = _owner then
      return case when _r.kind = 'join' then 'join_request_pending' else 'outgoing_pending' end;
    else
      return case when _r.kind = 'join' then 'join_request_pending' else 'incoming_hi' end;
    end if;
  end if;
  return 'no_relationship';
end;
$$;

create or replace function private.demo_log(
  _owner uuid, _actor text, _actor_id uuid, _target uuid,
  _action text, _prev text, _next text, _record text
) returns void
language sql
security definer
set search_path = public
as $$
  insert into public.demo_events (owner_id, actor, actor_id, target_id, action, prev_state, next_state, record)
  values (_owner, _actor, _actor_id, _target, _action, _prev, _next, _record);
$$;

-- =========================================================
-- 8. Scenario wiring
-- =========================================================
create or replace function private.demo_clear_pair(_owner uuid, _demo uuid)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.messages m using public.connections c
   where m.connection_id = c.id
     and ((c.user_a = _owner and c.user_b = _demo) or (c.user_a = _demo and c.user_b = _owner));
  delete from public.connections
   where (user_a = _owner and user_b = _demo) or (user_a = _demo and user_b = _owner);
  delete from public.connection_requests
   where (sender_id = _owner and recipient_id = _demo) or (sender_id = _demo and recipient_id = _owner);
  delete from public.blocks where blocker_id = _owner and blocked_id = _demo;
  delete from public.reports where reporter_id = _owner and reported_id = _demo;
$$;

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
    values (_owner, _demo, 'hi', 'pending', true);

  elsif _scenario = 'incoming_hi' then
    insert into public.connection_requests (sender_id, recipient_id, kind, status, message, is_demo)
    values (_demo, _owner, 'hi', 'pending', 'Привет! Увидел(а) твой статус рядом.', true);

  elsif _scenario = 'join_pending' then
    insert into public.connection_requests (sender_id, recipient_id, kind, status, is_demo)
    values (_owner, _demo, 'join', 'pending', true);

  elsif _scenario = 'join_declined' then
    insert into public.connection_requests (sender_id, recipient_id, kind, status, responded_at, is_demo)
    values (_owner, _demo, 'join', 'declined', now(), true);

  elsif _scenario = 'expired' then
    insert into public.connection_requests (sender_id, recipient_id, kind, status, expires_at, is_demo)
    values (_owner, _demo, 'hi', 'expired', now() - interval '1 hour', true);

  elsif _scenario = 'cancelled' then
    insert into public.connection_requests (sender_id, recipient_id, kind, status, responded_at, is_demo)
    values (_owner, _demo, 'hi', 'cancelled', now(), true);

  elsif _scenario = 'blocked' then
    insert into public.blocks (blocker_id, blocked_id) values (_owner, _demo)
    on conflict do nothing;

  elsif _scenario = 'reported' then
    insert into public.reports (reporter_id, reported_id, reason, details)
    values (_owner, _demo, 'Демо-сценарий: жалоба', 'Создано симулятором');

  else
    -- every remaining scenario needs an accepted request + connection
    insert into public.connection_requests (sender_id, recipient_id, kind, status, responded_at, is_demo)
    values (_demo, _owner,
            case when _scenario = 'join_accepted' then 'join' else 'hi' end,
            'accepted', now(), true);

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

-- =========================================================
-- 9. Public simulator API
-- =========================================================
create or replace function public.demo_set_enabled(_enabled boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare _me uuid := auth.uid();
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  insert into public.demo_sim (user_id, enabled) values (_me, _enabled)
  on conflict (user_id) do update set enabled = excluded.enabled, updated_at = now();
  perform private.demo_log(_me, 'developer', _me, null,
    case when _enabled then 'simulator_on' else 'simulator_off' end, null, null, 'demo_sim');
  return _enabled;
end;
$$;

create or replace function public.demo_seed()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  _me uuid := auth.uid();
  _p public.demo_personas;
  _n integer := 0;
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;

  insert into public.demo_sim (user_id, enabled) values (_me, true)
  on conflict (user_id) do update set enabled = true, updated_at = now();

  for _p in select * from public.demo_personas order by sort loop
    insert into public.profiles (id, display_name, username, avatar_url, bio, city, interests,
                                 onboarding_completed, is_demo)
    values (_p.id, _p.display_name, 'demo_' || _p.sort, _p.avatar_url, _p.bio, 'Лимассол',
            _p.interests, true, true)
    on conflict (id) do update set
      display_name = excluded.display_name, avatar_url = excluded.avatar_url,
      bio = excluded.bio, interests = excluded.interests, is_demo = true;

    delete from public.live_statuses where user_id = _p.id;
    insert into public.live_statuses (user_id, intention, category, lat, lng,
                                      approx_lat, approx_lng, expires_at, is_demo)
    values (_p.id, _p.activity_label || ' · ' || _p.intention, _p.activity,
            _p.lat, _p.lng, _p.lat, _p.lng, now() + make_interval(mins => _p.duration_min), true);

    perform private.demo_apply_scenario(_me, _p.id, _p.scenario);
    _n := _n + 1;
  end loop;

  perform private.demo_log(_me, 'developer', _me, null, 'seed', null, null,
                           'profiles + live_statuses + relationships (' || _n || ')');
  return _n;
end;
$$;

create or replace function public.demo_reset()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare _me uuid := auth.uid(); _n integer;
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  delete from public.demo_events where owner_id = _me;
  _n := public.demo_seed();
  perform private.demo_log(_me, 'developer', _me, null, 'reset', null, null, 'full simulator reset');
  return _n;
end;
$$;

create or replace function public.demo_action(_demo uuid, _action text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  _me uuid := auth.uid();
  _prev text; _next text; _record text := '';
  _conn public.connections;
  _req  public.connection_requests;
  _persona public.demo_personas;
  _actor text := 'developer';
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select * into _persona from public.demo_personas where id = _demo;
  if not found then raise exception 'unknown demo user'; end if;

  _prev := public.demo_state(_me, _demo);

  select * into _conn from public.connections
   where (user_a = _me and user_b = _demo) or (user_a = _demo and user_b = _me) limit 1;

  if _action = 'send_hi' or _action = 'join_request' then
    if _conn.id is not null then raise exception 'уже есть связь — запрос не нужен'; end if;
    if exists (select 1 from public.connection_requests
                where status = 'pending'
                  and ((sender_id = _me and recipient_id = _demo) or (sender_id = _demo and recipient_id = _me)))
    then raise exception 'дубликат: активный запрос уже существует'; end if;
    if exists (select 1 from public.blocks where blocker_id = _me and blocked_id = _demo) then
      raise exception 'взаимодействие недоступно: пользователь заблокирован';
    end if;
    insert into public.connection_requests (sender_id, recipient_id, kind, status, is_demo)
    values (_me, _demo, (case when _action = 'join_request' then 'join' else 'hi' end)::public.request_kind,
            'pending', true);
    _record := 'connection_requests: insert';

  elsif _action in ('hi_back','accept','accept_join') then
    _actor := 'bot';
    select * into _req from public.connection_requests
     where status = 'pending'
       and ((sender_id = _demo and recipient_id = _me) or (sender_id = _me and recipient_id = _demo))
     order by created_at desc limit 1;
    if not found then
      insert into public.connection_requests (sender_id, recipient_id, kind, status, responded_at, is_demo)
      values (_demo, _me, 'hi', 'accepted', now(), true);
      _record := 'connection_requests: insert (accepted) + connections: insert';
    else
      if _req.sender_id = _me then _actor := 'bot'; else _actor := 'developer'; end if;
      update public.connection_requests set status = 'accepted', responded_at = now() where id = _req.id;
      _record := 'connection_requests: update -> accepted + connections: insert';
    end if;

  elsif _action in ('decline','decline_join') then
    update public.connection_requests set status = 'declined', responded_at = now()
     where status = 'pending'
       and ((sender_id = _demo and recipient_id = _me) or (sender_id = _me and recipient_id = _demo));
    _record := 'connection_requests: update -> declined';

  elsif _action = 'ignore' then
    _actor := 'bot';
    _record := 'no database change';

  elsif _action = 'cancel' then
    update public.connection_requests set status = 'cancelled', responded_at = now()
     where status = 'pending' and sender_id = _me and recipient_id = _demo;
    _record := 'connection_requests: update -> cancelled';

  elsif _action = 'expire' then
    update public.connection_requests set status = 'expired', expires_at = now()
     where status = 'pending'
       and ((sender_id = _me and recipient_id = _demo) or (sender_id = _demo and recipient_id = _me));
    _record := 'connection_requests: update -> expired';

  elsif _action = 'suggest_meeting' then
    if _conn.id is null then raise exception 'нет связи — встречу предложить нельзя'; end if;
    update public.connections set meeting_status = 'proposed', meeting_proposed_by = _me,
      meeting_label = 'Кофейня Deja Vu, Anexartisias 82', meeting_at = now() + interval '2 hours',
      meeting_lat = 34.6810, meeting_lng = 33.0440, meeting_shared_by = _me,
      meeting_responded_at = null where id = _conn.id;
    _record := 'connections: update -> meeting proposed';

  elsif _action in ('accept_meeting','decline_meeting','complete_meeting') then
    _actor := 'bot';
    if _conn.id is null then raise exception 'нет связи'; end if;
    update public.connections set
      meeting_status = (case _action when 'accept_meeting' then 'accepted'
                                     when 'decline_meeting' then 'declined'
                                     else 'completed' end)::public.meeting_status,
      meeting_responded_at = now(),
      meetings_completed = meetings_completed + (case when _action = 'complete_meeting' then 1 else 0 end)
    where id = _conn.id;
    _record := 'connections: update -> meeting ' || _action;

  elsif _action = 'send_message' then
    _actor := 'bot';
    if _conn.id is null then raise exception 'нет связи — чат недоступен'; end if;
    insert into public.messages (connection_id, sender_id, body, is_demo)
    values (_conn.id, _demo, coalesce(nullif(_persona.reply, '—'), 'Привет! Уже иду.'), true);
    update public.connections set last_message_at = now() where id = _conn.id;
    _record := 'messages: insert';

  elsif _action = 'block' then
    insert into public.blocks (blocker_id, blocked_id) values (_me, _demo) on conflict do nothing;
    _record := 'blocks: insert';

  elsif _action = 'unblock' then
    delete from public.blocks where blocker_id = _me and blocked_id = _demo;
    _record := 'blocks: delete';

  elsif _action = 'report' then
    insert into public.reports (reporter_id, reported_id, reason, details)
    values (_me, _demo, 'Демо-сценарий: жалоба', 'Создано симулятором');
    _record := 'reports: insert';

  elsif _action = 'reset_user' then
    perform private.demo_apply_scenario(_me, _demo, _persona.scenario);
    _record := 'pair wiped + scenario "' || _persona.scenario || '" reapplied';

  else
    raise exception 'unknown action %', _action;
  end if;

  _next := public.demo_state(_me, _demo);
  perform private.demo_log(_me, _actor, case when _actor = 'bot' then _demo else _me end,
                           case when _actor = 'bot' then _me else _demo end,
                           _action, _prev, _next, _record);
  return _next;
end;
$$;

create or replace function public.demo_happy_path(_demo uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare _me uuid := auth.uid(); _state text;
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  perform private.demo_clear_pair(_me, _demo);
  perform private.demo_log(_me, 'developer', _me, _demo, 'happy_path_start', null, 'no_relationship', 'pair wiped');
  perform public.demo_action(_demo, 'send_hi');
  perform public.demo_action(_demo, 'hi_back');
  perform public.demo_action(_demo, 'suggest_meeting');
  perform public.demo_action(_demo, 'accept_meeting');
  _state := public.demo_action(_demo, 'send_message');
  perform private.demo_log(_me, 'developer', _me, _demo, 'happy_path_done', null, _state, 'chat ready');
  return _state;
end;
$$;

revoke all on function public.demo_seed(), public.demo_reset(), public.demo_set_enabled(boolean),
  public.demo_action(uuid, text), public.demo_happy_path(uuid), public.demo_state(uuid, uuid) from public, anon;
grant execute on function public.demo_seed(), public.demo_reset(), public.demo_set_enabled(boolean),
  public.demo_action(uuid, text), public.demo_happy_path(uuid), public.demo_state(uuid, uuid) to authenticated;