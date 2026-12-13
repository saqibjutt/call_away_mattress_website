(function (CAM) {
  const root = document.getElementById('cart-root');

  async function render() {
    const s = await CAM.cart.summary();
    if (!s.lines.length) {
      root.innerHTML = `<div class="empty card" style="padding:3rem"><div style="font-size:3rem">🛏️</div><h2>Your cart is empty</h2><p class="muted">Let's find you something comfy.</p>
        <div class="hero-cta" style="justify-content:center"><a href="shop.html?type=mattress" class="btn btn-primary">Shop mattresses</a><a href="shop.html?type=bed" class="btn btn-ghost">Shop beds</a></div></div>`;
      return;
    }
    const left = Math.max(0, s.freeThreshold - (s.subtotal - s.discount));
    root.innerHTML = `
    <div class="cart-layout">
      <div class="card">
        ${s.lines.map((l) => {
          const size = CAM.sizeById(l.sizeId);
          const opts = CAM.describeOptions(l.product, l.options);
          return `<div class="cart-line">
            <a class="thumb" href="product.html?id=${l.product.id}&size=${l.sizeId}">${CAM.productArt(l.product, { finish: CAM.swatchFor(l.product, l.options) })}</a>
            <div>
              <h3><a href="product.html?id=${l.product.id}&size=${l.sizeId}">${CAM.esc(l.product.name)}</a></h3>
              <div class="small muted">${size.label} · ${size.inches[0]} × ${size.inches[1]} in</div>
              ${opts.length ? `<ul>${opts.map((o) => `<li>${CAM.esc(o)}</li>`).join('')}</ul>` : '<div style="height:.6rem"></div>'}
              <div class="line-actions">
                <div class="qty"><button data-key="${CAM.esc(l.key)}" data-q="${l.qty - 1}" aria-label="Decrease quantity" ${l.qty <= 1 ? 'disabled' : ''}>−</button><input value="${l.qty}" readonly aria-label="Quantity"><button data-key="${CAM.esc(l.key)}" data-q="${l.qty + 1}" aria-label="Increase quantity">+</button></div>
                <button class="link-btn small" data-remove="${CAM.esc(l.key)}">Remove</button>
              </div>
            </div>
            <div class="line-price">${CAM.money(l.total)}${l.qty > 1 ? `<small>${CAM.money(l.unit)} each</small>` : ''}</div>
          </div>`;
        }).join('')}
      </div>
      <aside class="card summary">
        <h3>Order summary</h3>
        <div class="small">${left > 0 ? `You're <b>${CAM.money(left)}</b> away from free delivery` : '🎉 You qualify for <b>free standard delivery</b>'}</div>
        <div class="progress"><i style="width:${Math.min(100, ((s.subtotal - s.discount) / s.freeThreshold) * 100)}%"></i></div>
        <div class="sum-row"><span>Subtotal</span><span>${CAM.money(s.subtotal)}</span></div>
        ${s.discount ? `<div class="sum-row"><span>Promo ${CAM.esc(s.promo.code)} <button class="link-btn small" id="promo-remove">remove</button></span><span class="neg">− ${CAM.money(s.discount)}</span></div>` : ''}
        ${s.promo && !s.discount ? `<div class="notice warn small">Code ${CAM.esc(s.promo.code)} needs a subtotal of ${CAM.money(s.promo.min)}. <button class="link-btn small" id="promo-remove">Remove</button></div>` : ''}
        <div class="sum-row"><span>Delivery</span><span>${s.deliveryFee ? CAM.money(s.deliveryFee) : 'Free'}</span></div>
        <div class="sum-row"><span>Tax</span><span class="muted">Calculated at checkout</span></div>
        <div class="sum-row total"><span>Estimated total</span><span>${CAM.money(s.subtotal - s.discount + s.deliveryFee)}</span></div>
        ${s.promo ? '' : `<form class="promo" id="promo-form"><label class="sr-only" for="promo">Promo code</label><input class="input" id="promo" placeholder="Promo code (try SLEEP10)"><button class="btn btn-ghost" style="padding:.6rem 1rem">Apply</button></form><div class="small" id="promo-msg" style="color:var(--err)"></div>`}
        <a href="checkout.html" class="btn btn-primary btn-block btn-lg" style="margin-top:.6rem">Checkout</a>
        <a href="shop.html" class="btn btn-block" style="color:var(--navy)">Continue shopping</a>
        <div class="payment-icons"><span>VISA</span><span>MASTERCARD</span><span>AMEX</span><span>INTERAC</span><span>PAYPAL</span></div>
      </aside>
    </div>`;
    root.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => CAM.cart.setQty(b.dataset.key, +b.dataset.q)));
    root.querySelectorAll('[data-remove]').forEach((b) => b.addEventListener('click', () => { CAM.cart.remove(b.dataset.remove); CAM.toast('Item removed'); }));
    const pr = root.querySelector('#promo-remove'); if (pr) pr.addEventListener('click', () => CAM.cart.promo.clear());
    const pf = root.querySelector('#promo-form');
    if (pf) pf.addEventListener('submit', async (e) => {
      e.preventDefault();
      try { const promo = await CAM.api.validatePromo(root.querySelector('#promo').value); CAM.cart.promo.set(promo); CAM.toast(`Code applied: ${promo.label}`); }
      catch (err) { root.querySelector('#promo-msg').textContent = err.message; }
    });
  }

  document.addEventListener('cart:change', render);
  render().then(() => CAM.reveal(root));
})(window.CAM);
