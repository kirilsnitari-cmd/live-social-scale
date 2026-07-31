create or replace function private.is_event_participant(_event uuid, _user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.event_participants ep
    where ep.event_id = _event and ep.user_id = _user
  )
$$;

revoke all on function private.is_event_participant(uuid, uuid) from public;
grant execute on function private.is_event_participant(uuid, uuid) to authenticated, service_role;

create policy "Participants can view events they joined"
on public.events
for select
to authenticated
using (private.is_event_participant(id, auth.uid()));