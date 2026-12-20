-- Call Away Mattress & Furniture: "View in your room" (3D and augmented reality).
-- Run this once in the Supabase SQL editor. Safe to run again.
--
-- Adds a 3D model setting to every product and sends it to the website.
-- Mattresses and beds already get an automatic true-size AR preview on the
-- product page without this. After running it, Admin > Products > (product) >
-- "3D & AR" lets you upload a real 3D model (.glb, plus .usdz for iPhone) or
-- switch the preview off for a product.

alter table public.products add column if not exists ar_model jsonb;
comment on column public.products.ar_model is 'View in your room (3D/AR): on, source, glb, usdz, sizeId, mattress, frame, tex, tileCm (see assets/js/ar.js); null = automatic';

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

grant execute on function public.get_storefront() to anon, authenticated;

-- Ask the API to pick up the change straight away.
notify pgrst, 'reload schema';
