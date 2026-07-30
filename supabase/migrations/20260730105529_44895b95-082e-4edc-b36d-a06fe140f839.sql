
alter table public.demo_sim
  add column if not exists city_mode text not null default 'normal';

create or replace function public.demo_set_city_mode(_mode text)
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
declare _me uuid := auth.uid();
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if _mode not in ('normal','quiet_evening','rush_hour','after_rain') then
    raise exception 'unknown city mode %', _mode;
  end if;
  insert into public.demo_sim (user_id, enabled, city_mode)
  values (_me, true, _mode)
  on conflict (user_id) do update set city_mode = excluded.city_mode, updated_at = now();
  perform private.demo_log(_me, 'developer', _me, null, 'city_mode:' || _mode, null, null, 'demo_sim');
  return _mode;
end;
$$;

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
  _mode text;
  _target int;
  _cap int;
  _leave numeric;
  _acts text[];
  _dur_min int;
  _dur_span int;
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if not private.demo_enabled(_me) then
    return jsonb_build_object('active', 0, 'appeared', 0, 'expired', 0, 'moved', 0, 'enabled', false, 'mode', 'normal');
  end if;

  select coalesce(city_mode, 'normal') into _mode from public.demo_sim where user_id = _me;
  _mode := coalesce(_mode, 'normal');

  if _mode = 'quiet_evening' then
    _target := 8; _cap := 14; _leave := 0.16; _dur_min := 60; _dur_span := 120;
    _acts := array['coffee','walk','cinema','music','food','drinks'];
  elsif _mode = 'rush_hour' then
    _target := 38; _cap := 50; _leave := 0.06; _dur_min := 30; _dur_span := 90;
    _acts := array['coworking','lunch','networking','startups','coffee','gym','running','food'];
  elsif _mode = 'after_rain' then
    _target := 12; _cap := 20; _leave := 0.12; _dur_min := 45; _dur_span := 150;
    _acts := array['coffee','cinema','coworking','food','drinks','music','yoga'];
  else
    _target := 18; _cap := 40; _leave := 0.10; _dur_min := 45; _dur_span := 195;
    _acts := null;
  end if;

  delete from public.live_statuses
   where is_demo = true and expires_at < now() - interval '1 hour';

  -- statuses that no longer fit the scenario wind down
  if _acts is not null then
    for _r in
      select ls.id from public.live_statuses ls
       where ls.is_demo = true and ls.expires_at > now()
         and (ls.category is null or not (ls.category = any(_acts)))
    loop
      update public.live_statuses set expires_at = now() where id = _r.id;
      _expired := _expired + 1;
    end loop;
  end if;

  for _r in
    select ls.id from public.live_statuses ls
     where ls.is_demo = true and ls.expires_at > now() and random() < _leave
  loop
    update public.live_statuses set expires_at = now() where id = _r.id;
    _expired := _expired + 1;
  end loop;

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

  for _r in
    select dp.* from public.demo_personas dp
     where not exists (
       select 1 from public.live_statuses ls
        where ls.user_id = dp.id and ls.expires_at > now())
     order by random()
  loop
    exit when _active >= _cap;
    if _active >= _target and random() > 0.30 then continue; end if;

    select activity, activity_label, intention into _pool
      from public.demo_personas
     where _acts is null or activity = any(_acts)
     order by random() limit 1;
    if _pool is null then continue; end if;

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
      now() + make_interval(mins => _dur_min + floor(random() * _dur_span)::int),
      true
    );
    _appeared := _appeared + 1;
    _active := _active + 1;
  end loop;

  return jsonb_build_object('active', _active, 'appeared', _appeared, 'expired', _expired, 'moved', _moved, 'enabled', true, 'mode', _mode);
end;
$$;
