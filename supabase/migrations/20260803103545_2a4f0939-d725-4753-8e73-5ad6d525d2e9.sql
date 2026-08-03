do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prosecdef
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

grant execute on function public.demo_action(uuid, text) to authenticated;
grant execute on function public.demo_happy_path(uuid) to authenticated;
grant execute on function public.demo_reset() to authenticated;
grant execute on function public.demo_seed() to authenticated;
grant execute on function public.demo_set_city_mode(text) to authenticated;
grant execute on function public.demo_set_enabled(boolean) to authenticated;
grant execute on function public.demo_state(uuid, uuid) to authenticated;
grant execute on function public.demo_tick() to authenticated;
grant execute on function public.join_community(uuid) to authenticated;
grant execute on function public.leave_community(uuid) to authenticated;
grant execute on function public.remove_community_member(uuid, uuid) to authenticated;
grant execute on function public.respond_community_request(uuid, uuid, boolean) to authenticated;
grant execute on function public.transfer_community_ownership(uuid, uuid) to authenticated;
grant execute on function public.make_connection_permanent(uuid) to authenticated;
grant execute on function public.propose_meeting(uuid, text, timestamptz, double precision, double precision) to authenticated;
grant execute on function public.respond_connection_request(uuid, public.request_status) to authenticated;
grant execute on function public.respond_meeting(uuid, public.meeting_status) to authenticated;
grant execute on function public.send_connection_request(uuid, public.request_kind, uuid, text) to authenticated;

grant execute on function public.complete_past_meetings() to service_role;
grant execute on function public.expire_connection_requests() to service_role;

drop policy if exists "Avatars readable by authenticated users" on storage.objects;
create policy "Avatar images readable by authenticated users"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and lower(storage.extension(name)) in ('jpg','jpeg','png','webp','gif','avif')
  );

revoke insert, delete, truncate on public.connections from public, anon, authenticated;
revoke all on public.connections from anon;
grant select, update on public.connections to authenticated;
grant all on public.connections to service_role;

revoke all on public.demo_sim from public, anon;
grant select, insert, update, delete on public.demo_sim to authenticated;
grant all on public.demo_sim to service_role;

drop policy if exists "Users manage their own simulator" on public.demo_sim;
drop policy if exists "Own simulator row" on public.demo_sim;
drop policy if exists "demo_sim owner" on public.demo_sim;
drop policy if exists "Simulator settings are private" on public.demo_sim;

create policy "demo_sim select own" on public.demo_sim
  for select to authenticated using (auth.uid() = user_id);
create policy "demo_sim insert own" on public.demo_sim
  for insert to authenticated with check (auth.uid() = user_id);
create policy "demo_sim update own" on public.demo_sim
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "demo_sim delete own" on public.demo_sim
  for delete to authenticated using (auth.uid() = user_id);