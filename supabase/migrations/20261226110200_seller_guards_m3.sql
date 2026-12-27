-- PREPARED ONLY. Do NOT apply remotely without explicit authorization.
-- M3: Server-side enforcement of seller modality, private product categories,
-- and safe read/cancel handling for pending orders while a seller is suspended.

-- 1. Lock uzta_producers.seller_type to the approved non-legacy application modality.
-- Named with uzta_00_ prefix so PostgreSQL executes it BEFORE uzta_private_location,
-- ensuring private coordinates are rounded immediately on insert/update.
create or replace function uzta_private.guard_producer_seller_mode()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_approved_mode text;
begin
  v_approved_mode := uzta_private.approved_seller_mode(new.owner_id);
  if v_approved_mode is not null then
    if tg_op = 'UPDATE' and old.seller_type is not null and new.seller_type is null then
      raise exception 'Seller mode does not match approved application' using errcode = '42501';
    end if;
    if new.seller_type is null then
      -- Ensures inserts and pre-existing rows without seller_type are locked and rounded before uzta_private_location.
      new.seller_type := v_approved_mode;
    elsif new.seller_type is distinct from v_approved_mode then
      raise exception 'Seller mode does not match approved application' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function uzta_private.guard_producer_seller_mode() from public, anon, authenticated;

drop trigger if exists uzta_00_producer_seller_mode_guard on public.uzta_producers;
create trigger uzta_00_producer_seller_mode_guard
  before insert or update of seller_type, owner_id, public_latitude, public_longitude on public.uzta_producers
  for each row execute function uzta_private.guard_producer_seller_mode();

-- 2. Restrict allowed product categories for approved private sellers.
-- Fresh fruits, vegetables, and greens map to ('Frutas', 'Verduras') in uzta_products.
-- Professional and legacy sellers without an approved seller_mode are unaffected.
create or replace function uzta_private.private_category_allowed(p_category text)
returns boolean language sql immutable set search_path = '' as $$
  select p_category in ('Frutas', 'Verduras');
$$;
revoke all on function uzta_private.private_category_allowed(text) from public, anon, authenticated;

create or replace function uzta_private.guard_private_product_category()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
begin
  select owner_id into v_owner from public.uzta_producers where id = new.producer_id;
  if uzta_private.approved_seller_mode(v_owner) = 'private'
     and not uzta_private.private_category_allowed(new.category) then
    raise exception 'Category not allowed for private sellers' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function uzta_private.guard_private_product_category() from public, anon, authenticated;

drop trigger if exists uzta_product_private_category_guard on public.uzta_products;
create trigger uzta_product_private_category_guard
  before insert or update of category, producer_id on public.uzta_products
  for each row execute function uzta_private.guard_private_product_category();

-- Read-only diagnostic helper: lists existing products outside ('Frutas', 'Verduras')
-- belonging to any farm classified as 'private' or owned by a non-legacy private seller.
-- Never deletes or reclassifies products automatically.
create or replace function uzta_private.check_private_seller_incompatible_products()
returns table (
  producer_id uuid,
  owner_id uuid,
  product_id uuid,
  product_name text,
  category text,
  seller_type text,
  seller_mode text,
  legacy boolean
) language sql stable security definer set search_path = '' as $$
  select
    p.id as producer_id,
    p.owner_id,
    pr.id as product_id,
    pr.name as product_name,
    pr.category,
    p.seller_type,
    a.seller_mode,
    coalesce(a.legacy, false) as legacy
  from public.uzta_products pr
  join public.uzta_producers p on p.id = pr.producer_id
  left join lateral (
    select app.seller_mode, app.legacy
    from public.uzta_producer_applications app
    where app.user_id = p.owner_id
      and app.status in ('approved', 'suspended', 'revoked')
    order by app.decided_at desc nulls last, app.created_at desc, app.id desc
    limit 1
  ) a on true
  where not uzta_private.private_category_allowed(pr.category)
    and (p.seller_type = 'private' or (coalesce(a.legacy, false) = false and a.seller_mode = 'private'));
$$;
revoke all on function uzta_private.check_private_seller_incompatible_products() from public, anon, authenticated;

-- 3. Order visibility during suspension:
--    - Buyers ALWAYS keep read access to all their orders.
--    - Approved sellers keep read access to all their farm's orders.
--    - Suspended sellers keep read-only access ONLY to their 'Pendiente' orders so they
--      can handle pickup incidents (items and replies inherit this policy automatically).
--    - Revoked sellers cannot read orders.
drop policy if exists uzta_order_producer_approval on public.uzta_orders;
create policy uzta_order_producer_approval on public.uzta_orders
  as restrictive for select to authenticated using (
    customer_id = (select auth.uid())
    or (
      exists (
        select 1 from public.uzta_producers p
        where p.id = producer_id and p.owner_id = (select auth.uid())
      )
      and (
        (select uzta_private.producer_approved(auth.uid()))
        or (
          status = 'Pendiente'
          and (select uzta_private.my_producer_status()) = 'suspended'
        )
      )
    )
  );

-- 4. Order write guard during suspension/revocation:
--    - New orders (INSERT) and completions ('Completado') remain strictly blocked.
--    - Buyers can always cancel their own pending orders (uzta_cancel_order restores stock).
--    - Suspended sellers may cancel their own pending orders to resolve incidents,
--      while revoked sellers cannot alter order status.
create or replace function uzta_private.guard_order_producer()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
begin
  select owner_id into v_owner from public.uzta_producers where id = new.producer_id;
  if not uzta_private.producer_approved(v_owner) then
    if tg_op = 'INSERT' then
      raise exception 'Producer access unavailable' using errcode = '42501';
    elsif new.status is distinct from old.status then
      if new.status = 'Completado' then
        raise exception 'Producer access unavailable' using errcode = '42501';
      elsif new.status = 'Cancelado'
        and old.status = 'Pendiente'
        and (
          new.customer_id = auth.uid()
          or (auth.uid() = v_owner and uzta_private.producer_status(v_owner) = 'suspended')
        ) then
        null;
      elsif new.customer_id is distinct from auth.uid() then
        raise exception 'Producer access unavailable' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function uzta_private.guard_order_producer() from public, anon, authenticated;

-- 5. Block new order replies from suspended (or revoked) sellers directly in RLS.
--    Reading existing replies remains unchanged via uzta_order_reply_read.
drop policy if exists uzta_order_reply_insert on public.uzta_order_replies;
create policy uzta_order_reply_insert on public.uzta_order_replies
  for insert to authenticated with check (
    (select uzta_private.producer_approved(auth.uid()))
    and exists (
      select 1
      from public.uzta_orders o
      join public.uzta_producers p on p.id = o.producer_id
      where o.id = order_id
        and p.owner_id = (select auth.uid())
        and btrim(o.message) <> ''
    )
  );

-- 6. Safe cancellation when restoring stock would exceed the 100000 product cap.
--    Preserves atomic locking, idempotency, buyer deadlines, and never silently drops units:
--    caps stock_units at 100000 and records the exact overflow in uzta_private.stock_restoration_overflow.
create or replace function uzta_private.cancel_order(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  o public.uzta_orders;
  v_owner uuid;
  item record;
  v_current_stock integer;
  v_target bigint;
  v_overflow integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  select * into o from public.uzta_orders where id = p_id for update;
  if not found then
    raise exception 'Reservation unavailable' using errcode = '42501';
  end if;
  select owner_id into v_owner from public.uzta_producers where id = o.producer_id for share;
  if auth.uid() is distinct from o.customer_id and auth.uid() is distinct from v_owner then
    raise exception 'Reservation unavailable' using errcode = '42501';
  end if;
  if o.status = 'Cancelado' then
    return;
  end if;
  if o.status <> 'Pendiente' then
    raise exception 'Completed reservation cannot be cancelled';
  end if;
  if auth.uid() is distinct from v_owner and o.pickup_starts_at <= now() then
    raise exception 'Buyer cancellation deadline passed';
  end if;
  -- Same deterministic product lock order as reserve_order.
  for item in
    select product_id, quantity
    from public.uzta_order_items
    where order_id = o.id
    order by product_id
  loop
    select stock_units into v_current_stock
    from public.uzta_products
    where id = item.product_id
    for update;
    if not found then
      raise exception 'Inventory item unavailable';
    end if;
    v_target := v_current_stock::bigint + item.quantity;
    if v_target > 100000 then
      v_overflow := (v_target - 100000)::integer;
      update public.uzta_products set stock_units = 100000 where id = item.product_id;
      insert into uzta_private.stock_restoration_overflow (
        order_id, product_id, overflow_units
      ) values (
        o.id, item.product_id, v_overflow
      ) on conflict (order_id, product_id) do nothing;
    else
      update public.uzta_products set stock_units = v_target::integer where id = item.product_id;
    end if;
  end loop;
  update public.uzta_orders
  set status = 'Cancelado',
      cancelled_at = now(),
      cancelled_by = auth.uid()
  where id = o.id;
end;
$$;
revoke all on function uzta_private.cancel_order(uuid) from public, anon;
grant execute on function uzta_private.cancel_order(uuid) to authenticated;

notify pgrst, 'reload schema';
