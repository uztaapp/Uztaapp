-- Materialize weekly direct pickup hours into the existing booking contract.
alter table public.uzta_pickup_slots
  add column opening_hours_generated boolean not null default false;
create unique index uzta_opening_pickup_unique
  on public.uzta_pickup_slots(producer_id, starts_at, ends_at)
  where opening_hours_generated;

create function uzta_private.sync_opening_pickups(producer uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  farm public.uzta_producers;
  hours jsonb;
  day date;
  opens timestamptz;
  closes timestamptz;
  cursor_time timestamp;
  closing_time timestamp;
  today date := (now() at time zone 'Europe/Madrid')::date;
begin
  select * into farm from public.uzta_producers where id = producer for update;
  if not found then return; end if;
  update public.uzta_pickup_slots
    set active = false
    where producer_id = producer and opening_hours_generated and active;
  if not farm.active then return; end if;
  for day in select today + offset_day from generate_series(0, 27) as offset_day loop
    for hours in select value from jsonb_array_elements(farm.opening_hours)
      where (value ->> 'day')::integer = extract(isodow from day)::integer loop
      cursor_time := day + (hours ->> 'start')::time;
      closing_time := day + (hours ->> 'end')::time;
      while cursor_time < closing_time loop
        opens := cursor_time at time zone 'Europe/Madrid';
        closes := least(cursor_time + interval '1 hour', closing_time) at time zone 'Europe/Madrid';
        if opens > now() and closes > opens and not exists(
          select 1 from public.uzta_pickup_slots s
          where s.producer_id = producer and s.active
            and not s.opening_hours_generated
            and s.market_participation_id is null and s.market_label is null
            and s.starts_at < closes and s.ends_at > opens
        ) then
          insert into public.uzta_pickup_slots(
            producer_id, starts_at, ends_at, active, opening_hours_generated
          ) values(producer, opens, closes, true, true)
          on conflict(producer_id, starts_at, ends_at) where opening_hours_generated
          do update set active = true;
        end if;
        cursor_time := cursor_time + interval '1 hour';
      end loop;
    end loop;
  end loop;
end;
$$;
revoke all on function uzta_private.sync_opening_pickups(uuid) from public, anon, authenticated;

create function uzta_private.opening_pickups_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform uzta_private.sync_opening_pickups(new.id);
  return new;
end;
$$;
revoke all on function uzta_private.opening_pickups_changed() from public, anon, authenticated;
create trigger uzta_opening_pickups_insert
  after insert on public.uzta_producers for each row
  execute function uzta_private.opening_pickups_changed();
create trigger uzta_opening_pickups_update
  after update of opening_hours, active on public.uzta_producers for each row
  when (old.opening_hours is distinct from new.opening_hours or old.active is distinct from new.active)
  execute function uzta_private.opening_pickups_changed();

create function uzta_private.refresh_opening_pickups()
returns void language plpgsql security definer set search_path = '' as $$
declare producer uuid;
begin
  for producer in
    select id from public.uzta_producers
    where opening_hours <> '[]'::jsonb
      or exists(select 1 from public.uzta_pickup_slots s
                where s.producer_id = uzta_producers.id and s.opening_hours_generated and s.active)
    order by id
  loop
    perform uzta_private.sync_opening_pickups(producer);
  end loop;
end;
$$;
revoke all on function uzta_private.refresh_opening_pickups() from public, anon, authenticated;
select uzta_private.refresh_opening_pickups();

-- The disposable PostgreSQL test engine has no pg_cron extension.
do $cron$
begin
  if exists(select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule(
      'uzta-refresh-opening-pickups', '5 0 * * *',
      'select uzta_private.refresh_opening_pickups();'
    );
  end if;
end;
$cron$;
notify pgrst, 'reload schema';
