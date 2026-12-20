-- Call Away Mattress: Sales and offers update (sale prices on products, categories or the whole store).
-- Run this once in the Supabase SQL editor if you already ran setup.sql before. Safe to run again.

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
  v_raw text; v_n int; v_max int;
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
    -- Add-on with a quantity (e.g. pillows): the value is how many, charged at "price" each.
    if opt ->> 'type' = 'quantity' then
      v_raw := coalesce(p_options, '{}'::jsonb) ->> (opt ->> 'id');
      v_max := least(99, greatest(1, coalesce(nullif(opt ->> 'max', '')::int, 10)));
      v_n := case when v_raw is null or v_raw in ('', 'no', 'none') then 0
                  when v_raw = 'yes' then least(2, v_max)          -- carts from before: "yes" was the pillow pair
                  when v_raw ~ '^[0-9]{1,3}$' then v_raw::int end;
      if v_n is null or v_n > v_max then
        raise exception 'Choose up to % % with %.', v_max, coalesce(nullif(opt ->> 'unitPlural', ''), coalesce(nullif(opt ->> 'unit', ''), 'item') || 's'), prod.name using errcode = 'P0001';
      end if;
      if v_n > 0 then
        v_add := v_add + v_n * coalesce((opt ->> 'price')::numeric, 0);
        v_txt := v_txt || ((opt ->> 'label') || ': ' || v_n || ' ' ||
                 case when v_n = 1 then coalesce(nullif(opt ->> 'unit', ''), 'item')
                      else coalesce(nullif(opt ->> 'unitPlural', ''), coalesce(nullif(opt ->> 'unit', ''), 'item') || 's') end);
      end if;
      continue;
    end if;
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
