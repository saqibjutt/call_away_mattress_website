# Call Away Mattress: storefront website

A responsive static storefront for **Call Away Mattress**, a Canadian mattress and bed store.
Plain HTML, CSS and JavaScript. No build step, no frameworks.

**Live site:** https://saqibjutt.github.io/call_away_mattress_website/

## What's included

- **Home**: hero, trust bar, shop by category, best sellers, firmness finder, Canadian size visual, reviews, showroom, FAQ, newsletter.
- **Shop**: 18 products (10 mattresses, 8 beds) with filters for type, size, firmness, bed style, material, price and stock, plus sorting. Filters are saved in the URL.
- **Product page**: all Canadian sizes (Twin, Twin XL, Double/Full, Queen, King, California King), feel, finish swatches, headboard, storage, foundation, add-ons, live CAD pricing, quantity, specs and related products.
- **Cart**: quantities, remove, promo codes (`SLEEP10`, `WELCOME50`), delivery estimate.
- **Checkout**: shipping (all 13 provinces and territories, postal code checked against the province), delivery (standard, white glove, pickup, old mattress removal), payment methods set in the admin (card, PayPal, Interac, financing, pay later), review, and order confirmation. Provincial GST/PST/HST/QST is calculated. **No real payment is taken:** test mode simulates card payments (4242 4242 4242 4242 approves, 4000 0000 0000 0002 declines).
- **View in your room (3D and AR)** on the product page. On iPhone (Safari) and most Android phones (Chrome) customers place the mattress or bed in their room at real size. Mattresses and beds get an automatic true-size model for the size they pick; upload your own 3D models in Admin > Products > 3D & AR.
- **Size guide** with inches and centimetres.
- **Track your order** (`track.html`) and **customer reviews** on every product page.

## Backend, admin panel and POS (Supabase)

All products, prices, stock, content, orders and customers live in Supabase.

- **Set up once:** open Supabase > SQL Editor, paste [`supabase/setup.sql`](supabase/setup.sql) and run it.
  Then create your user in Authentication > Users and run
  `update public.profiles set role = 'admin' where email = 'you@example.com';`
- **Already ran it before Phase 3?** Run [`supabase/update_phase3.sql`](supabase/update_phase3.sql) once (order tracking, reviews, deliveries, reports).
- **Store name update:** run [`supabase/update_branding.sql`](supabase/update_branding.sql) once to set the name to Call Away Mattress & Furniture Inc.
- **Staff accounts:** run [`supabase/update_staff.sql`](supabase/update_staff.sql) once so admins can add and manage staff logins in Staff & access.
- **Already ran it before the sales update?** Run [`supabase/update_sales.sql`](supabase/update_sales.sql) once (Admin → Sales & offers).
- **Pillows by quantity:** run [`supabase/update_pillows.sql`](supabase/update_pillows.sql) once. Shoppers and the POS then tap "Add pillows" and choose 1 to 10 pillows, charged per pillow. Any add-on can work this way: pick "Add-on with quantity" as the option type in Admin > Products.
- **3D & AR models:** run [`supabase/update_ar.sql`](supabase/update_ar.sql) once so you can upload 3D models per product (the automatic preview works without it).
- **Already ran it before the payments update?** Run [`supabase/update_payments.sql`](supabase/update_payments.sql) once (Settings → Payments, test mode).
- **Admin and POS:** `/admin/` (for example https://saqibjutt.github.io/call_away_mattress_website/admin/).
- **Connection:** `assets/js/config.js` (Supabase URL and publishable key).
- Until the SQL has been run, the website keeps working from the bundled catalog.
- Full plan, security model and the Laravel + MySQL migration path: [`docs/PLAN.md`](docs/PLAN.md).

To regenerate `supabase/setup.sql` after changing `supabase/tools/schema.sql`:
`python3 supabase/tools/build_setup.py`

## Run it locally

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Opening `index.html` directly in a browser also works.

## Project structure

```
index.html shop.html product.html cart.html checkout.html sizes.html 404.html
assets/css/styles.css          design system and all styles
assets/js/data/catalog.js      product catalog (also catalog.json, same data)
assets/js/config.js            Supabase URL and publishable key
assets/js/api.js               data access layer (Supabase, with local fallback)
admin/                         admin panel and POS (plain JS + vendored supabase-js)
supabase/setup.sql             one-file database setup: schema, security, functions, seed data
assets/js/cart.js              cart, promo codes, delivery and tax totals
assets/js/art.js               original SVG product illustrations
assets/js/layout.js            shared header, footer, product card, toasts
assets/js/pages/*.js           page scripts
docs/PLAN.md                   plan: pages, design system, data model, phase 2
```

## Editing products

Use Admin > Products. `assets/js/data/catalog.js` is only the offline fallback and the
source of the seed data in `supabase/setup.sql`.

## Deployment

`.github/workflows/deploy.yml` copies the site to the `gh-pages` branch on every push to `main`, and GitHub Pages serves that branch. If the site does not appear, check Settings > Pages: Source should be "Deploy from a branch", branch `gh-pages`, folder `/ (root)`.

a
