-- Run the existing reservation checks in one database transaction.
create function public.uzta_reserve_orders(p_orders jsonb, p_message text default '')
returns uuid[] language plpgsql security invoker set search_path='' as $$
declare
  entry record;
  result uuid[] := '{}';
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;
  if jsonb_typeof(p_orders) is distinct from 'array' then
    raise exception 'Invalid orders';
  end if;
  if jsonb_array_length(p_orders) not between 2 and 20 then
    raise exception 'Invalid number of orders';
  end if;
  if (select count(distinct s.producer_id)
      from jsonb_to_recordset(p_orders) as x(id uuid, slot uuid)
      join public.uzta_pickup_slots s on s.id=x.slot) <> jsonb_array_length(p_orders)
    or (select count(distinct x.id) from jsonb_to_recordset(p_orders) as x(id uuid)) <> jsonb_array_length(p_orders) then
    raise exception 'Select one pickup per producer';
  end if;
  for entry in
    select x.*, s.market_participation_id
    from jsonb_to_recordset(p_orders) as x(id uuid, slot uuid, items jsonb, preference text)
    join public.uzta_pickup_slots s on s.id=x.slot
    order by s.producer_id
  loop
    if entry.market_participation_id is null then
      result := array_append(result, public.uzta_reserve_order_payment(entry.id, entry.slot, entry.items, p_message, entry.preference));
    else
      result := array_append(result, public.uzta_reserve_market_order(entry.id, entry.slot, entry.items, p_message, entry.preference));
    end if;
  end loop;
  if cardinality(result) <> jsonb_array_length(p_orders) then
    raise exception 'Pickup slot unavailable';
  end if;
  return result;
end;
$$;
revoke all on function public.uzta_reserve_orders(jsonb,text) from public,anon;
grant execute on function public.uzta_reserve_orders(jsonb,text) to authenticated;
