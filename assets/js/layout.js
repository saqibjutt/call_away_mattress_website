/* Shared header, footer, toasts and product cards. */
(function (CAM) {
  const page = document.body.dataset.page || '';
  const link = (href, label, key) => `<a href="${href}" class="${page === key ? 'active' : ''}"${page === key ? ' aria-current="page"' : ''}>${label}</a>`;

  function header() {
    const el = document.createElement('header');
    el.className = 'site-header';
    el.innerHTML = `
      <div class="announce"><div class="container" data-announce>Every Canadian size, Twin to California King · Delivery across Canada · Call <a href="tel:+18005550199">1-800-555-0199</a></div></div>
      <div class="container nav-row">
        <button class="icon-btn menu-toggle" aria-label="Open menu" aria-expanded="false" aria-controls="main-nav">
          <svg viewBox="0 0 24 24" width="24" height="24"><path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        </button>
        <a href="index.html" class="brand" aria-label="Call Away Mattress &amp; Furniture home"><img src="assets/img/brand/mark.png" alt="" width="64" height="34" class="brand-mark"><span><strong>Call Away</strong><small>Mattress &amp; Furniture</small></span></a>
        <nav id="main-nav" class="main-nav" aria-label="Main">
          <div class="drawer-head"><span class="brand"><img src="assets/img/brand/mark.png" alt="" width="56" height="30" class="brand-mark"><span><strong>Call Away</strong><small>Mattress &amp; Furniture</small></span></span>
            <button type="button" class="icon-btn drawer-close" aria-label="Close menu"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></div>
          <form class="drawer-search" action="shop.html" role="search"><label class="sr-only" for="dq">Search products</label><input id="dq" name="q" type="search" placeholder="Search mattresses, beds…"></form>
          ${link('shop.html?type=mattress', 'Mattresses', 'mattress')}
          ${link('shop.html?type=bed', 'Beds &amp; Frames', 'bed')}
          ${link('shop.html', 'Shop all', 'shop')}
          ${link('sizes.html', 'Size guide', 'sizes')}
          ${link('index.html#visit', 'Visit us', 'visit')}
          <div class="drawer-foot"><a href="track.html">Track your order</a><a href="cart.html">View cart</a><a href="tel:+18005550199" data-store-phone class="drawer-call">1-800-555-0199</a></div>
        </nav>
        <form class="search" action="shop.html" role="search">
          <label class="sr-only" for="q">Search products</label>
          <input id="q" name="q" type="search" placeholder="Search mattresses, beds…" value="${CAM.esc(CAM.qs('q') || '')}">
          <button aria-label="Search"><svg viewBox="0 0 24 24" width="18" height="18"><circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2" fill="none"/><path d="M20 20l-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
        </form>
        <a href="cart.html" class="icon-btn cart-link" aria-label="Cart">
          <svg viewBox="0 0 24 24" width="24" height="24"><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/><circle cx="10" cy="20.5" r="1.4" fill="currentColor"/><circle cx="17" cy="20.5" r="1.4" fill="currentColor"/></svg>
          <span class="cart-count" aria-live="polite">0</span>
        </a>
      </div>`;
    document.body.prepend(el);
    const toggle = el.querySelector('.menu-toggle');
    const backdrop = document.createElement('div'); backdrop.className = 'nav-backdrop'; el.append(backdrop);
    const setOpen = (open) => {
      document.body.classList.toggle('nav-open', open);
      toggle.setAttribute('aria-expanded', open);
      if (open) el.querySelector('.drawer-close').focus({ preventScroll: true });
    };
    toggle.addEventListener('click', () => setOpen(!document.body.classList.contains('nav-open')));
    el.querySelector('.drawer-close').addEventListener('click', () => { setOpen(false); toggle.focus(); });
    backdrop.addEventListener('click', () => setOpen(false));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('nav-open')) { setOpen(false); toggle.focus(); } });
    window.addEventListener('resize', () => { if (window.innerWidth > 900) setOpen(false); });
    el.querySelectorAll('.main-nav a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
  }

  function footer() {
    const el = document.createElement('footer');
    el.className = 'site-footer';
    el.innerHTML = `
      <div class="container footer-grid">
        <div>
          <a href="index.html" class="brand-logo" aria-label="Call Away Mattress &amp; Furniture home"><img src="assets/img/brand/logo-white.png" alt="Call Away Mattress" width="200" height="110"></a>
          <p class="muted" data-store="tagline">Better sleep, one call away. Canadian-sized mattresses and beds, delivered to your door.</p>
        </div>
        <div><h4>Shop</h4><a href="shop.html?type=mattress">Mattresses</a><a href="shop.html?type=bed">Beds &amp; frames</a><a href="shop.html?type=bed&style=Adjustable">Adjustable bases</a><a href="shop.html?category=Kids">Kids</a></div>
        <div><h4>Help</h4><a href="track.html">Track your order</a><a href="sizes.html">Mattress size guide</a><a href="index.html#faq">Delivery</a><a href="index.html#faq">Warranty</a><a href="index.html#visit">Visit the showroom</a></div>
        <div id="contact"><h4>Contact</h4><a href="tel:+18005550199" data-store-phone>1-800-555-0199</a><a href="mailto:hello@callawaymattress.ca" data-store-email>hello@callawaymattress.ca</a><span class="muted" data-store="hours">Mon to Sat, 10 am to 8 pm<br>Sun, 11 am to 6 pm</span></div>
      </div>
      <div class="container footer-base"><span>© ${new Date().getFullYear()} <span data-store="legalName">Call Away Mattress &amp; Furniture Inc.</span> All prices in CAD.</span><span data-store="footerNote">Demo storefront. No real payments are taken.</span></div>`;
    document.body.append(el);
  }

  function updateCount() {
    const n = CAM.cart.count();
    document.querySelectorAll('.cart-count').forEach((el) => { el.textContent = n; el.hidden = n === 0; });
  }

  CAM.toast = (html, actionHref, actionLabel) => {
    let box = document.querySelector('.toasts');
    if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('aria-live', 'polite'); document.body.append(box); }
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = `<span>${html}</span>${actionHref ? `<a href="${actionHref}">${actionLabel}</a>` : ''}`;
    box.append(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 3600);
  };

  CAM.productCard = (p) => {
    const from = CAM.fromPrice(p);
    const fromSize = Object.keys(p.prices).find((k) => p.prices[k] === from);
    const was = p.compareAt && p.compareAt[fromSize];
    const meta = p.type === 'mattress'
      ? `<span class="chip chip-soft">${p.firmnessLabel}</span><span class="chip chip-soft">${p.height} in</span>`
      : (p.style ? `<span class="chip chip-soft">${CAM.esc(p.style)}</span>` : '');
    const swatches = (p.options.find((o) => o.type === 'swatch')?.choices || [])
      .map((c) => `<span class="dot" style="background:${c.swatch}" title="${CAM.esc(c.label)}"></span>`).join('');
    return `<article class="card product-card">
      <a href="product.html?id=${p.id}" class="card-media" aria-label="${CAM.esc(p.name)}" style="--tint:${p.colors.trim}">
        ${p.badge ? `<span class="badge${p.sale && p.sale.badge ? ' badge-sale' : ''}">${CAM.esc(p.badge)}</span>` : (p.sale ? '<span class="badge badge-sale">Sale</span>' : '')}
        ${CAM.productArt(p, { cutaway: true })}
      </a>
      <div class="card-body">
        <div class="card-kicker">${CAM.esc(p.category)}</div>
        <h3><a href="product.html?id=${p.id}">${CAM.esc(p.name)}</a></h3>
        <p class="muted small">${CAM.esc(p.tagline)}</p>
        <div class="rating small">${CAM.stars(p.rating)} <span>${p.rating} (${p.reviewCount.toLocaleString('en-CA')})</span></div>
        <div class="card-meta">${meta}${swatches ? `<span class="dots">${swatches}</span>` : ''}</div>
        <div class="card-foot">
          <div class="price"><small>From</small> ${CAM.money(from)} ${was ? `<s>${CAM.money(was)}</s>` : ''}</div>
          <span class="muted small">${p.sizes.length} sizes</span>
        </div>
        ${p.inStock ? '' : '<div class="stock-out">Back in stock soon</div>'}
      </div>
    </article>`;
  };

  /** Store name, phone, email, hours and the announcement bar come from Admin > Settings. */
  CAM.telHref = (phone) => 'tel:+' + (String(phone).replace(/\D/g, '').length === 10 ? '1' : '') + String(phone).replace(/\D/g, '');
  function applySettings() {
    const store = CAM.setting('store', null);
    const ann = CAM.setting('announcement', null);
    if (store) {
      document.querySelectorAll('[data-store]').forEach((el) => { const v = store[el.dataset.store]; if (v) el.textContent = v; });
      document.querySelectorAll('[data-store-phone]').forEach((el) => { if (store.phone) { el.textContent = store.phone; el.href = CAM.telHref(store.phone); } });
      document.querySelectorAll('[data-store-email]').forEach((el) => { if (store.email) { el.textContent = store.email; el.href = 'mailto:' + store.email; } });
    }
    const bar = document.querySelector('[data-announce]');
    if (ann && bar) {
      if (ann.enabled === false) { bar.closest('.announce').hidden = true; return; }
      const phone = store && store.phone;
      bar.innerHTML = CAM.esc(ann.text || '') + (ann.showPhone !== false && phone ? ` · Call <a href="${CAM.telHref(phone)}">${CAM.esc(phone)}</a>` : '');
    }
  }

  header();
  footer();
  updateCount();
  CAM.ready.then(applySettings);
  document.addEventListener('cart:change', updateCount);
  window.addEventListener('storage', updateCount);
})(window.CAM);
