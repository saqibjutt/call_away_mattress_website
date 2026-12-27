(async function (CAM) {
  const root = document.getElementById('co-root');
  const meta = await CAM.api.getCatalogMeta();
  const KEY = 'cam_checkout';
  const data = Object.assign({
    step: 1,
    email: '', phone: '', firstName: '', lastName: '', address: '', apt: '', city: '', province: 'ON', postal: '', notes: '',
    delivery: 'standard', removal: false, window: 'any', payment: 'card', cardName: '', cardNumber: '', cardExp: '', cardCvc: '', terms: false,
  }, JSON.parse(sessionStorage.getItem(KEY) || '{}'));
  const save = () => sessionStorage.setItem(KEY, JSON.stringify({ ...data, cardNumber: '', cardCvc: '' }));
  const STEPS = ['Shipping', 'Delivery & payment', 'Review'];

  // Payment setup comes from Admin > Settings > Payments. No real gateway is connected yet:
  // in test mode card and PayPal payments are simulated; in live mode only offline methods show.
  const PAY_DEFAULTS = {
    card: { label: 'Credit or debit card', note: 'Visa, Mastercard, American Express.' },
    paypal: { label: 'PayPal', note: 'Pay with your PayPal account.' },
    interac: { label: 'Interac e-Transfer', note: 'We email you payment instructions after you order.' },
    financing: { label: 'Monthly financing', note: '0% for 12 months on approved credit. We contact you to apply.' },
    pay_later: { label: 'Pay in store or on delivery', note: 'Pay by debit, credit or cash when you pick up or when we deliver.' },
  };
  const payCfg = () => CAM.setting('payments', null) || { mode: 'test', methods: { card: { enabled: true }, paypal: { enabled: true }, interac: { enabled: true }, financing: { enabled: true } } };
  const testMode = () => (payCfg().mode || 'test') !== 'live';
  function payMethods() {
    const cfg = payCfg();
    return Object.keys(PAY_DEFAULTS).filter((k) => {
      const m = (cfg.methods || {})[k];
      if (!m || !m.enabled) return false;
      if (!testMode() && ['card', 'paypal'].includes(k) && !cfg.connected) return false;
      return true;
    }).map((k) => ({ id: k, ...PAY_DEFAULTS[k], ...Object.fromEntries(Object.entries(cfg.methods[k]).filter(([, v]) => v !== '')) }));
  }
  const payLabel = (id) => (payMethods().find((m) => m.id === id) || PAY_DEFAULTS[id] || { label: id }).label;
  function luhn(num) {
    let sum = 0; let dbl = false;
    for (let i = num.length - 1; i >= 0; i -= 1) { let d = +num[i]; if (dbl) { d *= 2; if (d > 9) d -= 9; } sum += d; dbl = !dbl; }
    return sum % 10 === 0;
  }

  const POSTAL = /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z][ -]?\d[ABCEGHJ-NPRSTV-Z]\d$/i;
  // First letter of a postal code must match the province.
  const POSTAL_PREFIX = { NL: 'A', NS: 'B', PE: 'C', NB: 'E', QC: 'GHJ', ON: 'KLMNP', MB: 'R', SK: 'S', AB: 'T', BC: 'V', NT: 'X', NU: 'X', YT: 'Y' };
  const fmtPostal = (v) => { const c = v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); return c.length > 3 ? `${c.slice(0, 3)} ${c.slice(3)}` : c; };
  const fmtPhone = (v) => { const d = v.replace(/\D/g, '').replace(/^1/, '').slice(0, 10); return d.length > 6 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : d.length > 3 ? `(${d.slice(0, 3)}) ${d.slice(3)}` : d; };
  const fmtCard = (v) => v.replace(/\D/g, '').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ');
  const fmtExp = (v) => { const d = v.replace(/\D/g, '').slice(0, 4); return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; };

  const field = (id, label, opts = {}) => `<div class="field" data-f="${id}">
    <label for="${id}">${label}${opts.optional ? ' <span class="muted" style="font-weight:400">(optional)</span>' : ''}</label>
    <input id="${id}" name="${id}" value="${CAM.esc(data[id])}" ${opts.attrs || ''}>
    <span class="error">${opts.error || 'Please fill this in.'}</span></div>`;

  function validators() {
    return {
      1: {
        email: () => /^\S+@\S+\.\S+$/.test(data.email) || 'Enter a valid email address.',
        phone: () => data.phone.replace(/\D/g, '').length === 10 || 'Enter a 10-digit phone number.',
        firstName: () => !!data.firstName.trim(),
        lastName: () => !!data.lastName.trim(),
        address: () => !!data.address.trim(),
        city: () => !!data.city.trim(),
        postal: () => {
          if (!POSTAL.test(data.postal)) return 'Enter a postal code like M5V 1A1.';
          return POSTAL_PREFIX[data.province].includes(data.postal[0].toUpperCase()) || `That postal code isn't in ${meta.provinces.find((p) => p.code === data.province).name}.`;
        },
      },
      2: data.payment === 'card' ? {
        cardName: () => !!data.cardName.trim(),
        cardNumber: () => {
          const n = data.cardNumber.replace(/\D/g, '');
          if (n.length < 15) return 'Enter the full card number.';
          return luhn(n) || 'That card number is not valid. Check the digits.';
        },
        cardExp: () => {
          const m = data.cardExp.match(/^(\d{2})\/(\d{2})$/); if (!m || +m[1] < 1 || +m[1] > 12) return 'Use MM/YY.';
          const exp = new Date(2000 + +m[2], +m[1]); return exp > new Date() || 'This card has expired.';
        },
        cardCvc: () => /^\d{3,4}$/.test(data.cardCvc) || 'Enter 3 or 4 digits.',
      } : {},
      3: { terms: () => data.terms || 'Please tick the box to accept the terms of sale.' },
    };
  }

  function validate(step) {
    let ok = true; let first = null;
    for (const [k, fn] of Object.entries(validators()[step])) {
      const r = fn(); const el = root.querySelector(`[data-f="${k}"]`);
      if (r !== true) { ok = false; if (el) { el.classList.add('invalid'); const msg = el.querySelector('.error'); if (typeof r === 'string' && msg) msg.textContent = r; first = first || el; } }
      else if (el) el.classList.remove('invalid');
    }
    if (first) { first.scrollIntoView({ behavior: 'smooth', block: 'center' }); first.querySelector('input,select')?.focus({ preventScroll: true }); }
    return ok;
  }

  function stepShipping() {
    return `<h2>Contact &amp; shipping</h2>
      <div class="field-row">${field('email', 'Email', { attrs: 'type="email" autocomplete="email" placeholder="you@example.ca"' })}${field('phone', 'Phone', { attrs: 'type="tel" autocomplete="tel" placeholder="(416) 555-0123"' })}</div>
      <p class="small muted" style="margin-top:-.4rem">We'll text you to book a delivery window.</p>
      <div class="field-row">${field('firstName', 'First name', { attrs: 'autocomplete="given-name"' })}${field('lastName', 'Last name', { attrs: 'autocomplete="family-name"' })}</div>
      ${field('address', 'Street address', { attrs: 'autocomplete="address-line1" placeholder="123 Main Street"' })}
      ${field('apt', 'Apartment, suite, buzzer', { optional: true, attrs: 'autocomplete="address-line2"' })}
      <div class="field-row field-row-3">
        ${field('city', 'City', { attrs: 'autocomplete="address-level2"' })}
        <div class="field" data-f="province"><label for="province">Province / territory</label>
          <select id="province" name="province" autocomplete="address-level1">${meta.provinces.map((p) => `<option value="${p.code}" ${p.code === data.province ? 'selected' : ''}>${p.name}</option>`).join('')}</select></div>
        ${field('postal', 'Postal code', { attrs: 'autocomplete="postal-code" placeholder="A1A 1A1" maxlength="7"' })}
      </div>
      <div class="field"><label for="notes">Delivery notes <span class="muted" style="font-weight:400">(optional)</span></label><input id="notes" name="notes" value="${CAM.esc(data.notes)}" placeholder="Stairs, elevator booking, gate code…"></div>
      <div class="step-actions"><a href="cart.html" class="link-btn">← Back to cart</a><button class="btn btn-primary btn-lg" data-next>Continue to delivery</button></div>`;
  }

  function stepDelivery(s) {
    if (data.delivery === 'white-glove') data.delivery = 'standard'; // option no longer offered
    const ship = meta.shipping;
    const remote = ship.remoteSurcharge[data.province];
    const std = CAM.money(ship.standardFee);
    const radio = (name, v, title, desc, price) => `<label class="radio-card"><input type="radio" name="${name}" value="${v}" ${data[name] === v ? 'checked' : ''}><span class="rc-body"><b>${title}</b><p>${desc}</p></span>${price ? `<span class="rc-price">${price}</span>` : ''}</label>`;
    return `<h2>Delivery</h2>
      ${remote ? `<div class="notice warn">A remote delivery surcharge of ${CAM.money(remote)} applies in ${meta.provinces.find((p) => p.code === data.province).name}.</div>` : ''}
      ${radio('delivery', 'standard', 'Standard delivery', 'Curbside or to your door in 1 to 2 business days.', std)}
      ${radio('delivery', 'pickup', 'Pick up in store <span class="rc-tag">⚡ Same-day pickup</span>', `<span class="rc-today">Ready today</span> at ${storeAddress()}.`, 'No delivery fee')}
      <label class="check" style="margin:.4rem 0 1rem" ${data.delivery === 'pickup' ? 'hidden' : ''}><input type="checkbox" id="removal" ${data.removal ? 'checked' : ''}> Remove my old mattress (${CAM.money(ship.removal)})</label>
      <div class="field" ${data.delivery === 'pickup' ? 'hidden' : ''}><label for="window">Preferred delivery time</label><select id="window" name="window">
        ${[['any', 'Any time'], ['morning', 'Morning, 8 am to 12 pm'], ['afternoon', 'Afternoon, 12 pm to 5 pm'], ['evening', 'Evening, 5 pm to 9 pm'], ['weekend', 'Weekend']].map(([v, l]) => `<option value="${v}" ${data.window === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <h2 style="margin-top:1.6rem">Payment</h2>
      ${paymentHTML(s, radio)}
      <div class="step-actions"><button class="link-btn" data-back>← Back to shipping</button><button class="btn btn-primary btn-lg" data-next>Review order</button></div>`;
  }

  function paymentHTML(s, radio) {
    const methods = payMethods();
    if (!methods.length) return '<div class="notice warn">Online payment is not set up yet. Please call us to complete your order.</div>';
    if (!methods.some((m) => m.id === data.payment)) data.payment = methods[0].id;
    const cfg = payCfg();
    const banner = testMode()
      ? `<div class="notice warn pay-test"><b>Test mode.</b> No real money is charged. Use card <b>4242 4242 4242 4242</b> for an approved payment or <b>4000 0000 0000 0002</b> to see a decline. Any name, a future expiry and any 3 digits work.</div>`
      : '<div class="notice">🔒 Your payment details are sent securely.</div>';
    return banner + methods.map((m) => {
      let desc = m.note || '';
      if (m.id === 'financing') desc += ` About ${CAM.money(s.total / 12)} a month over 12 months.`;
      let extra = '';
      if (m.id === 'card' && data.payment === 'card') {
        extra = `<div class="card-fields">
        ${field('cardName', 'Name on card', { attrs: 'autocomplete="cc-name"' })}
        ${field('cardNumber', 'Card number', { attrs: 'inputmode="numeric" autocomplete="cc-number" placeholder="4242 4242 4242 4242"' })}
        <div class="field-row">${field('cardExp', 'Expiry (MM/YY)', { attrs: 'inputmode="numeric" autocomplete="cc-exp" placeholder="MM/YY"' })}${field('cardCvc', 'CVC', { attrs: 'inputmode="numeric" autocomplete="cc-csc" placeholder="123"' })}</div></div>`;
      }
      if (m.id === 'paypal' && data.payment === 'paypal' && testMode()) extra = '<p class="small muted pay-extra">Test mode: the PayPal payment is approved automatically when you place the order.</p>';
      if (m.id === 'interac' && data.payment === 'interac' && (cfg.methods.interac.email || cfg.methods.interac.instructions)) {
        extra = `<p class="small muted pay-extra">${cfg.methods.interac.email ? `Send the e-Transfer to <b>${CAM.esc(cfg.methods.interac.email)}</b> with your order number in the message. ` : ''}${CAM.esc(cfg.methods.interac.instructions || '')}</p>`;
      }
      return radio('payment', m.id, CAM.esc(m.label), CAM.esc(desc)) + extra;
    }).join('');
  }

  function stepReview(s) {
    const prov = meta.provinces.find((p) => p.code === data.province);
    const dl = { standard: 'Standard delivery', 'white-glove': 'White glove delivery', pickup: 'Pick up in store' }[data.delivery];
    const pay = data.payment === 'card' ? `Card ending in ${data.cardNumber.replace(/\D/g, '').slice(-4) || '••••'}` : CAM.esc(payLabel(data.payment));
    return `<h2>Review your order</h2>
      <div class="review-block"><div><h4>Contact</h4><p>${CAM.esc(data.firstName)} ${CAM.esc(data.lastName)}<br>${CAM.esc(data.email)} · ${CAM.esc(data.phone)}</p></div><button class="link-btn small" data-goto="1">Edit</button></div>
      <div class="review-block"><div><h4>${data.delivery === 'pickup' ? 'Billing address' : 'Ship to'}</h4><p>${CAM.esc(data.address)}${data.apt ? ', ' + CAM.esc(data.apt) : ''}<br>${CAM.esc(data.city)}, ${prov.code} ${CAM.esc(data.postal.toUpperCase())}<br>Canada</p></div><button class="link-btn small" data-goto="1">Edit</button></div>
      <div class="review-block"><div><h4>Delivery</h4><p>${dl}${data.removal && data.delivery !== 'pickup' ? ' + old mattress removal' : ''}${data.delivery !== 'pickup' && data.window !== 'any' ? `<br><span class="muted small">Preferred: ${{ morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', weekend: 'Weekend' }[data.window]}</span>` : ''}</p></div><button class="link-btn small" data-goto="2">Edit</button></div>
      <div class="review-block"><div><h4>Payment</h4><p>${pay}</p></div><button class="link-btn small" data-goto="2">Edit</button></div>
      <div class="field terms-field" data-f="terms"><label class="check"><input type="checkbox" id="terms" ${data.terms ? 'checked' : ''}> <span>I agree to the <a href="terms.html" target="_blank" rel="noopener">terms of sale</a> and <a href="privacy.html" target="_blank" rel="noopener">privacy policy</a>.</span></label><span class="error">Please tick the box to accept the terms of sale.</span></div>
      <div class="notice warn" id="place-error" role="alert" hidden></div>
      <div class="step-actions"><button class="link-btn" data-back>← Back</button><button class="btn btn-primary btn-lg" data-place>Place order · ${CAM.money(s.total)}</button></div>`;
  }

  function summaryHTML(s) {
    return `<aside class="card summary"><h3>Order summary</h3>
      ${s.lines.map((l) => `<div class="mini-line"><div class="thumb">${CAM.productArt(l.product, { finish: CAM.swatchFor(l.product, l.options) })}<em>${l.qty}</em></div>
        <div><b style="color:var(--navy)">${CAM.esc(l.product.name)}</b><div class="muted small">${CAM.sizeById(l.sizeId).label}${CAM.describeOptions(l.product, l.options).length ? ' · ' + CAM.describeOptions(l.product, l.options).map(CAM.esc).join(' · ') : ''}</div></div>
        <b>${CAM.money(l.total)}</b></div>`).join('')}
      <div style="height:.6rem"></div>
      <div class="sum-row"><span>Subtotal</span><span>${CAM.money(s.subtotal)}</span></div>
      ${s.discount ? `<div class="sum-row"><span>Promo ${CAM.esc(s.promo.code)}</span><span class="neg">− ${CAM.money(s.discount)}</span></div>` : ''}
      <div class="sum-row"><span>Delivery</span><span>${data.delivery === 'pickup' ? 'Pickup' : CAM.money(s.deliveryFee)}</span></div>
      ${s.taxes.map((t) => `<div class="sum-row"><span>${t.label}</span><span>${CAM.money(t.amount)}</span></div>`).join('')}
      <div class="sum-row total"><span>Total (CAD)</span><span>${CAM.money(s.total)}</span></div>
      <p class="small muted" style="margin:.8rem 0 0">Taxes are based on ${meta.provinces.find((p) => p.code === data.province).name}.</p></aside>`;
  }

  async function summary() { return CAM.cart.summary({ provinceCode: data.province, delivery: data.delivery, removal: data.removal }); }

  let shownStep = 0;
  async function render() {
    const s = await summary();
    if (!s.lines.length) {
      root.innerHTML = `<div class="empty card" style="padding:3rem"><h2>Your cart is empty</h2><p class="muted">Add something before checking out.</p><a href="shop.html" class="btn btn-primary">Go to shop</a></div>`;
      return;
    }
    const body = data.step === 1 ? stepShipping() : data.step === 2 ? stepDelivery(s) : stepReview(s);
    root.innerHTML = `<div class="checkout-layout"><div>
      <ol class="stepper">${STEPS.map((t, i) => `<li class="${i + 1 < data.step ? 'done' : i + 1 === data.step ? 'current' : ''}" ${i + 1 === data.step ? 'aria-current="step"' : ''}><span>${t}</span></li>`).join('')}</ol>
      <form class="card step-panel${shownStep !== data.step ? ' enter' : ''}" novalidate>${body}</form></div>${summaryHTML(s)}</div>`;
    shownStep = data.step;
    bind();
  }

  async function refreshSummary() {
    const s = await summary();
    const old = root.querySelector('.summary'); if (old) old.outerHTML = summaryHTML(s);
  }

  function bind() {
    const form = root.querySelector('form');
    form.addEventListener('submit', (e) => e.preventDefault());
    form.querySelectorAll('input, select').forEach((el) => {
      const evt = el.type === 'checkbox' || el.type === 'radio' || el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(evt, () => {
        if (el.type === 'radio') { data[el.name] = el.value; save(); render(); return; }
        if (el.type === 'checkbox') data[el.id] = el.checked;
        else {
          if (el.id === 'postal') el.value = fmtPostal(el.value);
          if (el.id === 'phone') el.value = fmtPhone(el.value);
          if (el.id === 'cardNumber') el.value = fmtCard(el.value);
          if (el.id === 'cardExp') el.value = fmtExp(el.value);
          data[el.name || el.id] = el.value;
        }
        el.closest('.field')?.classList.remove('invalid');
        save();
        if (['province', 'removal'].includes(el.id)) refreshSummary();
      });
    });
    form.querySelector('[data-next]')?.addEventListener('click', () => {
      if (!validate(data.step)) return;
      data.step += 1; save(); render(); window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    form.querySelector('[data-back]')?.addEventListener('click', () => { data.step -= 1; save(); render(); });
    form.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => { data.step = +b.dataset.goto; save(); render(); }));
    form.querySelector('[data-place]')?.addEventListener('click', placeOrder);
  }

  function showPlaceError(msg) {
    const box = root.querySelector('#place-error');
    if (box) { box.innerHTML = msg; box.hidden = false; box.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    CAM.toast(msg);
  }

  async function placeOrder(e) {
    const btn = e.currentTarget;
    const errBox = root.querySelector('#place-error'); if (errBox) errBox.hidden = true;
    if (!validate(3)) return;
    if (data.payment === 'card' && Object.keys(validators()[2]).some((k) => validators()[2][k]() !== true)) {
      data.step = 2; save(); render(); setTimeout(() => validate(2), 50); return;
    }
    btn.disabled = true; btn.textContent = 'Placing order…';
    let s; let order;
    try {
      s = await summary();
      order = await CAM.api.placeOrder({
        promoCode: s.promo && s.discount ? s.promo.code : null,
        customer: { email: data.email, phone: data.phone, firstName: data.firstName, lastName: data.lastName },
        shipping: { address: data.address, apt: data.apt, city: data.city, province: data.province, postal: data.postal.toUpperCase(), notes: data.notes, country: 'CA' },
        delivery: { method: data.delivery, removal: data.removal, window: data.window },
        payment: { method: data.payment, last4: data.payment === 'card' ? data.cardNumber.replace(/\D/g, '').slice(-4) : null },
        items: s.lines.map((l) => ({ productId: l.productId, name: l.product.name, sizeId: l.sizeId, options: l.options, qty: l.qty, unit: l.unit, total: l.total })),
        totals: { subtotal: s.subtotal, discount: s.discount, delivery: s.deliveryFee, taxes: s.taxes, tax: s.tax, total: s.total },
      });
      if (!order || !order.number) throw new Error('The store did not confirm the order.');
    } catch (err) {
      console.error(err);
      btn.disabled = false; btn.textContent = 'Place order · ' + CAM.money(s ? s.total : 0);
      const m = String((err && err.message) || '');
      const friendly = /fetch|network|load failed/i.test(m) ? 'We could not reach the store. Check your connection and try again.' : m || 'We could not place your order. Please try again.';
      showPlaceError(`<b>Your order was not placed.</b> ${CAM.esc(friendly)}`);
      return;
    }
    CAM.cart.clear();
    sessionStorage.removeItem(KEY);
    location.href = `checkout.html?order=${encodeURIComponent(order.number)}`;
  }

  function payNote(o) {
    const m = o.payment && o.payment.method;
    const label = m === 'card' ? `card ending in ${o.payment.last4 || '••••'}` : payLabel(m);
    let t;
    if (o.paymentStatus === 'paid') t = `Paid in full by ${CAM.esc(label)}.`;
    else if (m === 'interac') {
      const ia = (payCfg().methods || {}).interac || {};
      t = `Payment due by Interac e-Transfer${ia.email ? ` to <b>${CAM.esc(ia.email)}</b>` : ''}. Put ${CAM.esc(o.number)} in the message.`;
    } else if (m === 'financing') t = 'We will contact you to set up financing before your order ships.';
    else if (m === 'pay_later') t = 'Payment is due when you pick up or when we deliver.';
    else t = `Payment by ${CAM.esc(label)} is pending.`;
    if (o.isTest) t += ' <b>Test order:</b> no real money was charged.';
    else if (CAM.source !== 'supabase') t += ' Demo order. No payment was taken.';
    return t;
  }

  // Store address for pickup lines. Skips the city when the saved address already ends with it.
  function storeAddress() {
    const addr = String(CAM.setting('store.address', '123 Sleepwell Avenue')).trim();
    const city = String(CAM.setting('store.city', 'Toronto')).trim();
    return CAM.esc(city && !addr.toLowerCase().includes(city.toLowerCase()) ? `${addr}, ${city}` : addr);
  }

  async function renderConfirmation(number) {
    let o;
    try { o = await CAM.api.getOrder(number); } catch { root.innerHTML = `<div class="empty card"><h2>Order not found</h2><a class="btn btn-primary" href="index.html">Back home</a></div>`; return; }
    document.getElementById('co-title').textContent = 'Order confirmed';
    document.title = 'Order confirmed | Call Away Mattress & Furniture';
    const prov = meta.provinces.find((p) => p.code === o.shipping.province);
    const eta = new Date(o.createdAt); eta.setDate(eta.getDate() + (o.delivery.method === 'pickup' ? 0 : 2)); // pickup same day, delivery 1 to 2 business days
    root.innerHTML = `<div class="card confirm" style="max-width:820px;margin:0 auto">
      <div class="tick">✓</div>
      <h2>Thank you, ${CAM.esc(o.customer.firstName)}!</h2>
      <p class="muted">Your order <b style="color:var(--navy)">${CAM.esc(o.number)}</b> ${o.paymentStatus === 'paid' ? 'is paid and confirmed' : 'has been received'}. A receipt is on its way to ${CAM.esc(o.customer.email)}.</p>
      <div class="timeline"><div class="on">Order placed</div><div>Preparing</div><div>${o.delivery.method === 'pickup' ? 'Ready for pickup' : 'Out for delivery'}</div><div>${o.delivery.method === 'pickup' ? 'Picked up' : 'Delivered'}</div></div>
      <p><b>${o.delivery.method === 'pickup' ? 'Ready for pickup' : 'Estimated delivery'}:</b> ${o.delivery.method === 'pickup' ? 'Same day, ' : ''}${eta.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
      <div style="text-align:left;margin-top:1.5rem">
        ${o.items.map((i) => `<div class="sum-row"><span>${i.qty} × ${CAM.esc(i.name)} (${CAM.esc(i.sizeLabel || CAM.sizeById(i.sizeId).label)})</span><span>${CAM.money(i.total)}</span></div>`).join('')}
        <div class="sum-row"><span>Delivery</span><span>${o.delivery.method === 'pickup' ? 'Pickup' : CAM.money(o.totals.delivery)}</span></div>
        ${o.totals.discount ? `<div class="sum-row"><span>Discount</span><span class="neg">− ${CAM.money(o.totals.discount)}</span></div>` : ''}
        ${o.totals.taxes.map((t) => `<div class="sum-row"><span>${t.label}</span><span>${CAM.money(t.amount)}</span></div>`).join('')}
        <div class="sum-row total"><span>Order total (CAD)</span><span>${CAM.money(o.totals.total)}</span></div>
        <p class="small muted" style="margin-top:1rem">${o.delivery.method === 'pickup' ? `Pickup at ${storeAddress()}` : `Shipping to ${CAM.esc(o.shipping.address)}, ${CAM.esc(o.shipping.city)}, ${prov.code} ${CAM.esc(o.shipping.postal)}`}</p>
      </div>
      <div class="hero-cta" style="justify-content:center;margin-bottom:0"><a class="btn btn-primary" href="shop.html">Keep shopping</a><a class="btn btn-ghost" href="track.html?order=${encodeURIComponent(o.number)}&email=${encodeURIComponent(o.customer.email || '')}">Track this order</a><button class="btn btn-ghost" id="print-receipt">Print receipt</button></div>
      <p class="small muted" style="margin-top:1.5rem">${payNote(o)}</p>
    </div>`;
    document.getElementById('print-receipt').addEventListener('click', () => CAM.receipt.print(o, {
      store: CAM.setting('store', {}) || {}, format: 'letter', interacEmail: CAM.setting('payments.methods.interac.email', ''),
    }));
  }

  const orderNo = CAM.qs('order');
  if (orderNo) renderConfirmation(orderNo); else render();
})(window.CAM);
