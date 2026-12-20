"""Builds supabase/setup.sql = schema.sql + seed data taken from the current site.

Usage (from the repo root):  python3 supabase/tools/build_setup.py
Seed rows use ON CONFLICT DO NOTHING, so re-running the SQL never overwrites
changes made in the admin panel.
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
catalog = json.loads((ROOT / 'assets/js/data/catalog.json').read_text())
schema = (ROOT / 'supabase/tools/schema.sql').read_text()
phase3 = (ROOT / 'supabase/tools/phase3.sql').read_text()
payments = (ROOT / 'supabase/tools/payments.sql').read_text()
sales = (ROOT / 'supabase/tools/sales.sql').read_text()
staff = (ROOT / 'supabase/tools/staff.sql').read_text()


def q(v):
    """SQL literal."""
    if v is None:
        return 'null'
    if isinstance(v, bool):
        return 'true' if v else 'false'
    if isinstance(v, (int, float)):
        return repr(v)
    return "'" + str(v).replace("'", "''") + "'"


def j(v):
    return q(json.dumps(v, ensure_ascii=False)) + '::jsonb'


def arr(v):
    return 'array[' + ', '.join(q(x) for x in v) + ']::text[]' if v else "'{}'::text[]"


def slug(s):
    out = ''.join(c.lower() if c.isalnum() else '-' for c in s)
    while '--' in out:
        out = out.replace('--', '-')
    return out.strip('-')


SIZE_CODES = {'twin': 'T', 'twin-xl': 'TXL', 'double': 'D', 'queen': 'Q', 'king': 'K', 'cal-king': 'CK'}
# Opening stock per size (placeholder counts; change them in Admin > Inventory).
OPENING_STOCK = {'twin': 5, 'twin-xl': 4, 'double': 6, 'queen': 10, 'king': 6, 'cal-king': 3}

out = [schema, phase3, payments, sales, staff, '\n-- ---------------------------------------------------------------------',
       '-- 8. SEED DATA (current website content; only inserted if missing)',
       '-- ---------------------------------------------------------------------\n']

# Sizes
rows = []
for i, s in enumerate(catalog['sizes']):
    rows.append(f"({q(s['id'])}, {q(s['label'])}, {q(SIZE_CODES.get(s['id'], s['id'].upper()))}, {s['inches'][0]}, {s['inches'][1]}, "
                f"{s['cm'][0]}, {s['cm'][1]}, {q(s.get('note'))}, {i + 1})")
out.append('insert into public.sizes (id, label, code, width_in, length_in, width_cm, length_cm, note, sort_order) values\n  '
           + ',\n  '.join(rows) + '\non conflict (id) do nothing;\n')

# Provinces
remote = catalog['shipping'].get('remoteSurcharge', {})
rows = []
for i, p in enumerate(catalog['provinces']):
    rows.append(f"({q(p['code'])}, {q(p['name'])}, {j(p['taxes'])}, {remote.get(p['code'], 0)}, {i + 1})")
out.append('insert into public.provinces (code, name, taxes, remote_surcharge, sort_order) values\n  '
           + ',\n  '.join(rows) + '\non conflict (code) do nothing;\n')

# Categories (from product categories, in catalog order)
cats = []
for p in catalog['products']:
    if p['category'] not in [c[0] for c in cats]:
        cats.append((p['category'], p['type']))
CAT_DESC = {
    'Hybrid': 'Pocket coils with comfort foam layers.',
    'Memory foam': 'Contouring, pressure-relieving foam.',
    'Latex': 'Natural, bouncy and breathable latex.',
    'Innerspring': 'Classic coil support with a traditional feel.',
    'Kids': 'Mattresses sized and built for growing kids.',
    'Platform': 'Low-profile frames with slatted bases. No box spring needed.',
    'Upholstered': 'Soft fabric frames and headboards.',
    'Storage': 'Beds with drawers or lift-up storage.',
    'Metal': 'Strong, simple steel frames.',
    'Adjustable': 'Power bases that raise head and feet.',
    'Bunk & kids': 'Bunk beds and frames for kids\' rooms.',
}
rows = [f"({q(slug(name))}, {q(name)}, {q(t)}, {q(CAT_DESC.get(name))}, {i + 1})" for i, (name, t) in enumerate(cats)]
out.append('insert into public.categories (id, name, product_type, description, sort_order) values\n  '
           + ',\n  '.join(rows) + '\non conflict (id) do nothing;\n')

# Products and variants
FEATURED = ['cloud-nine-hybrid', 'maple-latex-natural', 'oakridge-platform', 'stowaway-storage']
prow, vrow = [], []
for i, p in enumerate(catalog['products']):
    prow.append('(' + ', '.join([
        q(p['id']), q(p['type']), q(p['name']), q(p['tagline']), q(p['description']), q(slug(p['category'])),
        q(p.get('firmness')), q(p.get('firmnessLabel')), q(p.get('firmnessGroup')), arr(p.get('materials', [])),
        q(p.get('style')), q(p.get('height')), arr(p.get('features', [])), j(p.get('specs', {})),
        q(p.get('rating', 0)), q(p.get('reviewCount', 0)), q(p.get('badge')), j(p['colors']), j(p.get('options', [])),
        q(p.get('warrantyYears')), arr(p.get('images', [])), q(p['id'] in FEATURED), str((i + 1) * 10),
        j(p['arModel']) if p.get('arModel') else 'null',
    ]) + ')')
    for sid in p['sizes']:
        stock = OPENING_STOCK.get(sid, 4) if p.get('inStock', True) else 0
        sku = p['id'].upper() + '-' + SIZE_CODES.get(sid, sid.upper())
        vrow.append(f"({q(p['id'])}, {q(sid)}, {q(sku)}, {p['prices'][sid]}, {q(p.get('compareAt', {}).get(sid))}, {stock})")
out.append('insert into public.products (id, type, name, tagline, description, category_id, firmness, firmness_label, firmness_group,\n'
           '  materials, style, height, features, specs, rating, review_count, badge, colors, options, warranty_years, images, featured, sort_order, ar_model) values\n  '
           + ',\n  '.join(prow) + '\non conflict (id) do nothing;\n')
out.append('insert into public.product_variants (product_id, size_id, sku, price, compare_at, stock_qty) values\n  '
           + ',\n  '.join(vrow) + '\non conflict (product_id, size_id) do nothing;\n')

# Promo codes
rows = [f"({q(code)}, {q(p['type'])}, {p['value']}, {q(p['label'])}, {q(p.get('min'))})" for code, p in catalog['promoCodes'].items()]
out.append('insert into public.promo_codes (code, type, value, label, min_subtotal) values\n  '
           + ',\n  '.join(rows) + '\non conflict (code) do nothing;\n')

# Settings and site content (edited in Admin > Content and Admin > Settings)
ship = {k: v for k, v in catalog['shipping'].items() if k != 'remoteSurcharge'}
settings = [
    ('store', True, 'Store name, contact details, showroom address and hours', {
        'name': 'Call Away Mattress & Furniture',
        'legalName': 'Call Away Mattress & Furniture Inc.',
        'tagline': 'Better sleep, one call away. Canadian-sized mattresses and beds, delivered to your door.',
        'phone': '1-800-555-0199',
        'email': 'hello@callawaymattress.ca',
        'address': '123 Sleepwell Avenue, Unit 4',
        'city': 'Toronto', 'province': 'ON', 'postal': 'M5V 1A1',
        'showroomName': 'Call Away Mattress & Furniture Showroom',
        'hours': 'Mon to Sat, 10 am to 8 pm · Sun, 11 am to 6 pm',
        'taxProvince': 'ON',
        'timezone': 'America/Toronto',
        'footerNote': 'Demo storefront. No real payments are taken.',
    }),
    ('whatsapp', True, 'Floating WhatsApp chat button on the website', {
        'enabled': False, 'phone': '', 'message': 'Hi! I have a question about a mattress.',
    }),
    ('announcement', True, 'Thin bar at the top of every page', {
        'enabled': True,
        'text': 'Every Canadian size, Twin to California King · Delivery across Canada',
        'showPhone': True,
    }),
    ('shipping', True, 'Delivery fees in CAD (remote surcharges are set per province)', ship),
    ('home', True, 'Home page text', {
        'hero': {
            'eyebrow': 'Canadian sleep store',
            'title': 'Better sleep is just one call away.',
            'lead': 'Mattresses and beds in every Canadian size, from Twin to California King. Pick your feel, choose your frame, and we deliver it to your bedroom.',
            'primaryLabel': 'Shop mattresses', 'primaryLink': 'shop.html?type=mattress',
            'secondaryLabel': 'Browse beds', 'secondaryLink': 'shop.html?type=bed',
            'proof': '4.8 from 6,000+ reviews',
            'productId': 'haven-upholstered',
        },
        'floatCards': [
            {'title': 'Every Canadian size', 'text': 'Twin to California King'},
            {'title': '10-year warranty', 'text': 'On every mattress'},
        ],
        'trust': [
            {'title': 'Delivery across Canada', 'text': 'Booked at a time that suits you'},
            {'title': 'Every Canadian size', 'text': 'Twin to California King'},
            {'title': '10-year warranty', 'text': 'On every mattress'},
            {'title': 'Real sleep experts', 'text': 'Call 1-800-555-0199'},
        ],
        'featuredTitle': 'Best sellers this season',
        'reviews': [
            {'quote': "Ordered a Queen Cloud Nine on Tuesday, it was set up in our bedroom by Saturday. Best sleep I've had in years.", 'name': 'Priya S.', 'location': 'Mississauga, ON', 'rating': 5},
            {'quote': 'The team helped me pick a firm mattress over the phone and took my old one away. No hassle at all.', 'name': 'Daniel M.', 'location': 'Calgary, AB', 'rating': 5},
            {'quote': 'Got the Stowaway storage bed for our condo. Four big drawers and it looks great. Assembly service was worth it.', 'name': 'Amélie T.', 'location': 'Montréal, QC', 'rating': 5},
        ],
        'visit': {
            'title': 'Try before you buy',
            'text': 'Lie down on every mattress in our showroom, or call and a sleep expert will help you choose. We deliver anywhere in Canada.',
        },
        'faq': [
            {'q': 'How much is delivery?', 'a': 'Standard delivery is $79 per order. White glove delivery (we carry it in, set it up and take the packaging) is $149. Remote surcharges apply in Yukon, the Northwest Territories and Nunavut.'},
            {'q': 'Which size should I choose?', 'a': 'Queen suits most couples, King gives more room, and California King is best for tall sleepers. See the size guide for every Canadian size in inches and centimetres, or call us for advice.'},
            {'q': 'Can you take my old mattress away?', 'a': 'Yes. Add old mattress removal at checkout for $59 and our team will take it to be recycled responsibly.'},
            {'q': 'Do I need a box spring?', 'a': "Our platform, storage, upholstered and metal beds have slatted bases and don't need a box spring. If you're using an older frame, add a foundation on the mattress page."},
            {'q': "What's the warranty?", 'a': 'Every mattress has a 10-year warranty and every bed frame has 5 years, covering manufacturing defects.'},
        ],
        'newsletter': {
            'title': 'Get $50 off your first order',
            'text': 'Join our list for sleep tips and sale alerts. Use code WELCOME50 on orders over $500.',
        },
    }),
    ('pos', False, 'Point of sale options (staff only)', {
        'paymentMethods': ['cash', 'debit', 'credit', 'e-transfer', 'financing', 'gift-card'],
        'receiptFooter': 'Thank you for shopping at Call Away Mattress & Furniture. Keep this receipt for your warranty.',
        'maxDiscountPercentStaff': 15,
    }),
]
rows = [f"({q(k)}, {j(v)}, {q(pub)}, {q(d)})" for k, pub, d, v in settings]
out.append('insert into public.site_settings (key, value, is_public, description) values\n  '
           + ',\n  '.join(rows) + '\non conflict (key) do nothing;\n')

out.append("""-- ---------------------------------------------------------------------
-- 9. MAKE YOURSELF ADMIN
--    After creating your user in Authentication > Users, run this line
--    with your own email (remove the two dashes first):
-- ---------------------------------------------------------------------
-- update public.profiles set role = 'admin' where email = 'you@example.com';

-- Tell the API to pick up the new tables and functions right away.
notify pgrst, 'reload schema';
""")

(ROOT / 'supabase/setup.sql').write_text('\n'.join(out))
(ROOT / 'supabase/update_phase3.sql').write_text(
    '-- Call Away Mattress: Phase 3 update (order tracking, reviews, delivery scheduling, reports).\n'
    '-- Run this once in the Supabase SQL editor if you already ran setup.sql before. Safe to run again.\n\n' + phase3)
_po = schema.split('-- >>> place_order')[1].split('-- <<< place_order')[0]
(ROOT / 'supabase/update_payments.sql').write_text(
    '-- Call Away Mattress: Payments update (test / live mode, checkout methods, provider keys).\n'
    '-- Run this once in the Supabase SQL editor if you already ran setup.sql before. Safe to run again.\n\n'
    + payments.replace("notify pgrst, 'reload schema';", '') + '\n-- Website checkout, now with the payment step.\n' + _po
    + "\ngrant execute on function public.place_order(jsonb) to anon, authenticated;\nnotify pgrst, 'reload schema';\n")
(ROOT / 'supabase/update_sales.sql').write_text(
    '-- Call Away Mattress: Sales and offers update (sale prices on products, categories or the whole store).\n'
    '-- Run this once in the Supabase SQL editor if you already ran setup.sql before. Safe to run again.\n\n' + sales)
(ROOT / 'supabase/update_branding.sql').write_text("""-- Call Away Mattress & Furniture Inc.: store name update. Safe to run again.
-- Sets the store name and legal name used on the website, receipts and admin.
update public.site_settings
   set value = value || '{"name": "Call Away Mattress & Furniture", "legalName": "Call Away Mattress & Furniture Inc.", "showroomName": "Call Away Mattress & Furniture Showroom"}'::jsonb
 where key = 'store';
update public.site_settings
   set value = jsonb_set(value, '{receiptFooter}', to_jsonb('Thank you for shopping at Call Away Mattress & Furniture. Keep this receipt for your warranty.'::text))
 where key = 'pos' and coalesce(value ->> 'receiptFooter', '') in ('', 'Thank you for shopping at Call Away Mattress. Keep this receipt for your warranty.');
""")
(ROOT / 'supabase/update_staff.sql').write_text(
    '-- Call Away Mattress & Furniture: Staff accounts update (add and manage staff logins from the admin).\n'
    '-- Run this once in the Supabase SQL editor. Safe to run again.\n\n' + staff)
print('wrote supabase/setup.sql', len('\n'.join(out)), 'bytes')

# View in your room (3D/AR): column, storefront function and the AR settings for the catalog products.
fn_start = sales.index('-- Storefront catalog with sale prices')
fn = sales[fn_start:sales.index('$$;', fn_start) + 3]
ar_rows = '\n'.join(
    f"update public.products set ar_model = {j(p['arModel'])} where id = {q(p['id'])} and ar_model is null;"
    for p in catalog['products'] if p.get('arModel'))
(ROOT / 'supabase/update_ar.sql').write_text(f"""-- Call Away Mattress & Furniture: "View in your room" (3D and augmented reality).
-- Run this once in the Supabase SQL editor. Safe to run again.
--
-- 1. Adds the 3D/AR settings column to products and sends it to the website.
-- 2. Fills in measurements and material photos for the catalog products, only where a
--    product has no AR settings yet, so changes made in the admin are never overwritten.
-- Then edit any product in Admin > Products > "View in your room (3D & AR)".

alter table public.products add column if not exists ar_model jsonb;
comment on column public.products.ar_model is 'View in your room (3D/AR): on, source, glb, usdz, sizeId, mattress, frame, tex, tileCm (see assets/js/ar.js); null = automatic';

{fn}

grant execute on function public.get_storefront() to anon, authenticated;

-- AR settings for the catalog products (generated from assets/js/data/catalog.json by build_setup.py).
{ar_rows}

-- Ask the API to pick up the change straight away.
notify pgrst, 'reload schema';
""")
print('wrote supabase/update_ar.sql')

