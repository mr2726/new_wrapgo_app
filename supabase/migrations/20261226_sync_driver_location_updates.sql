create table if not exists public.driver_location_updates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  driver_email text,
  latitude double precision not null,
  longitude double precision not null,
  altitude double precision,
  accuracy double precision,
  heading double precision,
  speed double precision,
  recorded_at timestamptz not null,
  payload jsonb not null,
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.driver_location_updates alter column driver_email drop not null;
alter table public.driver_location_updates enable row level security;

create index if not exists driver_location_updates_user_id_recorded_at_idx
  on public.driver_location_updates (user_id, recorded_at desc);

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'driver_location_updates'
      and policyname = 'location_own'
  ) then
    create policy location_own on public.driver_location_updates for all to authenticated
      using (user_id = (select auth.uid()) or driver_email = (select auth.jwt()->>'email'))
      with check (user_id = (select auth.uid()));
  end if;
end;
$$;

create or replace function public.sync_driver_location_update(point public.driver_location_points)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  owner_email text;
  latest_id uuid;
begin
  select d.email into owner_email from public.drivers d where d.userid = point.user_id;
  if owner_email is null then
    select u.email into owner_email from auth.users u where u.id = point.user_id;
  end if;

  select l.id into latest_id from public.driver_location_updates l
    where l.user_id = point.user_id
    order by l.recorded_at desc limit 1 for update;

  if latest_id is null and owner_email is not null then
    select l.id into latest_id from public.driver_location_updates l
      where l.driver_email = owner_email and l.user_id is null
      order by l.recorded_at desc limit 1 for update;
  end if;

  if latest_id is not null then
    update public.driver_location_updates set
      user_id = point.user_id, driver_email = owner_email,
      latitude = point.lat, longitude = point.lng, speed = point.speed, accuracy = point.accuracy,
      recorded_at = point.recorded_at,
      payload = jsonb_build_object('user_id', point.user_id, 'latitude', point.lat,
        'longitude', point.lng, 'speed', point.speed, 'accuracy', point.accuracy,
        'timestamp', floor(extract(epoch from point.recorded_at) * 1000)::bigint)
    where id = latest_id and recorded_at < point.recorded_at;
  else
    insert into public.driver_location_updates
      (user_id, driver_email, latitude, longitude, speed, accuracy, recorded_at, payload)
    values (point.user_id, owner_email, point.lat, point.lng, point.speed, point.accuracy,
      point.recorded_at, jsonb_build_object('user_id', point.user_id, 'latitude', point.lat,
        'longitude', point.lng, 'speed', point.speed, 'accuracy', point.accuracy,
        'timestamp', floor(extract(epoch from point.recorded_at) * 1000)::bigint));
  end if;
end;
$$;

revoke execute on function public.sync_driver_location_update(public.driver_location_points) from public, anon, authenticated;

create or replace function public.sync_driver_location_update_from_point()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.sync_driver_location_update(new);
  return new;
end;
$$;

revoke execute on function public.sync_driver_location_update_from_point() from public, anon, authenticated;

drop trigger if exists sync_driver_location_updates on public.driver_location_points;
create trigger sync_driver_location_updates
  after insert on public.driver_location_points
  for each row execute function public.sync_driver_location_update_from_point();

do $$
declare
  point public.driver_location_points%rowtype;
begin
  for point in
    select distinct on (user_id) p.* from public.driver_location_points p
    order by user_id, recorded_at desc
  loop
    perform public.sync_driver_location_update(point);
  end loop;
end;
$$;
