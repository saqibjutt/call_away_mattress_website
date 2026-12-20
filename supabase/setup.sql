-- =====================================================================
--  Call Away Mattress & Furniture Inc.: Supabase backend (schema, security, functions)
--
--  HOW TO RUN
--    Supabase dashboard > SQL Editor > New query > paste this whole file > Run.
--    It is safe to run again: tables are only created if missing, functions
--    and policies are replaced, and seed rows are only added if missing
--    (your edits made in the admin panel are never overwritten).
--
--  AFTER RUNNING
--    1. Authentication > Users > Add user > Create new user (email + password,
--       tick "Auto Confirm User").
--    2. Run, with your email:
--         update public.profiles set role = 'admin' where email = 'you@example.com';
--    3. Sign in at  <your site>/admin/
--
--  ROLES
--    customer : default for any signed-up user. No access to admin data.
--    staff    : POS, orders, customers, stock counts. Read-only catalog.
--    admin    : everything, including products, prices, content, settings, staff.
--
--  The publishable (anon) key is used in the browser, so every table has
--  Row Level Security. Shoppers can only read the active catalog and call
--  place_order / get_order / validate_promo / subscribe_newsletter.
--  Prices, discounts, delivery and tax are re-calculated on the server.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. TABLES
-- ---------------------------------------------------------------------

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text,
  full_name   text,
  role        text not null default 'customer' check (role in ('customer', 'staff', 'admin')),
  created_at  timestamptz not null default now()
);

create table if not exists public.site_settings (
  key          text primary key,
  value        jsonb not null default '{}'::jsonb,
  is_public    boolean not null default true,
  description  text,
  updated_at   timestamptz not null default now()
);

create table if not exists public.sizes (
  id          text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  label       text not null,
  code        text not null,
  width_in    numeric(6,2) not null,
  length_in   numeric(6,2) not null,
  width_cm    numeric(6,1) not null,
  length_cm   numeric(6,1) not null,
  note        text,
  sort_order  int not null default 0,
  active      boolean not null default true
);

create table if not exists public.provinces (
  code              text primary key check (code ~ '^[A-Z]{2}$'),
  name              text not null,
  taxes             jsonb not null default '[]'::jsonb,   -- [{ "label": "HST 13%", "rate": 0.13 }]
  remote_surcharge  numeric(10,2) not null default 0,
  sort_order        int not null default 0
);

create table if not exists public.categories (
  id            text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name          text not null unique,
  product_type  text not null check (product_type in ('mattress', 'bed', 'bedding')),
  description   text,
  sort_order    int not null default 0,
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);

create table if not exists public.products (
  id               text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  type             text not null check (type in ('mattress', 'bed', 'bedding')),
  name             text not null,
  tagline          text,
  description      text,
  category_id      text references public.categories (id) on update cascade on delete set null,
  firmness         smallint check (firmness between 1 and 10),
  firmness_label   text,
  firmness_group   text check (firmness_group in ('soft', 'medium', 'medium-firm', 'firm')),
  materials        text[] not null default '{}',
  style            text,
  height           numeric(5,1),
  features         text[] not null default '{}',
  specs            jsonb not null default '{}'::jsonb,
  rating           numeric(2,1) not null default 0 check (rating between 0 and 5),
  review_count     int not null default 0,
  badge            text,
  colors           jsonb not null default '{"base":"#f4efe6","accent":"#3b5b8c","trim":"#c8d3e6"}'::jsonb,
  options          jsonb not null default '[]'::jsonb,  -- [{id,label,type,choices:[{id,label,price,swatch?}]}]
  warranty_years   int,
  images           text[] not null default '{}',
  ar_model         jsonb,                               -- View in your room (3D/AR) settings, see assets/js/ar.js; null = automatic
  allow_backorder  boolean not null default false,
  featured         boolean not null default false,
  active           boolean not null default true,
  sort_order       int not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table if not exists public.product_variants (
  id                   uuid primary key default gen_random_uuid(),
  product_id           text not null references public.products (id) on update cascade on delete cascade,
  size_id              text not null references public.sizes (id) on update cascade,
  sku                  text not null unique,
  barcode              text unique,
  price                numeric(10,2) not null check (price >= 0),
  compare_at           numeric(10,2) check (compare_at is null or compare_at >= 0),
  cost                 numeric(10,2) check (cost is null or cost >= 0),
  stock_qty            int not null default 0,
  low_stock_threshold  int not null default 2,
  active               boolean not null default true,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (product_id, size_id)
);

create table if not exists public.promo_codes (
  code          text primary key check (code = upper(code) and code ~ '^[A-Z0-9_-]{3,30}$'),
  type          text not null check (type in ('percent', 'amount')),
  value         numeric(10,2) not null check (value > 0),
  label         text not null,
  min_subtotal  numeric(10,2),
  active        boolean not null default true,
  starts_at     timestamptz,
  ends_at       timestamptz,
  max_uses      int,
  used_count    int not null default 0,
  created_at    timestamptz not null default now()
);

create table if not exists public.customers (
  id                uuid primary key default gen_random_uuid(),
  first_name        text,
  last_name         text,
  email             text unique check (email is null or email = lower(email)),
  phone             text,
  address           text,
  apt               text,
  city              text,
  province          text,
  postal            text,
  notes             text,
  tags              text[] not null default '{}',
  source            text not null default 'web' check (source in ('web', 'pos', 'phone', 'import')),
  marketing_opt_in  boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create sequence if not exists public.order_number_seq start 100101;

create table if not exists public.orders (
  id               uuid primary key default gen_random_uuid(),
  number           text not null unique,
  channel          text not null default 'web' check (channel in ('web', 'pos', 'phone')),
  status           text not null default 'pending'
                   check (status in ('pending', 'confirmed', 'processing', 'ready', 'out_for_delivery', 'completed', 'cancelled', 'refunded')),
  payment_status   text not null default 'unpaid' check (payment_status in ('unpaid', 'partially_paid', 'paid', 'refunded')),
  payment_method   text,
  payment_ref      text,
  customer_id      uuid references public.customers (id) on delete set null,
  customer         jsonb not null default '{}'::jsonb,   -- snapshot {email, phone, firstName, lastName}
  shipping         jsonb not null default '{}'::jsonb,   -- snapshot {address, apt, city, province, postal, notes, country}
  delivery_method  text not null default 'standard',     -- standard | white-glove | pickup | carry-out | delivery
  delivery_window  text,
  removal          boolean not null default false,
  tax_province     text references public.provinces (code),
  subtotal         numeric(10,2) not null default 0,
  discount         numeric(10,2) not null default 0,
  discount_reason  text,
  delivery_fee     numeric(10,2) not null default 0,
  taxes            jsonb not null default '[]'::jsonb,   -- [{label, amount}]
  tax              numeric(10,2) not null default 0,
  total            numeric(10,2) not null default 0,
  amount_paid      numeric(10,2) not null default 0,
  promo_code       text,
  notes            text,
  staff_notes      text,
  history          jsonb not null default '[]'::jsonb,   -- [{at, status, by, note}]
  lookup_token     uuid not null default gen_random_uuid(),
  stock_restored   boolean not null default false,
  is_test          boolean not null default false,
  created_by       uuid references auth.users (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table if not exists public.order_items (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.orders (id) on delete cascade,
  product_id    text references public.products (id) on update cascade on delete set null,
  variant_id    uuid references public.product_variants (id) on delete set null,
  size_id       text,
  product_name  text not null,
  size_label    text,
  sku           text,
  options       jsonb not null default '{}'::jsonb,
  options_text  text[] not null default '{}',
  unit_price    numeric(10,2) not null,
  qty           int not null check (qty > 0),
  discount      numeric(10,2) not null default 0,
  line_total    numeric(10,2) not null
);

create table if not exists public.payments (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders (id) on delete cascade,
  method      text not null check (method in ('cash', 'debit', 'credit', 'card', 'e-transfer', 'interac', 'paypal', 'financing', 'cheque', 'gift-card', 'other')),
  amount      numeric(10,2) not null,     -- negative = refund
  reference   text,
  created_by  uuid references auth.users (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);

create table if not exists public.stock_movements (
  id          bigserial primary key,
  variant_id  uuid not null references public.product_variants (id) on delete cascade,
  change      int not null,
  qty_after   int not null,
  reason      text not null check (reason in ('initial', 'restock', 'sale', 'pos_sale', 'adjustment', 'damage', 'return', 'cancel', 'count', 'transfer')),
  order_id    uuid references public.orders (id) on delete set null,
  note        text,
  created_by  uuid references auth.users (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);

create table if not exists public.newsletter_subscribers (
  id          bigserial primary key,
  email       text not null unique check (email = lower(email)),
  source      text not null default 'website',
  created_at  timestamptz not null default now()
);

create index if not exists products_category_idx      on public.products (category_id);
create index if not exists variants_product_idx       on public.product_variants (product_id);
create index if not exists orders_created_idx         on public.orders (created_at desc);
create index if not exists orders_customer_idx        on public.orders (customer_id);
create index if not exists orders_status_idx          on public.orders (status);
create index if not exists order_items_order_idx      on public.order_items (order_id);
create index if not exists order_items_variant_idx    on public.order_items (variant_id);
create index if not exists payments_order_idx         on public.payments (order_id);
create index if not exists stock_movements_variant_idx on public.stock_movements (variant_id, created_at desc);

-- ---------------------------------------------------------------------
-- 2. HELPERS AND TRIGGERS
-- ---------------------------------------------------------------------

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('staff', 'admin'));
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'anon');
$$;

-- New auth user -> profile row (role customer).
create or replace function public._handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, lower(new.email), coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public._handle_new_user();

-- Profiles for users that existed before this script ran.
insert into public.profiles (id, email)
select id, lower(email) from auth.users
on conflict (id) do nothing;

create or replace function public._touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['products', 'product_variants', 'customers', 'orders', 'site_settings'] loop
    execute format('drop trigger if exists touch_updated_at on public.%I', t);
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function public._touch_updated_at()', t);
  end loop;
end $$;

-- Every stock change is written to stock_movements. Functions set
-- cam.stock_reason / cam.stock_order / cam.stock_note for the transaction;
-- a direct edit from the admin panel is logged as an "adjustment".
create or replace function public._log_stock() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.stock_qty <> 0 then
      insert into public.stock_movements (variant_id, change, qty_after, reason)
      values (new.id, new.stock_qty, new.stock_qty, 'initial');
    end if;
  elsif new.stock_qty is distinct from old.stock_qty then
    insert into public.stock_movements (variant_id, change, qty_after, reason, order_id, note)
    values (
      new.id, new.stock_qty - old.stock_qty, new.stock_qty,
      coalesce(nullif(current_setting('cam.stock_reason', true), ''), 'adjustment'),
      nullif(current_setting('cam.stock_order', true), '')::uuid,
      nullif(current_setting('cam.stock_note', true), '')
    );
  end if;
  return new;
end $$;

drop trigger if exists log_stock on public.product_variants;
create trigger log_stock after insert or update of stock_qty on public.product_variants
  for each row execute function public._log_stock();

create or replace function public._set_stock_context(p_reason text, p_order uuid default null, p_note text default null) returns void
language sql as $$
  select set_config('cam.stock_reason', coalesce(p_reason, ''), true),
         set_config('cam.stock_order', coalesce(p_order::text, ''), true),
         set_config('cam.stock_note', coalesce(p_note, ''), true);
$$;

-- Keep orders.amount_paid and payment_status in step with payments.
create or replace function public._refresh_payment(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_paid numeric; v_total numeric; v_status text;
begin
  select coalesce(sum(amount), 0) into v_paid from public.payments where order_id = p_order;
  select total, status into v_total, v_status from public.orders where id = p_order;
  update public.orders set
    amount_paid = v_paid,
    payment_status = case
      when v_status = 'refunded' or (v_paid <= 0 and exists (select 1 from public.payments where order_id = p_order and amount < 0)) then 'refunded'
      when v_paid >= v_total - 0.005 and v_total > 0 then 'paid'
      when v_paid > 0 then 'partially_paid'
      else 'unpaid' end
  where id = p_order;
end $$;

create or replace function public._payments_changed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public._refresh_payment(coalesce(new.order_id, old.order_id));
  return null;
end $$;

drop trigger if exists payments_changed on public.payments;
create trigger payments_changed after insert or update or delete on public.payments
  for each row execute function public._payments_changed();

-- ---------------------------------------------------------------------
-- 3. VIEWS (run with the caller's permissions, so RLS still applies)
-- ---------------------------------------------------------------------

-- Rebuilt here so re-running this file works after the sales update added columns.
drop view if exists public.inventory_view;
create or replace view public.inventory_view with (security_invoker = true) as
select v.id as variant_id, v.sku, v.barcode, v.product_id, p.name as product_name, p.type as product_type,
       p.category_id, c.name as category_name, v.size_id, s.label as size_label, s.sort_order as size_sort,
       v.price, v.compare_at, v.cost, v.stock_qty, v.low_stock_threshold, v.active as variant_active,
       p.active as product_active, p.allow_backorder, p.options, p.colors, p.materials, p.images,
       (v.stock_qty <= v.low_stock_threshold) as is_low
from public.product_variants v
join public.products p on p.id = v.product_id
join public.sizes s on s.id = v.size_id
left join public.categories c on c.id = p.category_id;

create or replace view public.customers_with_stats with (security_invoker = true) as
select c.*,
       coalesce(o.order_count, 0) as order_count,
       coalesce(o.total_spent, 0) as total_spent,
       o.last_order_at
from public.customers c
left join (
  select customer_id, count(*) as order_count, sum(total) as total_spent, max(created_at) as last_order_at
  from public.orders where status not in ('cancelled', 'refunded')
  group by customer_id
) o on o.customer_id = c.id;

-- ---------------------------------------------------------------------
-- 4. STOREFRONT FUNCTIONS (callable with the publishable key)
-- ---------------------------------------------------------------------

-- The whole catalog in the shape the website already uses (catalog.js).
create or replace function public.get_storefront() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'currency', 'CAD',
    'sizes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'label', s.label, 'code', s.code,
        'inches', jsonb_build_array(s.width_in, s.length_in),
        'cm', jsonb_build_array(s.width_cm, s.length_cm),
        'note', s.note) order by s.sort_order)
      from sizes s where s.active), '[]'::jsonb),
    'provinces', coalesce((
      select jsonb_agg(jsonb_build_object('code', pr.code, 'name', pr.name, 'taxes', pr.taxes) order by pr.sort_order, pr.name)
      from provinces pr), '[]'::jsonb),
    'shipping', coalesce((select value from site_settings where key = 'shipping'), '{}'::jsonb)
      || jsonb_build_object('remoteSurcharge', coalesce((
           select jsonb_object_agg(code, remote_surcharge) from provinces where remote_surcharge > 0), '{}'::jsonb)),
    'promoCodes', '{}'::jsonb,
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'type', c.product_type, 'description', c.description) order by c.sort_order)
      from categories c where c.active), '[]'::jsonb),
    'settings', coalesce((select jsonb_object_agg(key, value) from site_settings where is_public), '{}'::jsonb),
    'products', coalesce((
      select jsonb_agg(x.j order by x.sort_order, x.name)
      from (
        select p.sort_order, p.name, jsonb_build_object(
          'id', p.id, 'type', p.type, 'name', p.name, 'tagline', p.tagline, 'description', p.description,
          'category', c.name, 'categoryId', p.category_id,
          'firmness', p.firmness, 'firmnessLabel', p.firmness_label, 'firmnessGroup', p.firmness_group,
          'materials', to_jsonb(p.materials), 'style', p.style, 'height', p.height,
          'features', to_jsonb(p.features), 'specs', p.specs,
          'rating', p.rating, 'reviewCount', p.review_count, 'badge', p.badge, 'colors', p.colors,
          'sizes', coalesce(v.sizes, '[]'::jsonb), 'prices', coalesce(v.prices, '{}'::jsonb),
          'compareAt', coalesce(v.compare_at, '{}'::jsonb), 'soldOut', coalesce(v.sold_out, '[]'::jsonb),
          'options', p.options,
          'inStock', p.allow_backorder or coalesce(v.in_stock, false),
          'warrantyYears', p.warranty_years, 'images', to_jsonb(p.images), 'featured', p.featured
        ) as j
        from products p
        left join categories c on c.id = p.category_id
        left join lateral (
          select jsonb_agg(pv.size_id order by s.sort_order) as sizes,
                 jsonb_object_agg(pv.size_id, pv.price) as prices,
                 jsonb_object_agg(pv.size_id, pv.compare_at) filter (where pv.compare_at is not null) as compare_at,
                 jsonb_agg(pv.size_id) filter (where pv.stock_qty <= 0 and not p.allow_backorder) as sold_out,
                 bool_or(pv.stock_qty > 0) as in_stock
          from product_variants pv join sizes s on s.id = pv.size_id
          where pv.product_id = p.id and pv.active and s.active
        ) v on true
        where p.active and v.sizes is not null
      ) x), '[]'::jsonb)
  );
$$;

create or replace function public.validate_promo(p_code text, p_subtotal numeric default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare pc public.promo_codes;
begin
  select * into pc from public.promo_codes
  where code = upper(trim(p_code)) and active
    and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())
    and (max_uses is null or used_count < max_uses);
  if not found then raise exception 'That code is not valid.' using errcode = 'P0001'; end if;
  if p_subtotal is not null and pc.min_subtotal is not null and p_subtotal < pc.min_subtotal then
    raise exception 'This code needs a subtotal of at least $%.', pc.min_subtotal using errcode = 'P0001';
  end if;
  return jsonb_build_object('code', pc.code, 'type', pc.type, 'value', pc.value, 'label', pc.label, 'min', pc.min_subtotal);
end $$;

-- Price of one product + size + chosen options, from the database only.
create or replace function public._price_line(p_product_id text, p_size_id text, p_options jsonb)
returns table (variant_id uuid, unit_price numeric, product_name text, size_label text, sku text,
               options_text text[], stock_qty int, allow_backorder boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  prod public.products; v record; opt jsonb; choice jsonb; v_add numeric := 0; v_txt text[] := '{}'; v_price numeric;
begin
  select * into prod from public.products where id = p_product_id and active;
  if not found then raise exception 'A product in your cart is no longer available.' using errcode = 'P0001'; end if;
  select pv.id, pv.price, pv.sku, pv.stock_qty, s.label as slabel into v
  from public.product_variants pv join public.sizes s on s.id = pv.size_id
  where pv.product_id = p_product_id and pv.size_id = p_size_id and pv.active;
  if not found then raise exception '% is not available in that size.', prod.name using errcode = 'P0001'; end if;

  for opt in select value from jsonb_array_elements(prod.options) loop
    if coalesce(p_options, '{}'::jsonb) ? (opt ->> 'id') then
      choice := null;
      select e.value into choice from jsonb_array_elements(opt -> 'choices') e
      where e.value ->> 'id' = p_options ->> (opt ->> 'id');
      if choice is null then raise exception 'An option for % is no longer available.', prod.name using errcode = 'P0001'; end if;
      v_price := coalesce((choice ->> 'price')::numeric, 0);
      v_add := v_add + v_price;
      if not (v_price = 0 and choice ->> 'id' in ('no', 'none')) then
        v_txt := v_txt || ((opt ->> 'label') || ': ' || (choice ->> 'label'));
      end if;
    end if;
  end loop;

  return query select v.id, greatest(0, v.price + v_add)::numeric, prod.name, v.slabel::text, v.sku::text, v_txt, v.stock_qty, prod.allow_backorder;
end $$;

-- Order in the shape the website's confirmation page expects.
create or replace function public._order_json(p_order uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', o.id, 'number', o.number, 'createdAt', o.created_at, 'status', o.status, 'channel', o.channel,
    'paymentStatus', o.payment_status, 'amountPaid', o.amount_paid,
    'customer', o.customer, 'shipping', o.shipping,
    'delivery', jsonb_build_object('method', o.delivery_method, 'removal', o.removal, 'window', o.delivery_window),
    'payment', jsonb_build_object('method', o.payment_method, 'last4', o.payment_ref),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'productId', i.product_id, 'variantId', i.variant_id, 'name', i.product_name, 'sizeId', i.size_id,
        'sizeLabel', i.size_label, 'sku', i.sku, 'options', i.options, 'optionsText', to_jsonb(i.options_text),
        'qty', i.qty, 'unit', i.unit_price, 'discount', i.discount, 'total', i.line_total) order by i.product_name)
      from order_items i where i.order_id = o.id), '[]'::jsonb),
    'totals', jsonb_build_object('subtotal', o.subtotal, 'discount', o.discount, 'delivery', o.delivery_fee,
      'taxes', o.taxes, 'tax', o.tax, 'total', o.total, 'paid', o.amount_paid, 'balance', o.total - o.amount_paid),
    'promoCode', o.promo_code, 'notes', o.notes)
  from orders o where o.id = p_order;
$$;

create or replace function public._upsert_customer(c jsonb, sh jsonb, p_source text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_email text := nullif(lower(trim(c ->> 'email')), '');
begin
  if v_email is not null then
    insert into public.customers (email, first_name, last_name, phone, address, apt, city, province, postal, source)
    values (v_email, c ->> 'firstName', c ->> 'lastName', c ->> 'phone', sh ->> 'address', sh ->> 'apt', sh ->> 'city',
            sh ->> 'province', upper(sh ->> 'postal'), p_source)
    on conflict (email) do update set
      first_name = coalesce(customers.first_name, excluded.first_name),
      last_name  = coalesce(customers.last_name, excluded.last_name),
      phone      = coalesce(customers.phone, excluded.phone),
      address    = coalesce(customers.address, excluded.address),
      apt        = coalesce(customers.apt, excluded.apt),
      city       = coalesce(customers.city, excluded.city),
      province   = coalesce(customers.province, excluded.province),
      postal     = coalesce(customers.postal, excluded.postal)
    returning id into v_id;
  elsif coalesce(trim(c ->> 'firstName'), '') <> '' or coalesce(trim(c ->> 'phone'), '') <> '' then
    insert into public.customers (first_name, last_name, phone, address, apt, city, province, postal, source)
    values (c ->> 'firstName', c ->> 'lastName', c ->> 'phone', sh ->> 'address', sh ->> 'apt', sh ->> 'city',
            sh ->> 'province', upper(sh ->> 'postal'), p_source)
    returning id into v_id;
  end if;
  return v_id;
end $$;

-- Website checkout. The browser sends what the shopper chose; every price,
-- discount, delivery fee and tax is worked out here from the database.
-- >>> place_order
create or replace function public.place_order(payload jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  c jsonb := coalesce(payload -> 'customer', '{}'::jsonb);
  sh jsonb := coalesce(payload -> 'shipping', '{}'::jsonb);
  dl jsonb := coalesce(payload -> 'delivery', '{}'::jsonb);
  pay jsonb := coalesce(payload -> 'payment', '{}'::jsonb);
  v_method text := coalesce(dl ->> 'method', 'standard');
  v_removal boolean := coalesce((dl ->> 'removal')::boolean, false) and coalesce(dl ->> 'method', 'standard') <> 'pickup';
  prov public.provinces; ship jsonb; pc public.promo_codes;
  it jsonb; ln record; t jsonb; v_qty int;
  v_lines jsonb := '[]'::jsonb;
  v_subtotal numeric := 0; v_discount numeric := 0; v_fee numeric := 0; v_taxable numeric;
  v_taxes jsonb := '[]'::jsonb; v_tax numeric := 0; v_amt numeric;
  v_customer uuid; v_order uuid; v_number text; v_token uuid; v_promo text;
begin
  if jsonb_typeof(payload -> 'items') is distinct from 'array' or jsonb_array_length(payload -> 'items') = 0 then
    raise exception 'Your cart is empty.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(payload -> 'items') > 30 then raise exception 'Too many items in one order.' using errcode = 'P0001'; end if;
  if coalesce(c ->> 'email', '') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email address.' using errcode = 'P0001'; end if;
  if coalesce(trim(c ->> 'firstName'), '') = '' or coalesce(trim(c ->> 'lastName'), '') = '' then
    raise exception 'Enter your name.' using errcode = 'P0001';
  end if;
  if v_method not in ('standard', 'white-glove', 'pickup') then raise exception 'Choose a delivery option.' using errcode = 'P0001'; end if;
  select * into prov from public.provinces where code = upper(coalesce(sh ->> 'province', ''));
  if not found then raise exception 'Choose a province.' using errcode = 'P0001'; end if;
  if v_method <> 'pickup' and (coalesce(trim(sh ->> 'address'), '') = '' or coalesce(trim(sh ->> 'city'), '') = '' or coalesce(trim(sh ->> 'postal'), '') = '') then
    raise exception 'Enter a delivery address.' using errcode = 'P0001';
  end if;
  select value into ship from public.site_settings where key = 'shipping';
  ship := coalesce(ship, '{}'::jsonb);

  for it in select value from jsonb_array_elements(payload -> 'items') loop
    v_qty := (it ->> 'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 10 then raise exception 'Quantities must be between 1 and 10.' using errcode = 'P0001'; end if;
    select * into ln from public._price_line(it ->> 'productId', it ->> 'sizeId', coalesce(it -> 'options', '{}'::jsonb));
    v_lines := v_lines || jsonb_build_object('productId', it ->> 'productId', 'sizeId', it ->> 'sizeId', 'options', coalesce(it -> 'options', '{}'::jsonb),
      'variantId', ln.variant_id, 'unit', ln.unit_price, 'qty', v_qty, 'name', ln.product_name, 'sizeLabel', ln.size_label,
      'sku', ln.sku, 'optionsText', to_jsonb(ln.options_text));
    v_subtotal := v_subtotal + ln.unit_price * v_qty;
  end loop;

  if nullif(trim(payload ->> 'promoCode'), '') is not null then
    select * into pc from public.promo_codes
    where code = upper(trim(payload ->> 'promoCode')) and active
      and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())
      and (max_uses is null or used_count < max_uses)
    for update;
    if found and (pc.min_subtotal is null or v_subtotal >= pc.min_subtotal) then
      v_discount := case when pc.type = 'percent' then round(v_subtotal * pc.value / 100, 2) else least(pc.value, v_subtotal) end;
      v_promo := pc.code;
      update public.promo_codes set used_count = used_count + 1 where code = pc.code;
    end if;
  end if;

  if v_method <> 'pickup' then
    v_fee := case when v_method = 'white-glove' then coalesce((ship ->> 'whiteGlove')::numeric, 0)
                  else coalesce((ship ->> 'standardFee')::numeric, 0) end
             + prov.remote_surcharge
             + case when v_removal then coalesce((ship ->> 'removal')::numeric, 0) else 0 end;
  end if;

  v_taxable := greatest(0, v_subtotal - v_discount + v_fee);
  for t in select value from jsonb_array_elements(prov.taxes) loop
    v_amt := round(v_taxable * (t ->> 'rate')::numeric, 2);
    v_taxes := v_taxes || jsonb_build_object('label', t ->> 'label', 'amount', v_amt);
    v_tax := v_tax + v_amt;
  end loop;

  v_customer := public._upsert_customer(c, sh, 'web');
  v_number := 'CAM-' || nextval('public.order_number_seq');

  insert into public.orders (number, channel, status, payment_status, payment_method, payment_ref, customer_id, customer, shipping,
    delivery_method, delivery_window, removal, tax_province, subtotal, discount, delivery_fee, taxes, tax, total, promo_code, notes, history)
  values (v_number, 'web', 'pending', 'unpaid',
    left(coalesce(pay ->> 'method', 'card'), 30),
    nullif(right(regexp_replace(coalesce(pay ->> 'last4', ''), '\D', '', 'g'), 4), ''),
    v_customer,
    jsonb_build_object('email', lower(trim(c ->> 'email')), 'phone', left(c ->> 'phone', 30), 'firstName', left(trim(c ->> 'firstName'), 80), 'lastName', left(trim(c ->> 'lastName'), 80)),
    jsonb_build_object('address', left(sh ->> 'address', 200), 'apt', left(sh ->> 'apt', 60), 'city', left(sh ->> 'city', 80), 'province', prov.code,
                       'postal', upper(left(sh ->> 'postal', 7)), 'notes', left(sh ->> 'notes', 500), 'country', 'CA'),
    v_method, left(dl ->> 'window', 40), v_removal, prov.code,
    v_subtotal, v_discount, v_fee, v_taxes, v_tax, round(v_taxable + v_tax, 2), v_promo, left(sh ->> 'notes', 500),
    jsonb_build_array(jsonb_build_object('at', now(), 'status', 'pending', 'note', 'Order placed on the website')))
  returning id, lookup_token into v_order, v_token;

  perform public._set_stock_context('sale', v_order, v_number);
  for it in select value from jsonb_array_elements(v_lines) loop
    insert into public.order_items (order_id, product_id, variant_id, size_id, product_name, size_label, sku, options, options_text, unit_price, qty, line_total)
    values (v_order, it ->> 'productId', (it ->> 'variantId')::uuid, it ->> 'sizeId', it ->> 'name', it ->> 'sizeLabel', it ->> 'sku', it -> 'options',
            array(select jsonb_array_elements_text(it -> 'optionsText')), (it ->> 'unit')::numeric, (it ->> 'qty')::int,
            (it ->> 'unit')::numeric * (it ->> 'qty')::int);
    update public.product_variants pv set stock_qty = pv.stock_qty - (it ->> 'qty')::int
    where pv.id = (it ->> 'variantId')::uuid
      and (pv.stock_qty >= (it ->> 'qty')::int or exists (select 1 from public.products p where p.id = pv.product_id and p.allow_backorder));
    if not found then
      raise exception 'Sorry, % (%) just sold out. Please choose another size or product.', it ->> 'name', it ->> 'sizeLabel' using errcode = 'P0001';
    end if;
  end loop;
  perform public._set_stock_context(null);

  -- Payment step (test mode simulates approvals and declines; see payments section).
  perform public._web_payment(v_order, pay);

  return jsonb_build_object('number', v_number, 'token', v_token, 'order', public._order_json(v_order));
end $$;
-- <<< place_order

create or replace function public.get_order(p_number text, p_token uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select public._order_json(id) from public.orders where number = p_number and lookup_token = p_token;
$$;

create or replace function public.subscribe_newsletter(p_email text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if coalesce(p_email, '') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(p_email) > 200 then
    raise exception 'Enter a valid email address.' using errcode = 'P0001';
  end if;
  insert into public.newsletter_subscribers (email) values (lower(trim(p_email))) on conflict (email) do nothing;
  return true;
end $$;

-- ---------------------------------------------------------------------
-- 5. STAFF FUNCTIONS (POS, stock, orders, dashboard)
-- ---------------------------------------------------------------------

create or replace function public._require_staff() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'Staff access required.' using errcode = '42501'; end if;
end $$;

-- In-store sale. payload:
-- { customerId?, customer?{firstName,lastName,email,phone}, shipping?{address,apt,city,province,postal},
--   items:[{variantId, qty, options?{}, unitPrice?, discount?}], orderDiscount?, discountReason?,
--   fulfilment: carry-out | pickup-later | delivery | white-glove, deliveryFee?, removal?,
--   taxProvince?, taxExempt?, payments:[{method, amount, reference?}], notes?, allowBackorder? }
create or replace function public.pos_checkout(payload jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  c jsonb := coalesce(payload -> 'customer', '{}'::jsonb);
  sh jsonb := coalesce(payload -> 'shipping', '{}'::jsonb);
  v_fulfil text := coalesce(payload ->> 'fulfilment', 'carry-out');
  v_removal boolean := coalesce((payload ->> 'removal')::boolean, false);
  v_backorder boolean := coalesce((payload ->> 'allowBackorder')::boolean, false);
  v_exempt boolean := coalesce((payload ->> 'taxExempt')::boolean, false);
  store jsonb; ship jsonb; prov public.provinces;
  it jsonb; ln record; t jsonb; pay jsonb; v_pv record;
  v_lines jsonb := '[]'::jsonb; v_qty int; v_unit numeric; v_ldisc numeric; v_line numeric;
  v_subtotal numeric := 0; v_discount numeric := greatest(0, coalesce((payload ->> 'orderDiscount')::numeric, 0));
  v_fee numeric := 0; v_taxable numeric; v_taxes jsonb := '[]'::jsonb; v_tax numeric := 0; v_amt numeric; v_total numeric;
  v_paid numeric := 0; v_customer uuid; v_order uuid; v_number text; v_status text;
begin
  perform public._require_staff();
  if jsonb_typeof(payload -> 'items') is distinct from 'array' or jsonb_array_length(payload -> 'items') = 0 then
    raise exception 'Add at least one item.' using errcode = 'P0001';
  end if;
  if v_fulfil not in ('carry-out', 'pickup-later', 'delivery', 'white-glove') then raise exception 'Unknown fulfilment type.' using errcode = 'P0001'; end if;
  select value into store from public.site_settings where key = 'store';
  select value into ship from public.site_settings where key = 'shipping';
  store := coalesce(store, '{}'::jsonb); ship := coalesce(ship, '{}'::jsonb);

  select * into prov from public.provinces
  where code = upper(coalesce(nullif(payload ->> 'taxProvince', ''), case when v_fulfil in ('delivery', 'white-glove') then sh ->> 'province' end, store ->> 'taxProvince', store ->> 'province', 'ON'));
  if not found then raise exception 'Unknown tax province.' using errcode = 'P0001'; end if;
  if v_fulfil in ('delivery', 'white-glove') and coalesce(trim(sh ->> 'address'), '') = '' then
    raise exception 'Enter the delivery address.' using errcode = 'P0001';
  end if;

  for it in select value from jsonb_array_elements(payload -> 'items') loop
    v_qty := (it ->> 'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 99 then raise exception 'Invalid quantity.' using errcode = 'P0001'; end if;
    select v.product_id, v.size_id into v_pv from public.product_variants v where v.id = (it ->> 'variantId')::uuid;
    if not found then raise exception 'Unknown item in the sale.' using errcode = 'P0001'; end if;
    select * into ln from public._price_line(v_pv.product_id, v_pv.size_id, coalesce(it -> 'options', '{}'::jsonb));
    v_unit := coalesce((it ->> 'unitPrice')::numeric, ln.unit_price);
    if v_unit < 0 then raise exception 'Prices cannot be negative.' using errcode = 'P0001'; end if;
    v_ldisc := least(greatest(0, coalesce((it ->> 'discount')::numeric, 0)), v_unit * v_qty);
    v_line := round(v_unit * v_qty - v_ldisc, 2);
    v_lines := v_lines || jsonb_build_object('productId', v_pv.product_id, 'sizeId', v_pv.size_id, 'variantId', ln.variant_id,
      'options', coalesce(it -> 'options', '{}'::jsonb), 'unit', v_unit, 'qty', v_qty, 'discount', v_ldisc, 'total', v_line,
      'name', ln.product_name, 'sizeLabel', ln.size_label, 'sku', ln.sku, 'optionsText', to_jsonb(ln.options_text));
    v_subtotal := v_subtotal + v_line;
  end loop;
  v_discount := least(v_discount, v_subtotal);

  if v_fulfil in ('delivery', 'white-glove') then
    v_fee := coalesce((payload ->> 'deliveryFee')::numeric,
               case when v_fulfil = 'white-glove' then coalesce((ship ->> 'whiteGlove')::numeric, 0) else coalesce((ship ->> 'standardFee')::numeric, 0) end);
  end if;
  if v_removal then v_fee := v_fee + coalesce((ship ->> 'removal')::numeric, 0); end if;
  v_fee := greatest(0, v_fee);

  v_taxable := greatest(0, v_subtotal - v_discount + v_fee);
  if not v_exempt then
    for t in select value from jsonb_array_elements(prov.taxes) loop
      v_amt := round(v_taxable * (t ->> 'rate')::numeric, 2);
      v_taxes := v_taxes || jsonb_build_object('label', t ->> 'label', 'amount', v_amt);
      v_tax := v_tax + v_amt;
    end loop;
  end if;
  v_total := round(v_taxable + v_tax, 2);

  if jsonb_typeof(payload -> 'payments') = 'array' then
    select coalesce(sum((value ->> 'amount')::numeric), 0) into v_paid from jsonb_array_elements(payload -> 'payments');
  end if;
  if v_paid > v_total + 0.005 then raise exception 'Payments (%) are more than the total (%).', v_paid, v_total using errcode = 'P0001'; end if;

  if payload ? 'customerId' and nullif(payload ->> 'customerId', '') is not null then
    v_customer := (payload ->> 'customerId')::uuid;
    if c = '{}'::jsonb then
      select jsonb_build_object('email', email, 'phone', phone, 'firstName', first_name, 'lastName', last_name) into c from public.customers where id = v_customer;
    end if;
    if sh = '{}'::jsonb then
      select jsonb_build_object('address', address, 'apt', apt, 'city', city, 'province', province, 'postal', postal) into sh from public.customers where id = v_customer;
    end if;
  else
    v_customer := public._upsert_customer(c, sh, 'pos');
  end if;

  v_status := case when v_fulfil = 'carry-out' and v_paid >= v_total - 0.005 then 'completed' else 'confirmed' end;
  v_number := 'POS-' || nextval('public.order_number_seq');

  insert into public.orders (number, channel, status, payment_method, customer_id, customer, shipping, delivery_method, removal,
    tax_province, subtotal, discount, discount_reason, delivery_fee, taxes, tax, total, notes, history, created_by)
  values (v_number, 'pos', v_status,
    (select string_agg(distinct value ->> 'method', ', ') from jsonb_array_elements(coalesce(payload -> 'payments', '[]'::jsonb))),
    v_customer, coalesce(c, '{}'::jsonb), coalesce(sh, '{}'::jsonb) || jsonb_build_object('country', 'CA'), v_fulfil, v_removal,
    prov.code, v_subtotal, v_discount, nullif(payload ->> 'discountReason', ''), v_fee, v_taxes, v_tax, v_total, nullif(payload ->> 'notes', ''),
    jsonb_build_array(jsonb_build_object('at', now(), 'status', v_status, 'by', auth.uid(), 'note', 'In-store sale')), auth.uid())
  returning id into v_order;

  perform public._set_stock_context('pos_sale', v_order, v_number);
  for it in select value from jsonb_array_elements(v_lines) loop
    insert into public.order_items (order_id, product_id, variant_id, size_id, product_name, size_label, sku, options, options_text, unit_price, qty, discount, line_total)
    values (v_order, it ->> 'productId', (it ->> 'variantId')::uuid, it ->> 'sizeId', it ->> 'name', it ->> 'sizeLabel', it ->> 'sku', it -> 'options',
            array(select jsonb_array_elements_text(it -> 'optionsText')), (it ->> 'unit')::numeric, (it ->> 'qty')::int,
            (it ->> 'discount')::numeric, (it ->> 'total')::numeric);
    update public.product_variants pv set stock_qty = pv.stock_qty - (it ->> 'qty')::int
    where pv.id = (it ->> 'variantId')::uuid
      and (v_backorder or pv.stock_qty >= (it ->> 'qty')::int or exists (select 1 from public.products p where p.id = pv.product_id and p.allow_backorder));
    if not found then
      raise exception 'Not enough stock for % (%). Tick "special order" to sell it anyway.', it ->> 'name', it ->> 'sizeLabel' using errcode = 'P0001';
    end if;
  end loop;
  perform public._set_stock_context(null);

  for pay in select value from jsonb_array_elements(coalesce(payload -> 'payments', '[]'::jsonb)) loop
    if coalesce((pay ->> 'amount')::numeric, 0) > 0 then
      insert into public.payments (order_id, method, amount, reference)
      values (v_order, pay ->> 'method', (pay ->> 'amount')::numeric, nullif(pay ->> 'reference', ''));
    end if;
  end loop;
  perform public._refresh_payment(v_order);

  return public._order_json(v_order);
end $$;

create or replace function public.record_payment(p_order uuid, p_method text, p_amount numeric, p_reference text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public._require_staff();
  if p_amount is null or p_amount = 0 then raise exception 'Enter an amount.' using errcode = 'P0001'; end if;
  insert into public.payments (order_id, method, amount, reference) values (p_order, p_method, p_amount, nullif(p_reference, ''));
  update public.orders set history = history || jsonb_build_array(jsonb_build_object('at', now(), 'by', auth.uid(),
    'note', case when p_amount > 0 then 'Payment ' else 'Refund ' end || p_method || ' ' || abs(p_amount)::text))
  where id = p_order;
  return public._order_json(p_order);
end $$;

create or replace function public.update_order_status(p_order uuid, p_status text, p_note text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare o public.orders; it public.order_items;
begin
  perform public._require_staff();
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found.' using errcode = 'P0001'; end if;
  if p_status not in ('pending', 'confirmed', 'processing', 'ready', 'out_for_delivery', 'completed', 'cancelled', 'refunded') then
    raise exception 'Unknown status.' using errcode = 'P0001';
  end if;
  if o.stock_restored and p_status not in ('cancelled', 'refunded') then
    raise exception 'This order was cancelled and its stock returned. Create a new order instead.' using errcode = 'P0001';
  end if;

  if p_status in ('cancelled', 'refunded') and not o.stock_restored then
    perform public._set_stock_context(case when p_status = 'refunded' then 'return' else 'cancel' end, o.id, o.number);
    for it in select * from public.order_items where order_id = o.id and variant_id is not null loop
      update public.product_variants set stock_qty = stock_qty + it.qty where id = it.variant_id;
    end loop;
    perform public._set_stock_context(null);
  end if;

  update public.orders set
    status = p_status,
    stock_restored = stock_restored or p_status in ('cancelled', 'refunded'),
    history = history || jsonb_build_array(jsonb_build_object('at', now(), 'status', p_status, 'by', auth.uid(), 'note', nullif(p_note, '')))
  where id = o.id;
  if p_status = 'refunded' then perform public._refresh_payment(o.id); end if;
  return public._order_json(o.id);
end $$;

create or replace function public.adjust_stock(p_variant uuid, p_change int, p_reason text default 'adjustment', p_note text default null) returns int
language plpgsql volatile security definer set search_path = public as $$
declare v_qty int;
begin
  perform public._require_staff();
  if p_reason not in ('restock', 'adjustment', 'damage', 'return', 'transfer') then raise exception 'Unknown reason.' using errcode = 'P0001'; end if;
  perform public._set_stock_context(p_reason, null, p_note);
  update public.product_variants set stock_qty = stock_qty + p_change where id = p_variant returning stock_qty into v_qty;
  perform public._set_stock_context(null);
  if not found then raise exception 'Item not found.' using errcode = 'P0001'; end if;
  return v_qty;
end $$;

create or replace function public.set_stock_count(p_variant uuid, p_qty int, p_note text default null) returns int
language plpgsql volatile security definer set search_path = public as $$
declare v_qty int;
begin
  perform public._require_staff();
  if p_qty is null or p_qty < 0 then raise exception 'Counted quantity must be 0 or more.' using errcode = 'P0001'; end if;
  perform public._set_stock_context('count', null, p_note);
  update public.product_variants set stock_qty = p_qty where id = p_variant returning stock_qty into v_qty;
  perform public._set_stock_context(null);
  if not found then raise exception 'Item not found.' using errcode = 'P0001'; end if;
  return v_qty;
end $$;

create or replace function public.admin_dashboard() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  tz text := coalesce((select value ->> 'timezone' from public.site_settings where key = 'store'), 'America/Toronto');
  today date := (now() at time zone tz)::date;
begin
  perform public._require_staff();
  return jsonb_build_object(
    'today', today,
    'kpis', (select jsonb_build_object(
        'salesToday',   coalesce(sum(total) filter (where (created_at at time zone tz)::date = today), 0),
        'ordersToday',  count(*) filter (where (created_at at time zone tz)::date = today),
        'sales7',       coalesce(sum(total) filter (where created_at >= now() - interval '7 days'), 0),
        'orders7',      count(*) filter (where created_at >= now() - interval '7 days'),
        'sales30',      coalesce(sum(total) filter (where created_at >= now() - interval '30 days'), 0),
        'orders30',     count(*) filter (where created_at >= now() - interval '30 days'),
        'webSales30',   coalesce(sum(total) filter (where channel = 'web' and created_at >= now() - interval '30 days'), 0),
        'posSales30',   coalesce(sum(total) filter (where channel = 'pos' and created_at >= now() - interval '30 days'), 0),
        'openOrders',   count(*) filter (where status in ('pending', 'confirmed', 'processing', 'ready', 'out_for_delivery')),
        'newOrders',    count(*) filter (where status = 'pending'),
        'balanceDue',   coalesce(sum(greatest(total - amount_paid, 0)) filter (where status not in ('cancelled', 'refunded')), 0))
      from public.orders where status not in ('cancelled', 'refunded')),
    'byDay', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'sales', coalesce(x.sales, 0), 'orders', coalesce(x.n, 0)) order by d), '[]'::jsonb)
      from generate_series(today - 13, today, interval '1 day') d
      left join (select (created_at at time zone tz)::date as day, sum(total) as sales, count(*) as n
                 from public.orders where status not in ('cancelled', 'refunded') and created_at >= now() - interval '15 days'
                 group by 1) x on x.day = d::date),
    'lowStock', (select coalesce(jsonb_agg(jsonb_build_object('variantId', variant_id, 'sku', sku, 'product', product_name, 'size', size_label,
        'stock', stock_qty, 'threshold', low_stock_threshold) order by stock_qty, product_name), '[]'::jsonb)
      from (select * from public.inventory_view where is_low and variant_active and product_active order by stock_qty limit 12) l),
    'recentOrders', (select coalesce(jsonb_agg(r order by r.created_at desc), '[]'::jsonb) from (
        select id, number, channel, status, payment_status, total, created_at,
               trim(coalesce(customer ->> 'firstName', '') || ' ' || coalesce(customer ->> 'lastName', '')) as customer_name
        from public.orders order by created_at desc limit 8) r),
    'topProducts', (select coalesce(jsonb_agg(t order by t.revenue desc), '[]'::jsonb) from (
        select i.product_name as name, sum(i.qty) as units, sum(i.line_total) as revenue
        from public.order_items i join public.orders o on o.id = i.order_id
        where o.status not in ('cancelled', 'refunded') and o.created_at >= now() - interval '30 days'
        group by i.product_name order by sum(i.line_total) desc limit 5) t),
    'inventory', (select jsonb_build_object('units', coalesce(sum(stock_qty) filter (where stock_qty > 0), 0),
        'retailValue', coalesce(sum(stock_qty * price) filter (where stock_qty > 0), 0),
        'outOfStock', count(*) filter (where stock_qty <= 0 and variant_active and product_active))
      from public.inventory_view)
  );
end $$;

-- ---------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['profiles', 'site_settings', 'sizes', 'provinces', 'categories', 'products', 'product_variants',
                           'promo_codes', 'customers', 'orders', 'order_items', 'payments', 'stock_movements', 'newsletter_subscribers'] loop
    execute format('alter table public.%I enable row level security', t);
    -- remove old policies so this script can be re-run
    execute (select coalesce(string_agg(format('drop policy if exists %I on public.%I;', policyname, t), ' '), 'select 1')
             from pg_policies where schemaname = 'public' and tablename = t);
  end loop;
end $$;

-- Profiles: you see your own; staff see everyone; only admins change roles.
create policy profiles_select on public.profiles for select to authenticated using (id = auth.uid() or public.is_staff());
create policy profiles_admin_update on public.profiles for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy profiles_admin_delete on public.profiles for delete to authenticated using (public.is_admin() and id <> auth.uid());

-- Public catalog: anyone reads what is active; admins write.
create policy settings_read on public.site_settings for select to anon, authenticated using (is_public or public.is_staff());
create policy settings_admin on public.site_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy sizes_read on public.sizes for select to anon, authenticated using (active or public.is_staff());
create policy sizes_admin on public.sizes for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy provinces_read on public.provinces for select to anon, authenticated using (true);
create policy provinces_admin on public.provinces for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy categories_read on public.categories for select to anon, authenticated using (active or public.is_staff());
create policy categories_admin on public.categories for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy products_read on public.products for select to anon, authenticated using (active or public.is_staff());
create policy products_admin on public.products for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Variants hold cost and stock, so only staff read the table (shoppers get prices through get_storefront).
create policy variants_staff_read on public.product_variants for select to authenticated using (public.is_staff());
create policy variants_admin on public.product_variants for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy promos_staff_read on public.promo_codes for select to authenticated using (public.is_staff());
create policy promos_admin on public.promo_codes for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Customers and orders: staff work with them; only admins delete.
create policy customers_staff_read on public.customers for select to authenticated using (public.is_staff());
create policy customers_staff_insert on public.customers for insert to authenticated with check (public.is_staff());
create policy customers_staff_update on public.customers for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy customers_admin_delete on public.customers for delete to authenticated using (public.is_admin());

create policy orders_staff_read on public.orders for select to authenticated using (public.is_staff());
create policy orders_staff_update on public.orders for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy orders_admin_delete on public.orders for delete to authenticated using (public.is_admin());

create policy order_items_staff_read on public.order_items for select to authenticated using (public.is_staff());
create policy order_items_admin on public.order_items for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy payments_staff_read on public.payments for select to authenticated using (public.is_staff());
create policy payments_admin on public.payments for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy stock_staff_read on public.stock_movements for select to authenticated using (public.is_staff());

create policy newsletter_staff_read on public.newsletter_subscribers for select to authenticated using (public.is_staff());
create policy newsletter_admin_delete on public.newsletter_subscribers for delete to authenticated using (public.is_admin());

-- Table privileges (RLS above decides which rows).
grant usage on schema public to anon, authenticated;
revoke all on all tables in schema public from anon;
grant select on public.site_settings, public.sizes, public.provinces, public.categories, public.products to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant select on public.inventory_view, public.customers_with_stats to authenticated;

-- Function privileges: internal helpers are not callable from the browser.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in (
             'is_staff', 'is_admin', 'my_role', '_handle_new_user', '_touch_updated_at', '_log_stock', '_set_stock_context',
             '_refresh_payment', '_payments_changed', 'get_storefront', 'validate_promo', '_price_line', '_order_json',
             '_upsert_customer', 'place_order', 'get_order', 'subscribe_newsletter', '_require_staff', 'pos_checkout',
             'record_payment', 'update_order_status', 'adjust_stock', 'set_stock_count', 'admin_dashboard') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
grant execute on function public.get_storefront(), public.validate_promo(text, numeric), public.place_order(jsonb),
  public.get_order(text, uuid), public.subscribe_newsletter(text), public.is_staff(), public.is_admin(), public.my_role()
  to anon, authenticated;
grant execute on function public.pos_checkout(jsonb), public.record_payment(uuid, text, numeric, text),
  public.update_order_status(uuid, text, text), public.adjust_stock(uuid, int, text, text),
  public.set_stock_count(uuid, int, text), public.admin_dashboard()
  to authenticated;

-- ---------------------------------------------------------------------
-- 7. PRODUCT PHOTOS (Supabase Storage, public bucket "product-images")
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public) values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;

drop policy if exists "cam product images admin read" on storage.objects;
drop policy if exists "cam product images admin insert" on storage.objects;
drop policy if exists "cam product images admin update" on storage.objects;
drop policy if exists "cam product images admin delete" on storage.objects;
create policy "cam product images admin read" on storage.objects for select to authenticated
  using (bucket_id = 'product-images' and public.is_admin());
create policy "cam product images admin insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and public.is_admin());
create policy "cam product images admin update" on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and public.is_admin());
create policy "cam product images admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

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

-- =====================================================================
--  PAYMENTS SETUP: test / live mode, checkout methods, provider keys
--  No real payment provider is connected yet. In TEST mode the website
--  simulates card and PayPal payments so the whole flow can be tried.
-- =====================================================================

alter table public.orders add column if not exists is_test boolean not null default false;

-- Public part: what the checkout shows. Secret keys are NOT stored here.
insert into public.site_settings (key, value, is_public, description) values
  ('payments', '{
     "mode": "test",
     "provider": "none",
     "connected": false,
     "publishableKeyTest": "",
     "publishableKeyLive": "",
     "methods": {
       "card":      {"enabled": true,  "label": "Credit or debit card", "note": "Visa, Mastercard, American Express."},
       "paypal":    {"enabled": true,  "label": "PayPal", "note": "Pay with your PayPal account."},
       "interac":   {"enabled": true,  "label": "Interac e-Transfer", "note": "We email you payment instructions after you order.", "email": "", "instructions": ""},
       "financing": {"enabled": true,  "label": "Monthly financing", "note": "0% for 12 months on approved credit. We contact you to apply."},
       "pay_later": {"enabled": false, "label": "Pay in store or on delivery", "note": "Pay by debit, credit or cash when you pick up or when we deliver."}
     }
   }'::jsonb, true, 'Checkout payment methods and test/live mode')
on conflict (key) do nothing;

-- Secret keys (Stripe secret key, webhook secret, Moneris API token, ...). Admins only.
create table if not exists public.payment_secrets (
  name        text primary key check (name ~ '^[a-z0-9_]{2,60}$'),
  value       text not null,
  updated_at  timestamptz not null default now()
);
alter table public.payment_secrets enable row level security;
drop policy if exists payment_secrets_admin on public.payment_secrets;
create policy payment_secrets_admin on public.payment_secrets for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.payment_secrets from anon;
grant select, insert, update, delete on public.payment_secrets to authenticated;

-- Called by place_order after the order is saved. Raising here cancels the whole order (stock included).
create or replace function public._web_payment(p_order uuid, pay jsonb) returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  cfg jsonb := coalesce((select value from public.site_settings where key = 'payments'), '{"mode":"test"}'::jsonb);
  v_mode text := coalesce(cfg ->> 'mode', 'test');
  v_method text := coalesce(pay ->> 'method', 'card');
  v_last4 text := right(regexp_replace(coalesce(pay ->> 'last4', ''), '\D', '', 'g'), 4);
  v_total numeric;
begin
  if cfg ? 'methods' and coalesce((cfg -> 'methods' -> v_method ->> 'enabled')::boolean, false) = false then
    raise exception 'That payment method is not available. Please choose another.' using errcode = 'P0001';
  end if;
  if v_mode = 'live' and v_method in ('card', 'paypal') and not coalesce((cfg ->> 'connected')::boolean, false) then
    raise exception 'Online payment is not available right now. Please choose another payment method.' using errcode = 'P0001';
  end if;

  select total into v_total from public.orders where id = p_order;

  if v_mode = 'test' then
    update public.orders set is_test = true where id = p_order;
    if v_method = 'card' then
      if v_last4 = '0002' then
        raise exception 'Your card was declined. (Test mode: use 4242 4242 4242 4242 for an approved payment.)' using errcode = 'P0001';
      elsif v_last4 = '9995' then
        raise exception 'Your card has insufficient funds. (Test mode)' using errcode = 'P0001';
      end if;
      insert into public.payments (order_id, method, amount, reference) values (p_order, 'card', v_total, 'TEST card ending ' || coalesce(nullif(v_last4, ''), '????'));
    elsif v_method = 'paypal' then
      insert into public.payments (order_id, method, amount, reference) values (p_order, 'paypal', v_total, 'TEST PayPal');
    end if;
    if v_method in ('card', 'paypal') then
      update public.orders set status = 'confirmed',
        history = history || jsonb_build_array(jsonb_build_object('at', now(), 'status', 'confirmed', 'note', 'Test payment approved (no real money)'))
      where id = p_order;
    end if;
  end if;
end $$;

-- Remove every test order before going live. Stock taken by test orders is put back.
create or replace function public.delete_test_orders() returns int
language plpgsql volatile security definer set search_path = public as $$
declare o record; it record; n int := 0;
begin
  if not public.is_admin() then raise exception 'Admin access required.' using errcode = '42501'; end if;
  for o in select * from public.orders where is_test loop
    if not o.stock_restored then
      perform public._set_stock_context('cancel', null, 'Test order ' || o.number || ' deleted');
      for it in select * from public.order_items where order_id = o.id and variant_id is not null loop
        update public.product_variants set stock_qty = stock_qty + it.qty where id = it.variant_id;
      end loop;
      perform public._set_stock_context(null);
    end if;
    delete from public.orders where id = o.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Order JSON with the test flag and payment instructions.
create or replace function public._order_json(p_order uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', o.id, 'number', o.number, 'createdAt', o.created_at, 'status', o.status, 'channel', o.channel,
    'paymentStatus', o.payment_status, 'amountPaid', o.amount_paid, 'isTest', o.is_test,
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
    'payments', coalesce((select jsonb_agg(jsonb_build_object('method', p.method, 'amount', p.amount, 'reference', p.reference, 'at', p.created_at) order by p.created_at)
      from public.payments p where p.order_id = o.id), '[]'::jsonb),
    'promoCode', o.promo_code, 'notes', o.notes)
  from public.orders o where o.id = p_order;
$$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('_web_payment', 'delete_test_orders', '_order_json', 'place_order') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
grant execute on function public.place_order(jsonb) to anon, authenticated;
grant execute on function public.delete_test_orders() to authenticated;

notify pgrst, 'reload schema';

-- =====================================================================
--  SALES AND OFFERS: percent or dollars off any product, category or the
--  whole store, for chosen sizes, with optional start and end dates.
--  The best running sale is applied on the website, in the cart, at
--  checkout (checked again on the server) and in the POS.
-- =====================================================================

create table if not exists public.sales (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  badge          text,
  discount_type  text not null default 'percent' check (discount_type in ('percent', 'amount')),
  value          numeric(10,2) not null check (value > 0),
  applies_to     text not null default 'products' check (applies_to in ('all', 'categories', 'products')),
  product_ids    text[] not null default '{}',
  category_ids   text[] not null default '{}',
  size_ids       text[] not null default '{}',   -- empty = every size
  starts_at      timestamptz,
  ends_at        timestamptz,
  active         boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (discount_type <> 'percent' or value <= 90)
);
alter table public.sales enable row level security;
drop policy if exists sales_staff_read on public.sales;
create policy sales_staff_read on public.sales for select to authenticated using (public.is_staff());
drop policy if exists sales_admin on public.sales;
create policy sales_admin on public.sales for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.sales from anon;
grant select, insert, update, delete on public.sales to authenticated;
drop trigger if exists sales_touch on public.sales;
create trigger sales_touch before update on public.sales for each row execute function public._touch_updated_at();

-- Best running sale price for one size of a product (null when nothing applies).
create or replace function public._sale_price(p_product text, p_category text, p_size text, p_price numeric)
returns table (price numeric, sale_id uuid, badge text, name text, ends_at timestamptz)
language sql stable security definer set search_path = public as $$
  select x.np, s.id, s.badge, s.name, s.ends_at
  from public.sales s
  cross join lateral (select greatest(0, round(case s.discount_type when 'percent' then p_price * (1 - s.value / 100) else p_price - s.value end, 2)) as np) x
  where s.active
    and (s.starts_at is null or s.starts_at <= now()) and (s.ends_at is null or s.ends_at > now())
    and (s.applies_to = 'all'
         or (s.applies_to = 'products' and p_product = any (s.product_ids))
         or (s.applies_to = 'categories' and p_category = any (s.category_ids)))
    and (cardinality(s.size_ids) = 0 or p_size = any (s.size_ids))
    and x.np < p_price
  order by x.np, s.created_at
  limit 1;
$$;

-- Item pricing used by place_order and pos_checkout, now with sales.
create or replace function public._price_line(p_product_id text, p_size_id text, p_options jsonb)
returns table (variant_id uuid, unit_price numeric, product_name text, size_label text, sku text,
               options_text text[], stock_qty int, allow_backorder boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  prod public.products; v record; sp record; opt jsonb; choice jsonb; v_add numeric := 0; v_txt text[] := '{}'; v_price numeric;
begin
  select * into prod from public.products where id = p_product_id and active;
  if not found then raise exception 'A product in your cart is no longer available.' using errcode = 'P0001'; end if;
  select pv.id, pv.price, pv.sku, pv.stock_qty, s.label as slabel into v
  from public.product_variants pv join public.sizes s on s.id = pv.size_id
  where pv.product_id = p_product_id and pv.size_id = p_size_id and pv.active;
  if not found then raise exception '% is not available in that size.', prod.name using errcode = 'P0001'; end if;
  -- Running sale (best one wins). Options are never discounted.
  select * into sp from public._sale_price(p_product_id, prod.category_id, p_size_id, v.price);
  if sp.price is not null then v.price := sp.price; end if;

  for opt in select value from jsonb_array_elements(prod.options) loop
    if coalesce(p_options, '{}'::jsonb) ? (opt ->> 'id') then
      choice := null;
      select e.value into choice from jsonb_array_elements(opt -> 'choices') e
      where e.value ->> 'id' = p_options ->> (opt ->> 'id');
      if choice is null then raise exception 'An option for % is no longer available.', prod.name using errcode = 'P0001'; end if;
      v_price := coalesce((choice ->> 'price')::numeric, 0);
      v_add := v_add + v_price;
      if not (v_price = 0 and choice ->> 'id' in ('no', 'none')) then
        v_txt := v_txt || ((opt ->> 'label') || ': ' || (choice ->> 'label'));
      end if;
    end if;
  end loop;

  return query select v.id, greatest(0, v.price + v_add)::numeric, prod.name, v.slabel::text, v.sku::text, v_txt, v.stock_qty, prod.allow_backorder;
end $$;

-- 3D/AR model per product (also in schema.sql); here so this file works on older databases.
alter table public.products add column if not exists ar_model jsonb;

-- Storefront catalog with sale prices (the regular price is shown struck through).
create or replace function public.get_storefront() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'currency', 'CAD',
    'sizes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'label', s.label, 'code', s.code,
        'inches', jsonb_build_array(s.width_in, s.length_in),
        'cm', jsonb_build_array(s.width_cm, s.length_cm),
        'note', s.note) order by s.sort_order)
      from sizes s where s.active), '[]'::jsonb),
    'provinces', coalesce((
      select jsonb_agg(jsonb_build_object('code', pr.code, 'name', pr.name, 'taxes', pr.taxes) order by pr.sort_order, pr.name)
      from provinces pr), '[]'::jsonb),
    'shipping', coalesce((select value from site_settings where key = 'shipping'), '{}'::jsonb)
      || jsonb_build_object('remoteSurcharge', coalesce((
           select jsonb_object_agg(code, remote_surcharge) from provinces where remote_surcharge > 0), '{}'::jsonb)),
    'promoCodes', '{}'::jsonb,
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'type', c.product_type, 'description', c.description) order by c.sort_order)
      from categories c where c.active), '[]'::jsonb),
    'settings', coalesce((select jsonb_object_agg(key, value) from site_settings where is_public), '{}'::jsonb),
    'products', coalesce((
      select jsonb_agg(x.j order by x.sort_order, x.name)
      from (
        select p.sort_order, p.name, jsonb_build_object(
          'id', p.id, 'type', p.type, 'name', p.name, 'tagline', p.tagline, 'description', p.description,
          'category', c.name, 'categoryId', p.category_id,
          'firmness', p.firmness, 'firmnessLabel', p.firmness_label, 'firmnessGroup', p.firmness_group,
          'materials', to_jsonb(p.materials), 'style', p.style, 'height', p.height,
          'features', to_jsonb(p.features), 'specs', p.specs,
          'rating', p.rating, 'reviewCount', p.review_count, 'badge', coalesce(v.sale_badge, p.badge), 'colors', p.colors,
          'sale', v.sale, 'saleSizes', coalesce(v.sale_sizes, '[]'::jsonb),
          'sizes', coalesce(v.sizes, '[]'::jsonb), 'prices', coalesce(v.prices, '{}'::jsonb),
          'compareAt', coalesce(v.compare_at, '{}'::jsonb), 'soldOut', coalesce(v.sold_out, '[]'::jsonb),
          'options', p.options,
          'inStock', p.allow_backorder or coalesce(v.in_stock, false),
          'warrantyYears', p.warranty_years, 'images', to_jsonb(p.images), 'featured', p.featured,
          'arModel', p.ar_model
        ) as j
        from products p
        left join categories c on c.id = p.category_id
        left join lateral (
          select jsonb_agg(pv.size_id order by s.sort_order) as sizes,
                 jsonb_object_agg(pv.size_id, coalesce(sp.price, pv.price)) as prices,
                 jsonb_object_agg(pv.size_id, case when sp.price is not null then pv.price else pv.compare_at end)
                   filter (where sp.price is not null or pv.compare_at is not null) as compare_at,
                 jsonb_agg(pv.size_id) filter (where pv.stock_qty <= 0 and not p.allow_backorder) as sold_out,
                 bool_or(pv.stock_qty > 0) as in_stock,
                 (array_agg(nullif(sp.badge, '') order by sp.price) filter (where sp.price is not null))[1] as sale_badge,
                 jsonb_agg(pv.size_id) filter (where sp.price is not null) as sale_sizes,
                 (array_agg(jsonb_build_object('name', sp.name, 'badge', sp.badge, 'endsAt', sp.ends_at)) filter (where sp.price is not null))[1] as sale
          from product_variants pv join sizes s on s.id = pv.size_id
          left join lateral public._sale_price(p.id, p.category_id, pv.size_id, pv.price) sp on true
          where pv.product_id = p.id and pv.active and s.active
        ) v on true
        where p.active and v.sizes is not null
      ) x), '[]'::jsonb)
  );
$$;

-- Stock list for the admin and POS, with the sale price.
create or replace view public.inventory_view with (security_invoker = true) as
select v.id as variant_id, v.sku, v.barcode, v.product_id, p.name as product_name, p.type as product_type,
       p.category_id, c.name as category_name, v.size_id, s.label as size_label, s.sort_order as size_sort,
       v.price, v.compare_at, v.cost, v.stock_qty, v.low_stock_threshold, v.active as variant_active,
       p.active as product_active, p.allow_backorder, p.options, p.colors, p.materials, p.images,
       (v.stock_qty <= v.low_stock_threshold) as is_low,
       sp.price as sale_price, sp.name as sale_name
from public.product_variants v
join public.products p on p.id = v.product_id
join public.sizes s on s.id = v.size_id
left join public.categories c on c.id = p.category_id
left join lateral public._sale_price(v.product_id, p.category_id, v.size_id, v.price) sp on true;

revoke execute on function public._sale_price(text, text, text, numeric) from public, anon;
grant execute on function public._sale_price(text, text, text, numeric) to authenticated;
revoke execute on function public._price_line(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.get_storefront() to anon, authenticated;
grant select on public.inventory_view to authenticated;

notify pgrst, 'reload schema';

-- =====================================================================
--  STAFF ACCOUNTS: admins add team members, change roles, reset
--  passwords and turn access off, all from Admin > Staff & access.
--  These functions run inside the database with admin checks, so no
--  secret key is ever needed in the browser.
-- =====================================================================

alter table public.profiles add column if not exists active boolean not null default true;
alter table public.profiles add column if not exists phone text;

-- Access checks now also require the account to be active.
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('staff', 'admin') and active);
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and active);
$$;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select case when active then role else 'customer' end from public.profiles where id = auth.uid()), 'anon');
$$;

create or replace function public._require_admin() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only an admin can manage staff accounts.' using errcode = '42501'; end if;
end $$;

-- Team list with last sign-in and status.
create or replace function public.admin_list_users() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public._require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'email', coalesce(p.email, u.email), 'fullName', p.full_name, 'phone', p.phone, 'role', p.role,
      'active', p.active, 'createdAt', p.created_at,
      'lastSignIn', (to_jsonb(u) ->> 'last_sign_in_at'))
      order by case p.role when 'admin' then 0 when 'staff' then 1 else 2 end, p.created_at)
    from public.profiles p join auth.users u on u.id = p.id), '[]'::jsonb);
end $$;

-- Create a login (or give an existing customer account a role).
create or replace function public.admin_create_user(p_email text, p_password text, p_full_name text, p_role text default 'staff', p_phone text default null)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions, auth as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_id uuid;
begin
  perform public._require_admin();
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email address.' using errcode = 'P0001'; end if;
  if coalesce(trim(p_full_name), '') = '' then raise exception 'Enter the person''s name.' using errcode = 'P0001'; end if;
  if p_role not in ('staff', 'admin') then raise exception 'Choose Staff or Admin.' using errcode = 'P0001'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'The password must be at least 8 characters.' using errcode = 'P0001'; end if;

  select id into v_id from auth.users where lower(email) = v_email limit 1;
  if v_id is not null then
    raise exception 'There is already an account for %. Change its role in the list instead.', v_email using errcode = 'P0001';
  end if;

  v_id := gen_random_uuid();
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new,
    email_change_token_current, reauthentication_token
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    crypt(p_password, gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('full_name', trim(p_full_name)), now(), now(),
    '', '', '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text,
          jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
          'email', null, now(), now());

  insert into public.profiles (id, email, full_name, role, phone, active)
  values (v_id, v_email, trim(p_full_name), p_role, nullif(trim(coalesce(p_phone, '')), ''), true)
  on conflict (id) do update set email = excluded.email, full_name = excluded.full_name, role = excluded.role,
    phone = excluded.phone, active = true;

  return jsonb_build_object('id', v_id, 'email', v_email);
end $$;

-- Name, phone and role.
create or replace function public.admin_update_user(p_id uuid, p_full_name text, p_role text, p_phone text default null)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  perform public._require_admin();
  if p_role not in ('customer', 'staff', 'admin') then raise exception 'Unknown role.' using errcode = 'P0001'; end if;
  if p_id = auth.uid() and p_role <> 'admin' then raise exception 'You cannot remove your own admin access.' using errcode = 'P0001'; end if;
  update public.profiles set full_name = nullif(trim(coalesce(p_full_name, '')), ''), role = p_role,
    phone = nullif(trim(coalesce(p_phone, '')), '') where id = p_id;
  if not found then raise exception 'Account not found.' using errcode = 'P0001'; end if;
end $$;

-- New password, chosen by the admin.
create or replace function public.admin_set_password(p_id uuid, p_password text)
returns void language plpgsql volatile security definer set search_path = public, extensions, auth as $$
begin
  perform public._require_admin();
  if length(coalesce(p_password, '')) < 8 then raise exception 'The password must be at least 8 characters.' using errcode = 'P0001'; end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now(),
    email_confirmed_at = coalesce(email_confirmed_at, now())
  where id = p_id;
  if not found then raise exception 'Account not found.' using errcode = 'P0001'; end if;
end $$;

-- Turn access off (signs them out and blocks sign-in) or back on.
create or replace function public.admin_set_active(p_id uuid, p_active boolean)
returns void language plpgsql volatile security definer set search_path = public, auth as $$
begin
  perform public._require_admin();
  if p_id = auth.uid() and not p_active then raise exception 'You cannot turn off your own account.' using errcode = 'P0001'; end if;
  update public.profiles set active = p_active where id = p_id;
  if not found then raise exception 'Account not found.' using errcode = 'P0001'; end if;
  update auth.users set banned_until = case when p_active then null else 'infinity'::timestamptz end, updated_at = now() where id = p_id;
  if not p_active then
    if to_regclass('auth.refresh_tokens') is not null then execute 'delete from auth.refresh_tokens where user_id = $1::text' using p_id; end if;
    if to_regclass('auth.sessions') is not null then execute 'delete from auth.sessions where user_id = $1' using p_id; end if;
  end if;
end $$;

-- Admins may not change roles by editing profiles directly any more; use the functions above.
drop policy if exists profiles_admin_update on public.profiles;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('_require_admin', 'admin_list_users', 'admin_create_user',
             'admin_update_user', 'admin_set_password', 'admin_set_active') loop
    execute format('revoke execute on function %s from public, anon', f.sig);
  end loop;
end $$;
revoke execute on function public._require_admin() from authenticated;
grant execute on function public.admin_list_users(), public.admin_create_user(text, text, text, text, text),
  public.admin_update_user(uuid, text, text, text), public.admin_set_password(uuid, text),
  public.admin_set_active(uuid, boolean) to authenticated;
grant execute on function public.is_staff(), public.is_admin(), public.my_role() to anon, authenticated;

notify pgrst, 'reload schema';


-- ---------------------------------------------------------------------
-- 8. SEED DATA (current website content; only inserted if missing)
-- ---------------------------------------------------------------------

insert into public.sizes (id, label, code, width_in, length_in, width_cm, length_cm, note, sort_order) values
  ('twin', 'Twin', 'T', 38, 75, 97, 191, 'Kids'' rooms, bunk beds, daybeds', 1),
  ('twin-xl', 'Twin XL', 'TXL', 38, 80, 97, 203, 'Taller teens, dorms, split-king setups', 2),
  ('double', 'Double / Full', 'D', 54, 75, 137, 191, 'Single adults, guest rooms', 3),
  ('queen', 'Queen', 'Q', 60, 80, 152, 203, 'Most popular for couples', 4),
  ('king', 'King', 'K', 76, 80, 193, 203, 'Couples who want extra space', 5),
  ('cal-king', 'California King', 'CK', 72, 84, 183, 213, 'Tall sleepers, longer rooms', 6)
on conflict (id) do nothing;

insert into public.provinces (code, name, taxes, remote_surcharge, sort_order) values
  ('AB', 'Alberta', '[{"label": "GST 5%", "rate": 0.05}]'::jsonb, 0, 1),
  ('BC', 'British Columbia', '[{"label": "GST 5%", "rate": 0.05}, {"label": "PST 7%", "rate": 0.07}]'::jsonb, 0, 2),
  ('MB', 'Manitoba', '[{"label": "GST 5%", "rate": 0.05}, {"label": "PST 7%", "rate": 0.07}]'::jsonb, 0, 3),
  ('NB', 'New Brunswick', '[{"label": "HST 15%", "rate": 0.15}]'::jsonb, 0, 4),
  ('NL', 'Newfoundland and Labrador', '[{"label": "HST 15%", "rate": 0.15}]'::jsonb, 0, 5),
  ('NS', 'Nova Scotia', '[{"label": "HST 14%", "rate": 0.14}]'::jsonb, 0, 6),
  ('NT', 'Northwest Territories', '[{"label": "GST 5%", "rate": 0.05}]'::jsonb, 150, 7),
  ('NU', 'Nunavut', '[{"label": "GST 5%", "rate": 0.05}]'::jsonb, 250, 8),
  ('ON', 'Ontario', '[{"label": "HST 13%", "rate": 0.13}]'::jsonb, 0, 9),
  ('PE', 'Prince Edward Island', '[{"label": "HST 15%", "rate": 0.15}]'::jsonb, 0, 10),
  ('QC', 'Quebec', '[{"label": "GST 5%", "rate": 0.05}, {"label": "QST 9.975%", "rate": 0.09975}]'::jsonb, 0, 11),
  ('SK', 'Saskatchewan', '[{"label": "GST 5%", "rate": 0.05}, {"label": "PST 6%", "rate": 0.06}]'::jsonb, 0, 12),
  ('YT', 'Yukon', '[{"label": "GST 5%", "rate": 0.05}]'::jsonb, 150, 13)
on conflict (code) do nothing;

insert into public.categories (id, name, product_type, description, sort_order) values
  ('hybrid', 'Hybrid', 'mattress', 'Pocket coils with comfort foam layers.', 1),
  ('memory-foam', 'Memory foam', 'mattress', 'Contouring, pressure-relieving foam.', 2),
  ('latex', 'Latex', 'mattress', 'Natural, bouncy and breathable latex.', 3),
  ('innerspring', 'Innerspring', 'mattress', 'Classic coil support with a traditional feel.', 4),
  ('kids', 'Kids', 'mattress', 'Mattresses sized and built for growing kids.', 5),
  ('platform', 'Platform', 'bed', 'Low-profile frames with slatted bases. No box spring needed.', 6),
  ('upholstered', 'Upholstered', 'bed', 'Soft fabric frames and headboards.', 7),
  ('storage', 'Storage', 'bed', 'Beds with drawers or lift-up storage.', 8),
  ('metal', 'Metal', 'bed', 'Strong, simple steel frames.', 9),
  ('adjustable', 'Adjustable', 'bed', 'Power bases that raise head and feet.', 10),
  ('bunk-kids', 'Bunk & kids', 'bed', 'Bunk beds and frames for kids'' rooms.', 11)
on conflict (id) do nothing;

insert into public.products (id, type, name, tagline, description, category_id, firmness, firmness_label, firmness_group,
  materials, style, height, features, specs, rating, review_count, badge, colors, options, warranty_years, images, featured, sort_order, ar_model) values
  ('cloud-nine-hybrid', 'mattress', 'Cloud Nine Hybrid', 'Pocket coils under plush cooling foam', 'The Cloud Nine Hybrid is a 13 inch hybrid mattress with a medium-firm feel (6/10). Pocket coils under plush cooling foam. Built for Canadian homes and delivered to your door.', 'hybrid', 6, 'Medium-firm', 'medium-firm', array['Hybrid', 'Pocket coil', 'Gel memory foam']::text[], null, 13, array['1,024 individually wrapped coils', 'Gel-infused memory foam comfort layer', 'Reinforced edge support', 'Breathable knit cover']::text[], '{"Height": "13 in", "Feel": "Medium-firm (6/10)", "Construction": "Hybrid, Pocket coil, Gel memory foam", "Cover": "Removable, breathable knit", "Warranty": "10 years, made for Canada", "Ships": "Compressed in a box or white glove"}'::jsonb, 4.8, 1284, 'Best seller', '{"base": "#f4efe6", "accent": "#3b5b8c", "trim": "#c8d3e6"}'::jsonb, '[{"id": "feel", "label": "Feel", "type": "choice", "choices": [{"id": "medium", "label": "Medium", "price": 0}, {"id": "medium-firm", "label": "Medium-firm", "price": 0}, {"id": "firm", "label": "Firm", "price": 0}]}, {"id": "protector", "label": "Waterproof mattress protector", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add protector", "price": 79}]}, {"id": "pillows", "label": "Cooling pillows (pair)", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add 2 pillows", "price": 99}]}, {"id": "foundation", "label": "Foundation", "type": "choice", "choices": [{"id": "none", "label": "None", "price": 0}, {"id": "box", "label": "Box spring, 9 in", "price": 189}, {"id": "low", "label": "Low-profile foundation, 5 in", "price": 169}, {"id": "adjustable", "label": "Adjustable power base", "price": 899}]}]'::jsonb, 10, '{}'::text[], true, 10, '{"on": true, "source": "auto", "mattress": {"topStyle": "euro", "topIn": 3}, "tex": {"main": "assets/img/ar/knit-grey.jpg", "top": "assets/img/ar/quilt-wave.jpg"}, "tileCm": 40}'::jsonb),
  ('northern-rest-memory', 'mattress', 'Northern Rest Memory Foam', 'Deep, pressure-relieving hug', 'The Northern Rest Memory Foam is a 12 inch memory foam mattress with a medium-soft feel (4/10). Deep, pressure-relieving hug. Built for Canadian homes and delivered to your door.', 'memory-foam', 4, 'Medium-soft', 'soft', array['Memory foam', 'Gel memory foam']::text[], null, 12, array['4 in adaptive memory foam', 'Copper-gel cooling infusion', 'Motion isolation for couples', 'CertiPUR-US certified foams']::text[], '{"Height": "12 in", "Feel": "Medium-soft (4/10)", "Construction": "Memory foam, Gel memory foam", "Cover": "Removable, breathable knit", "Warranty": "10 years, made for Canada", "Ships": "Compressed in a box or white glove"}'::jsonb, 4.6, 862, null, '{"base": "#f2f1ee", "accent": "#6b7fa6", "trim": "#d9dde8"}'::jsonb, '[{"id": "protector", "label": "Waterproof mattress protector", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add protector", "price": 79}]}, {"id": "pillows", "label": "Cooling pillows (pair)", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add 2 pillows", "price": 99}]}, {"id": "foundation", "label": "Foundation", "type": "choice", "choices": [{"id": "none", "label": "None", "price": 0}, {"id": "box", "label": "Box spring, 9 in", "price": 189}, {"id": "low", "label": "Low-profile foundation, 5 in", "price": 169}, {"id": "adjustable", "label": "Adjustable power base", "price": 899}]}]'::jsonb, 10, '{}'::text[], false, 20, '{"on": true, "source": "auto", "mattress": {"topStyle": "tight", "topIn": 2.5}, "tex": {"main": "assets/img/ar/knit-white.jpg", "top": "assets/img/ar/quilt-square.jpg"}, "tileCm": 40}'::jsonb),
  ('maple-latex-natural', 'mattress', 'Maple Natural Latex', 'Responsive, natural and breathable', 'The Maple Natural Latex is a 10 inch latex mattress with a medium-firm feel (7/10). Responsive, natural and breathable. Built for Canadian homes and delivered to your door.', 'latex', 7, 'Medium-firm', 'medium-firm', array['Latex', 'Organic cotton']::text[], null, 10, array['100% natural Talalay latex', 'Organic cotton and wool cover', 'Naturally cooling open-cell structure', 'Zoned support for hips and shoulders']::text[], '{"Height": "10 in", "Feel": "Medium-firm (7/10)", "Construction": "Latex, Organic cotton", "Cover": "Removable, breathable knit", "Warranty": "10 years, made for Canada", "Ships": "Compressed in a box or white glove"}'::jsonb, 4.9, 341, 'Eco pick', '{"base": "#f6f1e4", "accent": "#5f8a6b", "trim": "#dfe8d8"}'::jsonb, '[{"id": "feel", "label": "Feel", "type": "choice", "choices": [{"id": "medium", "label": "Medium", "price": 0}, {"id": "medium-firm", "label": "Medium-firm", "price": 0}, {"id": "firm", "label": "Firm", "price": 0}]}, {"id": "protector", "label": "Waterproof mattress protector", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add protector", "price": 79}]}, {"id": "pillows", "label": "Cooling pillows (pair)", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add 2 pillows", "price": 99}]}, {"id": "foundation", "label": "Foundation", "type": "choice", "choices": [{"id": "none", "label": "None", "price": 0}, {"id": "box", "label": "Box spring, 9 in", "price": 189}, {"id": "low", "label": "Low-profile foundation, 5 in", "price": 169}, {"id": "adjustable", "label": "Adjustable power base", "price": 899}]}]'::jsonb, 10, '{}'::text[], true, 30, '{"on": true, "source": "auto", "mattress": {"topStyle": "tight", "topIn": 2}, "tex": {"main": "assets/img/ar/organic-cotton.jpg", "top": "assets/img/ar/quilt-square.jpg"}, "tileCm": 40}'::jsonb),
  ('true-north-firm', 'mattress', 'True North Firm', 'Strong, flat support for back and stomach sleepers', 'The True North Firm is a 11 inch innerspring mattress with a firm feel (8/10). Strong, flat support for back and stomach sleepers. Built for Canadian homes and delivered to your door.', 'innerspring', 8, 'Firm', 'firm', array['Innerspring', 'Pocket coil']::text[], null, 11, array['Tempered steel coil core', 'High-density support foam', 'Quilted pillow-top-free design', 'Great value']::text[], '{"Height": "11 in", "Feel": "Firm (8/10)", "Construction": "Innerspring, Pocket coil", "Cover": "Removable, breathable knit", "Warranty": "10 years, made for Canada", "Ships": "Compressed in a box or white glove"}'::jsonb, 4.5, 517, null, '{"base": "#efede8", "accent": "#1d2b4f", "trim": "#cfd5e2"}'::jsonb, '[{"id": "protector", "label": "Waterproof mattress protector", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add protector", "price": 79}]}, {"id": "pillows", "label": "Cooling pillows (pair)", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add 2 pillows", "price": 99}]}, {"id": "foundation", "label": "Foundation", "type": "choice", "choices": [{"id": "none", "label": "None", "price": 0}, {"id": "box", "label": "Box spring, 9 in", "price": 189}, {"id": "low", "label": "Low-profile foundation, 5 in", "price": 169}, {"id": "adjustable", "label": "Adjustable power base", "price": 899}]}]'::jsonb, 10, '{}'::text[], false, 40, '{"on": true, "source": "auto", "mattress": {"topStyle": "tight", "topIn": 2}, "tex": {"main": "assets/img/ar/knit-white.jpg", "top": "assets/img/ar/quilt-diamond.jpg"}, "tileCm": 40}'::jsonb),
  ('aurora-pillow-top', 'mattress', 'Aurora Pillow Top', 'Hotel-style softness with coil support', 'The Aurora Pillow Top is a 15 inch hybrid mattress with a soft feel (3/10). Hotel-style softness with coil support. Built for Canadian homes and delivered to your door.', 'hybrid', 3, 'Soft', 'soft', array['Hybrid', 'Pocket coil', 'Pillow top']::text[], null, 15, array['2 in Euro pillow top', 'Micro-coil comfort layer', 'Edge-to-edge support', 'Hand-tufted cover']::text[], '{"Height": "15 in", "Feel": "Soft (3/10)", "Construction": "Hybrid, Pocket coil, Pillow top", "Cover": "Removable, breathable knit", "Warranty": "10 years, made for Canada", "Ships": "Compressed in a box or white glove"}'::jsonb, 4.7, 698, 'Luxury', '{"base": "#faf6ef", "accent": "#a7674d", "trim": "#ecd9cf"}'::jsonb, '[{"id": "protector", "label": "Waterproof mattress protector", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add protector", "price": 79}]}, {"id": "pillows", "label": "Cooling pillows (pair)", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add 2 pillows", "price": 99}]}, {"id": "foundation", "label": "Foundation", "type": "choice", "choices": [{"id": "none", "label": "None", "price": 0}, {"id": "box", "label": "Box spring, 9 in", "price": 189}, {"id": "low", "label": "Low-profile foundation, 5 in", "price": 169}, {"id": "adjustable", "label": "Adjustable power base", "price": 899}]}]'::jsonb, 10, '{}'::text[], false, 50, '{"on": true, "source": "auto", "mattress": {"topStyle": "pillow", "topIn": 4}, "tex": {"main": "assets/img/ar/knit-white.jpg", "top": "assets/img/ar/quilt-pillow.jpg"}, "tileCm": 40}'::jsonb),
  ('frost-cool-gel', 'mattress', 'FrostCool Gel', 'For hot sleepers who want a cooler night', 'The FrostCool Gel is a 12 inch memory foam mattress with a medium feel (5/10). For hot sleepers who want a cooler night. Built for Canadian homes and delivered to your door.', 'memory-foam', 5, 'Medium', 'medium', array['Gel memory foam', 'Memory foam']::text[], null, 12, array['Phase-change cooling cover', 'Graphite and gel infused foam', 'Airflow channels', 'Medium feel that suits most sleepers']::text[], '{"Height": "12 in", "Feel": "Medium (5/10)", "Construction": "Gel memory foam, Memory foam", "Cover": "Removable, breathable knit", "Warranty": "10 years, made for Canada", "Ships": "Compressed in a box or white glove"}'::jsonb, 4.6, 433, 'Sleeps cool', '{"base": "#f0f5f8", "accent": "#3c8dad", "trim": "#d2e6ee"}'::jsonb, '[{"id": "protector", "label": "Waterproof mattress protector", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add protector", "price": 79}]}, {"id": "pillows", "label": "Cooling pillows (pair)", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add 2 pillows", "price": 99}]}, {"id": "foundation", "label": "Foundation", "type": "choice", "choices": [{"id": "none", "label": "None", "price": 0}, {"id": "box", "label": "Box spring, 9 in", "price": 189}, {"id": "low", "label": "Low-profile foundation, 5 in", "price": 169}, {"id": "adjustable", "label": "Adjustable power base", "price": 899}]}]'::jsonb, 10, '{}'::text[], false, 60, '{"on": true, "source": "auto", "mattress": {"topStyle": "tight", "topIn": 2.5}, "tex": {"main": "assets/img/ar/knit-grey.jpg", "top": "assets/img/ar/quilt-wave.jpg"}, "tileCm": 40}'::jsonb),
  ('little-dreamer-kids', 'mattress', 'Little Dreamer Kids', 'Supportive, reversible mattress for growing kids', 'The Little Dreamer Kids is a 8 inch kids mattress with a medium-firm feel (6/10). Supportive, reversible mattress for growing kids. Built for Canadian homes and delivered to your door.', 'kids', 6, 'Medium-firm', 'medium-firm', array['Memory foam', 'Pocket coil', 'Hybrid']::text[], null, 8, array['Flippable: firmer side for little ones, softer side as they grow', 'Waterproof, washable cover', 'Low-VOC foams', 'Fits bunk beds']::text[], '{"Height": "8 in", "Feel": "Medium-firm (6/10)", "Construction": "Memory foam, Pocket coil, Hybrid", "Cover": "Removable, breathable knit", "Warranty": "10 years, made for Canada", "Ships": "Compressed in a box or white glove"}'::jsonb, 4.8, 211, 'For kids', '{"base": "#fbf7ee", "accent": "#e0a33d", "trim": "#f6e3bd"}'::jsonb, '[{"id": "protector", "label": "Waterproof mattress protector", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add protector", "price": 79}]}, {"id": "pillows", "label": "Cooling pillows (pair)", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add 2 pillows", "price": 99}]}, {"id": "foundation", "label": "Foundation", "type": "choice", "choices": [{"id": "none", "label": "None", "price": 0}, {"id": "box", "label": "Box spring, 9 in", "price": 189}, {"id": "low", "label": "Low-profile foundation, 5 in", "price": 169}, {"id": "adjustable", "label": "Adjustable power base", "price": 899}]}]'::jsonb, 10, '{}'::text[], false, 70, '{"on": true, "source": "auto", "mattress": {"topStyle": "tight", "topIn": 1.5}, "tex": {"main": "assets/img/ar/knit-white.jpg", "top": "assets/img/ar/quilt-square.jpg"}, "tileCm": 40}'::jsonb),
  ('harbour-hybrid-plus', 'mattress', 'Harbour Hybrid Plus', 'Zoned coils and latex for all-night relief', 'The Harbour Hybrid Plus is a 14 inch hybrid mattress with a medium-firm feel (6/10). Zoned coils and latex for all-night relief. Built for Canadian homes and delivered to your door.', 'hybrid', 6, 'Medium-firm', 'medium-firm', array['Hybrid', 'Latex', 'Pocket coil']::text[], null, 14, array['7-zone pocket coil unit', 'Natural latex comfort layer', 'Lumbar support zone', 'Breathable Tencel cover']::text[], '{"Height": "14 in", "Feel": "Medium-firm (6/10)", "Construction": "Hybrid, Latex, Pocket coil", "Cover": "Removable, breathable knit", "Warranty": "10 years, made for Canada", "Ships": "Compressed in a box or white glove"}'::jsonb, 4.8, 389, null, '{"base": "#f3efe9", "accent": "#2f6f73", "trim": "#cfe3e1"}'::jsonb, '[{"id": "protector", "label": "Waterproof mattress protector", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add protector", "price": 79}]}, {"id": "pillows", "label": "Cooling pillows (pair)", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add 2 pillows", "price": 99}]}, {"id": "foundation", "label": "Foundation", "type": "choice", "choices": [{"id": "none", "label": "None", "price": 0}, {"id": "box", "label": "Box spring, 9 in", "price": 189}, {"id": "low", "label": "Low-profile foundation, 5 in", "price": 169}, {"id": "adjustable", "label": "Adjustable power base", "price": 899}]}]'::jsonb, 10, '{}'::text[], false, 80, '{"on": true, "source": "auto", "mattress": {"topStyle": "euro", "topIn": 3}, "tex": {"main": "assets/img/ar/knit-grey.jpg", "top": "assets/img/ar/quilt-diamond.jpg"}, "tileCm": 40}'::jsonb),
  ('essential-foam', 'mattress', 'Essential Foam', 'Smart, simple comfort at an easy price', 'The Essential Foam is a 10 inch memory foam mattress with a medium-firm feel (6/10). Smart, simple comfort at an easy price. Built for Canadian homes and delivered to your door.', 'memory-foam', 6, 'Medium-firm', 'medium-firm', array['Memory foam']::text[], null, 10, array['Supportive base foam', 'Comfort memory foam layer', 'Removable zip cover', 'Ships rolled in a box']::text[], '{"Height": "10 in", "Feel": "Medium-firm (6/10)", "Construction": "Memory foam", "Cover": "Removable, breathable knit", "Warranty": "10 years, made for Canada", "Ships": "Compressed in a box or white glove"}'::jsonb, 4.3, 974, 'Great value', '{"base": "#f1f0ec", "accent": "#7a869a", "trim": "#dee1e7"}'::jsonb, '[{"id": "protector", "label": "Waterproof mattress protector", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add protector", "price": 79}]}, {"id": "pillows", "label": "Cooling pillows (pair)", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add 2 pillows", "price": 99}]}, {"id": "foundation", "label": "Foundation", "type": "choice", "choices": [{"id": "none", "label": "None", "price": 0}, {"id": "box", "label": "Box spring, 9 in", "price": 189}, {"id": "low", "label": "Low-profile foundation, 5 in", "price": 169}, {"id": "adjustable", "label": "Adjustable power base", "price": 899}]}]'::jsonb, 10, '{}'::text[], false, 90, '{"on": true, "source": "auto", "mattress": {"topStyle": "tight", "topIn": 1.5}, "tex": {"main": "assets/img/ar/knit-white.jpg", "top": "assets/img/ar/quilt-square.jpg"}, "tileCm": 40}'::jsonb),
  ('lakeview-euro-top', 'mattress', 'Lakeview Euro Top', 'Plush feel, sturdy coil core', 'The Lakeview Euro Top is a 14 inch innerspring mattress with a medium-soft feel (4/10). Plush feel, sturdy coil core. Built for Canadian homes and delivered to your door.', 'innerspring', 4, 'Medium-soft', 'soft', array['Innerspring', 'Pillow top']::text[], null, 14, array['Continuous coil support', 'Quilted Euro top', 'Firm perimeter', 'Two-sided handles']::text[], '{"Height": "14 in", "Feel": "Medium-soft (4/10)", "Construction": "Innerspring, Pillow top", "Cover": "Removable, breathable knit", "Warranty": "10 years, made for Canada", "Ships": "Compressed in a box or white glove"}'::jsonb, 4.4, 305, null, '{"base": "#f7f2ea", "accent": "#8a5a8c", "trim": "#e6d8e7"}'::jsonb, '[{"id": "protector", "label": "Waterproof mattress protector", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add protector", "price": 79}]}, {"id": "pillows", "label": "Cooling pillows (pair)", "type": "toggle", "choices": [{"id": "no", "label": "No thanks", "price": 0}, {"id": "yes", "label": "Add 2 pillows", "price": 99}]}, {"id": "foundation", "label": "Foundation", "type": "choice", "choices": [{"id": "none", "label": "None", "price": 0}, {"id": "box", "label": "Box spring, 9 in", "price": 189}, {"id": "low", "label": "Low-profile foundation, 5 in", "price": 169}, {"id": "adjustable", "label": "Adjustable power base", "price": 899}]}]'::jsonb, 10, '{}'::text[], false, 100, '{"on": true, "source": "auto", "mattress": {"topStyle": "euro", "topIn": 3.5}, "tex": {"main": "assets/img/ar/knit-white.jpg", "top": "assets/img/ar/quilt-pillow.jpg"}, "tileCm": 40}'::jsonb),
  ('oakridge-platform', 'bed', 'Oakridge Solid Wood Platform', 'Clean lines in solid hardwood', 'The Oakridge Solid Wood Platform: clean lines in solid hardwood. Fits standard Canadian mattress sizes, ships flat-packed or fully assembled by our delivery team.', 'platform', null, null, null, array['Solid wood']::text[], 'Platform', null, array['Solid oak and birch construction', 'No box spring needed', 'Centre support legs', 'Tool-light assembly']::text[], '{"Style": "Platform", "Materials": "Solid wood", "Finishes": "Natural oak, Walnut, White", "Box spring": "Not required", "Weight capacity": "Up to 700 lb", "Warranty": "5 years"}'::jsonb, 4.8, 264, 'Best seller', '{"base": "#c9a26b", "accent": "#8a6a44", "trim": "#efe3cf"}'::jsonb, '[{"id": "finish", "label": "Finish", "type": "swatch", "choices": [{"id": "natural-oak", "label": "Natural oak", "price": 0, "swatch": "#c9a26b"}, {"id": "walnut", "label": "Walnut", "price": 0, "swatch": "#6b4a33"}, {"id": "white", "label": "White", "price": 0, "swatch": "#f2f0eb"}]}, {"id": "headboard", "label": "Headboard", "type": "choice", "choices": [{"id": "standard", "label": "Standard", "price": 0}, {"id": "tall", "label": "Tall panel", "price": 149}, {"id": "none", "label": "No headboard", "price": -100}]}, {"id": "assembly", "label": "In-room assembly", "type": "toggle", "choices": [{"id": "no", "label": "I''ll assemble it", "price": 0}, {"id": "yes", "label": "Assemble for me", "price": 129}]}, {"id": "mattress-bundle", "label": "Bundle a mattress", "type": "choice", "choices": [{"id": "none", "label": "No mattress", "price": 0}, {"id": "essential-foam", "label": "Essential Foam (save $100)", "price": 499}, {"id": "cloud-nine-hybrid", "label": "Cloud Nine Hybrid (save $150)", "price": 1349}]}]'::jsonb, 5, '{}'::text[], true, 110, '{"on": true, "source": "auto", "frame": {"addW": 4, "addL": 3, "deck": 10, "rail": 5, "solid": false, "head": 40, "headT": 2, "foot": 0, "upper": 0}, "tex": {"finishes": {"natural-oak": "assets/img/ar/oak.jpg", "walnut": "assets/img/ar/walnut.jpg", "white": "assets/img/ar/white-wood.jpg"}}, "tileCm": 60}'::jsonb),
  ('haven-upholstered', 'bed', 'Haven Upholstered Bed', 'Soft channel-tufted headboard', 'The Haven Upholstered Bed: soft channel-tufted headboard. Fits standard Canadian mattress sizes, ships flat-packed or fully assembled by our delivery team.', 'upholstered', null, null, null, array['Upholstered', 'Solid wood']::text[], 'Upholstered', null, array['Performance fabric, easy to clean', 'Channel-tufted 52 in headboard', 'Slatted base, no box spring needed', 'Hidden under-bed clearance of 6 in']::text[], '{"Style": "Upholstered", "Materials": "Upholstered, Solid wood", "Finishes": "Oatmeal linen, Slate grey, Navy velvet, Sage velvet", "Box spring": "Not required", "Weight capacity": "Up to 700 lb", "Warranty": "5 years"}'::jsonb, 4.7, 188, 'New', '{"base": "#d9cdb8", "accent": "#a8987f", "trim": "#f1ebe0"}'::jsonb, '[{"id": "finish", "label": "Finish", "type": "swatch", "choices": [{"id": "oatmeal-linen", "label": "Oatmeal linen", "price": 0, "swatch": "#d9cdb8"}, {"id": "slate-grey", "label": "Slate grey", "price": 0, "swatch": "#6f7782"}, {"id": "navy-velvet", "label": "Navy velvet", "price": 0, "swatch": "#26365e"}, {"id": "sage-velvet", "label": "Sage velvet", "price": 0, "swatch": "#8fa89b"}]}, {"id": "headboard", "label": "Headboard", "type": "choice", "choices": [{"id": "standard", "label": "Standard", "price": 0}, {"id": "tall", "label": "Tall panel", "price": 149}, {"id": "none", "label": "No headboard", "price": -100}]}, {"id": "storage", "label": "Under-bed storage", "type": "choice", "choices": [{"id": "none", "label": "None", "price": 0}, {"id": "drawers", "label": "2 side drawers", "price": 249}, {"id": "lift", "label": "Gas-lift storage", "price": 399}]}, {"id": "assembly", "label": "In-room assembly", "type": "toggle", "choices": [{"id": "no", "label": "I''ll assemble it", "price": 0}, {"id": "yes", "label": "Assemble for me", "price": 129}]}, {"id": "mattress-bundle", "label": "Bundle a mattress", "type": "choice", "choices": [{"id": "none", "label": "No mattress", "price": 0}, {"id": "essential-foam", "label": "Essential Foam (save $100)", "price": 499}, {"id": "cloud-nine-hybrid", "label": "Cloud Nine Hybrid (save $150)", "price": 1349}]}]'::jsonb, 5, '{}'::text[], false, 120, '{"on": true, "source": "auto", "frame": {"addW": 6, "addL": 4, "deck": 12, "rail": 12, "solid": true, "head": 52, "headT": 5, "foot": 0, "upper": 0}, "tex": {"finishes": {"oatmeal-linen": "assets/img/ar/oatmeal-linen.jpg", "slate-grey": "assets/img/ar/slate-grey-linen.jpg", "navy-velvet": "assets/img/ar/navy-velvet.jpg", "sage-velvet": "assets/img/ar/sage-velvet.jpg"}}, "tileCm": 25}'::jsonb),
  ('stowaway-storage', 'bed', 'Stowaway Storage Bed', 'Four deep drawers, zero clutter', 'The Stowaway Storage Bed: four deep drawers, zero clutter. Fits standard Canadian mattress sizes, ships flat-packed or fully assembled by our delivery team.', 'storage', null, null, null, array['Engineered wood', 'Solid wood']::text[], 'Storage', null, array['4 full-extension drawers', 'Soft-close runners', 'Bookcase headboard option', 'Built for small condos']::text[], '{"Style": "Storage", "Materials": "Engineered wood, Solid wood", "Finishes": "White, Walnut, Charcoal", "Box spring": "Not required", "Weight capacity": "Up to 700 lb", "Warranty": "5 years"}'::jsonb, 4.6, 231, 'Space saver', '{"base": "#f2f0eb", "accent": "#b5ada0", "trim": "#e2ddd3"}'::jsonb, '[{"id": "finish", "label": "Finish", "type": "swatch", "choices": [{"id": "white", "label": "White", "price": 0, "swatch": "#f2f0eb"}, {"id": "walnut", "label": "Walnut", "price": 0, "swatch": "#6b4a33"}, {"id": "charcoal", "label": "Charcoal", "price": 0, "swatch": "#3a3d42"}]}, {"id": "headboard", "label": "Headboard", "type": "choice", "choices": [{"id": "standard", "label": "Standard", "price": 0}, {"id": "tall", "label": "Tall panel", "price": 149}, {"id": "none", "label": "No headboard", "price": -100}]}, {"id": "assembly", "label": "In-room assembly", "type": "toggle", "choices": [{"id": "no", "label": "I''ll assemble it", "price": 0}, {"id": "yes", "label": "Assemble for me", "price": 129}]}, {"id": "mattress-bundle", "label": "Bundle a mattress", "type": "choice", "choices": [{"id": "none", "label": "No mattress", "price": 0}, {"id": "essential-foam", "label": "Essential Foam (save $100)", "price": 499}, {"id": "cloud-nine-hybrid", "label": "Cloud Nine Hybrid (save $150)", "price": 1349}]}]'::jsonb, 5, '{}'::text[], true, 130, '{"on": true, "source": "auto", "frame": {"addW": 4, "addL": 3, "deck": 16, "rail": 16, "solid": true, "head": 46, "headT": 3, "foot": 0, "upper": 0}, "tex": {"finishes": {"white": "assets/img/ar/white-wood.jpg", "walnut": "assets/img/ar/walnut.jpg", "charcoal": "assets/img/ar/charcoal-wood.jpg"}}, "tileCm": 60}'::jsonb),
  ('metro-metal', 'bed', 'Metro Metal Bed', 'Industrial frame that lasts', 'The Metro Metal Bed: industrial frame that lasts. Fits standard Canadian mattress sizes, ships flat-packed or fully assembled by our delivery team.', 'metal', null, null, null, array['Metal']::text[], 'Metal', null, array['Powder-coated steel', '14 in under-bed storage space', 'Squeak-free joints', 'Assembles in 20 minutes']::text[], '{"Style": "Metal", "Materials": "Metal", "Finishes": "Matte black, Brushed brass, White", "Box spring": "Not required", "Weight capacity": "Up to 700 lb", "Warranty": "5 years"}'::jsonb, 4.5, 402, 'Great value', '{"base": "#2b2b2e", "accent": "#55575c", "trim": "#e8e6e1"}'::jsonb, '[{"id": "finish", "label": "Finish", "type": "swatch", "choices": [{"id": "matte-black", "label": "Matte black", "price": 0, "swatch": "#1f1f21"}, {"id": "brushed-brass", "label": "Brushed brass", "price": 0, "swatch": "#b8965a"}, {"id": "white", "label": "White", "price": 0, "swatch": "#f2f0eb"}]}, {"id": "assembly", "label": "In-room assembly", "type": "toggle", "choices": [{"id": "no", "label": "I''ll assemble it", "price": 0}, {"id": "yes", "label": "Assemble for me", "price": 129}]}, {"id": "mattress-bundle", "label": "Bundle a mattress", "type": "choice", "choices": [{"id": "none", "label": "No mattress", "price": 0}, {"id": "essential-foam", "label": "Essential Foam (save $100)", "price": 499}, {"id": "cloud-nine-hybrid", "label": "Cloud Nine Hybrid (save $150)", "price": 1349}]}]'::jsonb, 5, '{}'::text[], false, 140, '{"on": true, "source": "auto", "frame": {"addW": 2, "addL": 2, "deck": 14, "rail": 2, "solid": false, "head": 42, "headT": 1, "foot": 22, "upper": 0}, "tex": {"finishes": {"matte-black": "assets/img/ar/matte-black-metal.jpg", "brushed-brass": "assets/img/ar/brushed-brass.jpg", "white": "assets/img/ar/white-metal.jpg"}}, "tileCm": 40}'::jsonb),
  ('glide-adjustable', 'bed', 'Glide Adjustable Base', 'Raise your head and feet at the touch of a button', 'The Glide Adjustable Base: raise your head and feet at the touch of a button. Fits standard Canadian mattress sizes, ships flat-packed or fully assembled by our delivery team.', 'adjustable', null, null, null, array['Metal', 'Upholstered']::text[], 'Adjustable', null, array['Wireless remote with zero-gravity preset', 'Head and foot articulation', 'Under-bed lighting', 'USB charging ports']::text[], '{"Style": "Adjustable", "Materials": "Metal, Upholstered", "Finishes": "Charcoal, Oatmeal linen", "Box spring": "Works with foam and hybrid mattresses", "Weight capacity": "Up to 700 lb", "Warranty": "5 years"}'::jsonb, 4.7, 156, 'Comfort tech', '{"base": "#3a3d42", "accent": "#6f7782", "trim": "#d7d9dc"}'::jsonb, '[{"id": "finish", "label": "Finish", "type": "swatch", "choices": [{"id": "charcoal", "label": "Charcoal", "price": 0, "swatch": "#3a3d42"}, {"id": "oatmeal-linen", "label": "Oatmeal linen", "price": 0, "swatch": "#d9cdb8"}]}, {"id": "assembly", "label": "In-room assembly", "type": "toggle", "choices": [{"id": "no", "label": "I''ll assemble it", "price": 0}, {"id": "yes", "label": "Assemble for me", "price": 129}]}, {"id": "mattress-bundle", "label": "Bundle a mattress", "type": "choice", "choices": [{"id": "none", "label": "No mattress", "price": 0}, {"id": "essential-foam", "label": "Essential Foam (save $100)", "price": 499}, {"id": "cloud-nine-hybrid", "label": "Cloud Nine Hybrid (save $150)", "price": 1349}]}]'::jsonb, 5, '{}'::text[], false, 150, '{"on": true, "source": "auto", "frame": {"addW": 0, "addL": 0, "deck": 15, "rail": 7, "solid": false, "head": 0, "headT": 0, "foot": 0, "upper": 0}, "tex": {"finishes": {"charcoal": "assets/img/ar/charcoal-fabric.jpg", "oatmeal-linen": "assets/img/ar/oatmeal-linen.jpg"}}, "tileCm": 25}'::jsonb),
  ('pine-bunk', 'bed', 'Pinecrest Bunk Bed', 'Twin over twin, built to climb on', 'The Pinecrest Bunk Bed: twin over twin, built to climb on. Fits standard Canadian mattress sizes, ships flat-packed or fully assembled by our delivery team. Double option is a twin over double.', 'bunk-kids', null, null, null, array['Solid wood']::text[], 'Bunk', null, array['Solid pine frame', 'Full-length guard rails', 'Splits into two beds', 'Meets Canadian bunk bed safety rules']::text[], '{"Style": "Bunk", "Materials": "Solid wood", "Finishes": "Natural oak, White", "Box spring": "Not required", "Weight capacity": "Up to 700 lb", "Warranty": "5 years"}'::jsonb, 4.8, 97, 'For kids', '{"base": "#e2c79b", "accent": "#a8875a", "trim": "#f3e7d3"}'::jsonb, '[{"id": "finish", "label": "Finish", "type": "swatch", "choices": [{"id": "natural-oak", "label": "Natural oak", "price": 0, "swatch": "#c9a26b"}, {"id": "white", "label": "White", "price": 0, "swatch": "#f2f0eb"}]}, {"id": "assembly", "label": "In-room assembly", "type": "toggle", "choices": [{"id": "no", "label": "I''ll assemble it", "price": 0}, {"id": "yes", "label": "Assemble for me", "price": 129}]}, {"id": "mattress-bundle", "label": "Bundle a mattress", "type": "choice", "choices": [{"id": "none", "label": "No mattress", "price": 0}, {"id": "essential-foam", "label": "Essential Foam (save $100)", "price": 499}, {"id": "cloud-nine-hybrid", "label": "Cloud Nine Hybrid (save $150)", "price": 1349}]}]'::jsonb, 5, '{}'::text[], false, 160, '{"on": true, "source": "auto", "frame": {"addW": 3, "addL": 3, "deck": 8, "rail": 5, "solid": false, "head": 0, "headT": 0, "foot": 0, "upper": 58}, "tex": {"finishes": {"natural-oak": "assets/img/ar/oak.jpg", "walnut": "assets/img/ar/walnut.jpg", "white": "assets/img/ar/white-wood.jpg"}}, "tileCm": 60}'::jsonb),
  ('nordic-low', 'bed', 'Nordic Low Profile Bed', 'Scandinavian floor-level platform', 'The Nordic Low Profile Bed: scandinavian floor-level platform. Fits standard Canadian mattress sizes, ships flat-packed or fully assembled by our delivery team.', 'platform', null, null, null, array['Solid wood']::text[], 'Platform', null, array['Low 8 in profile', 'Rounded corners', 'Solid birch slats', 'Minimal look for modern rooms']::text[], '{"Style": "Platform", "Materials": "Solid wood", "Finishes": "Natural oak, White, Walnut", "Box spring": "Not required", "Weight capacity": "Up to 700 lb", "Warranty": "5 years"}'::jsonb, 4.6, 143, null, '{"base": "#d8b98c", "accent": "#a0825c", "trim": "#f2e8d8"}'::jsonb, '[{"id": "finish", "label": "Finish", "type": "swatch", "choices": [{"id": "natural-oak", "label": "Natural oak", "price": 0, "swatch": "#c9a26b"}, {"id": "white", "label": "White", "price": 0, "swatch": "#f2f0eb"}, {"id": "walnut", "label": "Walnut", "price": 0, "swatch": "#6b4a33"}]}, {"id": "headboard", "label": "Headboard", "type": "choice", "choices": [{"id": "standard", "label": "Standard", "price": 0}, {"id": "tall", "label": "Tall panel", "price": 149}, {"id": "none", "label": "No headboard", "price": -100}]}, {"id": "assembly", "label": "In-room assembly", "type": "toggle", "choices": [{"id": "no", "label": "I''ll assemble it", "price": 0}, {"id": "yes", "label": "Assemble for me", "price": 129}]}, {"id": "mattress-bundle", "label": "Bundle a mattress", "type": "choice", "choices": [{"id": "none", "label": "No mattress", "price": 0}, {"id": "essential-foam", "label": "Essential Foam (save $100)", "price": 499}, {"id": "cloud-nine-hybrid", "label": "Cloud Nine Hybrid (save $150)", "price": 1349}]}]'::jsonb, 5, '{}'::text[], false, 170, '{"on": true, "source": "auto", "frame": {"addW": 4, "addL": 2, "deck": 7, "rail": 4, "solid": false, "head": 30, "headT": 1.5, "foot": 0, "upper": 0}, "tex": {"finishes": {"natural-oak": "assets/img/ar/oak.jpg", "walnut": "assets/img/ar/walnut.jpg", "white": "assets/img/ar/white-wood.jpg"}}, "tileCm": 60}'::jsonb),
  ('regent-wingback', 'bed', 'Regent Wingback Bed', 'Statement wingback headboard', 'The Regent Wingback Bed: statement wingback headboard. Fits standard Canadian mattress sizes, ships flat-packed or fully assembled by our delivery team.', 'upholstered', null, null, null, array['Upholstered', 'Solid wood']::text[], 'Upholstered', null, array['58 in wingback headboard', 'Nailhead trim', 'Velvet or linen upholstery', 'Reinforced centre rail']::text[], '{"Style": "Upholstered", "Materials": "Upholstered, Solid wood", "Finishes": "Navy velvet, Sage velvet, Slate grey, Oatmeal linen", "Box spring": "Not required", "Weight capacity": "Up to 700 lb", "Warranty": "5 years"}'::jsonb, 4.9, 88, 'Luxury', '{"base": "#26365e", "accent": "#1a2747", "trim": "#c9cfde"}'::jsonb, '[{"id": "finish", "label": "Finish", "type": "swatch", "choices": [{"id": "navy-velvet", "label": "Navy velvet", "price": 0, "swatch": "#26365e"}, {"id": "sage-velvet", "label": "Sage velvet", "price": 0, "swatch": "#8fa89b"}, {"id": "slate-grey", "label": "Slate grey", "price": 0, "swatch": "#6f7782"}, {"id": "oatmeal-linen", "label": "Oatmeal linen", "price": 0, "swatch": "#d9cdb8"}]}, {"id": "storage", "label": "Under-bed storage", "type": "choice", "choices": [{"id": "none", "label": "None", "price": 0}, {"id": "drawers", "label": "2 side drawers", "price": 249}, {"id": "lift", "label": "Gas-lift storage", "price": 399}]}, {"id": "assembly", "label": "In-room assembly", "type": "toggle", "choices": [{"id": "no", "label": "I''ll assemble it", "price": 0}, {"id": "yes", "label": "Assemble for me", "price": 129}]}, {"id": "mattress-bundle", "label": "Bundle a mattress", "type": "choice", "choices": [{"id": "none", "label": "No mattress", "price": 0}, {"id": "essential-foam", "label": "Essential Foam (save $100)", "price": 499}, {"id": "cloud-nine-hybrid", "label": "Cloud Nine Hybrid (save $150)", "price": 1349}]}]'::jsonb, 5, '{}'::text[], false, 180, '{"on": true, "source": "auto", "frame": {"addW": 8, "addL": 5, "deck": 13, "rail": 13, "solid": true, "head": 58, "headT": 6, "foot": 0, "upper": 0}, "tex": {"finishes": {"navy-velvet": "assets/img/ar/navy-velvet.jpg", "sage-velvet": "assets/img/ar/sage-velvet.jpg", "slate-grey": "assets/img/ar/slate-grey-linen.jpg", "oatmeal-linen": "assets/img/ar/oatmeal-linen.jpg"}}, "tileCm": 25}'::jsonb)
on conflict (id) do nothing;

insert into public.product_variants (product_id, size_id, sku, price, compare_at, stock_qty) values
  ('cloud-nine-hybrid', 'twin', 'CLOUD-NINE-HYBRID-T', 899, 1119, 5),
  ('cloud-nine-hybrid', 'twin-xl', 'CLOUD-NINE-HYBRID-TXL', 989, 1239, 4),
  ('cloud-nine-hybrid', 'double', 'CLOUD-NINE-HYBRID-D', 1259, 1569, 6),
  ('cloud-nine-hybrid', 'queen', 'CLOUD-NINE-HYBRID-Q', 1499, 1869, 10),
  ('cloud-nine-hybrid', 'king', 'CLOUD-NINE-HYBRID-K', 1859, 2319, 6),
  ('cloud-nine-hybrid', 'cal-king', 'CLOUD-NINE-HYBRID-CK', 1919, 2399, 3),
  ('northern-rest-memory', 'twin', 'NORTHERN-REST-MEMORY-T', 659, 789, 5),
  ('northern-rest-memory', 'twin-xl', 'NORTHERN-REST-MEMORY-TXL', 729, 869, 4),
  ('northern-rest-memory', 'double', 'NORTHERN-REST-MEMORY-D', 919, 1099, 6),
  ('northern-rest-memory', 'queen', 'NORTHERN-REST-MEMORY-Q', 1099, 1319, 10),
  ('northern-rest-memory', 'king', 'NORTHERN-REST-MEMORY-K', 1359, 1629, 6),
  ('northern-rest-memory', 'cal-king', 'NORTHERN-REST-MEMORY-CK', 1409, 1689, 3),
  ('maple-latex-natural', 'twin', 'MAPLE-LATEX-NATURAL-T', 1319, 1519, 5),
  ('maple-latex-natural', 'twin-xl', 'MAPLE-LATEX-NATURAL-TXL', 1449, 1669, 4),
  ('maple-latex-natural', 'double', 'MAPLE-LATEX-NATURAL-D', 1849, 2129, 6),
  ('maple-latex-natural', 'queen', 'MAPLE-LATEX-NATURAL-Q', 2199, 2529, 10),
  ('maple-latex-natural', 'king', 'MAPLE-LATEX-NATURAL-K', 2729, 3139, 6),
  ('maple-latex-natural', 'cal-king', 'MAPLE-LATEX-NATURAL-CK', 2809, 3229, 3),
  ('true-north-firm', 'twin', 'TRUE-NORTH-FIRM-T', 539, 649, 5),
  ('true-north-firm', 'twin-xl', 'TRUE-NORTH-FIRM-TXL', 589, 709, 4),
  ('true-north-firm', 'double', 'TRUE-NORTH-FIRM-D', 759, 909, 6),
  ('true-north-firm', 'queen', 'TRUE-NORTH-FIRM-Q', 899, 1079, 10),
  ('true-north-firm', 'king', 'TRUE-NORTH-FIRM-K', 1109, 1329, 6),
  ('true-north-firm', 'cal-king', 'TRUE-NORTH-FIRM-CK', 1149, 1379, 3),
  ('aurora-pillow-top', 'twin', 'AURORA-PILLOW-TOP-T', 1079, 1349, 5),
  ('aurora-pillow-top', 'twin-xl', 'AURORA-PILLOW-TOP-TXL', 1189, 1489, 4),
  ('aurora-pillow-top', 'double', 'AURORA-PILLOW-TOP-D', 1509, 1889, 6),
  ('aurora-pillow-top', 'queen', 'AURORA-PILLOW-TOP-Q', 1799, 2249, 10),
  ('aurora-pillow-top', 'king', 'AURORA-PILLOW-TOP-K', 2229, 2789, 6),
  ('aurora-pillow-top', 'cal-king', 'AURORA-PILLOW-TOP-CK', 2299, 2869, 3),
  ('frost-cool-gel', 'twin', 'FROST-COOL-GEL-T', 779, 929, 5),
  ('frost-cool-gel', 'twin-xl', 'FROST-COOL-GEL-TXL', 859, 1029, 4),
  ('frost-cool-gel', 'double', 'FROST-COOL-GEL-D', 1089, 1309, 6),
  ('frost-cool-gel', 'queen', 'FROST-COOL-GEL-Q', 1299, 1559, 10),
  ('frost-cool-gel', 'king', 'FROST-COOL-GEL-K', 1609, 1929, 6),
  ('frost-cool-gel', 'cal-king', 'FROST-COOL-GEL-CK', 1659, 1989, 3),
  ('little-dreamer-kids', 'twin', 'LITTLE-DREAMER-KIDS-T', 419, 479, 5),
  ('little-dreamer-kids', 'twin-xl', 'LITTLE-DREAMER-KIDS-TXL', 459, 529, 4),
  ('little-dreamer-kids', 'double', 'LITTLE-DREAMER-KIDS-D', 589, 679, 6),
  ('harbour-hybrid-plus', 'twin', 'HARBOUR-HYBRID-PLUS-T', 1199, 1439, 5),
  ('harbour-hybrid-plus', 'twin-xl', 'HARBOUR-HYBRID-PLUS-TXL', 1319, 1579, 4),
  ('harbour-hybrid-plus', 'double', 'HARBOUR-HYBRID-PLUS-D', 1679, 2009, 6),
  ('harbour-hybrid-plus', 'queen', 'HARBOUR-HYBRID-PLUS-Q', 1999, 2399, 10),
  ('harbour-hybrid-plus', 'king', 'HARBOUR-HYBRID-PLUS-K', 2479, 2969, 6),
  ('harbour-hybrid-plus', 'cal-king', 'HARBOUR-HYBRID-PLUS-CK', 2559, 3069, 3),
  ('essential-foam', 'twin', 'ESSENTIAL-FOAM-T', 359, 429, 5),
  ('essential-foam', 'twin-xl', 'ESSENTIAL-FOAM-TXL', 399, 479, 4),
  ('essential-foam', 'double', 'ESSENTIAL-FOAM-D', 499, 599, 6),
  ('essential-foam', 'queen', 'ESSENTIAL-FOAM-Q', 599, 719, 10),
  ('essential-foam', 'king', 'ESSENTIAL-FOAM-K', 739, 889, 6),
  ('essential-foam', 'cal-king', 'ESSENTIAL-FOAM-CK', 769, 919, 3),
  ('lakeview-euro-top', 'twin', 'LAKEVIEW-EURO-TOP-T', 719, 859, 5),
  ('lakeview-euro-top', 'twin-xl', 'LAKEVIEW-EURO-TOP-TXL', 789, 949, 4),
  ('lakeview-euro-top', 'double', 'LAKEVIEW-EURO-TOP-D', 1009, 1209, 6),
  ('lakeview-euro-top', 'queen', 'LAKEVIEW-EURO-TOP-Q', 1199, 1439, 10),
  ('lakeview-euro-top', 'king', 'LAKEVIEW-EURO-TOP-K', 1489, 1789, 6),
  ('lakeview-euro-top', 'cal-king', 'LAKEVIEW-EURO-TOP-CK', 1529, 1829, 3),
  ('oakridge-platform', 'twin', 'OAKRIDGE-PLATFORM-T', 659, 759, 5),
  ('oakridge-platform', 'twin-xl', 'OAKRIDGE-PLATFORM-TXL', 729, 839, 4),
  ('oakridge-platform', 'double', 'OAKRIDGE-PLATFORM-D', 919, 1059, 6),
  ('oakridge-platform', 'queen', 'OAKRIDGE-PLATFORM-Q', 1099, 1259, 10),
  ('oakridge-platform', 'king', 'OAKRIDGE-PLATFORM-K', 1359, 1559, 6),
  ('oakridge-platform', 'cal-king', 'OAKRIDGE-PLATFORM-CK', 1409, 1619, 3),
  ('haven-upholstered', 'twin', 'HAVEN-UPHOLSTERED-T', 779, 929, 5),
  ('haven-upholstered', 'twin-xl', 'HAVEN-UPHOLSTERED-TXL', 859, 1029, 4),
  ('haven-upholstered', 'double', 'HAVEN-UPHOLSTERED-D', 1089, 1309, 6),
  ('haven-upholstered', 'queen', 'HAVEN-UPHOLSTERED-Q', 1299, 1559, 10),
  ('haven-upholstered', 'king', 'HAVEN-UPHOLSTERED-K', 1609, 1929, 6),
  ('haven-upholstered', 'cal-king', 'HAVEN-UPHOLSTERED-CK', 1659, 1989, 3),
  ('stowaway-storage', 'twin', 'STOWAWAY-STORAGE-T', 839, 1009, 5),
  ('stowaway-storage', 'twin-xl', 'STOWAWAY-STORAGE-TXL', 919, 1099, 4),
  ('stowaway-storage', 'double', 'STOWAWAY-STORAGE-D', 1179, 1409, 6),
  ('stowaway-storage', 'queen', 'STOWAWAY-STORAGE-Q', 1399, 1679, 10),
  ('stowaway-storage', 'king', 'STOWAWAY-STORAGE-K', 1729, 2069, 6),
  ('stowaway-storage', 'cal-king', 'STOWAWAY-STORAGE-CK', 1789, 2149, 3),
  ('metro-metal', 'twin', 'METRO-METAL-T', 329, 389, 5),
  ('metro-metal', 'twin-xl', 'METRO-METAL-TXL', 359, 429, 4),
  ('metro-metal', 'double', 'METRO-METAL-D', 459, 549, 6),
  ('metro-metal', 'queen', 'METRO-METAL-Q', 549, 659, 10),
  ('metro-metal', 'king', 'METRO-METAL-K', 679, 809, 6),
  ('metro-metal', 'cal-king', 'METRO-METAL-CK', 699, 839, 3),
  ('glide-adjustable', 'twin-xl', 'GLIDE-ADJUSTABLE-TXL', 989, 1239, 4),
  ('glide-adjustable', 'double', 'GLIDE-ADJUSTABLE-D', 1259, 1569, 6),
  ('glide-adjustable', 'queen', 'GLIDE-ADJUSTABLE-Q', 1499, 1869, 10),
  ('glide-adjustable', 'king', 'GLIDE-ADJUSTABLE-K', 1859, 2319, 6),
  ('glide-adjustable', 'cal-king', 'GLIDE-ADJUSTABLE-CK', 1919, 2399, 3),
  ('pine-bunk', 'twin', 'PINE-BUNK-T', 599, 689, 5),
  ('pine-bunk', 'double', 'PINE-BUNK-D', 839, 959, 6),
  ('nordic-low', 'twin', 'NORDIC-LOW-T', 539, 619, 5),
  ('nordic-low', 'twin-xl', 'NORDIC-LOW-TXL', 589, 679, 4),
  ('nordic-low', 'double', 'NORDIC-LOW-D', 759, 869, 6),
  ('nordic-low', 'queen', 'NORDIC-LOW-Q', 899, 1029, 10),
  ('nordic-low', 'king', 'NORDIC-LOW-K', 1109, 1279, 6),
  ('nordic-low', 'cal-king', 'NORDIC-LOW-CK', 1149, 1319, 3),
  ('regent-wingback', 'twin', 'REGENT-WINGBACK-T', 1019, 1219, 0),
  ('regent-wingback', 'twin-xl', 'REGENT-WINGBACK-TXL', 1119, 1339, 0),
  ('regent-wingback', 'double', 'REGENT-WINGBACK-D', 1429, 1709, 0),
  ('regent-wingback', 'queen', 'REGENT-WINGBACK-Q', 1699, 2039, 0),
  ('regent-wingback', 'king', 'REGENT-WINGBACK-K', 2109, 2529, 0),
  ('regent-wingback', 'cal-king', 'REGENT-WINGBACK-CK', 2169, 2599, 0)
on conflict (product_id, size_id) do nothing;

insert into public.promo_codes (code, type, value, label, min_subtotal) values
  ('SLEEP10', 'percent', 10, '10% off', null),
  ('WELCOME50', 'amount', 50, '$50 off', 500)
on conflict (code) do nothing;

insert into public.site_settings (key, value, is_public, description) values
  ('store', '{"name": "Call Away Mattress & Furniture", "legalName": "Call Away Mattress & Furniture Inc.", "tagline": "Better sleep, one call away. Canadian-sized mattresses and beds, delivered to your door.", "phone": "1-800-555-0199", "email": "hello@callawaymattress.ca", "address": "123 Sleepwell Avenue, Unit 4", "city": "Toronto", "province": "ON", "postal": "M5V 1A1", "showroomName": "Call Away Mattress & Furniture Showroom", "hours": "Mon to Sat, 10 am to 8 pm · Sun, 11 am to 6 pm", "taxProvince": "ON", "timezone": "America/Toronto", "footerNote": "Demo storefront. No real payments are taken."}'::jsonb, true, 'Store name, contact details, showroom address and hours'),
  ('whatsapp', '{"enabled": false, "phone": "", "message": "Hi! I have a question about a mattress."}'::jsonb, true, 'Floating WhatsApp chat button on the website'),
  ('announcement', '{"enabled": true, "text": "Every Canadian size, Twin to California King · Delivery across Canada", "showPhone": true}'::jsonb, true, 'Thin bar at the top of every page'),
  ('shipping', '{"standardFee": 79, "whiteGlove": 149, "removal": 59}'::jsonb, true, 'Delivery fees in CAD (remote surcharges are set per province)'),
  ('home', '{"hero": {"eyebrow": "Canadian sleep store", "title": "Better sleep is just one call away.", "lead": "Mattresses and beds in every Canadian size, from Twin to California King. Pick your feel, choose your frame, and we deliver it to your bedroom.", "primaryLabel": "Shop mattresses", "primaryLink": "shop.html?type=mattress", "secondaryLabel": "Browse beds", "secondaryLink": "shop.html?type=bed", "proof": "4.8 from 6,000+ reviews", "productId": "haven-upholstered"}, "floatCards": [{"title": "Every Canadian size", "text": "Twin to California King"}, {"title": "10-year warranty", "text": "On every mattress"}], "trust": [{"title": "Delivery across Canada", "text": "Booked at a time that suits you"}, {"title": "Every Canadian size", "text": "Twin to California King"}, {"title": "10-year warranty", "text": "On every mattress"}, {"title": "Real sleep experts", "text": "Call 1-800-555-0199"}], "featuredTitle": "Best sellers this season", "reviews": [{"quote": "Ordered a Queen Cloud Nine on Tuesday, it was set up in our bedroom by Saturday. Best sleep I''ve had in years.", "name": "Priya S.", "location": "Mississauga, ON", "rating": 5}, {"quote": "The team helped me pick a firm mattress over the phone and took my old one away. No hassle at all.", "name": "Daniel M.", "location": "Calgary, AB", "rating": 5}, {"quote": "Got the Stowaway storage bed for our condo. Four big drawers and it looks great. Assembly service was worth it.", "name": "Amélie T.", "location": "Montréal, QC", "rating": 5}], "visit": {"title": "Try before you buy", "text": "Lie down on every mattress in our showroom, or call and a sleep expert will help you choose. We deliver anywhere in Canada."}, "faq": [{"q": "How much is delivery?", "a": "Standard delivery is $79 per order. White glove delivery (we carry it in, set it up and take the packaging) is $149. Remote surcharges apply in Yukon, the Northwest Territories and Nunavut."}, {"q": "Which size should I choose?", "a": "Queen suits most couples, King gives more room, and California King is best for tall sleepers. See the size guide for every Canadian size in inches and centimetres, or call us for advice."}, {"q": "Can you take my old mattress away?", "a": "Yes. Add old mattress removal at checkout for $59 and our team will take it to be recycled responsibly."}, {"q": "Do I need a box spring?", "a": "Our platform, storage, upholstered and metal beds have slatted bases and don''t need a box spring. If you''re using an older frame, add a foundation on the mattress page."}, {"q": "What''s the warranty?", "a": "Every mattress has a 10-year warranty and every bed frame has 5 years, covering manufacturing defects."}], "newsletter": {"title": "Get $50 off your first order", "text": "Join our list for sleep tips and sale alerts. Use code WELCOME50 on orders over $500."}}'::jsonb, true, 'Home page text'),
  ('pos', '{"paymentMethods": ["cash", "debit", "credit", "e-transfer", "financing", "gift-card"], "receiptFooter": "Thank you for shopping at Call Away Mattress & Furniture. Keep this receipt for your warranty.", "maxDiscountPercentStaff": 15}'::jsonb, false, 'Point of sale options (staff only)')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- 9. MAKE YOURSELF ADMIN
--    After creating your user in Authentication > Users, run this line
--    with your own email (remove the two dashes first):
-- ---------------------------------------------------------------------
-- update public.profiles set role = 'admin' where email = 'you@example.com';

-- Tell the API to pick up the new tables and functions right away.
notify pgrst, 'reload schema';
