create or replace function public.demo_tick()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  _me uuid := auth.uid();
  _r record;
  _pool record;
  _appeared int := 0;
  _expired int := 0;
  _moved int := 0;
  _active int := 0;
  _target int := 18;
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if not private.demo_enabled(_me) then
    return jsonb_build_object('active', 0, 'appeared', 0, 'expired', 0, 'moved', 0, 'enabled', false);
  end if;

  -- housekeeping: drop long-dead demo statuses
  delete from public.live_statuses
   where is_demo = true and expires_at < now() - interval '1 hour';

  -- some people finish what they were doing
  for _r in
    select ls.id from public.live_statuses ls
     where ls.is_demo = true and ls.expires_at > now() and random() < 0.10
  loop
    update public.live_statuses set expires_at = now() where id = _r.id;
    _expired := _expired + 1;
  end loop;

  -- the rest drift around the city and sometimes reword their intention
  for _r in
    select ls.id, dp.lat as base_lat, dp.lng as base_lng
      from public.live_statuses ls
      join public.demo_personas dp on dp.id = ls.user_id
     where ls.is_demo = true and ls.expires_at > now()
  loop
    if random() < 0.55 then
      update public.live_statuses
         set lat = _r.base_lat + (random() - 0.5) * 0.010,
             lng = _r.base_lng + (random() - 0.5) * 0.014,
             approx_lat = _r.base_lat + (random() - 0.5) * 0.010,
             approx_lng = _r.base_lng + (random() - 0.5) * 0.014,
             updated_at = now()
       where id = _r.id;
      _moved := _moved + 1;
    end if;
  end loop;

  select count(*) into _active
    from public.live_statuses where is_demo = true and expires_at > now();

  -- offline personas come back online; always keep the city populated
  for _r in
    select dp.* from public.demo_personas dp
     where not exists (
       select 1 from public.live_statuses ls
        where ls.user_id = dp.id and ls.expires_at > now())
     order by random()
  loop
    exit when _active >= 40;
    if _active >= _target and random() > 0.30 then continue; end if;

    select activity, activity_label, intention into _pool
      from public.demo_personas order by random() limit 1;

    delete from public.live_statuses where user_id = _r.id;
    insert into public.live_statuses (user_id, intention, category, lat, lng, approx_lat, approx_lng, expires_at, is_demo)
    values (
      _r.id,
      _pool.activity_label || ' · ' || _pool.intention,
      _pool.activity,
      _r.lat + (random() - 0.5) * 0.010,
      _r.lng + (random() - 0.5) * 0.014,
      _r.lat + (random() - 0.5) * 0.010,
      _r.lng + (random() - 0.5) * 0.014,
      now() + make_interval(mins => 45 + floor(random() * 195)::int),
      true
    );
    _appeared := _appeared + 1;
    _active := _active + 1;
  end loop;

  return jsonb_build_object('active', _active, 'appeared', _appeared, 'expired', _expired, 'moved', _moved, 'enabled', true);
end;
$$;