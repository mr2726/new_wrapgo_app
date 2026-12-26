alter table public.vehicles add column if not exists wraped_at timestamptz;
alter table public.fleet_signed_contracts add column if not exists wraped_at timestamptz;

create or replace function public.record_driver_contract_wrap_start()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  matching_contracts integer;
  driver_contract_id text;
  changed_to_wrapped boolean := false;
  assignment_changed boolean := false;
begin
  if tg_op = 'INSERT' then
    changed_to_wrapped := new.wraped is true;
  else
    changed_to_wrapped := new.wraped is true and old.wraped is distinct from new.wraped;
    assignment_changed := lower(btrim(old.signeddriveremail)) is distinct from lower(btrim(new.signeddriveremail))
      or old.invite_code::text is distinct from new.invite_code::text;
  end if;

  if new.wraped is not true then
    new.wraped_at := null;
    return new;
  end if;

  if assignment_changed and not changed_to_wrapped then
    new.wraped_at := null;
  elsif new.wraped_at is null and changed_to_wrapped then
    new.wraped_at := now();
  end if;

  if new.wraped_at is null and assignment_changed and new.signeddriveremail is not null then
    new.wraped_at := now();
  end if;

  if new.wraped_at is null or new.signeddriveremail is null then
    return new;
  end if;

  select d.active_contract_id::text into driver_contract_id
    from public.drivers d
    where lower(btrim(d.email)) = lower(btrim(new.signeddriveremail))
      and (d.carid is null or d.carid::text = new.invite_code::text)
    limit 1;

  if driver_contract_id is not null then
    update public.fleet_signed_contracts
      set wraped_at = coalesce(wraped_at, new.wraped_at)
      where contract_id::text = driver_contract_id
        and lower(btrim(driver_email)) = lower(btrim(new.signeddriveremail));
  else
    select count(*) into matching_contracts
      from public.fleet_signed_contracts
      where lower(btrim(driver_email)) = lower(btrim(new.signeddriveremail))
        and lower(btrim(status)) in ('active', 'in progress', 'under review');

    if matching_contracts = 1 then
      update public.fleet_signed_contracts
        set wraped_at = coalesce(wraped_at, new.wraped_at)
        where lower(btrim(driver_email)) = lower(btrim(new.signeddriveremail))
          and lower(btrim(status)) in ('active', 'in progress', 'under review');
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists drivers_record_contract_wrap_start on public.drivers;
drop trigger if exists drivers_record_contract_wrap_start on public.vehicles;
drop trigger if exists vehicles_record_contract_wrap_start on public.vehicles;
create trigger vehicles_record_contract_wrap_start
before insert or update of wraped, signeddriveremail, invite_code
on public.vehicles
for each row execute function public.record_driver_contract_wrap_start();

revoke all on function public.record_driver_contract_wrap_start() from public;
