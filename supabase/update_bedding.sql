-- Call Away Mattress & Furniture: "Bedding & accessories" product type.
-- Run this once in the Supabase SQL editor. Safe to run again.
--
-- Lets you sell bedsheets, pillows, protectors, duvets and similar items
-- alongside mattresses and beds. After running it, choose
-- "Bedding & accessories" as the type in Admin > Categories and Products.

do $$
declare r record;
begin
  -- Drop the old "mattress or bed only" checks, whatever they were named.
  for r in
    select con.conname, rel.relname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace ns on ns.oid = rel.relnamespace
    where ns.nspname = 'public' and con.contype = 'c'
      and ((rel.relname = 'categories' and pg_get_constraintdef(con.oid) ilike '%product_type%')
        or (rel.relname = 'products' and pg_get_constraintdef(con.oid) ilike '%type%' and pg_get_constraintdef(con.oid) ilike '%mattress%'))
  loop
    execute format('alter table public.%I drop constraint %I', r.relname, r.conname);
  end loop;
end $$;

alter table public.categories add constraint categories_product_type_check check (product_type in ('mattress', 'bed', 'bedding'));
alter table public.products   add constraint products_type_check          check (type in ('mattress', 'bed', 'bedding'));

-- Starter categories (hidden from the shop until they have products). Rename or delete them freely.
insert into public.categories (id, name, product_type, description, sort_order) values
  ('bedsheets',  'Bedsheets',           'bedding', 'Fitted and flat sheet sets in every Canadian size.', 200),
  ('pillows',    'Pillows',             'bedding', 'Memory foam, latex and down-alternative pillows.', 210),
  ('protectors', 'Mattress protectors', 'bedding', 'Waterproof, breathable protection for your mattress.', 220)
on conflict (id) do nothing;

-- Ask the API to pick up the change straight away.
notify pgrst, 'reload schema';
