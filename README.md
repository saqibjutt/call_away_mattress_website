# Call Away Mattress: storefront website

A responsive static storefront for **Call Away Mattress**, a Canadian mattress and bed store.
Plain HTML, CSS and JavaScript. No build step, no frameworks.

**Live site:** https://saqibjutt.github.io/call_away_mattress_website/

## What's included

- **Home**: hero, trust bar, shop by category, best sellers, firmness finder, Canadian size visual, reviews, showroom, FAQ, newsletter.
- **Shop**: 18 products (10 mattresses, 8 beds) with filters for type, size, firmness, bed style, material, price and stock, plus sorting. Filters are saved in the URL.
- **Product page**: all Canadian sizes (Twin, Twin XL, Double/Full, Queen, King, California King), feel, finish swatches, headboard, storage, foundation, add-ons, live CAD pricing, quantity, specs and related products.
- **Cart**: quantities, remove, promo codes (`SLEEP10`, `WELCOME50`), free-delivery progress.
- **Checkout**: shipping (all 13 provinces and territories, postal code checked against the province), delivery (standard, white glove, pickup, old mattress removal), payment UI (card, PayPal, Interac, financing), review, and order confirmation. Provincial GST/PST/HST/QST is calculated. **No real payment is taken.**
- **Size guide** with inches and centimetres.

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
assets/js/api.js               data access layer: swap for real API calls later
assets/js/cart.js              cart, promo codes, delivery and tax totals
assets/js/art.js               original SVG product illustrations
assets/js/layout.js            shared header, footer, product card, toasts
assets/js/pages/*.js           page scripts
docs/PLAN.md                   plan: pages, design system, data model, phase 2
```

## Editing products

Edit `assets/js/data/catalog.js`. Each product has `prices` per size, `compareAt` sale prices,
and `options` with choices and price adjustments. To use real photos, add image URLs to a
product's `images` array.

## Making it dynamic later

Every page reads data through `CAM.api` in `assets/js/api.js`, which already returns Promises.
Point those functions at a real backend (`fetch('/api/products')`, `POST /api/orders`) and the
pages keep working. See `docs/PLAN.md` for the phase 2 plan.

## Deployment

`.github/workflows/deploy.yml` copies the site to the `gh-pages` branch on every push to `main`, and GitHub Pages serves that branch. If the site does not appear, check Settings > Pages: Source should be "Deploy from a branch", branch `gh-pages`, folder `/ (root)`.

a
