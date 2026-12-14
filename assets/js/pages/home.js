(async function (CAM) {
  const [products, meta] = await Promise.all([CAM.api.getProducts(), CAM.api.getCatalogMeta()]);
  const byId = (id) => products.find((p) => p.id === id);
  const home = (meta.settings && meta.settings.home) || {};
  const store = (meta.settings && meta.settings.store) || {};
  const get = (path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), home);

  /* ---------- Text from Admin > Content ---------- */
  document.querySelectorAll('[data-home]').forEach((el) => {
    const v = get(el.dataset.home);
    if (v == null || v === '') return;
    if (el.dataset.home === 'hero.proof') {
      const m = String(v).match(/^([\d.]+)\s+(.*)$/);
      el.innerHTML = m ? `<b style="color:var(--navy)" data-count>${CAM.esc(m[1])}</b>&nbsp;${CAM.esc(m[2])}` : CAM.esc(v);
    } else el.textContent = v;
  });
  const hero = home.hero || {};
  const setBtn = (el, label, href) => { if (el && label) el.textContent = label; if (el && href) el.href = href; };
  setBtn(document.getElementById('hero-primary'), hero.primaryLabel, hero.primaryLink);
  setBtn(document.getElementById('hero-secondary'), hero.secondaryLabel, hero.secondaryLink);
  (home.floatCards || []).forEach((c, i) => {
    const el = document.querySelector(`.float-${i + 1} span:last-child`);
    if (el && c.title) el.innerHTML = `<b>${CAM.esc(c.title)}</b>${CAM.esc(c.text || '')}`;
  });
  const trust = document.querySelectorAll('.trust-item');
  (home.trust || []).forEach((t, i) => {
    const el = trust[i] && trust[i].children[1];
    if (el && t.title) el.innerHTML = `<b>${CAM.esc(t.title)}</b><span>${CAM.esc(t.text || '')}</span>`;
  });

  const nM = products.filter((p) => p.type === 'mattress').length;
  const nB = products.filter((p) => p.type === 'bed').length;
  document.getElementById('count-mattress').textContent = `Shop ${nM} mattress${nM === 1 ? '' : 'es'} →`;
  document.getElementById('count-bed').textContent = `Shop ${nB} bed${nB === 1 ? '' : 's'} →`;

  /* ---------- Product art ---------- */
  const first = (type) => products.find((p) => p.type === type);
  const heroP = byId(hero.productId) || byId('haven-upholstered') || first('bed') || products[0];
  const catM = byId('cloud-nine-hybrid') || first('mattress');
  const catB = byId('oakridge-platform') || first('bed');
  if (catM) document.getElementById('cat-mattress-art').innerHTML = CAM.productArt(catM);
  if (catB) document.getElementById('cat-bed-art').innerHTML = CAM.productArt(catB);

  // Best sellers: products ticked "Featured" in the admin, else a default set.
  let featured = products.filter((p) => p.featured);
  if (!featured.length) featured = ['cloud-nine-hybrid', 'maple-latex-natural', 'oakridge-platform', 'stowaway-storage', 'haven-upholstered', 'frost-cool-gel'].map(byId).filter(Boolean);
  if (!featured.length) featured = products.slice(0, 6);
  const byRating = (a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount;

  /* ---------- Hero slideshow: the hero product first, then the best sellers ---------- */
  const heroList = [heroP, ...featured, ...products.slice().sort(byRating)].filter((p, i, a) => p && a.indexOf(p) === i).slice(0, 5);
  const hs = document.getElementById('hero-slider');
  hs.innerHTML = heroList.map((p) => {
    const from = CAM.fromPrice(p);
    const save = CAM.bestSaving(p);
    return `<div class="hs-slide" role="group" aria-roledescription="slide" aria-label="${CAM.esc(p.name)}">
      <a class="hs-art" href="product.html?id=${encodeURIComponent(p.id)}" tabindex="-1" aria-label="${CAM.esc(p.name)}">${CAM.productArt(p, { cutaway: true })}</a>
      <a class="hs-cap" href="product.html?id=${encodeURIComponent(p.id)}">
        <span class="hs-kicker">${CAM.esc(p.badge || p.category)}</span>
        <b>${CAM.esc(p.name)}</b>
        <span class="hs-price">From ${CAM.money0(from)}${save ? ` <em>Save up to ${CAM.money0(save)}</em>` : ''}</span>
      </a>
    </div>`;
  }).join('') + (heroList.length > 1 ? `<div class="hs-controls">
      <button type="button" class="hs-arrow" data-hs="-1" aria-label="Previous product"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 18l-6-6 6-6"/></svg></button>
      <div class="hs-dots">${heroList.map((p, i) => `<button type="button" aria-label="Show ${CAM.esc(p.name)}" aria-pressed="${i === 0}"></button>`).join('')}</div>
      <button type="button" class="hs-arrow" data-hs="1" aria-label="Next product"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 18l6-6-6-6"/></svg></button>
    </div>` : '');
  CAM.heroSlider(hs);

  /* ---------- Offers ticker, worked out from real prices ---------- */
  const mattresses = products.filter((p) => p.type === 'mattress');
  const beds = products.filter((p) => p.type === 'bed');
  const maxSave = (list) => Math.max(0, ...list.map(CAM.bestSaving));
  const minFrom = (list) => (list.length ? Math.min(...list.map(CAM.fromPrice)) : 0);
  const sales = products.map((p) => p.sale).filter((x) => x && x.name);
  const sale = sales.find((x) => x.endsAt && new Date(x.endsAt) > new Date()) || sales[0];
  const offers = [
    sale && `${sale.name}${sale.endsAt ? ` · ends ${new Date(sale.endsAt).toLocaleDateString('en-CA', { month: 'long', day: 'numeric' })}` : ''}`,
    maxSave(mattresses) && `Save up to ${CAM.money0(maxSave(mattresses))} on mattresses`,
    maxSave(beds) && `Save up to ${CAM.money0(maxSave(beds))} on beds & frames`,
    minFrom(mattresses) && `Mattresses from ${CAM.money0(minFrom(mattresses))}`,
    minFrom(beds) && `Beds from ${CAM.money0(minFrom(beds))}`,
    'Every Canadian size, Twin to California King',
    '10-year warranty on every mattress',
    'Delivery across Canada',
  ].filter(Boolean);
  const tickerItems = offers.map((o) => `<span>${CAM.esc(o)}</span>`).join('<i aria-hidden="true">✦</i>');
  document.getElementById('ticker-track').innerHTML = `<div>${tickerItems}<i aria-hidden="true">✦</i></div><div aria-hidden="true">${tickerItems}<i aria-hidden="true">✦</i></div>`;

  /* ---------- Shop by category: swipeable tiles ---------- */
  const cats = [...new Set(products.map((p) => p.category).filter(Boolean))].map((c) => {
    const list = products.filter((p) => p.category === c);
    return { name: c, list, top: list.slice().sort(byRating)[0], save: maxSave(list), from: minFrom(list) };
  });
  document.getElementById('cat-tiles').innerHTML = cats.map((c) => `<a class="cat-tile" href="shop.html?category=${encodeURIComponent(c.name)}" style="--tint:${c.top.colors.trim}">
      <span class="ct-art">${CAM.productArt(c.top, { cutaway: true })}</span>
      <b>${CAM.esc(c.name)}</b>
      <span class="small muted">${c.list.length} ${({ bed: ['bed', 'beds'], mattress: ['mattress', 'mattresses'] }[c.list[0].type] || ['item', 'items'])[c.list.length === 1 ? 0 : 1]} · from ${CAM.money0(c.from)}</span>
      ${c.save ? `<span class="ct-save">Save up to ${CAM.money0(c.save)}</span>` : ''}
    </a>`).join('');
  CAM.rail(document.getElementById('rail-cats'));

  /* ---------- Product rows ---------- */
  const deals = products.filter((p) => CAM.bestSaving(p) > 0).sort((a, b) => CAM.bestSaving(b) - CAM.bestSaving(a));
  if (deals.length) {
    document.getElementById('deals-section').hidden = false;
    const ending = sale && sale.endsAt && new Date(sale.endsAt) > new Date() ? sale : null;
    document.getElementById('deals').innerHTML = CAM.railHTML({
      id: 'rail-deals', eyebrow: sale ? CAM.esc(sale.name) : 'Hot deals',
      title: `Save up to <span data-count>${CAM.money0(maxSave(deals))}</span>`, link: 'shop.html?sort=savings', linkLabel: 'Shop all deals',
      extra: ending ? '<div class="countdown" id="deal-countdown" hidden><span>Ends in</span> <span class="cd-time"></span></div>' : '',
      cards: deals.map(CAM.productCard).join(''),
    });
    CAM.rail(document.getElementById('rail-deals'), { autoplay: 3800 });
    if (ending) CAM.countdown(document.getElementById('deal-countdown'), ending.endsAt);
  }
  const featTitle = get('featuredTitle') || 'Best sellers this season';
  document.getElementById('featured-wrap').innerHTML = CAM.railHTML({ id: 'rail-featured', eyebrow: 'Customer favourites', title: CAM.esc(featTitle), link: 'shop.html', linkLabel: 'View all products', cards: featured.map(CAM.productCard).join('') });
  CAM.rail(document.getElementById('rail-featured'));
  document.getElementById('mattress-wrap').innerHTML = CAM.railHTML({ id: 'rail-mattress', eyebrow: 'Mattresses', title: 'Find your perfect feel', link: 'shop.html?type=mattress', linkLabel: 'All mattresses', cards: mattresses.slice().sort(byRating).map(CAM.productCard).join('') });
  CAM.rail(document.getElementById('rail-mattress'));
  document.getElementById('bed-wrap').innerHTML = CAM.railHTML({ id: 'rail-bed', eyebrow: 'Beds & frames', title: 'Frames for every room', link: 'shop.html?type=bed', linkLabel: 'All beds', cards: beds.slice().sort(byRating).map(CAM.productCard).join('') });
  CAM.rail(document.getElementById('rail-bed'));
  const bedding = products.filter((p) => p.type === 'bedding');
  if (bedding.length) {
    const box = document.getElementById('bedding-wrap');
    box.closest('section').hidden = false;
    box.innerHTML = CAM.railHTML({ id: 'rail-bedding', eyebrow: 'Bedding & accessories', title: 'Finish your bed', link: 'shop.html?type=bedding', linkLabel: 'All bedding', cards: bedding.slice().sort(byRating).map(CAM.productCard).join('') });
    CAM.rail(document.getElementById('rail-bedding'));
  }

  /* ---------- Reviews ---------- */
  const grid = document.getElementById('reviews-grid');
  if (Array.isArray(home.reviews) && home.reviews.length) {
    grid.innerHTML = home.reviews.map((r) => `<div class="card">${CAM.stars(r.rating || 5)}<blockquote>"${CAM.esc(r.quote)}"</blockquote><cite>${CAM.esc(r.name)} ${r.location ? `<span>· ${CAM.esc(r.location)}</span>` : ''}</cite></div>`).join('');
  } else {
    grid.querySelectorAll('.card').forEach((c) => { c.innerHTML = c.innerHTML.replace('${stars}', CAM.stars(5)); });
  }

  /* ---------- Visit and FAQ ---------- */
  // The street line without a city, province or postal code typed into it too (those show on the next line).
  const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const streetLine = () => String(store.address || '').split(',').map((x) => x.trim()).filter((x, i) => i === 0 || ![store.city, store.postal, store.province].some((v) => v && norm(v) === norm(x))).join(', ');
  if (store.address) {
    document.getElementById('visit-address').innerHTML = `<b>${CAM.esc(store.showroomName || store.name || 'Showroom')}</b><br>${CAM.esc(streetLine())}<br>${CAM.esc([store.city, store.province].filter(Boolean).join(', '))} ${CAM.esc(store.postal || '')}`;
  }
  // Live map of the showroom, built from the address saved in admin Settings → Store.
  const mapQuery = [streetLine().replace(/^\s*(unit|suite|ste|apt|#)\s*[-#:]?\s*[\w-]+\s*,?\s*/i, ''), store.city, store.province, store.postal, 'Canada'].filter(Boolean).join(', ');
  const mapBox = document.getElementById('visit-map');
  if (store.address && mapBox) {
    const q = encodeURIComponent(mapQuery);
    mapBox.innerHTML = `<iframe title="Map to ${CAM.esc(store.showroomName || store.name || 'our showroom')}" src="https://www.google.com/maps?q=${q}&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
      <a class="map-directions btn btn-dark" href="https://www.google.com/maps/dir/?api=1&destination=${q}" target="_blank" rel="noopener">Get directions</a>`;
    mapBox.removeAttribute('aria-hidden');
  }
  if (store.phone) document.querySelectorAll('[data-store-call]').forEach((el) => { el.textContent = `Call ${store.phone}`; });
  if (store.phone) { const b = document.getElementById('visit-call'); b.textContent = `Call ${store.phone}`; b.href = CAM.telHref(store.phone); }
  if (store.email) document.querySelectorAll('[data-store-email-btn]').forEach((b) => { b.href = 'mailto:' + store.email; });
  if (store.hours) document.querySelectorAll('main [data-store="hours"]').forEach((el) => { el.textContent = store.hours; });
  if (Array.isArray(home.faq) && home.faq.length) {
    document.getElementById('faq-list').innerHTML = home.faq.map((f, i) => `<details${i === 0 ? ' open' : ''}><summary>${CAM.esc(f.q)}</summary><p>${CAM.esc(f.a)}</p></details>`).join('');
  }

  /* ---------- Size visual, scaled to real dimensions ---------- */
  document.getElementById('size-visual').innerHTML = meta.sizes.map((s) => {
    const k = 1.25;
    return `<a class="size-box" href="shop.html?size=${s.id}" style="text-decoration:none;color:inherit">
      <div class="shape" style="width:${s.inches[0] * k}px;height:${s.inches[1] * k}px"></div>
      <b>${CAM.esc(s.label)}</b><span class="muted">${s.inches[0]} × ${s.inches[1]} in</span></a>`;
  }).join('');

  CAM.reveal();
  if (CAM.countUp) CAM.countUp();

  /* ---------- Newsletter ---------- */
  const nl = document.getElementById('newsletter-form');
  nl.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = nl.querySelector('button'); btn.disabled = true;
    try { await CAM.api.subscribe(nl.querySelector('input').value); CAM.toast('Thanks! You are on the list.'); nl.reset(); }
    catch (err) { CAM.toast(CAM.esc(err.message || 'Something went wrong. Please try again.')); }
    btn.disabled = false;
  });

  /* ---------- Firmness finder ---------- */
  const result = document.getElementById('finder-result');
  document.querySelectorAll('.finder-opt').forEach((btn) => btn.addEventListener('click', () => {
    document.querySelectorAll('.finder-opt').forEach((b) => b.setAttribute('aria-pressed', b === btn));
    const target = +btn.dataset.firm;
    const pick = products.filter((p) => p.type === 'mattress' && p.firmness)
      .sort((a, b) => Math.abs(a.firmness - target) - Math.abs(b.firmness - target) || b.rating - a.rating)[0];
    if (!pick) return;
    result.innerHTML = `<div class="small muted">We recommend a <b>${CAM.esc((pick.firmnessLabel || '').toLowerCase())}</b> feel, around ${target}/10</div>
      <div class="firm-scale">${Array.from({ length: 10 }, (_, i) => `<i class="${i < target ? 'on' : ''}" style="--i:${i}"></i>`).join('')}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap">
        <div><b style="color:var(--navy)">${CAM.esc(pick.name)}</b><div class="small muted">${CAM.esc(pick.tagline)} · from ${CAM.money(CAM.fromPrice(pick))}</div></div>
        <div style="display:flex;gap:.5rem"><a class="btn btn-primary" href="product.html?id=${pick.id}">View</a><a class="btn btn-ghost" href="shop.html?type=mattress&firmness=${btn.dataset.group}">See all</a></div>
      </div>`;
    result.classList.remove('show'); void result.offsetWidth; result.classList.add('show');
  }));
})(window.CAM);
