/* Cart stored in localStorage under "cam_cart". */
(function (CAM) {
  const KEY = 'cam_cart';
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
  const write = (items) => {
    localStorage.setItem(KEY, JSON.stringify(items));
    document.dispatchEvent(new CustomEvent('cart:change', { detail: items }));
  };
  const keyOf = (productId, sizeId, options) =>
    [productId, sizeId, ...Object.keys(options).sort().map((k) => `${k}=${options[k]}`)].join('|');

  CAM.cart = {
    items: read,
    count: () => read().reduce((n, i) => n + i.qty, 0),
    add(productId, sizeId, options = {}, qty = 1) {
      const items = read();
      const key = keyOf(productId, sizeId, options);
      const found = items.find((i) => i.key === key);
      if (found) found.qty = Math.min(10, found.qty + qty);
      else items.push({ key, productId, sizeId, options, qty });
      write(items);
    },
    setQty(key, qty) {
      const items = read().map((i) => (i.key === key ? { ...i, qty: Math.max(1, Math.min(10, qty)) } : i));
      write(items);
    },
    remove(key) { write(read().filter((i) => i.key !== key)); },
    clear() { write([]); localStorage.removeItem('cam_promo'); },
    promo: {
      get: () => JSON.parse(localStorage.getItem('cam_promo') || 'null'),
      set: (p) => { localStorage.setItem('cam_promo', JSON.stringify(p)); document.dispatchEvent(new CustomEvent('cart:change')); },
      clear: () => { localStorage.removeItem('cam_promo'); document.dispatchEvent(new CustomEvent('cart:change')); },
    },
    /** Resolve cart items against the catalog and compute totals. */
    async summary({ provinceCode, delivery = 'standard', removal = false } = {}) {
      const items = read();
      const [products, meta] = await Promise.all([
        CAM.api.getProducts({ ids: items.map((i) => i.productId) }),
        CAM.api.getCatalogMeta(),
      ]);
      const lines = items
        .map((i) => {
          const product = products.find((p) => p.id === i.productId);
          if (!product) return null;
          const unit = CAM.priceFor(product, i.sizeId, i.options);
          return { ...i, product, unit, total: unit * i.qty };
        })
        .filter(Boolean);
      const subtotal = lines.reduce((s, l) => s + l.total, 0);
      const promo = CAM.cart.promo.get();
      let discount = 0;
      if (promo && (!promo.min || subtotal >= promo.min)) {
        discount = promo.type === 'percent' ? Math.round(subtotal * promo.value) / 100 : promo.value;
      }
      const ship = meta.shipping;
      let deliveryFee = 0;
      if (lines.length) {
        if (delivery === 'pickup') deliveryFee = 0;
        else if (delivery === 'white-glove') deliveryFee = ship.whiteGlove;
        else deliveryFee = subtotal - discount >= ship.freeThreshold ? 0 : ship.standardFee;
        if (delivery !== 'pickup' && provinceCode && ship.remoteSurcharge[provinceCode]) deliveryFee += ship.remoteSurcharge[provinceCode];
        if (removal && delivery !== 'pickup') deliveryFee += ship.removal;
      }
      const taxable = Math.max(0, subtotal - discount + deliveryFee);
      const prov = meta.provinces.find((p) => p.code === provinceCode);
      const taxes = prov ? prov.taxes.map((t) => ({ label: t.label, amount: Math.round(taxable * t.rate * 100) / 100 })) : [];
      const tax = taxes.reduce((s, t) => s + t.amount, 0);
      return {
        lines, subtotal, discount, promo, deliveryFee, taxes, tax,
        total: Math.round((taxable + tax) * 100) / 100,
        freeThreshold: ship.freeThreshold, meta,
      };
    },
  };

  /** Human-readable option summary for a cart line. */
  CAM.describeOptions = (product, options) =>
    product.options
      .map((opt) => {
        const c = opt.choices.find((x) => x.id === options[opt.id]);
        if (!c || c.price === 0 && (c.id === 'no' || c.id === 'none')) return null;
        return `${opt.label}: ${c.label}`;
      })
      .filter(Boolean);
})(window.CAM);
