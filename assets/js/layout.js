/* Shared header, footer, toasts and product cards. */
(function (CAM) {
  const page = document.body.dataset.page || '';

  /* Top menu. Admin > Website content > Menu can replace these. */
  const DEFAULT_MENU = [
    { label: 'Mattresses', link: 'shop.html?type=mattress' },
    { label: 'Beds & Frames', link: 'shop.html?type=bed' },
    { label: 'Shop all', link: 'shop.html' },
    { label: 'Size guide', link: 'sizes.html' },
    { label: 'Visit us', link: 'index.html#visit' },
  ];
  const safeHref = (h) => (/^\s*(javascript|data|vbscript):/i.test(h) ? '#' : h);
  function isActive(href) {
    let u; try { u = new URL(href, location.href); } catch { return false; }
    if (u.origin !== location.origin || u.hash) return false;
    const file = (p) => p.split('/').pop() || 'index.html';
    const here = new URLSearchParams(location.search);
    if (file(location.pathname) === 'product.html') return file(u.pathname) === 'shop.html' && u.searchParams.get('type') === page && [...u.searchParams.keys()].length === 1;
    if (file(u.pathname) !== file(location.pathname)) return false;
    const want = [...u.searchParams.entries()];
    if (!want.length) return !['type', 'category', 'sort'].some((k) => here.get(k));
    return want.every(([k, v]) => here.get(k) === v);
  }
  function menuHTML(items) {
    return items.filter((m) => m && m.label && m.link).map((m) => {
      const on = isActive(m.link);
      const ext = /^https?:/i.test(m.link) && !m.link.includes(location.host);
      return `<a href="${CAM.esc(safeHref(m.link))}" class="${on ? 'active' : ''}"${on ? ' aria-current="page"' : ''}${ext ? ' target="_blank" rel="noopener"' : ''}>${CAM.esc(m.label)}</a>`;
    }).join('');
  }
  let menuItems = DEFAULT_MENU;
  CAM.renderMenu = (items) => {
    const box = document.querySelector('.nav-links');
    if (Array.isArray(items) && items.some((m) => m && m.label && m.link)) menuItems = items;
    if (box) box.innerHTML = menuHTML(menuItems);
  };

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
          <div class="nav-links">${menuHTML(DEFAULT_MENU)}</div>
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
    el.querySelector('.main-nav').addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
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
        <div><h4>Help</h4><a href="track.html">Track your order</a><a href="sizes.html">Mattress size guide</a><a href="index.html#faq">Delivery</a><a href="index.html#faq">Warranty</a><a href="index.html#visit">Visit the showroom</a><a href="privacy.html">Privacy policy</a><a href="terms.html">Terms &amp; conditions</a></div>
        <div id="contact"><h4>Contact</h4><a href="tel:+18005550199" data-store-phone>1-800-555-0199</a><a href="mailto:hello@callawaymattress.ca" data-store-email>hello@callawaymattress.ca</a><span class="muted" data-store="hours">Mon to Sat, 10 am to 8 pm<br>Sun, 11 am to 6 pm</span></div>
      </div>
      <div class="container footer-base"><span>© ${new Date().getFullYear()} <span data-store="legalName">Call Away Mattress &amp; Furniture Inc.</span> All prices in CAD.</span><span data-store="footerNote">Demo storefront. No real payments are taken.</span></div>`;
    document.body.append(el);
  }

  // Floating WhatsApp button (Admin > Settings > Store > WhatsApp chat button).
  function whatsapp() {
    const wa = CAM.setting('whatsapp', null);
    const old = document.querySelector('.wa-float'); if (old) old.remove();
    if (!wa || !wa.enabled) return;
    let digits = String(wa.phone || '').replace(/\D/g, '');
    if (digits.length === 10) digits = '1' + digits; // Canadian number without country code
    if (digits.length < 11) return;
    const a = document.createElement('a');
    a.className = 'wa-float';
    a.href = `https://wa.me/${digits}${wa.message ? `?text=${encodeURIComponent(wa.message)}` : ''}`;
    a.target = '_blank'; a.rel = 'noopener';
    a.setAttribute('aria-label', 'Chat with us on WhatsApp');
    a.innerHTML = '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path fill="#fff" d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3zm0 23.7c-2 0-4-.5-5.7-1.6l-.4-.2-3.9 1 1-3.8-.3-.4A10.7 10.7 0 1 1 16 26.7zm5.9-8c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.4-.5-2.6-1.6-1-.9-1.6-1.9-1.8-2.2-.2-.3 0-.5.1-.7l.5-.6.3-.5c.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.8s1.2 3.2 1.4 3.5c.2.2 2.4 3.6 5.7 5 .8.4 1.4.6 1.9.7.8.3 1.5.2 2.1.1.6-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4z"/></svg><span>Chat on WhatsApp</span>';
    document.body.append(a);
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

  /* ---------- Product card: image slider, savings badge, tappable size chips ---------- */
  const SIZE_SHORT = { twin: 'Twin', 'twin-xl': 'Twin XL', double: 'Double', queen: 'Queen', king: 'King', 'cal-king': 'Cal King' };
  /** Whole-dollar amounts without cents, e.g. $370. */
  CAM.money0 = (n) => (Number.isInteger(+n) ? CAM.money(n).replace(/\.00$/, '') : CAM.money(n));
  CAM.sizeShort = (id) => SIZE_SHORT[id] || String(id).replace(/-/g, ' ');

  /** Every view we can show for a product: real photos first, otherwise the drawn views. */
  CAM.productViews = (p, max = 4) => {
    if (p.images && p.images.length) {
      return p.images.slice(0, max).map((src, i) => `<img src="${CAM.esc(src)}" alt="${CAM.esc(p.name)}${i ? ` view ${i + 1}` : ''}" loading="lazy" draggable="false">`);
    }
    if (p.type !== 'mattress') {
      const fin = (p.options.find((o) => o.type === 'swatch') || {}).choices || [];
      const views = fin.slice(0, max).map((c) => CAM.productArt(p, { finish: c.swatch }));
      return views.length ? views : [CAM.productArt(p)];
    }
    return [CAM.productArt(p, { cutaway: true }), CAM.productArt(p, { cutaway: false })];
  };

  /** Price, compare-at and saving for one size. */
  CAM.sizeDeal = (p, size) => {
    const price = p.prices[size];
    const was = p.compareAt && p.compareAt[size] > price ? p.compareAt[size] : 0;
    return { price, was, save: was ? was - price : 0 };
  };
  /** Biggest saving across sizes, used to rank deals. */
  CAM.bestSaving = (p) => Math.max(0, ...p.sizes.filter((s) => p.prices[s] != null).map((s) => CAM.sizeDeal(p, s).save));

  CAM.productCard = (p) => {
    const sizes = p.sizes.filter((s) => p.prices[s] != null);
    const from = CAM.fromPrice(p);
    const fromSize = sizes.find((k) => p.prices[k] === from) || sizes[0];
    const d = CAM.sizeDeal(p, fromSize);
    const soldOut = p.soldOut || [];
    const views = CAM.productViews(p);
    const meta = p.type === 'mattress'
      ? `<span class="chip chip-soft">${CAM.esc(p.firmnessLabel || '')}</span><span class="chip chip-soft">${p.height} in</span>`
      : (p.style ? `<span class="chip chip-soft">${CAM.esc(p.style)}</span>` : '');
    const swatches = (p.options.find((o) => o.type === 'swatch')?.choices || [])
      .map((c, i) => `<button type="button" class="dot" data-go="${i}" style="background:${c.swatch}" title="${CAM.esc(c.label)}" aria-label="Show ${CAM.esc(c.label)}"></button>`).join('');
    const badge = p.badge ? `<span class="badge${p.sale && p.sale.badge ? ' badge-sale' : ''}">${CAM.esc(p.badge)}</span>` : (p.sale ? '<span class="badge badge-sale">Sale</span>' : '');
    const href = `product.html?id=${encodeURIComponent(p.id)}`;
    return `<article class="card product-card" data-id="${CAM.esc(p.id)}" data-deals="${CAM.esc(JSON.stringify(Object.fromEntries(sizes.map((s) => { const x = CAM.sizeDeal(p, s); return [s, [x.price, x.was]]; }))))}">
      <div class="card-media" style="--tint:${p.colors.trim}">
        ${badge}
        <span class="save-tag" ${d.save ? '' : 'hidden'}>Save <b>${CAM.money0(d.save)}</b></span>
        <a href="${href}" class="cm-track" aria-label="${CAM.esc(p.name)}" draggable="false">
          ${views.map((v) => `<span class="cm-slide">${v}</span>`).join('')}
        </a>
        ${views.length > 1 ? `
        <button type="button" class="cm-nav cm-prev" aria-label="Previous picture"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 18l-6-6 6-6"/></svg></button>
        <button type="button" class="cm-nav cm-next" aria-label="Next picture"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 18l6-6-6-6"/></svg></button>
        <div class="cm-dots" aria-hidden="true">${views.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}
      </div>
      <div class="card-body">
        <div class="card-kicker">${CAM.esc(p.category)}</div>
        <h3><a href="${href}" class="card-link">${CAM.esc(p.name)}</a></h3>
        <p class="muted small">${CAM.esc(p.tagline)}</p>
        <div class="rating small">${CAM.stars(p.rating)} <span>${p.rating} (${(p.reviewCount || 0).toLocaleString('en-CA')})</span></div>
        <div class="card-meta">${meta}${swatches ? `<span class="dots">${swatches}</span>` : ''}</div>
        <div class="size-chips" role="group" aria-label="Sizes">${sizes.map((s) => `<button type="button" class="size-chip" data-size="${s}" aria-pressed="${s === fromSize}"${soldOut.includes(s) ? ' data-out="1" title="Back soon"' : ''}>${CAM.esc(CAM.sizeShort(s))}</button>`).join('')}</div>
        <div class="card-foot">
          <div class="price${d.was ? ' on-sale' : ''}"><small class="price-label">From</small> <span class="price-now">${CAM.money(d.price)}</span> <s ${d.was ? '' : 'hidden'}>${d.was ? CAM.money(d.was) : ''}</s></div>
          <a class="btn btn-dark btn-sm card-cta" href="${href}&size=${fromSize}">View</a>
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
  CAM.ready.then(() => { CAM.renderMenu(CAM.setting('menu', null)); applySettings(); whatsapp(); });
  document.addEventListener('cart:change', updateCount);
  window.addEventListener('storage', updateCount);
})(window.CAM);
