-- Call Away Mattress & Furniture: let shoppers choose how many pillows.
-- Run this once in the Supabase SQL editor. Safe to run again.
--
-- 1. Adds a new option type, "Add-on with quantity": the shopper taps
--    "Add pillows" and then picks 1, 2, 3 ... pillows, charged per pillow.
-- 2. Turns every existing "Cooling pillows (pair) / Add 2 pillows" option into
--    "Cooling pillows" at half the pair price each (a $99 pair becomes $49.50
--    a pillow, so 2 pillows still cost $99). Change the price, the most a
--    shopper can add, or the wording in Admin > Products > Options and add-ons.
-- 3. Updates the order price check so website orders and POS sales charge
--    the chosen number of pillows. Old carts that had "Add 2 pillows" keep 2.

-- Item pricing used by place_order and pos_checkout (same as supabase/tools/sales.sql).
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

-- Convert the pillow pair add-on into a quantity add-on, keeping the option's place in the list.
update public.products p
   set options = (
     select jsonb_agg(
              case when o ->> 'id' = 'pillows' and coalesce(o ->> 'type', '') <> 'quantity' then
                jsonb_build_object(
                  'id', 'pillows',
                  'label', coalesce(nullif(trim(regexp_replace(o ->> 'label', '\s*\(pair\)', '', 'i')), ''), 'Cooling pillows'),
                  'type', 'quantity',
                  'price', round(coalesce((select max((c ->> 'price')::numeric) from jsonb_array_elements(coalesce(o -> 'choices', '[]'::jsonb)) c), 99) / 2, 2),
                  'unit', 'pillow', 'unitPlural', 'pillows', 'addLabel', 'Add pillows', 'max', 10, 'startQty', 2,
                  'choices', '[]'::jsonb)
              else o end
              order by t.ord)
       from jsonb_array_elements(p.options) with ordinality as t(o, ord)),
       updated_at = now()
 where exists (select 1 from jsonb_array_elements(p.options) o
               where o ->> 'id' = 'pillows' and coalesce(o ->> 'type', '') <> 'quantity');

-- Check: every product with pillows and how they are priced now.
select id, name, o ->> 'label' as option, o ->> 'type' as type, o ->> 'price' as price_each, o ->> 'max' as most
  from public.products, jsonb_array_elements(options) o
 where o ->> 'id' = 'pillows'
 order by name;
