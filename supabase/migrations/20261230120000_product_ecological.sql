-- Optional per-product organic/bio flag.
-- Nullable so existing products continue inheriting uzta_producers.ecological
-- until a producer explicitly sets Sí or No for each product.
begin;

alter table public.uzta_products
  add column if not exists ecological boolean;

create or replace function public.uzta_save_product_with_hours(p_product jsonb, p_opening_hours jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  item public.uzta_products%rowtype;
  producer uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if jsonb_typeof(p_product) is distinct from 'object'
     or (p_product - array['id','producer_id','name','description','price_cents','unit','category','stock_units','availability','expected_available_on','active','featured','photo_path','ecological']) <> '{}'::jsonb
     or p_product ->> 'id' is null or p_product ->> 'producer_id' is null
  then raise exception 'Invalid product'; end if;
  if not uzta_private.valid_opening_hours(p_opening_hours)
  then raise exception 'Invalid opening hours'; end if;
  producer := (p_product ->> 'producer_id')::uuid;
  perform id from public.uzta_producers
    where id = producer and owner_id = auth.uid() for update;
  if not found then raise exception 'Producer unavailable'; end if;
  select * into item from public.uzta_products
    where id = (p_product ->> 'id')::uuid for update;
  if found then
    if item.producer_id <> producer then raise exception 'Product unavailable'; end if;
  else
    item := jsonb_populate_record(null::public.uzta_products,
      '{"stock_units":0,"active":true,"featured":true,"description":"","availability":"available"}'::jsonb);
  end if;
  item := jsonb_populate_record(item, p_product);
  update public.uzta_producers set opening_hours = p_opening_hours
    where id = producer and owner_id = auth.uid();
  if not found then raise exception 'Producer unavailable'; end if;
  insert into public.uzta_products as target (
    id,producer_id,name,description,price_cents,unit,category,stock_units,
    availability,expected_available_on,active,featured,photo_path,ecological
  ) values (
    item.id,item.producer_id,item.name,item.description,item.price_cents,item.unit,
    item.category,item.stock_units,item.availability,item.expected_available_on,
    item.active,item.featured,item.photo_path,item.ecological
  ) on conflict(id) do update set
    name=excluded.name,description=excluded.description,price_cents=excluded.price_cents,
    unit=excluded.unit,category=excluded.category,stock_units=excluded.stock_units,
    availability=excluded.availability,expected_available_on=excluded.expected_available_on,
    active=excluded.active,featured=excluded.featured,photo_path=excluded.photo_path,
    ecological=case when p_product ? 'ecological' then excluded.ecological else target.ecological end;
  return item.id;
end;
$$;

revoke all on function public.uzta_save_product_with_hours(jsonb,jsonb) from public,anon;
grant execute on function public.uzta_save_product_with_hours(jsonb,jsonb) to authenticated;

notify pgrst, 'reload schema';

commit;
