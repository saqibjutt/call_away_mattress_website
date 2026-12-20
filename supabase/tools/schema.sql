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
