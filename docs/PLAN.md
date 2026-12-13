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
| 3 | Real payments, emails, delivery booking | Next |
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
| Orders | Website and POS orders, search, filter, status changes with history, payments and refunds, staff notes, receipt printing. Cancelling or refunding returns stock automatically (once) |
| Customers | Created automatically from checkout and POS; edit, tags, notes, order history, lifetime spend, balance owing |
| Inventory | Stock per product and size, receive deliveries, adjust, stock counts, low-stock levels, full movement log (every sale, cancellation, delivery, count) |
| Products | Name, type, category, tagline, description, badge, sizes with price / was price / cost / stock / SKU / barcode, option groups and add-ons with prices, firmness, materials, features, specifications, warranty, rating, colours for the illustration, photo upload, featured on home page, hide/show, allow backorder |
| Categories, promo codes | Create, edit, hide; promo dates, minimum spend, usage limits |
| Website content | Announcement bar, home hero, badges, trust bar, best sellers title, reviews, FAQ, visit section, newsletter |
| Settings | Store name, phone, email, address, hours, time zone, tax province for in-store sales, delivery fees, provincial taxes and remote surcharges, sizes, POS payment methods and receipt footer |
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

Views: `inventory_view`, `customers_with_stats`.
Functions: `get_storefront`, `validate_promo`, `place_order`, `get_order`,
`subscribe_newsletter` (public); `pos_checkout`, `record_payment`,
`update_order_status`, `adjust_stock`, `set_stock_count`, `admin_dashboard` (staff only).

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
* The website does not take real payments yet. Website orders arrive as
  **Pending / Unpaid**; staff confirm them and record payment.

## 8. Phase 3: next features

1. Online payments: Stripe (cards, Apple/Google Pay) or Moneris; Interac via Stripe or
   a Canadian processor. Payment confirmation through a webhook marks orders paid.
2. Order emails (confirmation, status updates) with Supabase Edge Functions + Resend/Postmark.
3. Delivery booking: delivery windows per postal code, driver route sheet.
4. Customer accounts and order tracking page.
5. Reviews collected after delivery; real product photos.
6. Reports: sales by product, category, staff member and payment method; tax report by province; CSV export.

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
