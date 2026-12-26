-- Store public document links in the same format as the initial registration.
create or replace function public.resubmit_driver_documents(p_front text, p_back text)
returns setof public.drivers
language plpgsql
security definer
set search_path = ''
as $$
declare
  driver_record public.drivers%rowtype;
  vehicle_record public.vehicles%rowtype;
  owner_id uuid := auth.uid();
  owner_prefix text := 'vehicle-documents/' || auth.uid()::text || '/';
  front_path text;
  back_path text;
begin
  if owner_id is null then
    raise exception 'Please sign in again to submit your documents.';
  end if;

  front_path := case when p_front like owner_prefix || '%' then p_front
    when p_front ~ '^https?://[^/?#]+/storage/v1/object/public/documents/'
      then substring(p_front from '/storage/v1/object/public/documents/([^?#]+)') end;
  back_path := case when p_back like owner_prefix || '%' then p_back
    when p_back ~ '^https?://[^/?#]+/storage/v1/object/public/documents/'
      then substring(p_back from '/storage/v1/object/public/documents/([^?#]+)') end;
  if front_path is null or back_path is null or front_path = back_path
     or front_path not like owner_prefix || '%' or back_path not like owner_prefix || '%'
     or substring(front_path from length(owner_prefix) + 1) !~ '^[A-Za-z0-9_.-]+$'
     or substring(back_path from length(owner_prefix) + 1) !~ '^[A-Za-z0-9_.-]+$'
     or front_path like '%/../%' or back_path like '%/../%' then
    raise exception 'Take new photos of the front and back of your vehicle registration.';
  end if;

  select * into driver_record from public.drivers where userid::text = owner_id::text for update;
  if not found then
    raise exception 'Your driver profile was not found.';
  end if;

  select * into vehicle_record from public.vehicles
    where invite_code::text = driver_record.carid::text
      and lower(btrim(signeddriveremail)) = lower(btrim(driver_record.email))
    for update;
  if not found then
    raise exception 'No vehicle assigned to your account was found.';
  end if;

  if lower(btrim(driver_record.status)) = 'in progress'
     and vehicle_record.registration_front in (p_front, front_path)
     and vehicle_record.registration_back in (p_back, back_path) then
    return next driver_record;
    return;
  end if;

  if coalesce(lower(btrim(driver_record.status)), '') not in ('rejected', 'reject') then
    raise exception 'Verification is not awaiting new documents.';
  end if;

  update public.vehicles
    set registration_front = p_front, registration_back = p_back
    where invite_code::text = driver_record.carid::text
      and lower(btrim(signeddriveremail)) = lower(btrim(driver_record.email));

  update public.drivers
    set status = 'In Progress'
    where userid::text = owner_id::text
    returning * into driver_record;

  return next driver_record;
end;
$$;

revoke all on function public.resubmit_driver_documents(text, text) from public;
grant execute on function public.resubmit_driver_documents(text, text) to authenticated;
