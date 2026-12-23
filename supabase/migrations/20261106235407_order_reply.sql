create table public.uzta_order_replies (
  order_id uuid primary key references public.uzta_orders(id),
  body text not null check (body = btrim(body) and char_length(body) between 1 and 1000)
);

alter table public.uzta_order_replies enable row level security;
revoke all on public.uzta_order_replies from public, anon, authenticated;
grant select, insert on public.uzta_order_replies to authenticated;

create policy uzta_order_reply_read on public.uzta_order_replies
for select to authenticated using (
  exists (select 1 from public.uzta_orders o where o.id = order_id)
);

create policy uzta_order_reply_insert on public.uzta_order_replies
for insert to authenticated with check (
  exists (
    select 1
    from public.uzta_orders o
    join public.uzta_producers p on p.id = o.producer_id
    where o.id = order_id and p.owner_id = (select auth.uid())
      and btrim(o.message) <> ''
  )
);
