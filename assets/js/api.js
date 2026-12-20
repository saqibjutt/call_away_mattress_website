/* Data access layer.
 * Every page gets data through CAM.api, which returns Promises.
 *
 * Source of truth is Supabase (see assets/js/config.js and supabase/setup.sql).
 * The whole catalog comes from one call, get_storefront(), and is cached in the
 * visitor's browser for a minute so moving between pages stays instant.
 * If Supabase can't be reached (or the SQL hasn't been run yet), the site falls
 * back to the bundled catalog in assets/js/data/catalog.js, so it never breaks.
 */
window.CAM = window.CAM || {};
(function (CAM) {
  const cfg = CAM.config || {};
  const REMOTE = !!(cfg.supabaseUrl && cfg.supabaseKey);
  const CACHE_KEY = 'cam_catalog_v1';
  const TOKENS_KEY = 'cam_order_tokens';
  let current = null; // the loaded catalog
  CAM.source = 'local';

  const clone = (v) => Promise.resolve(JSON.parse(JSON.stringify(v)));

  /** POST to a Supabase database function with the publishable key. */
  async function rpc(fn, args = {}) {
    const res = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: cfg.supabaseKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(args),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const err = new Error((body && (body.message || body.hint)) || `Request failed (${res.status})`);
      err.code = body && body.code; err.status = res.status;
      throw err;
    }
    return body;
  }
  CAM.rpc = rpc;

  function normalise(c) {
    // Numbers from Postgres numeric columns arrive as numbers already; make sure the shapes are complete.
    c.products.forEach((p) => {
      p.compareAt = p.compareAt || {}; p.prices = p.prices || {}; p.options = p.options || [];
      p.images = p.images || []; p.materials = p.materials || []; p.features = p.features || [];
      p.specs = p.specs || {}; p.soldOut = p.soldOut || []; p.arModel = p.arModel || null;
    });
    c.settings = c.settings || {};
    return c;
  }

  function loadCatalog() {
    if (!REMOTE) { current = window.CAM_CATALOG; return Promise.resolve(current); }
    try {
      const hit = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
      if (hit && Date.now() - hit.at < (cfg.cacheSeconds || 60) * 1000) {
        current = hit.data; CAM.source = 'supabase';
        return Promise.resolve(current);
      }
    } catch { /* ignore */ }
    return rpc('get_storefront')
      .then((data) => {
        if (!data || !Array.isArray(data.products) || !data.products.length) throw new Error('Empty catalog');
        current = normalise(data); CAM.source = 'supabase';
        try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data: current })); } catch { /* full */ }
        return current;
      })
      .catch((e) => {
        console.warn('[CAM] Using the bundled catalog because Supabase is not ready:', e.message);
        current = window.CAM_CATALOG; CAM.source = 'local';
        return current;
      });
  }

  /** Resolves once the catalog (remote or local) is loaded. */
  CAM.ready = loadCatalog();
  const db = () => current || window.CAM_CATALOG;
  const remoteOn = () => CAM.source === 'supabase';

  const tokens = {
    get: (n) => (JSON.parse(localStorage.getItem(TOKENS_KEY) || '{}'))[n],
    set: (n, t) => {
      const all = JSON.parse(localStorage.getItem(TOKENS_KEY) || '{}'); all[n] = t;
      const keys = Object.keys(all); if (keys.length > 30) delete all[keys[0]];
      localStorage.setItem(TOKENS_KEY, JSON.stringify(all));
    },
  };

  CAM.api = {
    async getCatalogMeta() {
      await CAM.ready;
      const { currency, sizes, provinces, shipping, promoCodes } = db();
      return clone({ currency, sizes, provinces, shipping, promoCodes, settings: db().settings || {}, categories: db().categories || [] });
    },
    async getSettings() { await CAM.ready; return clone(db().settings || {}); },
    async getProducts(query = {}) {
      await CAM.ready;
      let list = db().products;
      if (query.type) list = list.filter((p) => p.type === query.type);
      if (query.ids) list = list.filter((p) => query.ids.includes(p.id));
      return clone(list);
    },
    async getProduct(id) {
      await CAM.ready;
      const p = db().products.find((x) => x.id === id);
      if (!p) throw new Error('Product not found');
      return clone(p);
    },
    async validatePromo(code) {
      await CAM.ready;
      const clean = String(code || '').trim().toUpperCase();
      if (remoteOn()) {
        const p = await rpc('validate_promo', { p_code: clean });
        return { code: p.code, type: p.type, value: +p.value, label: p.label, min: p.min == null ? undefined : +p.min };
      }
      const promo = db().promoCodes[clean];
      if (!promo) throw new Error('That code is not valid.');
      return clone({ code: clean, ...promo });
    },
    async placeOrder(order) {
      await CAM.ready;
      if (remoteOn()) {
        const payload = {
          customer: order.customer, shipping: order.shipping, delivery: order.delivery,
          payment: { method: order.payment.method, last4: order.payment.last4 },
          promoCode: order.promoCode || null,
          items: order.items.map((i) => ({ productId: i.productId, sizeId: i.sizeId, options: i.options, qty: i.qty })),
        };
        const r = await rpc('place_order', { payload });
        tokens.set(r.number, r.token);
        sessionStorage.removeItem(CACHE_KEY); // stock changed
        return r.order;
      }
      // Local demo mode: no payment is taken. Saves the order in this browser.
      const number = 'CAM-' + Date.now().toString(36).toUpperCase().slice(-6) + Math.floor(Math.random() * 90 + 10);
      const saved = { ...order, number, createdAt: new Date().toISOString(), status: 'Confirmed' };
      const orders = JSON.parse(localStorage.getItem('cam_orders') || '[]');
      orders.unshift(saved);
      localStorage.setItem('cam_orders', JSON.stringify(orders.slice(0, 20)));
      return new Promise((res) => setTimeout(() => res(saved), 600));
    },
    async getOrder(number) {
      await CAM.ready;
      const token = tokens.get(number);
      if (remoteOn() && token) {
        const o = await rpc('get_order', { p_number: number, p_token: token });
        if (o) return o;
      }
      const orders = JSON.parse(localStorage.getItem('cam_orders') || '[]');
      const o = orders.find((x) => x.number === number);
      if (!o) throw new Error('Order not found');
      return clone(o);
    },
    async trackOrder(number, email) {
      await CAM.ready;
      if (!remoteOn()) throw new Error('Order tracking is not available right now. Please call us.');
      const o = await rpc('track_order', { p_number: String(number).trim(), p_email: String(email).trim() });
      if (!o) throw new Error('We could not find an order with that number and email.');
      return o;
    },
    async getReviews(productId) {
      await CAM.ready;
      if (!remoteOn()) return { count: 0, average: 0, reviews: [], breakdown: {} };
      return rpc('get_reviews', { p_product: productId });
    },
    async submitReview(r) {
      await CAM.ready;
      if (!remoteOn()) throw new Error('Reviews are not available right now. Please try again later.');
      return rpc('submit_review', { p_product: r.productId, p_name: r.name, p_rating: +r.rating, p_body: r.body,
        p_title: r.title || null, p_location: r.location || null, p_email: r.email || null, p_order_number: r.orderNumber || null });
    },
    async subscribe(email) {
      await CAM.ready;
      if (remoteOn()) return rpc('subscribe_newsletter', { p_email: email });
      return true;
    },
  };

  /* ---------- helpers shared by every page ---------- */
  const fmt = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' });
  CAM.money = (n) => fmt.format(n || 0);
  CAM.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  CAM.qs = (k) => new URLSearchParams(location.search).get(k);
  CAM.sizeById = (id) => db().sizes.find((s) => s.id === id) || { id, label: id, inches: ['?', '?'], cm: ['?', '?'] };
  CAM.setting = (path, fallback) => {
    const v = path.split('.').reduce((o, k) => (o == null ? o : o[k]), db().settings || {});
    return v == null || v === '' ? fallback : v;
  };

  /** Price of a product for a size and a set of chosen options. */
  CAM.priceFor = (product, sizeId, options = {}) => {
    let price = product.prices[sizeId] ?? Math.min(...Object.values(product.prices));
    for (const opt of product.options) {
      const choice = opt.choices.find((c) => c.id === options[opt.id]);
      if (choice) price += +choice.price;
    }
    return price;
  };
  CAM.fromPrice = (p) => Math.min(...Object.values(p.prices));
  CAM.stars = (r) => {
    const full = Math.round(r * 2) / 2;
    let s = '';
    for (let i = 1; i <= 5; i++) s += `<span class="star ${i <= full ? 'on' : i - 0.5 === full ? 'half' : ''}">★</span>`;
    return `<span class="stars" aria-label="${r} out of 5 stars">${s}</span>`;
  };
})(window.CAM);
