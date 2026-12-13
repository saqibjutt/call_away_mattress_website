-- Call Away Mattress: Phase 3 update (order tracking, reviews, delivery scheduling, reports).
-- Run this once in the Supabase SQL editor if you already ran setup.sql before. Safe to run again.

-- =====================================================================
--  PHASE 3: order tracking, product reviews, delivery scheduling, reports
--  (included in setup.sql; also shipped alone as update_phase3.sql)
-- =====================================================================

-- ---------- Delivery scheduling ----------
alter table public.orders add column if not exists delivery_date date;
alter table public.orders add column if not exists delivery_slot text;
alter table public.orders add column if not exists driver text;
alter table public.orders add column if not exists delivery_notes text;
create index if not exists orders_delivery_date_idx on public.orders (delivery_date);

insert into public.site_settings (key, value, is_public, description) values
  ('delivery', '{"slots": ["8 am to 12 pm", "12 pm to 4 pm", "4 pm to 8 pm"], "maxPerSlot": 4, "drivers": []}'::jsonb, true,
   'Delivery time slots and how many deliveries fit in each')
on conflict (key) do nothing;

create or replace function public.schedule_delivery(p_order uuid, p_date date, p_slot text, p_driver text default null, p_note text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare o public.orders;
begin
  perform public._require_staff();
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found.' using errcode = 'P0001'; end if;
  if o.status in ('cancelled', 'refunded', 'completed') then raise exception 'This order is already closed.' using errcode = 'P0001'; end if;
  update public.orders set
    delivery_date = p_date, delivery_slot = nullif(p_slot, ''), driver = nullif(p_driver, ''), delivery_notes = nullif(p_note, ''),
    status = case when status in ('pending', 'confirmed') and p_date is not null then 'processing' else status end,
    history = history || jsonb_build_array(jsonb_build_object('at', now(), 'by', auth.uid(),
      'status', case when status in ('pending', 'confirmed') and p_date is not null then 'processing' end,
      'note', case when p_date is null then 'Delivery unscheduled'
                   else 'Delivery booked for ' || to_char(p_date, 'Dy Mon DD') || coalesce(', ' || nullif(p_slot, ''), '') || coalesce(' · ' || nullif(p_driver, ''), '') end))
  where id = p_order;
  return public._order_json(p_order);
end $$;

create or replace view public.deliveries_view with (security_invoker = true) as
select o.id, o.number, o.channel, o.status, o.payment_status, o.total, o.amount_paid, (o.total - o.amount_paid) as balance,
       o.customer, o.shipping, o.delivery_method, o.delivery_window, o.removal, o.delivery_date, o.delivery_slot, o.driver,
       o.delivery_notes, o.notes, o.created_at,
       coalesce((select jsonb_agg(jsonb_build_object('name', i.product_name, 'size', i.size_label, 'qty', i.qty, 'options', to_jsonb(i.options_text)))
                 from public.order_items i where i.order_id = o.id), '[]'::jsonb) as items
from public.orders o
where o.delivery_method in ('standard', 'white-glove', 'delivery')
  and o.status not in ('cancelled', 'refunded');

-- ---------- Order tracking (shopper: order number + email) ----------
create or replace function public.track_order(p_number text, p_email text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'number', o.number, 'createdAt', o.created_at, 'status', o.status, 'paymentStatus', o.payment_status,
    'delivery', jsonb_build_object('method', o.delivery_method, 'removal', o.removal, 'window', o.delivery_window,
                                   'date', o.delivery_date, 'slot', o.delivery_slot),
    'shipping', jsonb_build_object('city', o.shipping ->> 'city', 'province', o.shipping ->> 'province'),
    'firstName', o.customer ->> 'firstName',
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', i.product_name, 'sizeLabel', i.size_label, 'qty', i.qty,
                         'optionsText', to_jsonb(i.options_text), 'total', i.line_total)) from public.order_items i where i.order_id = o.id), '[]'::jsonb),
    'totals', jsonb_build_object('total', o.total, 'paid', o.amount_paid, 'balance', o.total - o.amount_paid),
    'history', coalesce((select jsonb_agg(jsonb_build_object('at', h ->> 'at', 'status', h ->> 'status'))
                         from jsonb_array_elements(o.history) h where h ->> 'status' is not null), '[]'::jsonb))
  from public.orders o
  where upper(trim(o.number)) = upper(trim(p_number))
    and lower(o.customer ->> 'email') = lower(trim(p_email))
    and coalesce(trim(p_email), '') <> '';
$$;

-- ---------- Product reviews ----------
create table if not exists public.product_reviews (
  id            uuid primary key default gen_random_uuid(),
  product_id    text not null references public.products (id) on update cascade on delete cascade,
  name          text not null check (length(name) between 1 and 60),
  location      text check (location is null or length(location) <= 60),
  rating        smallint not null check (rating between 1 and 5),
  title         text check (title is null or length(title) <= 120),
  body          text not null check (length(body) between 10 and 2000),
  email         text,
  order_number  text,
  verified      boolean not null default false,
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reply         text,
  created_at    timestamptz not null default now()
);
create index if not exists product_reviews_product_idx on public.product_reviews (product_id, status);

-- Approved reviews keep the product's star rating and review count up to date.
create or replace function public._refresh_rating() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_pid text := coalesce(new.product_id, old.product_id); v_n int; v_avg numeric;
begin
  select count(*), round(avg(rating)::numeric, 1) into v_n, v_avg from public.product_reviews where product_id = v_pid and status = 'approved';
  if v_n > 0 then update public.products set rating = v_avg, review_count = v_n where id = v_pid; end if;
  return null;
end $$;
drop trigger if exists refresh_rating on public.product_reviews;
create trigger refresh_rating after insert or update or delete on public.product_reviews
  for each row execute function public._refresh_rating();

create or replace function public.get_reviews(p_product text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'count', count(*), 'average', coalesce(round(avg(rating)::numeric, 1), 0),
    'breakdown', jsonb_build_object('5', count(*) filter (where rating = 5), '4', count(*) filter (where rating = 4),
                                    '3', count(*) filter (where rating = 3), '2', count(*) filter (where rating = 2), '1', count(*) filter (where rating = 1)),
    'reviews', coalesce(jsonb_agg(jsonb_build_object('name', name, 'location', location, 'rating', rating, 'title', title, 'body', body,
                       'verified', verified, 'reply', reply, 'createdAt', created_at) order by created_at desc), '[]'::jsonb))
  from public.product_reviews where product_id = p_product and status = 'approved';
$$;

create or replace function public.submit_review(p_product text, p_name text, p_rating int, p_body text,
  p_title text default null, p_location text default null, p_email text default null, p_order_number text default null) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare v_verified boolean := false;
begin
  if not exists (select 1 from public.products where id = p_product and active) then raise exception 'Product not found.' using errcode = 'P0001'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Please add your name.' using errcode = 'P0001'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'Choose 1 to 5 stars.' using errcode = 'P0001'; end if;
  if length(coalesce(trim(p_body), '')) < 10 then raise exception 'Please write at least a sentence.' using errcode = 'P0001'; end if;
  if (select count(*) from public.product_reviews where status = 'pending' and created_at > now() - interval '1 hour') > 50 then
    raise exception 'Too many reviews right now. Please try again later.' using errcode = 'P0001';
  end if;
  if nullif(trim(p_order_number), '') is not null and nullif(trim(p_email), '') is not null then
    select exists (select 1 from public.orders o join public.order_items i on i.order_id = o.id
                   where upper(o.number) = upper(trim(p_order_number)) and lower(o.customer ->> 'email') = lower(trim(p_email))
                     and i.product_id = p_product and o.status not in ('cancelled', 'refunded')) into v_verified;
  end if;
  insert into public.product_reviews (product_id, name, location, rating, title, body, email, order_number, verified)
  values (p_product, left(trim(p_name), 60), left(nullif(trim(p_location), ''), 60), p_rating, left(nullif(trim(p_title), ''), 120),
          left(trim(p_body), 2000), lower(nullif(trim(p_email), '')), upper(nullif(trim(p_order_number), '')), v_verified);
  return true;
end $$;

-- ---------- Reports ----------
create or replace function public.sales_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  tz text := coalesce((select value ->> 'timezone' from public.site_settings where key = 'store'), 'America/Toronto');
begin
  perform public._require_staff();
  return (
    with o as (
      select * from public.orders
      where status not in ('cancelled', 'refunded') and (created_at at time zone tz)::date between p_from and p_to
    ), i as (
      select i.*, p.category_id, p.type from public.order_items i join o on o.id = i.order_id left join public.products p on p.id = i.product_id
    )
    select jsonb_build_object(
      'from', p_from, 'to', p_to,
      'summary', (select jsonb_build_object('orders', count(*), 'subtotal', coalesce(sum(subtotal), 0), 'discounts', coalesce(sum(discount), 0),
          'delivery', coalesce(sum(delivery_fee), 0), 'tax', coalesce(sum(tax), 0), 'total', coalesce(sum(total), 0),
          'paid', coalesce(sum(amount_paid), 0), 'owing', coalesce(sum(greatest(total - amount_paid, 0)), 0),
          'average', coalesce(round(avg(total), 2), 0)) from o),
      'byDay', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'sales', coalesce(x.sales, 0), 'orders', coalesce(x.n, 0)) order by d), '[]'::jsonb)
                from generate_series(p_from, p_to, interval '1 day') d
                left join (select (created_at at time zone tz)::date as day, sum(total) sales, count(*) n from o group by 1) x on x.day = d::date),
      'byChannel', (select coalesce(jsonb_agg(jsonb_build_object('channel', channel, 'orders', n, 'total', t) order by t desc), '[]'::jsonb)
                    from (select channel, count(*) n, sum(total) t from o group by channel) c),
      'byProduct', (select coalesce(jsonb_agg(jsonb_build_object('name', product_name, 'units', u, 'revenue', r) order by r desc), '[]'::jsonb)
                    from (select product_name, sum(qty) u, sum(line_total) r from i group by product_name) p),
      'bySize', (select coalesce(jsonb_agg(jsonb_build_object('size', size_label, 'units', u, 'revenue', r) order by r desc), '[]'::jsonb)
                 from (select coalesce(size_label, '—') size_label, sum(qty) u, sum(line_total) r from i group by 1) s),
      'byCategory', (select coalesce(jsonb_agg(jsonb_build_object('category', name, 'units', u, 'revenue', r) order by r desc), '[]'::jsonb)
                     from (select coalesce(c.name, 'Uncategorised') as name, sum(i.qty) u, sum(i.line_total) r
                           from i left join public.categories c on c.id = i.category_id group by 1) cc),
      'byPayment', (select coalesce(jsonb_agg(jsonb_build_object('method', method, 'count', n, 'amount', a) order by a desc), '[]'::jsonb)
                    from (select method, count(*) n, sum(amount) a from public.payments
                          where (created_at at time zone tz)::date between p_from and p_to group by method) pm),
      'byStaff', (select coalesce(jsonb_agg(jsonb_build_object('staff', who, 'orders', n, 'total', t) order by t desc), '[]'::jsonb)
                  from (select coalesce(pr.full_name, pr.email, 'Website') who, count(*) n, sum(o.total) t
                        from o left join public.profiles pr on pr.id = o.created_by group by 1) st),
      'taxByProvince', (select coalesce(jsonb_agg(jsonb_build_object('province', prov, 'tax', label, 'amount', a, 'orders', n) order by prov, label), '[]'::jsonb)
                        from (select coalesce(o.tax_province, '—') prov, t ->> 'label' label, sum((t ->> 'amount')::numeric) a, count(distinct o.id) n
                              from o cross join lateral jsonb_array_elements(o.taxes) t group by 1, 2) tx)
    ));
end $$;

-- ---------- Security for the new pieces ----------
alter table public.product_reviews enable row level security;
drop policy if exists reviews_staff_read on public.product_reviews;
drop policy if exists reviews_admin on public.product_reviews;
create policy reviews_staff_read on public.product_reviews for select to authenticated using (public.is_staff());
create policy reviews_admin on public.product_reviews for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.product_reviews from anon;
grant select, insert, update, delete on public.product_reviews to authenticated;
grant select on public.deliveries_view to authenticated;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('schedule_delivery', 'track_order', '_refresh_rating', 'get_reviews', 'submit_review', 'sales_report') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
grant execute on function public.track_order(text, text), public.get_reviews(text),
  public.submit_review(text, text, int, text, text, text, text, text) to anon, authenticated;
grant execute on function public.schedule_delivery(uuid, date, text, text, text), public.sales_report(date, date) to authenticated;

notify pgrst, 'reload schema';

-- Order JSON now includes the booked delivery date and slot.
create or replace function public._order_json(p_order uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', o.id, 'number', o.number, 'createdAt', o.created_at, 'status', o.status, 'channel', o.channel,
    'paymentStatus', o.payment_status, 'amountPaid', o.amount_paid,
    'customer', o.customer, 'shipping', o.shipping,
    'delivery', jsonb_build_object('method', o.delivery_method, 'removal', o.removal, 'window', o.delivery_window,
                                   'date', o.delivery_date, 'slot', o.delivery_slot, 'driver', o.driver),
    'payment', jsonb_build_object('method', o.payment_method, 'last4', o.payment_ref),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'productId', i.product_id, 'variantId', i.variant_id, 'name', i.product_name, 'sizeId', i.size_id,
        'sizeLabel', i.size_label, 'sku', i.sku, 'options', i.options, 'optionsText', to_jsonb(i.options_text),
        'qty', i.qty, 'unit', i.unit_price, 'discount', i.discount, 'total', i.line_total) order by i.product_name)
      from public.order_items i where i.order_id = o.id), '[]'::jsonb),
    'totals', jsonb_build_object('subtotal', o.subtotal, 'discount', o.discount, 'delivery', o.delivery_fee,
      'taxes', o.taxes, 'tax', o.tax, 'total', o.total, 'paid', o.amount_paid, 'balance', o.total - o.amount_paid),
    'promoCode', o.promo_code, 'notes', o.notes)
  from public.orders o where o.id = p_order;
$$;
revoke execute on function public._order_json(uuid) from public, anon, authenticated;
