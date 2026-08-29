-- 1. Two independent access settings ---------------------------------------
create type public.community_discoverability as enum ('visible_in_city', 'only_by_link');
create type public.community_join_policy as enum ('open', 'approval_required', 'invite_only');

alter table public.communities
  add column if not exists discoverability public.community_discoverability
    not null default 'visible_in_city',
  add column if not exists join_policy public.community_join_policy
    not null default 'open';

-- Backward compatibility: preserve today's behaviour exactly.
update public.communities
   set discoverability = case when visibility = 'public' then 'visible_in_city'::public.community_discoverability
                              else 'only_by_link'::public.community_discoverability end,
       join_policy     = case when visibility = 'public' then 'open'::public.community_join_policy
                              else 'approval_required'::public.community_join_policy end;

-- `visibility` stays the content-protection flag every existing RLS policy
-- reads: content is open only when anyone may join.
create or replace function public.tg_community_access()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.visibility := case when new.join_policy = 'open'
                         then 'public'::public.community_visibility
                         else 'private'::public.community_visibility end;
  return new;
end;
$$;

drop trigger if exists community_access on public.communities;
create trigger community_access
before insert or update on public.communities
for each row execute function public.tg_community_access();

create index if not exists communities_discoverability_idx
  on public.communities (discoverability);

-- 2. Server-side join policy ------------------------------------------------
create or replace function public.join_community(_community uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare _me uuid := auth.uid(); _c public.communities; _status text;
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select * into _c from public.communities where id = _community;
  if not found then raise exception 'сообщество не найдено'; end if;

  if _c.join_policy = 'invite_only' then
    raise exception 'invite_required' using errcode = 'P0001';
  end if;

  _status := case when _c.join_policy = 'open' then 'member' else 'pending' end;

  insert into public.community_members (community_id, user_id, role, status)
  values (_community, _me, 'member', _status)
  on conflict (community_id, user_id) do nothing;

  select status into _status from public.community_members
   where community_id = _community and user_id = _me;
  return _status;
end;
$$;

-- Direct table inserts must obey the same policy: no self-promotion, no
-- joining an invite-only community, no skipping approval.
drop policy if exists "Users can request or join communities" on public.community_members;
create policy "Users join according to the join policy"
on public.community_members for insert to authenticated
with check (
  auth.uid() = user_id
  and role = 'member'
  and (
    (status = 'member' and exists (
      select 1 from public.communities c
       where c.id = community_id and c.join_policy = 'open'))
    or (status = 'pending' and exists (
      select 1 from public.communities c
       where c.id = community_id and c.join_policy = 'approval_required'))
  )
);

-- 3. Secure invitations -----------------------------------------------------
create table if not exists public.community_invites (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  token text not null unique,
  created_by uuid not null,
  revoked_at timestamp with time zone,
  expires_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

-- Deliberately unreachable through the Data API: tokens are secrets and are
-- only ever handled by the security-definer functions below.
grant all on public.community_invites to service_role;
alter table public.community_invites enable row level security;

create unique index if not exists community_invites_active_idx
  on public.community_invites (community_id) where revoked_at is null;

drop trigger if exists community_invites_updated_at on public.community_invites;
create trigger community_invites_updated_at
before update on public.community_invites
for each row execute function public.set_updated_at();

create or replace function private.can_manage_community_access(_community uuid, _user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.communities c
                  where c.id = _community and c.owner_id = _user)
      or exists (select 1 from public.community_members m
                  where m.community_id = _community and m.user_id = _user
                    and m.status = 'member' and m.role in ('owner', 'host', 'admin'));
$$;

/** 256 random bits, hex encoded — never derived from a slug, id or user. */
create or replace function private.new_invite_token()
returns text
language sql
volatile
set search_path = public
as $$
  select replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
$$;

create or replace function public.community_invite_get(_community uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare _me uuid := auth.uid(); _row public.community_invites;
begin
  if _me is null or not private.can_manage_community_access(_community, _me) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  select * into _row from public.community_invites
   where community_id = _community and revoked_at is null
     and (expires_at is null or expires_at > now())
   order by created_at desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object('token', _row.token, 'created_at', _row.created_at,
                            'expires_at', _row.expires_at);
end;
$$;

create or replace function public.community_invite_create(_community uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare _me uuid := auth.uid(); _row public.community_invites;
begin
  if _me is null or not private.can_manage_community_access(_community, _me) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  update public.community_invites set revoked_at = now()
   where community_id = _community and revoked_at is null;
  insert into public.community_invites (community_id, token, created_by)
  values (_community, private.new_invite_token(), _me)
  returning * into _row;
  return jsonb_build_object('token', _row.token, 'created_at', _row.created_at,
                            'expires_at', _row.expires_at);
end;
$$;

create or replace function public.community_invite_revoke(_community uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare _me uuid := auth.uid();
begin
  if _me is null or not private.can_manage_community_access(_community, _me) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  update public.community_invites set revoked_at = now()
   where community_id = _community and revoked_at is null;
end;
$$;

/** Invitation landing payload: safe teaser only, plus my own relationship. */
create or replace function public.community_invite_peek(_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare _row public.community_invites; _c public.communities; _me uuid := auth.uid(); _mine text;
begin
  if _token is null or length(btrim(_token)) < 16 then
    return jsonb_build_object('status', 'invalid');
  end if;
  select * into _row from public.community_invites where token = btrim(_token);
  if not found then return jsonb_build_object('status', 'invalid'); end if;
  if _row.revoked_at is not null then return jsonb_build_object('status', 'revoked'); end if;
  if _row.expires_at is not null and _row.expires_at <= now() then
    return jsonb_build_object('status', 'expired');
  end if;

  select * into _c from public.communities where id = _row.community_id;
  if not found then return jsonb_build_object('status', 'missing_community'); end if;

  if _me is not null then
    select status into _mine from public.community_members
     where community_id = _c.id and user_id = _me;
  end if;

  return jsonb_build_object(
    'status', 'valid',
    'mine', _mine,
    'community', jsonb_build_object(
      'id', _c.id,
      'slug', _c.slug,
      'name', _c.name,
      'description', left(coalesce(_c.description, ''), 240),
      'category', _c.category,
      'city', _c.city,
      'cover_url', _c.cover_url,
      'member_count', _c.member_count
    )
  );
end;
$$;

/** Idempotent acceptance: invitee always becomes an ordinary member. */
create or replace function public.community_invite_accept(_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare _row public.community_invites; _c public.communities; _me uuid := auth.uid();
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select * into _row from public.community_invites where token = btrim(coalesce(_token, ''));
  if not found then return jsonb_build_object('status', 'invalid'); end if;
  if _row.revoked_at is not null then return jsonb_build_object('status', 'revoked'); end if;
  if _row.expires_at is not null and _row.expires_at <= now() then
    return jsonb_build_object('status', 'expired');
  end if;
  select * into _c from public.communities where id = _row.community_id;
  if not found then return jsonb_build_object('status', 'missing_community'); end if;

  insert into public.community_members (community_id, user_id, role, status)
  values (_c.id, _me, 'member', 'member')
  on conflict (community_id, user_id)
    do update set status = 'member'
     where public.community_members.status <> 'member';

  return jsonb_build_object('status', 'accepted', 'community_id', _c.id, 'slug', _c.slug);
end;
$$;

revoke all on function public.community_invite_get(uuid) from public, anon;
revoke all on function public.community_invite_create(uuid) from public, anon;
revoke all on function public.community_invite_revoke(uuid) from public, anon;
revoke all on function public.community_invite_accept(text) from public, anon;
grant execute on function public.community_invite_get(uuid) to authenticated, service_role;
grant execute on function public.community_invite_create(uuid) to authenticated, service_role;
grant execute on function public.community_invite_revoke(uuid) to authenticated, service_role;
grant execute on function public.community_invite_accept(text) to authenticated, service_role;
grant execute on function public.community_invite_peek(text) to anon, authenticated, service_role;

-- 4. Safe discovery of communities marked "visible in city" -----------------
create or replace function public.discover_communities(_cities text[] default null, _limit integer default 30)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(row order by member_count desc), '[]'::jsonb) from (
    select jsonb_build_object(
             'id', c.id,
             'slug', c.slug,
             'name', c.name,
             'description', left(coalesce(c.description, ''), 240),
             'category', c.category,
             'city', c.city,
             'cover_url', c.cover_url,
             'member_count', c.member_count,
             'join_policy', c.join_policy::text,
             'discoverability', c.discoverability::text
           ) as row,
           c.member_count
      from public.communities c
     where c.discoverability = 'visible_in_city'
       and (_cities is null or exists (
             select 1 from unnest(_cities) alias
              where c.city is not null and lower(c.city) like '%' || lower(alias) || '%'))
     order by c.member_count desc
     limit greatest(1, least(coalesce(_limit, 30), 60))
  ) s;
$$;

grant execute on function public.discover_communities(text[], integer) to anon, authenticated, service_role;

-- 5. Public page keeps its teaser rule, now reporting the join policy -------
create or replace function public.community_public_page(_key text)
returns jsonb
language sql
stable security definer
set search_path = public
as $$
  SELECT CASE
    WHEN c.visibility = 'public'::public.community_visibility THEN jsonb_build_object(
      'id', c.id,
      'slug', c.slug,
      'name', c.name,
      'description', c.description,
      'category', c.category,
      'city', c.city,
      'cover_url', c.cover_url,
      'visibility', c.visibility::text,
      'join_policy', c.join_policy::text,
      'discoverability', c.discoverability::text,
      'teaser', false,
      'member_count', c.member_count,
      'owner_id', c.owner_id,
      'owner_name', pr.display_name,
      'owner_avatar', pr.avatar_url,
      'created_at', c.created_at,
      'live_now', (
        SELECT count(*) FROM public.live_statuses ls
         WHERE ls.community_id = c.id
           AND ls.is_active
           AND ls.expires_at > now()
      ),
      'upcoming', coalesce((
        SELECT jsonb_agg(e ORDER BY e->>'starts_at')
          FROM (
            SELECT jsonb_build_object(
                     'id', ev.id,
                     'name', ev.name,
                     'place', ev.place,
                     'city', ev.city,
                     'starts_at', ev.starts_at,
                     'ends_at', ev.ends_at,
                     'cover_url', ev.cover_url,
                     'going', (SELECT count(*) FROM public.event_participants p
                                WHERE p.event_id = ev.id AND p.status = 'going')
                   ) AS e
              FROM public.events ev
             WHERE ev.community_id = c.id
               AND ev.status = 'active'::public.event_status
               AND ev.visibility = 'public'::public.event_visibility
               AND coalesce(ev.ends_at, ev.starts_at + interval '3 hours') > now()
             ORDER BY ev.starts_at
             LIMIT 6
          ) s
      ), '[]'::jsonb)
    )
    ELSE jsonb_build_object(
      'id', c.id,
      'slug', c.slug,
      'name', c.name,
      'description', left(coalesce(c.description, ''), 240),
      'category', c.category,
      'city', c.city,
      'cover_url', c.cover_url,
      'visibility', c.visibility::text,
      'join_policy', c.join_policy::text,
      'discoverability', c.discoverability::text,
      'teaser', true,
      'member_count', c.member_count,
      'owner_id', c.owner_id,
      'owner_name', NULL,
      'owner_avatar', NULL,
      'created_at', c.created_at,
      'live_now', 0,
      'upcoming', '[]'::jsonb
    )
  END
  FROM public.communities c
  LEFT JOIN public.profiles pr ON pr.id = c.owner_id
  WHERE (c.slug = lower(_key) OR c.id::text = lower(_key));
$$;
