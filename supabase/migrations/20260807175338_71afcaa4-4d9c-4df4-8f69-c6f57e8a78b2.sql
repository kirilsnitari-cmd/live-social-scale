-- 1. event_participants: no anonymous read of attendance data
drop policy if exists "Participants of public events are viewable by guests" on public.event_participants;
revoke select on public.event_participants from anon;

-- 2. demo simulator SECURITY DEFINER functions: admins only
revoke execute on function public.demo_seed() from authenticated;
revoke execute on function public.demo_reset() from authenticated;
revoke execute on function public.demo_tick() from authenticated;
revoke execute on function public.demo_action(uuid, text) from authenticated;
revoke execute on function public.demo_happy_path(uuid) from authenticated;
revoke execute on function public.demo_set_enabled(boolean) from authenticated;
revoke execute on function public.demo_set_city_mode(text) from authenticated;
