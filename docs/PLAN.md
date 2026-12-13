# Call Away Mattress: Website Plan

A static storefront for Call Away Mattress, a Canadian mattress and bed store.
Phase 1 (this repo) is a complete, responsive front end with no backend. Phase 2
swaps the local data file and browser storage for a real API, payments and an admin.

## 1. Goals

- Show every mattress and bed with the sizes and options sold in Canada.
- Let a shopper filter, compare, pick a size and options, and see the price in CAD.
- Walk through a full order: cart, shipping (Canadian provinces, postal code),
  delivery, payment UI, review, confirmation. No real payment is taken.
- Keep the code simple so it can become dynamic later without a rewrite.

## 2. Pages

| Page | File | What it does |
| --- | --- | --- |
| Home | `index.html` | Hero, trust bar, shop by category, featured products, firmness finder, Canadian size guide, reviews, store contact |
| Shop | `shop.html` | Catalog of mattresses and beds with filters (type, size, firmness, material, bed style, price, in stock) and sorting; filters are kept in the URL so links can be shared |
| Product | `product.html?id=…` | Gallery, rating, size selector with dimensions, product options (firmness, finish, headboard, storage, add-ons), live CAD price, quantity, add to cart, specs, related products |
| Cart | `cart.html` | Line items, quantity, remove, promo code, estimated totals |
| Checkout | `checkout.html` | Step 1 contact and shipping address, step 2 delivery and payment, step 3 review, then confirmation with order number |
| Size guide | `sizes.html` | Canadian mattress sizes, dimensions in inches and cm, room fit tips |

Shared header (logo, navigation, search, cart badge) and footer are rendered by
`assets/js/layout.js` so every page stays consistent.

## 3. Canadian specifics

- Sizes: Twin, Twin XL, Double/Full, Queen, King, California King (dimensions in inches and cm).
- Currency: CAD, formatted with `Intl.NumberFormat('en-CA')`.
- Provinces and territories: all 13, with sales tax per province (GST, PST, HST, QST).
- Postal code validation: `A1A 1A1` format.
- Flat standard delivery fee (placeholder, $79), with white glove delivery, old mattress removal and showroom pickup as options. No free delivery and no sleep trial.

## 4. Design system

- Colours: navy `#1d2b4f` (brand), cream `#f7f3ec` (background), terracotta `#d9694f` (action), sage `#8fa89b` (support).
- Type: Fraunces (headings), Inter (body), with system fallbacks.
- Components: buttons, chips, cards, badges, steppers, form fields, toasts, drawers.
- Images: original SVG illustrations drawn in code from each product's colours, so there are no copyrighted photos. Real product photos can be dropped in later through the `images` field.
- Responsive: mobile first, breakpoints at 640px, 900px and 1200px. Filters become a slide-in panel on mobile.
- Accessibility: semantic HTML, labels on every field, keyboard focus styles, `aria-live` for cart updates.

## 5. Data model

All catalog data lives in `assets/js/data/catalog.js`. Pages never read it
directly; they call `assets/js/api.js`, which returns Promises. To go dynamic,
change `api.js` to `fetch('/api/products')` and nothing else needs to change.

```
Size      { id, label, inches: [w, l], cm: [w, l] }
Product   { id, type: 'mattress' | 'bed', name, tagline, description,
            category, firmness (1-10), firmnessLabel, materials[], style,
            height, features[], specs{}, rating, reviewCount, badge,
            colors{ base, accent, trim }, prices{ sizeId: CAD }, compareAt{ sizeId: CAD },
            options[ { id, label, type: 'choice' | 'swatch' | 'toggle',
                       choices[ { id, label, price, swatch? } ] } ],
            inStock, warrantyYears, images[] }
CartItem  { key, productId, sizeId, options{ optionId: choiceId }, qty }
Order     { number, createdAt, customer{}, shipping{}, delivery, payment{ method, last4 },
            items[], totals{ subtotal, discount, delivery, tax, total } }
```

The cart and orders live in `localStorage` for now (`cam_cart`, `cam_orders`).

## 6. Phase 2 (dynamic)

1. Backend API (products, inventory, orders, customers), e.g. Node or a headless commerce service.
2. Real payments (Stripe or Moneris) with Canadian tax calculation on the server.
3. Admin to manage products, prices and stock.
4. Accounts, order tracking, emails, delivery booking.
5. Real product photography and reviews.

## 7. Hosting

GitHub Pages, deployed by `.github/workflows/deploy.yml` on every push to `main`.
