-- Weekly public opening hours. Existing owner/public producer RLS also
-- governs this column, independently of dated reservation slots.
create function uzta_private.valid_opening_hours(hours jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  entry jsonb;
  days integer[] := '{}';
  weekday integer;
begin
  if jsonb_typeof(hours) is distinct from 'array' then return false; end if;
  if jsonb_array_length(hours) > 7 then return false; end if;
  for entry in select value from jsonb_array_elements(hours) loop
    if jsonb_typeof(entry) is distinct from 'object'
       or jsonb_typeof(entry -> 'day') is distinct from 'number'
       or (entry ->> 'day') !~ '^[1-7]$'
       or jsonb_typeof(entry -> 'start') is distinct from 'string'
       or jsonb_typeof(entry -> 'end') is distinct from 'string'
       or (entry ->> 'start') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or (entry ->> 'end') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or (entry ->> 'start') >= (entry ->> 'end')
    then return false; end if;
    weekday := (entry ->> 'day')::integer;
    if weekday = any(days) then return false; end if;
    days := array_append(days, weekday);
  end loop;
  return true;
end;
$$;

revoke all on function uzta_private.valid_opening_hours(jsonb) from public;
grant execute on function uzta_private.valid_opening_hours(jsonb) to authenticated;

alter table public.uzta_producers
  add column opening_hours jsonb not null default '[]'::jsonb
  constraint uzta_producers_opening_hours_valid
  check (uzta_private.valid_opening_hours(opening_hours));
