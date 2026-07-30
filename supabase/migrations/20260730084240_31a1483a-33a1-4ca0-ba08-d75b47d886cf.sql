-- 1. community_members: scope visibility
create or replace function public.is_community_member(_community_id uuid, _user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.community_members
    where community_id = _community_id and user_id = _user_id
  )
$$;

revoke all on function public.is_community_member(uuid, uuid) from public, anon;
grant execute on function public.is_community_member(uuid, uuid) to authenticated, service_role;

drop policy if exists "Members are viewable by authenticated users" on public.community_members;
create policy "Members viewable in public or joined communities"
on public.community_members
for select
to authenticated
using (
  user_id = auth.uid()
  or public.is_community_member(community_id, auth.uid())
  or exists (
    select 1 from public.communities c
    where c.id = community_members.community_id
      and (c.visibility = 'public'::public.community_visibility or c.owner_id = auth.uid())
  )
);

-- 2. live_statuses: scope visibility
drop policy if exists "Active statuses are viewable by authenticated users" on public.live_statuses;
create policy "Active statuses visible to relevant users"
on public.live_statuses
for select
to authenticated
using (
  auth.uid() = user_id
  or (
    expires_at > now()
    and (
      community_id is null
      or public.is_community_member(community_id, auth.uid())
      or exists (
        select 1 from public.communities c
        where c.id = live_statuses.community_id
          and c.visibility = 'public'::public.community_visibility
      )
    )
  )
);

-- 3. profiles: hide precise stored coordinates from client roles
revoke select (last_lat, last_lng) on public.profiles from authenticated, anon;
revoke update (last_lat, last_lng) on public.profiles from anon;

-- 4. internal SECURITY DEFINER functions must not be callable by clients
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;