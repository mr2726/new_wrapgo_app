create table if not exists public.driver_location_points (
  user_id uuid not null references auth.users on delete cascade,
  recorded_at timestamptz not null,
  lat float8 not null,
  lng float8 not null,
  speed float8,
  accuracy float8,
  seg_km float8 not null default 0,
  seg_hours float8 not null default 0,
  primary key (user_id, recorded_at)
);

alter table public.driver_location_points enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'driver_location_points'
      and policyname = 'points_own_read'
  ) then
    create policy points_own_read on public.driver_location_points for select to authenticated
      using (user_id = (select auth.uid()));
  end if;
end;
$$;

create or replace function public.ingest_location_batch(points jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  first_new timestamptz;
  last_new timestamptz;
  current_week date := (date_trunc('week', now() at time zone 'Asia/Yerevan'))::date;
  previous_week date;
  shift_count integer;
  driver_row public.drivers%rowtype;
  stats jsonb;
  distance_values float8[];
  hours_values float8[];
  week_index integer;
  distance_delta float8;
  hours_delta float8;
  segment record;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if points is null or jsonb_typeof(points) <> 'array' then
    raise exception 'points must be an array';
  end if;

  select d.* into driver_row from public.drivers d where d.userid = uid for update;
  if not found then raise exception 'Driver profile is not available for location tracking'; end if;

  with valid as (
    select distinct on (recorded_at)
      to_timestamp((p->>'timestamp')::float8 / 1000) as recorded_at,
      (p->>'latitude')::float8 as lat, (p->>'longitude')::float8 as lng,
      (p->>'speed')::float8 as speed, (p->>'accuracy')::float8 as accuracy,
      ordinal
    from jsonb_array_elements(points) with ordinality as input(p, ordinal)
    where jsonb_typeof(p->'timestamp') = 'number'
      and jsonb_typeof(p->'latitude') = 'number'
      and jsonb_typeof(p->'longitude') = 'number'
      and (p->>'latitude')::float8 between -90 and 90
      and (p->>'longitude')::float8 between -180 and 180
      and coalesce((p->>'mocked')::boolean, false) = false
      and coalesce((p->>'accuracy')::float8, 0) <= 50
    order by recorded_at, accuracy nulls last, ordinal
  ), inserted as (
    insert into public.driver_location_points (user_id, recorded_at, lat, lng, speed, accuracy)
    select uid, recorded_at, lat, lng, speed, accuracy from valid
    where recorded_at between now() - interval '7 days' and now() + interval '5 minutes'
    on conflict (user_id, recorded_at) do nothing
    returning recorded_at
  )
  select min(recorded_at), max(recorded_at) into first_new, last_new from inserted;

  if first_new is null then return; end if;

  stats := coalesce(driver_row."weeklyStat"::jsonb, '{}'::jsonb);
  if jsonb_typeof(stats) <> 'object' then stats := '{}'::jsonb; end if;
  if coalesce(stats#>>'{_meta,weekKey}', '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    previous_week := (stats#>>'{_meta,weekKey}')::date;
  end if;
  shift_count := case when previous_week is null then 0
    else greatest(0, (current_week - previous_week) / 7) end;

  distance_values := array_fill(0::float8, array[4]);
  hours_values := array_fill(0::float8, array[4]);
  for week_index in 0..3 loop
    if shift_count = 0 or week_index >= shift_count then
      if jsonb_typeof(stats->'distance') = 'array' then
        distance_values[week_index + 1] := coalesce(
          (stats#>>array['distance', (week_index - shift_count)::text, 'value'])::float8, 0);
      end if;
      if jsonb_typeof(stats->'hours') = 'array' then
        hours_values[week_index + 1] := coalesce(
          (stats#>>array['hours', (week_index - shift_count)::text, 'value'])::float8, 0);
      end if;
    end if;
  end loop;
  if shift_count = 0 then
    distance_values[1] := greatest(distance_values[1], coalesce(driver_row.current_week_distance, 0));
    hours_values[1] := greatest(hours_values[1], coalesce(driver_row.current_week_hourse, 0));
  end if;

  for segment in
    with measured as (
      select p.*, lag(recorded_at) over w as prev_at, lag(lat) over w as prev_lat,
             lag(lng) over w as prev_lng, lag(speed) over w as prev_speed
      from public.driver_location_points p
      where p.user_id = uid
        and p.recorded_at between first_new - interval '30 minutes' and last_new + interval '30 minutes'
      window w as (order by recorded_at)
    ), segments as (
      select recorded_at, seg_km, seg_hours,
        extract(epoch from recorded_at - prev_at) / 3600 as h,
        6371 * 2 * asin(least(1, sqrt(greatest(0,
          power(sin(radians(lat - prev_lat) / 2), 2)
          + cos(radians(lat)) * cos(radians(prev_lat))
          * power(sin(radians(lng - prev_lng) / 2), 2))))) as d,
        speed, prev_speed
      from measured where recorded_at >= first_new
    ), calculated as (
      select recorded_at, seg_km, seg_hours,
        case when h > 0 and h <= 0.5 and d >= 0.02 and d / h between 10 and 160
          and not (speed = 0 and prev_speed = 0)
          and coalesce(speed, 0) between 0 and 160 / 3.6
          and coalesce(prev_speed, 0) between 0 and 160 / 3.6
          then d else 0 end as new_km,
        case when h > 0 and h <= 0.5 and d >= 0.02 and d / h between 10 and 160
          and not (speed = 0 and prev_speed = 0)
          and coalesce(speed, 0) between 0 and 160 / 3.6
          and coalesce(prev_speed, 0) between 0 and 160 / 3.6
          then h else 0 end as new_hours
      from segments
    ), changed as (
      update public.driver_location_points p
      set seg_km = c.new_km, seg_hours = c.new_hours
      from calculated c
      where p.user_id = uid and p.recorded_at = c.recorded_at
        and (p.seg_km is distinct from c.new_km or p.seg_hours is distinct from c.new_hours)
      returning p.recorded_at, p.seg_km - c.seg_km as km_change, p.seg_hours - c.seg_hours as hours_change
    )
    select recorded_at, km_change, hours_change from changed
  loop
    distance_delta := coalesce(segment.km_change, 0);
    hours_delta := coalesce(segment.hours_change, 0);
    if distance_delta = 0 and hours_delta = 0 then continue; end if;

    week_index := (current_week - (date_trunc('week', segment.recorded_at at time zone 'Asia/Yerevan'))::date) / 7;
    if week_index between 0 and 3 then
      distance_values[week_index + 1] := greatest(0, distance_values[week_index + 1] + distance_delta);
      hours_values[week_index + 1] := greatest(0, hours_values[week_index + 1] + hours_delta);
    end if;
    driver_row.totaldistance := greatest(0, coalesce(driver_row.totaldistance, 0) + distance_delta);
    driver_row.zonehourse := greatest(0, coalesce(driver_row.zonehourse, 0) + hours_delta);
  end loop;

  update public.drivers d set
    totaldistance = driver_row.totaldistance,
    zonehourse = driver_row.zonehourse,
    current_week_distance = distance_values[1],
    current_week_hourse = hours_values[1],
    "weeklyStat" = jsonb_build_object(
      'distance', (select jsonb_agg(jsonb_build_object(
        'label', 'Week ' || (i + 1), 'value', round(distance_values[i + 1]::numeric, 2),
        'data', case when distance_values[i + 1] = 0 then '0km'
          else round(distance_values[i + 1]::numeric, 1)::text || 'km' end) order by i)
        from generate_series(0, 3) as i),
      'hours', (select jsonb_agg(jsonb_build_object(
        'label', 'Week ' || (i + 1), 'value', round(hours_values[i + 1]::numeric, 2),
        'data', case when hours_values[i + 1] = 0 then '0 h'
          else round(hours_values[i + 1]::numeric, 1)::text || ' h' end) order by i)
        from generate_series(0, 3) as i),
      '_meta', jsonb_build_object('weekKey', current_week::text)),
    lat = l.lat, lan = l.lng
  from (select lat, lng from public.driver_location_points
    where user_id = uid order by recorded_at desc limit 1) l
  where d.userid = uid;
end;
$$;

revoke execute on function public.ingest_location_batch(jsonb) from anon, public;
grant execute on function public.ingest_location_batch(jsonb) to authenticated;

create or replace function public.my_weekly_stats()
returns table (week_start date, km float8, hours float8)
language sql stable set search_path = public as $$
  select date_trunc('week', recorded_at at time zone 'Asia/Yerevan')::date,
         round(sum(seg_km)::numeric, 2)::float8,
         round(sum(seg_hours)::numeric, 2)::float8
  from public.driver_location_points
  where user_id = auth.uid() and recorded_at >= now() - interval '28 days'
  group by 1 order by 1 desc
$$;

revoke execute on function public.my_weekly_stats() from anon, public;
grant execute on function public.my_weekly_stats() to authenticated;
