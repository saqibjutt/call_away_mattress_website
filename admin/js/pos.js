(function (CAM) {
  const A = CAM.admin;
  const KEY = 'cam_pos_sale';
  const FULFIL = [['carry-out', 'Taken today'], ['pickup-later', 'Pickup later'], ['delivery', 'Delivery']];

  const blank = () => ({ customer: null, lines: [], orderDiscount: 0, discountMode: 'amount', discountReason: '', fulfilment: 'carry-out', deliveryFee: null,
    removal: false, shipping: {}, taxProvince: null, taxExempt: false, exemptReason: '', taxManual: false, allowBackorder: false, notes: '', payments: [], cashGiven: null });

  A.route('pos', async (view) => {
    const ref = await A.ref();
    const ship = ref.settings.shipping || {};
    const store = ref.settings.store || {};
    const posCfg = ref.settings.pos || {};
    const methods = posCfg.paymentMethods || ['cash', 'debit', 'credit', 'e-transfer', 'financing'];
    let variants = await A.q(A.sb.from('inventory_view').select('*').eq('variant_active', true).order('product_name').order('size_sort'));
    const products = () => {
      const m = new Map();
      variants.filter((v) => v.product_active || sale.lines.some((l) => l.productId === v.product_id)).forEach((v) => {
        if (!m.has(v.product_id)) m.set(v.product_id, { id: v.product_id, name: v.product_name, type: v.product_type, category: v.category_name, options: (v.options || []).map((o) => ({ ...o, choices: o.choices || [] })), colors: v.colors, materials: v.materials || [], images: v.images || [], active: v.product_active, variants: [] });
        m.get(v.product_id).variants.push(v);
      });
      return [...m.values()];
    };

    let sale = Object.assign(blank(), JSON.parse(sessionStorage.getItem(KEY) || 'null') || {});
    const save = () => sessionStorage.setItem(KEY, JSON.stringify(sale));
    sale.taxProvince = sale.taxProvince || store.taxProvince || store.province || 'ON';

    // Start a sale for a customer from their profile (#/pos?customer=id)
    const preCustomer = A.hq().get('customer');
    if (preCustomer && (!sale.customer || sale.customer.id !== preCustomer)) {
      const c = await A.q(A.sb.from('customers').select('*').eq('id', preCustomer).maybeSingle());
      if (c) { sale.customer = c; sale.shipping = pickAddress(c); save(); }
    }

    view.innerHTML = `
      <div class="pos">
        <section class="pos-catalog">
          <div class="pos-search">
            <input type="search" id="pos-q" placeholder="Search name, SKU or scan a barcode" autocomplete="off">
            <div class="pos-chips"><button data-t="" class="on">All</button><button data-t="mattress">Mattresses</button><button data-t="bed">Beds</button><button data-t="bedding">Bedding</button></div>
          </div>
          <div class="pos-grid" id="pos-grid"></div>
        </section>
        <aside class="pos-cart a-card" id="pos-cart"></aside>
        <button class="btn btn-dark pos-jump" id="pos-jump" hidden></button>
      </div>`;
    view.querySelector('#pos-jump').addEventListener('click', () => view.querySelector('#pos-cart').scrollIntoView({ behavior: 'smooth' }));
    // Hide the floating "View sale" button while the sale panel is on screen.
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => view.querySelector('.pos').classList.toggle('cart-in-view', e.isIntersecting), { threshold: 0.05 }).observe(view.querySelector('#pos-cart'));
    }

    /* ---------------- catalog ---------------- */
    let filter = { q: '', t: '' };
    function drawGrid() {
      const q = filter.q.toLowerCase();
      const list = products().filter((p) => p.active && (!filter.t || p.type === filter.t)
        && (!q || `${p.name} ${p.category || ''} ${p.variants.map((v) => `${v.sku} ${v.barcode || ''}`).join(' ')}`.toLowerCase().includes(q)));
      view.querySelector('#pos-grid').innerHTML = list.map((p) => {
        const stock = p.variants.reduce((n, v) => n + v.stock_qty, 0);
        const from = Math.min(...p.variants.map((v) => +(v.sale_price ?? v.price)));
        return `<button class="pos-item" data-p="${A.esc(p.id)}">${A.thumb(p)}<b>${A.esc(p.name)}</b><span class="muted small">${A.esc(p.category || A.label(p.type))}</span>
          <span class="pos-item-foot"><span>from ${A.money(from)}</span><span class="stock ${stock <= 0 ? 'out' : ''}">${stock} in stock</span></span></button>`;
      }).join('') || '<p class="muted">No products match.</p>';
      view.querySelectorAll('.pos-item').forEach((b) => b.addEventListener('click', () => pickDialog(products().find((p) => p.id === b.dataset.p))));
    }
    const qEl = view.querySelector('#pos-q');
    qEl.addEventListener('input', A.debounce(() => { filter.q = qEl.value.trim(); drawGrid(); }, 120));
    qEl.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const code = qEl.value.trim().toLowerCase();
      const v = variants.find((x) => (x.barcode && x.barcode.toLowerCase() === code) || x.sku.toLowerCase() === code);
      if (v) { addLine(v, defaultOptions(v.options || []), 1); qEl.value = ''; filter.q = ''; drawGrid(); A.toast(`Added ${v.product_name} ${v.size_label}`); }
    });
    view.querySelectorAll('.pos-chips button').forEach((b) => b.addEventListener('click', () => {
      view.querySelectorAll('.pos-chips button').forEach((x) => x.classList.toggle('on', x === b)); filter.t = b.dataset.t; drawGrid();
    }));

    const defaultOptions = (opts) => CAM.opts.defaults(opts, true);
    const optionPrice = (opts, chosen) => CAM.opts.total(opts, chosen);
    const optionText = (opts, chosen) => CAM.opts.texts(opts, chosen);
    /** Buttons for one option. A quantity add-on (pillows) shows "No thanks" / "Add pillows", then − n +. */
    const optionPicker = (o, chosen) => {
      if (!CAM.opts.isQty(o)) {
        return `<div class="pos-opts">${o.choices.map((c) => `<button type="button" data-o="${A.esc(o.id)}" data-c="${A.esc(c.id)}" class="${chosen[o.id] === c.id ? 'on' : ''}">${c.swatch ? `<i style="background:${A.esc(c.swatch)}"></i>` : ''}${A.esc(c.label)}${+c.price ? ` <small>${c.price > 0 ? '+' : '−'}${A.money(Math.abs(c.price))}</small>` : ''}</button>`).join('')}</div>`;
      }
      const n = CAM.opts.count(o, chosen[o.id]); const max = CAM.opts.max(o); const each = +o.price || 0; const id = A.esc(o.id);
      return `<div class="pos-opts">
          <button type="button" data-qo="${id}" data-qn="0" class="${n ? '' : 'on'}">No thanks</button>
          <button type="button" data-qo="${id}" data-qn="${n || CAM.opts.start(o)}" class="${n ? 'on' : ''}">${A.esc(CAM.opts.addLabel(o))} <small>+${A.money(each)} each</small></button>
        </div>
        ${n ? `<div class="pos-optqty"><div class="qty sm"><button type="button" data-qo="${id}" data-qn="${n - 1}" aria-label="One less">−</button><span>${n}</span><button type="button" data-qo="${id}" data-qn="${Math.min(max, n + 1)}" aria-label="One more" ${n >= max ? 'disabled' : ''}>+</button></div>
          <span class="muted small">${n} ${A.esc(CAM.opts.unit(o, n))} · +${A.money(each * n)}</span></div>` : ''}`;
    };

    function pickDialog(p) {
      let v = p.variants.find((x) => x.size_id === 'queen' && x.stock_qty > 0) || p.variants.find((x) => x.stock_qty > 0) || p.variants[0];
      const chosen = defaultOptions(p.options);
      let qty = 1;
      const m = A.modal(p.name, '<div id="pk"></div>', { wide: true });
      const box = m.el.querySelector('#pk');
      const draw = () => {
        const unit = +(v.sale_price ?? v.price) + optionPrice(p.options, chosen);
        box.innerHTML = `<div class="pos-pick">
          <div class="pos-pick-art">${A.thumb(p)}</div>
          <div>
            <div class="a-label">Size</div>
            <div class="pos-sizes">${p.variants.map((x) => `<button type="button" data-v="${x.variant_id}" class="${x === v ? 'on' : ''}"><b>${A.esc(x.size_label)}</b><span>${x.sale_price != null ? `<s class="muted">${A.money(x.price)}</s> <b class="pos-sale">${A.money(x.sale_price)}</b>` : A.money(x.price)}</span><span class="stock ${x.stock_qty <= 0 ? 'out' : x.is_low ? 'low' : ''}">${x.stock_qty} in stock</span></button>`).join('')}</div>
            ${p.options.map((o) => `<div class="a-label">${A.esc(o.label)}</div>${optionPicker(o, chosen)}`).join('')}
            <div class="pos-pick-foot">
              <div class="qty"><button type="button" data-q="-1">−</button><span>${qty}</span><button type="button" data-q="1">+</button></div>
              <button type="button" class="btn btn-primary" id="pk-add">${v.stock_qty < qty ? 'Add as special sale' : 'Add'} · ${A.money(unit * qty)}</button>
            </div>
            ${v.stock_qty < qty ? `<p class="small warn-text">The stock count shows ${Math.max(0, v.stock_qty)}. You can still sell it: it is added as a <b>special sale</b> and the count is corrected later in Inventory.</p>` : ''}
          </div></div>`;
        box.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => { v = p.variants.find((x) => x.variant_id === b.dataset.v); draw(); }));
        box.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('click', () => { chosen[b.dataset.o] = b.dataset.c; draw(); }));
        box.querySelectorAll('[data-qo]').forEach((b) => b.addEventListener('click', () => { chosen[b.dataset.qo] = +b.dataset.qn; draw(); }));
        box.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { qty = Math.max(1, Math.min(99, qty + +b.dataset.q)); draw(); }));
        box.querySelector('#pk-add').addEventListener('click', () => { addLine(v, { ...chosen }, qty); m.close(); A.toast(`Added ${p.name} ${v.size_label}`); });
      };
      draw();
    }

    function addLine(v, chosen, qty) {
      const opts = v.options || [];
      const key = [v.variant_id, ...Object.keys(chosen).sort().map((k) => `${k}=${chosen[k]}`)].join('|');
      const found = sale.lines.find((l) => l.key === key && l.unitOverride == null && !l.discount);
      if (found) found.qty += qty;
      else sale.lines.push({ key, variantId: v.variant_id, productId: v.product_id, name: v.product_name, size: v.size_label, sku: v.sku,
        options: chosen, optionsText: optionText(opts, chosen), basePrice: +(v.sale_price ?? v.price) + optionPrice(opts, chosen), saleName: v.sale_name || null, unitOverride: null, discount: 0, qty });
      save(); drawCart();
    }

    // Units of each variant asked for in this sale vs the stock count.
    const shortLines = () => {
      const need = {}; sale.lines.forEach((l) => { need[l.variantId] = (need[l.variantId] || 0) + l.qty; });
      return sale.lines.filter((l) => { const v = variants.find((x) => x.variant_id === l.variantId); return v && !v.allow_backorder && need[l.variantId] > v.stock_qty; });
    };

    /* ---------------- totals (mirror of pos_checkout in the database) ---------------- */
    function totals() {
      const lines = sale.lines.map((l) => { const unit = l.unitOverride != null ? +l.unitOverride : l.basePrice; const disc = Math.min(Math.max(0, +l.discount || 0), unit * l.qty); return { ...l, unit, total: A.round2(unit * l.qty - disc) }; });
      const subtotal = A.round2(lines.reduce((n, l) => n + l.total, 0));
      const discount = Math.min(subtotal, A.round2(sale.discountMode === 'percent' ? subtotal * (+sale.orderDiscount || 0) / 100 : +sale.orderDiscount || 0));
      let fee = 0;
      if (sale.fulfilment === 'delivery' || sale.fulfilment === 'white-glove') fee = sale.deliveryFee != null && sale.deliveryFee !== '' ? +sale.deliveryFee : +(sale.fulfilment === 'white-glove' ? ship.whiteGlove : ship.standardFee) || 0;
      if (sale.removal) fee += +ship.removal || 0;
      fee = Math.max(0, fee);
      const taxable = Math.max(0, subtotal - discount + fee);
      const prov = ref.provinces.find((p) => p.code === sale.taxProvince) || ref.provinces[0];
      const taxes = sale.taxExempt ? [] : (prov.taxes || []).map((t) => ({ label: t.label, amount: A.round2(taxable * t.rate) }));
      const tax = A.round2(taxes.reduce((n, t) => n + t.amount, 0));
      const total = A.round2(taxable + tax);
      const paid = A.round2(sale.payments.reduce((n, p) => n + (+p.amount || 0), 0));
      return { lines, subtotal, discount, fee, taxes, tax, total, paid, balance: A.round2(total - paid) };
    }

    function pickAddress(c) { return { address: c.address || '', apt: c.apt || '', city: c.city || '', province: c.province || 'ON', postal: c.postal || '' }; }
    const delivers = () => sale.fulfilment === 'delivery' || sale.fulfilment === 'white-glove';

    /* ---------------- cart panel ---------------- */
    // Keep auto-filled payments matching the total when items, discounts or tax change.
    function syncPayments() {
      if (!sale.payments.length) return;
      const total = totals().total;
      const i = sale.payments.map((p) => !!p.auto).lastIndexOf(true);
      if (i >= 0) {
        const others = sale.payments.reduce((n, p, k) => n + (k === i ? 0 : +p.amount || 0), 0);
        sale.payments[i].amount = Math.max(0, A.round2(total - others)).toFixed(2);
      }
      let over = A.round2(sale.payments.reduce((n, p) => n + (+p.amount || 0), 0) - total);
      for (let k = sale.payments.length - 1; k >= 0 && over > 0.004; k -= 1) {
        const cut = Math.min(over, +sale.payments[k].amount || 0);
        sale.payments[k].amount = A.round2(+sale.payments[k].amount - cut).toFixed(2); over = A.round2(over - cut);
      }
    }

    // Tax follows the payment type unless staff picked it by hand:
    // cash or e-transfer only -> 0%, any card, debit, financing or other method -> provincial tax.
    const NO_TAX_METHODS = ['cash', 'e-transfer', 'etransfer', 'interac'];
    const autoTaxFree = () => {
      const used = sale.payments.filter((p) => +p.amount > 0 || p.auto).map((p) => p.method);
      return used.length > 0 && used.every((m) => NO_TAX_METHODS.includes(m));
    };
    function autoTax() {
      if (sale.taxManual) return;
      sale.taxExempt = autoTaxFree();
    }

    function drawCart() {
      autoTax();
      syncPayments();
      const t = totals();
      const short = shortLines();
      if (short.length) sale.allowBackorder = true;
      const prov = ref.provinces.find((p) => p.code === sale.taxProvince) || ref.provinces[0];
      const rate = Math.round((prov.taxes || []).reduce((n, x) => n + +x.rate, 0) * 10000) / 100;
      const taxName = (prov.taxes || []).map((x) => x.label.replace(/\s*[\d.]+%/, '')).join(' + ') || 'Tax';
      const cashIn = A.round2(sale.payments.filter((p) => p.method === 'cash').reduce((n, p) => n + (+p.amount || 0), 0));
      const given = sale.cashGiven != null ? +sale.cashGiven : cashIn;
      const up = (x) => { const c = Math.ceil(cashIn / x) * x; return c - cashIn < 0.005 ? cashIn + x : c; };
      const quick = cashIn > 0 ? [...new Set([cashIn, up(20), up(50), up(100)])].sort((x, y) => x - y).slice(0, 4) : [];
      const c = sale.customer;
      const cart = view.querySelector('#pos-cart');
      cart.innerHTML = `
        <div class="pos-cust">
          ${c ? `<div class="pos-cust-on"><div><b>${A.esc([c.first_name, c.last_name].filter(Boolean).join(' ') || c.email || 'Customer')}</b><div class="muted small">${A.esc([c.phone, c.email].filter(Boolean).join(' · '))}</div></div><button class="icon-x" id="cust-clear" title="Remove customer">×</button></div>`
            : `<div class="pos-cust-find"><input type="search" id="cust-q" placeholder="Find customer (name, phone, email)" autocomplete="off"><button class="btn btn-ghost btn-sm" id="cust-new">New</button><div class="pos-cust-res" id="cust-res" hidden></div></div><div class="muted small">Walk-in sale unless you pick a customer.</div>`}
        </div>
        <div class="pos-lines">${t.lines.length ? t.lines.map((l, i) => `<div class="pos-line" data-i="${i}">
            <div class="pos-line-main"><b>${A.esc(l.name)}</b> <span class="muted">${A.esc(l.size)}</span>${l.optionsText.map((x) => `<div class="muted small">${A.esc(x)}</div>`).join('')}${l.saleName && l.unitOverride == null ? `<div class="small pos-sale">On sale: ${A.esc(l.saleName)}</div>` : ''}${short.includes(sale.lines[i]) ? '<div class="pos-special">Special sale: not in the stock count</div>' : ''}
              <div class="pos-line-edit"><label>Price <input type="number" step="0.01" min="0" data-f="unit" value="${l.unit}"></label><label>Disc. <input type="number" step="0.01" min="0" data-f="discount" value="${+l.discount || ''}" placeholder="0"></label></div></div>
            <div class="pos-line-side"><div class="qty sm"><button data-q="-1">−</button><span>${l.qty}</span><button data-q="1">+</button></div><b>${A.money(l.total)}</b><button class="link-btn small" data-rm>Remove</button></div>
          </div>`).join('') : '<div class="pos-empty">Tap a product to add it to the sale.</div>'}</div>
        ${t.lines.length ? `
        <details class="pos-more" ${sale.orderDiscount || delivers() || sale.notes ? 'open' : ''}><summary>Discount, delivery and notes</summary>
          <div class="a-form">
            <div class="a-field"><label>Order discount</label><div class="a-inline"><input type="number" min="0" step="0.01" id="od" value="${+sale.orderDiscount || ''}" placeholder="0"><select id="odm"><option value="amount" ${sale.discountMode === 'amount' ? 'selected' : ''}>$</option><option value="percent" ${sale.discountMode === 'percent' ? 'selected' : ''}>%</option></select></div></div>
            ${A.field('discountReason', 'Reason', sale.discountReason, { attrs: 'id="odr" placeholder="e.g. floor model"' })}
            ${A.field('fulfilment', 'Fulfilment', sale.fulfilment, { options: FULFIL, attrs: 'id="ful"' })}
            ${delivers() ? A.field('deliveryFee', 'Delivery fee', sale.deliveryFee ?? (sale.fulfilment === 'white-glove' ? ship.whiteGlove : ship.standardFee), { type: 'number', attrs: 'id="dfee" min="0" step="0.01"' }) : '<div></div>'}
            ${A.field('removal', `Old mattress removal (+${A.money(ship.removal)})`, sale.removal, { type: 'checkbox', attrs: 'id="rem"', span: 2 })}
            ${delivers() ? `<div class="span-2 a-form inner">
              ${A.field('s_address', 'Delivery address', sale.shipping.address, { span: 2, attrs: 'id="s_address"' })}
              ${A.field('s_city', 'City', sale.shipping.city, { attrs: 'id="s_city"' })}
              ${A.field('s_postal', 'Postal code', sale.shipping.postal, { attrs: 'id="s_postal"' })}
              ${A.field('s_province', 'Province', sale.shipping.province || 'ON', { options: ref.provinces.map((p) => [p.code, p.name]), attrs: 'id="s_province"' })}
            </div>` : ''}
            ${A.field('taxProvince', 'Tax province', sale.taxProvince, { options: ref.provinces.map((p) => [p.code, `${p.code} · ${(p.taxes || []).map((x) => x.label).join(' + ')}`]), attrs: 'id="txp"' })}
            ${A.field('notes', 'Notes on the order', sale.notes, { span: 2, attrs: 'id="nts"' })}
          </div>
        </details>
        <div class="pos-tax">
          <div class="a-label">Tax</div>
          <div class="pos-seg" role="group" aria-label="Tax">
            <button type="button" data-tax="on" class="${sale.taxExempt ? '' : 'on'}">${A.esc(taxName)} ${rate}%</button>
            <button type="button" data-tax="off" class="${sale.taxExempt ? 'on' : ''}">0% tax</button>
          </div>
          <div class="pos-tax-hint muted small">${sale.taxManual ? `Set by hand. <button type="button" class="a-link" data-tax="auto">Go back to automatic</button>` : 'Automatic: 0% for cash or e-transfer, ' + A.esc(taxName) + ' ' + rate + '% for card, debit or financing.'}</div>
          ${sale.taxExempt && sale.taxManual ? `<input id="txr" class="pos-tax-reason" placeholder="Note (optional)" value="${A.esc(sale.exemptReason || '')}">` : ''}
        </div>
        <div class="a-totals">
          <div><span>Subtotal</span><span>${A.money(t.subtotal)}</span></div>
          ${t.discount ? `<div><span>Discount</span><span>−${A.money(t.discount)}</span></div>` : ''}
          ${t.fee ? `<div><span>Delivery and services</span><span>${A.money(t.fee)}</span></div>` : ''}
          ${t.taxes.map((x) => `<div><span>${A.esc(x.label)}</span><span>${A.money(x.amount)}</span></div>`).join('') || '<div><span>Tax (0%)</span><span>' + A.money(0) + '</span></div>'}
          <div class="big"><span>Total</span><span>${A.money(t.total)}</span></div>
        </div>
        <div class="pos-pay">
          <div class="a-label">Payment <span class="muted small">· tap a method, the amount due fills in. Add more for a split payment.</span></div>
          <div class="pos-tender-add">${methods.slice(0, 4).map((m) => `<button type="button" class="pos-tbtn" data-add-pay="${m}">${A.label(m)}</button>`).join('')}${methods.length > 4 ? `<select id="pay-more" class="pos-tbtn"><option value="">More…</option>${methods.slice(4).map((m) => `<option value="${m}">${A.label(m)}</option>`).join('')}</select>` : ''}</div>
          ${sale.payments.map((p, i) => `<div class="pos-tender" data-pi="${i}">
            <select data-pf="method" aria-label="Method">${methods.map((m) => `<option value="${m}" ${p.method === m ? 'selected' : ''}>${A.label(m)}</option>`).join('')}</select>
            <div class="pos-amt"><span>$</span><input type="number" inputmode="decimal" step="0.01" min="0" data-pf="amount" value="${p.amount}" aria-label="Amount"></div>
            ${t.balance > 0.004 ? `<button type="button" class="link-btn small" data-rest title="Add the rest owing to this payment">+ rest</button>` : '<span></span>'}
            <input data-pf="reference" placeholder="${p.method === 'cash' ? 'Note' : 'Ref / last 4'}" value="${A.esc(p.reference || '')}" aria-label="Reference">
            <button type="button" class="icon-x" data-prm aria-label="Remove payment">×</button></div>`).join('')}
          ${cashIn > 0 ? `<div class="pos-cash"><label>Cash received <div class="pos-amt"><span>$</span><input type="number" inputmode="decimal" id="cash-given" min="0" step="0.01" value="${given.toFixed(2)}"></div></label>
            <div class="pos-quick">${quick.map((q) => `<button type="button" data-cash="${q}">${q === cashIn ? 'Exact' : A.money(q)}</button>`).join('')}</div>
            <div id="change-due" class="pos-change">${given - cashIn >= 0.005 ? `Change due: <b>${A.money(given - cashIn)}</b>` : given < cashIn - 0.004 ? `${A.money(cashIn - given)} short` : 'No change'}</div></div>` : ''}
          <div class="pos-balance ${t.balance > 0.004 ? 'due' : 'ok'}">${t.balance > 0.004 ? `${t.paid > 0 ? 'Balance owing' : 'To pay'}: <b>${A.money(t.balance)}</b>` : t.balance < -0.004 ? `Overpaid by ${A.money(-t.balance)}. Lower a payment.` : 'Paid in full'}</div>
          ${short.length ? `<div class="pos-special-note">${short.length === 1 ? '1 item is' : `${short.length} items are`} not in the stock count. They will be sold as a <b>special sale</b> and stock goes below zero until you recount it in Inventory.</div>` : ''}
          <div class="pos-actions"><button class="btn btn-ghost" id="pos-clear">Clear</button><button class="btn btn-primary btn-lg" id="pos-done" ${t.balance < -0.004 ? 'disabled' : ''}>${t.paid > 0 && t.balance > 0.004 ? 'Save with deposit' : t.paid === 0 ? 'Save as unpaid order' : 'Complete sale'}</button></div>
        </div>` : ''}`;
      bindCart(t);
      const jump = view.querySelector('#pos-jump');
      const n = t.lines.reduce((k, l) => k + l.qty, 0);
      jump.hidden = !n; jump.textContent = `View sale · ${n} item${n === 1 ? '' : 's'} · ${A.money(t.total)}`;
    }

    function bindCart(t) {
      const cart = view.querySelector('#pos-cart');
      const on = (sel, ev, fn) => { const el = cart.querySelector(sel); if (el) el.addEventListener(ev, fn); };
      const redraw = () => { save(); drawCart(); };

      /* customer */
      on('#cust-clear', 'click', () => { sale.customer = null; sale.shipping = {}; redraw(); });
      on('#cust-new', 'click', () => {
        const m = A.modal('New customer', `<form class="a-form" id="nc">${A.customerFields({ province: store.province || 'ON' }, ref.provinces)}<div class="a-actions span-2"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-dark">Add customer</button></div></form>`, { wide: true });
        m.el.querySelector('#nc').addEventListener('submit', async (e) => {
          e.preventDefault();
          const c = await A.run(() => A.saveCustomer(null, A.formData(e.target)), 'Customer added');
          if (c) { sale.customer = c; sale.shipping = pickAddress(c); m.close(); redraw(); }
        });
      });
      const cq = cart.querySelector('#cust-q');
      if (cq) cq.addEventListener('input', A.debounce(async () => {
        const s = cq.value.replace(/[,()*%]/g, ' ').trim();
        const res = cart.querySelector('#cust-res');
        if (s.length < 2) { res.hidden = true; return; }
        const list = await A.q(A.sb.from('customers').select('*').or(`first_name.ilike.%${s}%,last_name.ilike.%${s}%,email.ilike.%${s}%,phone.ilike.%${s}%`).limit(8));
        res.hidden = false;
        res.innerHTML = list.map((c) => `<button data-c="${c.id}"><b>${A.esc([c.first_name, c.last_name].filter(Boolean).join(' ') || c.email)}</b><span class="muted small">${A.esc([c.phone, c.email].filter(Boolean).join(' · '))}</span></button>`).join('') || '<div class="muted small" style="padding:.5rem">No match. Use New.</div>';
        res.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { const c = list.find((x) => x.id === b.dataset.c); sale.customer = c; sale.shipping = pickAddress(c); redraw(); }));
      }, 250));

      /* lines */
      cart.querySelectorAll('.pos-line').forEach((el) => {
        const l = sale.lines[+el.dataset.i];
        el.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { l.qty = Math.max(1, Math.min(99, l.qty + +b.dataset.q)); redraw(); }));
        el.querySelector('[data-rm]').addEventListener('click', () => { sale.lines.splice(+el.dataset.i, 1); redraw(); });
        el.querySelector('[data-f="unit"]').addEventListener('change', (e) => { const v = e.target.value === '' ? null : Math.max(0, +e.target.value); l.unitOverride = v === l.basePrice ? null : v; redraw(); });
        el.querySelector('[data-f="discount"]').addEventListener('change', (e) => { l.discount = Math.max(0, +e.target.value || 0); redraw(); });
      });

      /* order settings */
      on('#od', 'change', (e) => { sale.orderDiscount = Math.max(0, +e.target.value || 0); redraw(); });
      on('#odm', 'change', (e) => { sale.discountMode = e.target.value; redraw(); });
      on('#odr', 'change', (e) => { sale.discountReason = e.target.value; save(); });
      on('#ful', 'change', (e) => {
        sale.fulfilment = e.target.value; sale.deliveryFee = null;
        if (delivers() && sale.shipping.province) sale.taxProvince = sale.shipping.province;
        redraw();
      });
      on('#dfee', 'change', (e) => { sale.deliveryFee = e.target.value === '' ? null : Math.max(0, +e.target.value); redraw(); });
      on('#rem', 'change', (e) => { sale.removal = e.target.checked; redraw(); });
      ['address', 'city', 'postal'].forEach((k) => on(`#s_${k}`, 'change', (e) => { sale.shipping[k] = e.target.value; save(); }));
      on('#s_province', 'change', (e) => { sale.shipping.province = e.target.value; sale.taxProvince = e.target.value; redraw(); });
      on('#txp', 'change', (e) => { sale.taxProvince = e.target.value; redraw(); });
      cart.querySelectorAll('[data-tax]').forEach((b) => b.addEventListener('click', () => {
        if (b.dataset.tax === 'auto') { sale.taxManual = false; redraw(); return; }
        sale.taxManual = true; sale.taxExempt = b.dataset.tax === 'off'; redraw();
      }));
      on('#txr', 'change', (e) => { sale.exemptReason = e.target.value; save(); });
      on('#nts', 'change', (e) => { sale.notes = e.target.value; save(); });

      /* payments */
      const addPay = (m) => {
        if (!m) return;
        const due = Math.max(0, totals().balance);
        if (due < 0.005 && sale.payments.length === 1 && sale.payments[0].method !== m) { sale.payments[0].method = m; sale.cashGiven = null; redraw(); return; }
        if (due < 0.005) { A.toast('The sale is already fully paid. Lower a payment first to split it.'); return; }
        sale.payments.forEach((x) => { x.auto = false; });
        sale.payments.push({ method: m, amount: due.toFixed(2), reference: '', auto: true }); sale.cashGiven = null; redraw();
      };
      cart.querySelectorAll('[data-add-pay]').forEach((b) => b.addEventListener('click', () => addPay(b.dataset.addPay)));
      on('#pay-more', 'change', (e) => addPay(e.target.value));
      cart.querySelectorAll('.pos-tender').forEach((el) => {
        const p = sale.payments[+el.dataset.pi];
        el.querySelectorAll('[data-pf]').forEach((i) => i.addEventListener('change', () => { p[i.dataset.pf] = i.dataset.pf === 'amount' ? Math.max(0, +i.value || 0).toFixed(2) : i.value; if (i.dataset.pf === 'amount') p.auto = false; if (i.dataset.pf !== 'reference') sale.cashGiven = null; redraw(); }));
        el.querySelector('[data-prm]').addEventListener('click', () => { sale.payments.splice(+el.dataset.pi, 1); sale.cashGiven = null; redraw(); });
        const rest = el.querySelector('[data-rest]');
        if (rest) rest.addEventListener('click', () => { p.amount = A.round2(+p.amount + Math.max(0, totals().balance)).toFixed(2); sale.cashGiven = null; redraw(); });
      });
      const showChange = () => {
        const cash = sale.payments.filter((p) => p.method === 'cash').reduce((n, p) => n + +p.amount, 0);
        const change = A.round2((+sale.cashGiven || 0) - cash);
        const el = cart.querySelector('#change-due'); if (!el) return;
        el.innerHTML = change >= 0.005 ? `Change due: <b>${A.money(change)}</b>` : change <= -0.005 ? `${A.money(-change)} short` : 'No change';
      };
      on('#cash-given', 'input', (e) => { sale.cashGiven = e.target.value === '' ? null : +e.target.value; save(); showChange(); });
      cart.querySelectorAll('[data-cash]').forEach((b) => b.addEventListener('click', () => { sale.cashGiven = +b.dataset.cash; cart.querySelector('#cash-given').value = (+b.dataset.cash).toFixed(2); save(); showChange(); }));

      on('#pos-clear', 'click', async () => { if (await A.confirm('Clear this sale?', 'All items, the customer and payments are removed from the screen.', { okLabel: 'Clear' })) { sale = blank(); sale.taxProvince = store.taxProvince || 'ON'; redraw(); } });
      on('#pos-done', 'click', (e) => complete(e.currentTarget, t));
    }

    async function complete(btn, t) {
      if (delivers() && !(sale.shipping.address || '').trim()) { A.toast('Enter the delivery address.', 'error'); return; }
      if (t.paid === 0 && !sale.customer && !(await A.confirm('Save an unpaid sale?', 'No payment and no customer are recorded. You can take payment later from the order page.', { okLabel: 'Save' }))) return;
      const c = sale.customer;
      const payload = {
        customerId: c ? c.id : null,
        customer: c ? { firstName: c.first_name, lastName: c.last_name, email: c.email, phone: c.phone } : {},
        shipping: delivers() ? { ...sale.shipping } : {},
        items: sale.lines.map((l) => ({ variantId: l.variantId, qty: l.qty, options: l.options, ...(l.unitOverride != null ? { unitPrice: +l.unitOverride } : {}), discount: +l.discount || 0 })),
        orderDiscount: t.discount, discountReason: sale.discountReason, fulfilment: sale.fulfilment,
        deliveryFee: delivers() && sale.deliveryFee != null ? +sale.deliveryFee : null, removal: sale.removal,
        taxProvince: sale.taxProvince, taxExempt: sale.taxExempt, allowBackorder: sale.allowBackorder || shortLines().length > 0,
        notes: [sale.notes, sale.taxExempt ? (sale.taxManual ? `No tax charged (set by staff)${(sale.exemptReason || '').trim() ? ': ' + sale.exemptReason.trim() : ''}` : 'No tax charged: paid by cash or e-transfer') : '', shortLines().length ? 'Special sale: sold beyond the stock count' : ''].filter(Boolean).join('\n'),
        payments: sale.payments.filter((p) => +p.amount > 0).map((p) => ({ method: p.method, amount: +p.amount, reference: p.reference })),
      };
      A.busy(btn, true, 'Saving…');
      const order = await A.run(() => A.rpc('pos_checkout', { payload }));
      A.busy(btn, false);
      if (!order) return;
      const cashGiven = +(view.querySelector('#cash-given') || {}).value || 0;
      const cash = payload.payments.filter((p) => p.method === 'cash').reduce((n, p) => n + p.amount, 0);
      sale = blank(); sale.taxProvince = store.taxProvince || 'ON'; save();
      variants = await A.q(A.sb.from('inventory_view').select('*').eq('variant_active', true).order('product_name').order('size_sort'));
      drawGrid(); drawCart();
      const m = A.modal('Sale saved', `<div class="pos-done"><div class="tick">✓</div><h2>${A.esc(order.number)}</h2>
        <p>Total ${A.money(order.totals.total)} · paid ${A.money(order.totals.paid)}${order.totals.balance > 0.004 ? ` · <b>owing ${A.money(order.totals.balance)}</b>` : ''}</p>
        ${cashGiven > cash ? `<p class="big">Change due: <b>${A.money(cashGiven - cash)}</b></p>` : ''}
        <div class="a-actions center"><button class="btn btn-ghost" id="d-print">Print receipt</button><a class="btn btn-ghost" href="#/orders/${order.id}" id="d-open">Open order</a><button class="btn btn-primary" data-close>New sale</button></div></div>`);
      if (cashGiven > cash) { order.cashGiven = cashGiven; order.changeDue = A.round2(cashGiven - cash); }
      m.el.querySelector('#d-print').addEventListener('click', () => A.printReceipt(order));
      m.el.querySelector('#d-open').addEventListener('click', () => m.close());
    }

    drawGrid();
    drawCart();
  });
})(window.CAM);
