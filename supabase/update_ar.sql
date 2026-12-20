-- Call Away Mattress & Furniture: "View in your room" (3D and augmented reality).
-- Run this once in the Supabase SQL editor. Safe to run again.
--
-- 1. Adds the 3D/AR settings column to products and sends it to the website.
-- 2. Fills in measurements and material photos for the catalog products, only where a
--    product has no AR settings yet, so changes made in the admin are never overwritten.
-- Then edit any product in Admin > Products > "View in your room (3D & AR)".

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

-- AR settings for the catalog products (generated from assets/js/data/catalog.json by build_setup.py).
update public.products set ar_model = '{"on": true, "source": "auto", "mattress": {"topStyle": "euro", "topIn": 3}, "tex": {"main": "assets/img/ar/knit-grey.jpg", "top": "assets/img/ar/quilt-wave.jpg"}, "tileCm": 40}'::jsonb where id = 'cloud-nine-hybrid' and ar_model is null;
update public.products set ar_model = '{"on": true, "source": "auto", "mattress": {"topStyle": "tight", "topIn": 2.5}, "tex": {"main": "assets/img/ar/knit-white.jpg", "top": "assets/img/ar/quilt-square.jpg"}, "tileCm": 40}'::jsonb where id = 'northern-rest-memory' and ar_model is null;
update public.products set ar_model = '{"on": true, "source": "auto", "mattress": {"topStyle": "tight", "topIn": 2}, "tex": {"main": "assets/img/ar/organic-cotton.jpg", "top": "assets/img/ar/quilt-square.jpg"}, "tileCm": 40}'::jsonb where id = 'maple-latex-natural' and ar_model is null;
update public.products set ar_model = '{"on": true, "source": "auto", "mattress": {"topStyle": "tight", "topIn": 2}, "tex": {"main": "assets/img/ar/knit-white.jpg", "top": "assets/img/ar/quilt-diamond.jpg"}, "tileCm": 40}'::jsonb where id = 'true-north-firm' and ar_model is null;
update public.products set ar_model = '{"on": true, "source": "auto", "mattress": {"topStyle": "pillow", "topIn": 4}, "tex": {"main": "assets/img/ar/knit-white.jpg", "top": "assets/img/ar/quilt-pillow.jpg"}, "tileCm": 40}'::jsonb where id = 'aurora-pillow-top' and ar_model is null;
update public.products set ar_model = '{"on": true, "source": "auto", "mattress": {"topStyle": "tight", "topIn": 2.5}, "tex": {"main": "assets/img/ar/knit-grey.jpg", "top": "assets/img/ar/quilt-wave.jpg"}, "tileCm": 40}'::jsonb where id = 'frost-cool-gel' and ar_model is null;
update public.products set ar_model = '{"on": true, "source": "auto", "mattress": {"topStyle": "tight", "topIn": 1.5}, "tex": {"main": "assets/img/ar/knit-white.jpg", "top": "assets/img/ar/quilt-square.jpg"}, "tileCm": 40}'::jsonb where id = 'little-dreamer-kids' and ar_model is null;
update public.products set ar_model = '{"on": true, "source": "auto", "mattress": {"topStyle": "euro", "topIn": 3}, "tex": {"main": "assets/img/ar/knit-grey.jpg", "top": "assets/img/ar/quilt-diamond.jpg"}, "tileCm": 40}'::jsonb where id = 'harbour-hybrid-plus' and ar_model is null;
update public.products set ar_model = '{"on": true, "source": "auto", "mattress": {"topStyle": "tight", "topIn": 1.5}, "tex": {"main": "assets/img/ar/knit-white.jpg", "top": "assets/img/ar/quilt-square.jpg"}, "tileCm": 40}'::jsonb where id = 'essential-foam' and ar_model is null;
update public.products set ar_model = '{"on": true, "source": "auto", "mattress": {"topStyle": "euro", "topIn": 3.5}, "tex": {"main": "assets/img/ar/knit-white.jpg", "top": "assets/img/ar/quilt-pillow.jpg"}, "tileCm": 40}'::jsonb where id = 'lakeview-euro-top' and ar_model is null;
update public.products set ar_model = '{"on": true, "source": "auto", "frame": {"addW": 4, "addL": 3, "deck": 10, "rail": 5, "solid": false, "head": 40, "headT": 2, "foot": 0, "upper": 0}, "tex": {"finishes": {"natural-oak": "assets/img/ar/oak.jpg", "walnut": "assets/img/ar/walnut.jpg", "white": "assets/img/ar/white-wood.jpg"}}, "tileCm": 60}'::jsonb where id = 'oakridge-platform' and ar_model is null;
update public.products set ar_model = '{"on": true, "source": "auto", "frame": {"addW": 6, "addL": 4, "deck": 12, "rail": 12, "solid": true, "head": 52, "headT": 5, "foot": 0, "upper": 0}, "tex": {"finishes": {"oatmeal-linen": "assets/img/ar/oatmeal-linen.jpg", "slate-grey": "assets/img/ar/slate-grey-linen.jpg", "navy-velvet": "assets/img/ar/navy-velvet.jpg", "sage-velvet": "assets/img/ar/sage-velvet.jpg"}}, "tileCm": 25}'::jsonb where id = 'haven-upholstered' and ar_model is null;
update public.products set ar_model = '{"on": true, "source": "auto", "frame": {"addW": 4, "addL": 3, "deck": 16, "rail": 16, "solid": true, "head": 46, "headT": 3, "foot": 0, "upper": 0}, "tex": {"finishes": {"white": "assets/img/ar/white-wood.jpg", "walnut": "assets/img/ar/walnut.jpg", "charcoal": "assets/img/ar/charcoal-wood.jpg"}}, "tileCm": 60}'::jsonb where id = 'stowaway-storage' and ar_model is null;
update public.products set ar_model = '{"on": true, "source": "auto", "frame": {"addW": 2, "addL": 2, "deck": 14, "rail": 2, "solid": false, "head": 42, "headT": 1, "foot": 22, "upper": 0}, "tex": {"finishes": {"matte-black": "assets/img/ar/matte-black-metal.jpg", "brushed-brass": "assets/img/ar/brushed-brass.jpg", "white": "assets/img/ar/white-metal.jpg"}}, "tileCm": 40}'::jsonb where id = 'metro-metal' and ar_model is null;
update public.products set ar_model = '{"on": true, "source": "auto", "frame": {"addW": 0, "addL": 0, "deck": 15, "rail": 7, "solid": false, "head": 0, "headT": 0, "foot": 0, "upper": 0}, "tex": {"finishes": {"charcoal": "assets/img/ar/charcoal-fabric.jpg", "oatmeal-linen": "assets/img/ar/oatmeal-linen.jpg"}}, "tileCm": 25}'::jsonb where id = 'glide-adjustable' and ar_model is null;
update public.products set ar_model = '{"on": true, "source": "auto", "frame": {"addW": 3, "addL": 3, "deck": 8, "rail": 5, "solid": false, "head": 0, "headT": 0, "foot": 0, "upper": 58}, "tex": {"finishes": {"natural-oak": "assets/img/ar/oak.jpg", "walnut": "assets/img/ar/walnut.jpg", "white": "assets/img/ar/white-wood.jpg"}}, "tileCm": 60}'::jsonb where id = 'pine-bunk' and ar_model is null;
update public.products set ar_model = '{"on": true, "source": "auto", "frame": {"addW": 4, "addL": 2, "deck": 7, "rail": 4, "solid": false, "head": 30, "headT": 1.5, "foot": 0, "upper": 0}, "tex": {"finishes": {"natural-oak": "assets/img/ar/oak.jpg", "walnut": "assets/img/ar/walnut.jpg", "white": "assets/img/ar/white-wood.jpg"}}, "tileCm": 60}'::jsonb where id = 'nordic-low' and ar_model is null;
update public.products set ar_model = '{"on": true, "source": "auto", "frame": {"addW": 8, "addL": 5, "deck": 13, "rail": 13, "solid": true, "head": 58, "headT": 6, "foot": 0, "upper": 0}, "tex": {"finishes": {"navy-velvet": "assets/img/ar/navy-velvet.jpg", "sage-velvet": "assets/img/ar/sage-velvet.jpg", "slate-grey": "assets/img/ar/slate-grey-linen.jpg", "oatmeal-linen": "assets/img/ar/oatmeal-linen.jpg"}}, "tileCm": 25}'::jsonb where id = 'regent-wingback' and ar_model is null;

-- Ask the API to pick up the change straight away.
notify pgrst, 'reload schema';
