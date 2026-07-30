create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, service_role;

create or replace function private.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_roles where user_id = _user_id and role = _role) $$;

create or replace function private.is_community_member(_community_id uuid, _user_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.community_members where community_id = _community_id and user_id = _user_id) $$;

revoke all on function private.has_role(uuid, public.app_role) from public;
revoke all on function private.is_community_member(uuid, uuid) from public;
grant execute on function private.has_role(uuid, public.app_role) to authenticated, service_role;
grant execute on function private.is_community_member(uuid, uuid) to authenticated, service_role;

-- rebuild policies to use private helpers
drop policy if exists "Members viewable in public or joined communities" on public.community_members;
create policy "Members viewable in public or joined communities"
on public.community_members for select to authenticated
using (
  user_id = auth.uid()
  or private.is_community_member(community_id, auth.uid())
  or exists (
    select 1 from public.communities c
    where c.id = community_members.community_id
      and (c.visibility = 'public'::public.community_visibility or c.owner_id = auth.uid())
  )
);

drop policy if exists "Active statuses visible to relevant users" on public.live_statuses;
create policy "Active statuses visible to relevant users"
on public.live_statuses for select to authenticated
using (
  auth.uid() = user_id
  or (
    expires_at > now()
    and (
      community_id is null
      or private.is_community_member(community_id, auth.uid())
      or exists (
        select 1 from public.communities c
        where c.id = live_statuses.community_id
          and c.visibility = 'public'::public.community_visibility
      )
    )
  )
);

drop policy if exists "Business users can create places" on public.places;
create policy "Business users can create places"
on public.places for insert to authenticated
with check (auth.uid() = owner_id and private.has_role(auth.uid(), 'business'::public.app_role));

drop policy if exists "Admins can manage roles" on public.user_roles;
create policy "Admins can manage roles"
on public.user_roles for all to authenticated
using (private.has_role(auth.uid(), 'admin'::public.app_role))
with check (private.has_role(auth.uid(), 'admin'::public.app_role));

drop policy if exists "Admins can view all roles" on public.user_roles;
create policy "Admins can view all roles"
on public.user_roles for select to authenticated
using (private.has_role(auth.uid(), 'admin'::public.app_role));

drop function if exists public.is_community_member(uuid, uuid);
drop function if exists public.has_role(uuid, public.app_role);