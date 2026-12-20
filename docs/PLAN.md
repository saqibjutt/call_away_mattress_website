# Call Away Mattress: Platform Plan

Canadian mattress and bed store. This document covers what is built now
(static site + Supabase backend + admin panel + POS), how to set it up, how it
is secured, and the path to Laravel + MySQL later.

## 1. Where we are

| Phase | What | Status |
| --- | --- | --- |
| 1 | Static storefront on GitHub Pages (shop, product, cart, 3-step checkout, CAD taxes) | Done |
| 2 | Supabase backend: all catalog, content, orders, customers and stock in Postgres | Done (run `supabase/setup.sql`) |
| 2 | Admin panel at `/admin/` (products, sizes, prices, categories, orders, customers, inventory, promos, content, settings, staff) | Done |
| 2 | Point of sale inside the admin (in-store sales, deposits, split payments, receipts, stock) | Done |
| 3 | Order tracking, product reviews, delivery scheduling, sales reports | Done (run `supabase/update_phase3.sql` if you ran setup before) |
| 3a | Payment settings: test / production mode, checkout methods, provider keys, simulated test payments | Done |
| 3c | Sales and offers: percent or dollars off chosen products, categories or everything, by size, with start/end dates and a badge | Done |
| 3d | View in your room: 3D viewer and AR on the product page (iPhone Quick Look, Android WebXR / Scene Viewer), automatic true-size models for mattresses and beds, 3D model upload per product | Done (run `supabase/update_ar.sql` for uploads) |
| 3b | Real online payments and order emails | Needs your Stripe/Moneris and email accounts (section 8) |
| 4 | Move to Laravel + MySQL on our own hosting | Later (section 8) |

## 2. Architecture today

```
Browser (GitHub Pages, static files)
 ├─ Storefront pages ──► assets/js/api.js ──► Supabase REST: rpc/get_storefront, place_order, get_order,
 │                                             validate_promo, subscribe_newsletter  (publishable key)
 │                        └─ falls back to assets/js/data/catalog.js if Supabase is unreachable
 └─ /admin/ (admin + POS) ─► supabase-js (vendored) ─► Supabase Auth (email + password)
                                                     ─► tables (RLS) + staff functions
                                                     ─► Storage bucket "product-images"
```

* No build step. Everything is plain HTML, CSS and JavaScript.
* The publishable key lives in `assets/js/config.js`. It is safe in the browser because
  every table has Row Level Security and the shop can only call a few functions.
* Prices, promo discounts, delivery fees and taxes are **recalculated in the database**
  when an order is placed. The browser's numbers are never trusted.
* The storefront caches the catalog for 60 seconds per visitor (`cacheSeconds` in
  `config.js`), so admin changes appear on the site within a minute.

## 3. What the admin can manage

| Area | What you can do |
| --- | --- |
| Dashboard | Sales today / 7 / 30 days, website vs in-store, open orders, balance owing, stock value, 14-day sales chart, low stock, recent orders, top products |
| Point of sale | Search or scan (SKU/barcode), pick size and options, override price, line and order discounts, customer lookup or quick add, carry-out / pickup later / delivery / white glove, old mattress removal, tax province or tax exempt, split payments, deposits, cash change, special orders (sell without stock), printable 80 mm receipt |
| Deliveries | Week board of delivery orders, orders waiting to be booked, book date + time slot + crew, slot load warning, out for delivery / delivered, printable route sheet with what to collect and old mattress removal |
| Reports | Any date range: sales, before-tax totals, discounts, tax collected, paid vs owing, sales by day, product, category, size, channel, payment method, staff member, sales tax by province; CSV for every table |
| Reviews | Approve, reject, reply to or delete customer reviews; approved reviews update the product's stars and review count |
| Orders | Website and POS orders, search, filter, status changes with history, payments and refunds, staff notes, receipt printing. Cancelling or refunding returns stock automatically (once) |
| Customers | Created automatically from checkout and POS; edit, tags, notes, order history, lifetime spend, balance owing |
| Inventory | Stock per product and size, receive deliveries, adjust, stock counts, low-stock levels, full movement log (every sale, cancellation, delivery, count) |
| Products | Name, type, category, tagline, description, badge, sizes with price / was price / cost / stock / SKU / barcode, option groups and add-ons with prices, firmness, materials, features, specifications, warranty, rating, colours for the illustration, photo upload, featured on home page, hide/show, allow backorder |
| Categories, promo codes | Create, edit, hide; promo dates, minimum spend, usage limits |
| Website content | Announcement bar, home hero, badges, trust bar, best sellers title, reviews, FAQ, visit section, newsletter |
| Settings | Store name, phone, email, address, hours, time zone, tax province for in-store sales, delivery fees, provincial taxes and remote surcharges, sizes, POS payment methods and receipt footer. **Payments tab**: test or production mode, which checkout methods show (card, PayPal, Interac, financing, pay in store/on delivery) with their names and notes, Interac email and instructions, provider and publishable keys, secret keys (admin-only table), delete all test orders |
| Staff & access | Give people Staff or Admin access |
| Subscribers | Newsletter sign-ups, CSV download |

**Roles.** `admin`: everything. `staff`: dashboard, POS, orders, customers, inventory,
subscribers. `customer` (default for any new account): no admin access.

## 4. Database (Supabase / Postgres)

| Table | Purpose |
| --- | --- |
| `profiles` | One row per login, with `role` (customer / staff / admin) |
| `site_settings` | Key/value JSON: `store`, `announcement`, `shipping`, `home`, `pos` |
| `sizes` | Twin, Twin XL, Double/Full, Queen, King, California King (inches and cm) |
| `provinces` | 13 provinces and territories, tax lines, remote delivery surcharge |
| `categories` | Hybrid, Memory foam, Latex, Platform, Storage, … |
| `products` | Product details, options (JSON), images, flags |
| `product_variants` | One row per product + size: SKU, barcode, price, was price, cost, stock, low-stock level |
| `promo_codes` | Percent or dollar codes with dates, minimums and limits |
| `customers` | Contact and address, tags, notes, source (web / pos) |
| `orders`, `order_items` | Snapshot of what was sold, totals, taxes, status history |
| `payments` | Every payment and refund (POS and later online) |
| `stock_movements` | Audit log of every stock change |
| `newsletter_subscribers` | Emails from the home page form |
| `product_reviews` | Customer reviews, moderation status, verified-buyer flag, public reply |

Orders also hold `delivery_date`, `delivery_slot`, `driver` and `delivery_notes`; `site_settings.delivery` holds the time slots, crews and slot size.

Views: `inventory_view`, `customers_with_stats`, `deliveries_view`.
Functions: `get_storefront`, `validate_promo`, `place_order`, `get_order`,
`subscribe_newsletter`, `track_order`, `get_reviews`, `submit_review` (public); `pos_checkout`, `record_payment`,
`update_order_status`, `adjust_stock`, `set_stock_count`, `admin_dashboard`, `schedule_delivery`, `sales_report` (staff only).

## 5. Security

* RLS on every table. Shoppers read only active products, sizes, provinces,
  categories and public settings. Variants (cost, stock) are staff-only; the shop
  gets prices through `get_storefront`.
* Orders, customers, payments and stock are readable by staff only. A shopper can
  see their own order only with the secret token returned at checkout.
* Only admins can change the catalog, content, settings and roles. Staff use
  functions that check their role server-side.
* Recommended in Supabase: turn off public sign-ups (Authentication → Sign In /
  Providers → "Allow new users to sign up" off) and add staff yourself.
* The service-role / secret key is never used in the browser.

## 6. Setup (one time)

1. Supabase → **SQL Editor** → New query → paste `supabase/setup.sql` → **Run**.
   It is safe to run again; it never overwrites your edits.
2. **Authentication → Users → Add user → Create new user**: your email and a
   password, tick **Auto Confirm User**.
3. SQL Editor, with your email:
   `update public.profiles set role = 'admin' where email = 'you@example.com';`
4. **Authentication → URL Configuration**: set Site URL to
   `https://saqibjutt.github.io/call_away_mattress_website/admin/` and add it to
   Redirect URLs (needed for password reset emails).
5. Open `https://saqibjutt.github.io/call_away_mattress_website/admin/` and sign in.
6. Add staff the same way (step 2), then set their role in **Staff & access**.

## 7. Placeholders to confirm before going live

* Delivery fees ($79 standard, $149 white glove, $59 removal) and remote surcharges.
* Warranty years and the home page warranty wording.
* Store address, phone, email and hours (currently sample values).
* Opening stock counts (seeded as sample numbers per size).
* Reviews on the home page are samples.
* No payment provider is connected yet. In **test mode** (the default) card and PayPal
  payments are simulated: card 4242 4242 4242 4242 is approved (order becomes Confirmed / Paid),
  4000 0000 0000 0002 is declined. Every order placed in test mode is marked **Test**; delete them
  from Settings → Payments before going live. In **production** mode card and PayPal are hidden
  until a provider is connected, so shoppers use Interac, financing or pay later, and those orders
  arrive as **Pending / Unpaid** for staff to confirm and record payment.

## 8. Phase 3

**Done**

1. **Order tracking** (`track.html`): shoppers enter their order number and email and see status,
   booked delivery date and slot, items and balance. Linked from the footer and the order confirmation.
2. **Product reviews**: shoppers write a review on the product page; it waits for approval in
   Admin → Reviews. Giving the order number and email marks it "Verified buyer". Once a product has
   approved reviews, its star rating and review count come from them (replacing the sample numbers).
3. **Delivery scheduling**: Admin → Deliveries, booking from the order page, time slots and crews in
   Settings → Delivery and tax, printable route sheets. Booking moves the order to Processing; the
   shopper sees the date on the tracking page.
4. **Reports**: Admin → Reports with CSV export, including sales tax by province for remittance.

**Upgrade an existing database:** run `supabase/update_phase3.sql` once in the SQL editor
(or run `setup.sql` again; both are safe to repeat).

**Needs your accounts (cannot be finished without them)**

1. Online payments: create a Stripe account (or Moneris), then add a Supabase Edge Function that
   creates the payment and a webhook that calls `record_payment`. The admin already stores the keys (Settings → Payments;
   secret keys sit in the admin-only `payment_secrets` table), and `_web_payment` is the one place to swap the test
   simulation for the real charge. Then set `connected: true` in the payments setting.
2. Order emails (confirmation, delivery booked, delivered): an email provider (Resend or Postmark) with
   a verified domain, sent from an Edge Function or a database webhook.
3. Customer accounts (optional): Supabase Auth sign-up for shoppers with an "My orders" page.
   Tracking by number + email covers most needs until then.
4. Real product photos: upload them in Admin → Products → Photos.

## 9. Moving to Laravel + MySQL

The site was built so this is a backend swap, not a rewrite.

**What stays the same**
* The storefront talks only to `CAM.api` in `assets/js/api.js`. Laravel serves the
  same JSON shapes at `/api/storefront`, `/api/orders`, `/api/orders/{number}`,
  `/api/promo/validate`, `/api/newsletter`, and only `api.js` changes.
* Business rules are already written down in one place (the SQL functions) and move
  one-to-one into Laravel service classes.

**Recommended stack**
* The current Laravel release (PHP 8.3 or newer), MySQL 8, Redis for cache and queues.
* Auth: Laravel Fortify/Breeze; roles with `spatie/laravel-permission` (admin, staff).
* Admin: either keep the current `/admin/` front end and point it at a Laravel API
  (fastest), or rebuild the back office in **Filament** (best long-term maintenance),
  keeping the POS as a custom Filament page.
* Files: Laravel filesystem on S3-compatible storage.
* Payments: Laravel Cashier (Stripe) or a Moneris package.

**Mapping**

| Supabase / Postgres | Laravel / MySQL |
| --- | --- |
| `uuid` primary keys | `char(36)` UUIDs or ULIDs (`HasUuids`) |
| `jsonb` (options, specs, settings, taxes, history) | `json` columns with Eloquent casts |
| `text[]` (materials, features, images, tags) | `json` columns cast to arrays (or pivot tables for images) |
| `numeric(10,2)` | `decimal(10,2)` |
| RLS policies | Policies + Gates + `auth`/`role` middleware |
| `get_storefront()` | `StorefrontController` + cached response (Redis, cleared on admin save) |
| `place_order()`, `pos_checkout()` | `CheckoutService` / `PosCheckoutService` inside DB transactions with `lockForUpdate()` on variants |
| `_log_stock` trigger | `ProductVariant` observer or an `InventoryService` that writes `stock_movements` |
| `order_number_seq` | Atomic counter table or `orders.id` based numbering |
| Supabase Auth users | `users` table; staff re-invited (passwords cannot be exported) |
| Storage bucket | S3 / local disk; copy files and rewrite image URLs |

**Steps**
1. Build Laravel migrations from the table list above; seeders from `supabase/tools/build_setup.py` data.
2. Port the functions to services with feature tests that replay the same cases
   (tax per province, promo rules, stock checks, cancel restocks, deposits).
3. Build the API with the same JSON as today; switch `api.js` to it on a staging domain.
4. Export data from Supabase (Table editor → CSV, or `pg_dump --data-only`), import with a Laravel command; verify counts and totals.
5. Point the admin (or Filament) at Laravel; train staff on staging.
6. Cut over: freeze admin for a short window, final data sync, switch DNS, keep Supabase read-only for 30 days as a fallback.

## 10. View in your room (3D and AR)

**Customers.** The product page shows **View in your room** on phones and **View in 3D** on computers.
It opens Google's `<model-viewer>` (vendored in `assets/vendor/`, loaded only when pressed):

* **iPhone / iPad:** Safari opens AR Quick Look. **Android:** Chrome uses WebXR (needs Google Play
  Services for AR, on most phones from the last few years); uploaded models can also use Scene Viewer.
  Other browsers get the 3D model only.
* The model is locked to real size in AR (`ar-scale="fixed"`), so a King can't be shrunk to fit.
* Size buttons switch the model between Twin and Cal King and keep the page's size in step.
* **Measurements** labels show overall width, length and height in inches and cm (can be hidden).
* **Computers** also show a QR code. Scanning it opens the same product, size and 3D view on the phone
  (`product.html?id=…&size=…&ar=1`).

**Admin: Products > (product) > View in your room (3D & AR).**

1. **Allow customers to see this product in their room with their phone camera (AR).** On by default for
   mattresses and beds, off for bedding. Untick to hide the button for one product.
2. **Model:** *Automatic true-size model* (nothing to buy or make) or *My own 3D model*.
3. **Automatic, mattress:** height (from Details), top style (tight, pillow top, Euro top) and top layer
   thickness.
4. **Automatic, bed:** a *Fill from a typical frame* picker (platform, upholstered, storage, metal,
   adjustable) and every measurement in inches: frame extra width and length, mattress height from the
   floor, side rail depth, headboard height and thickness, footboard height, sides to the floor (no legs).
5. **Material photos (optional):** close-up photos repeated over the model. Mattresses: side fabric and
   top fabric. Beds: one photo per finish (each swatch in Options) plus a fallback. *One photo covers (cm)*
   sets the real size of the photo. Photos are shrunk to 1024 px in the customer's browser.
6. **My own 3D model:** `.glb` (works everywhere; iPhones convert it), optional `.usdz` for the best iPhone
   result, and which size it shows. Build at real size in metres, standing on the floor, ideally under 10 MB.
7. **Preview in 3D** shows exactly what customers will see before saving. A status line says *Ready* or
   what is missing.

**Data for the current catalog.** Every product has AR settings already (measurements, top style,
frame sizes, top bunk height for the bunk bed, and a material photo per finish). They live in
`supabase/tools/ar_data.py`, which writes them into the catalog; `build_setup.py` seeds them into
`setup.sql` and writes `update_ar.sql`, which fills them in on an existing database only where a product
has none yet. The material photos are seamless stand-ins made by `supabase/tools/make_ar_textures.py`
(`assets/img/ar/`). Replace them with real close-up photos in the admin when you have them.

Files go to the `product-images` bucket under `<product>/3d/`. Settings are stored in `products.ar_model`
(jsonb: `on, source, glb, usdz, sizeId, mattress, frame, tex, tileCm`; see the top of `assets/js/ar.js`).
Products never touched in this section keep `null` and follow the defaults.
