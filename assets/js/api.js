/* Data access layer.
 * Every page gets data through CAM.api, which returns Promises.
 * Today it reads window.CAM_CATALOG (assets/js/data/catalog.js).
 * Later, replace the bodies with fetch() calls to a real API, e.g.
 *   getProducts: () => fetch('/api/products').then(r => r.json())
 * and the rest of the site keeps working unchanged.
 */
window.CAM = window.CAM || {};
(function (CAM) {
  const db = () => window.CAM_CATALOG;
  const delay = (v) => Promise.resolve(JSON.parse(JSON.stringify(v)));

  CAM.api = {
    getCatalogMeta() {
      const { currency, sizes, provinces, shipping, promoCodes } = db();
      return delay({ currency, sizes, provinces, shipping, promoCodes });
    },
    getProducts(query = {}) {
      let list = db().products;
      if (query.type) list = list.filter((p) => p.type === query.type);
      if (query.ids) list = list.filter((p) => query.ids.includes(p.id));
      return delay(list);
    },
    getProduct(id) {
      const p = db().products.find((x) => x.id === id);
      return p ? delay(p) : Promise.reject(new Error('Product not found'));
    },
    validatePromo(code) {
      const promo = db().promoCodes[String(code || '').trim().toUpperCase()];
      return promo ? delay({ code: String(code).trim().toUpperCase(), ...promo }) : Promise.reject(new Error('That code is not valid.'));
    },
    placeOrder(order) {
      // Demo only: no payment is taken. Saves the order in this browser.
      const number = 'CAM-' + Date.now().toString(36).toUpperCase().slice(-6) + Math.floor(Math.random() * 90 + 10);
      const saved = { ...order, number, createdAt: new Date().toISOString(), status: 'Confirmed' };
      const orders = JSON.parse(localStorage.getItem('cam_orders') || '[]');
      orders.unshift(saved);
      localStorage.setItem('cam_orders', JSON.stringify(orders.slice(0, 20)));
      return new Promise((res) => setTimeout(() => res(saved), 900));
    },
    getOrder(number) {
      const orders = JSON.parse(localStorage.getItem('cam_orders') || '[]');
      const o = orders.find((x) => x.number === number);
      return o ? delay(o) : Promise.reject(new Error('Order not found'));
    },
  };

  /* ---------- helpers shared by every page ---------- */
  const fmt = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' });
  CAM.money = (n) => fmt.format(n || 0);
  CAM.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  CAM.qs = (k) => new URLSearchParams(location.search).get(k);
  CAM.sizeById = (id) => db().sizes.find((s) => s.id === id);

  /** Price of a product for a size and a set of chosen options. */
  CAM.priceFor = (product, sizeId, options = {}) => {
    let price = product.prices[sizeId] ?? Math.min(...Object.values(product.prices));
    for (const opt of product.options) {
      const choice = opt.choices.find((c) => c.id === options[opt.id]);
      if (choice) price += choice.price;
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
