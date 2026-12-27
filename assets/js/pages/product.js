(async function (CAM) {
  const root = document.getElementById('pdp');
  let p;
  try { p = await CAM.api.getProduct(CAM.qs('id') || ''); } catch {
    root.innerHTML = `<div class="empty"><h2>We couldn't find that product</h2><p class="muted">It may have moved. Have a look around the shop.</p><a class="btn btn-primary" href="shop.html">Go to shop</a></div>`;
    document.querySelector('section').hidden = true;
    return;
  }
  const meta = await CAM.api.getCatalogMeta();
  document.body.dataset.page = p.type;
  document.title = `${p.name} | Call Away Mattress & Furniture`;
  const typeLabel = { bed: 'Beds & frames', bedding: 'Bedding & accessories' }[p.type] || 'Mattresses';
  document.getElementById('crumbs').innerHTML = `<a href="index.html">Home</a> / <a href="shop.html?type=${p.type}">${typeLabel}</a> / <span>${CAM.esc(p.name)}</span>`;

  // Initial selection: Queen if offered, else first size; first choice of each option.
  const sel = { size: p.sizes.includes('queen') ? 'queen' : p.sizes[0], options: {}, qty: 1 };
  p.options.forEach((o) => (sel.options[o.id] = CAM.opts.initial(o)));
  if (CAM.qs('size') && p.sizes.includes(CAM.qs('size'))) sel.size = CAM.qs('size');

  // Delivery tab lines come from Admin > Website content > Product page delivery tab.
  // Words in {braces} are filled in from Settings: {standard}, {removal}, {city}, {warranty}.
  const DELIVERY_LINES = [
    'Standard delivery for {standard} per order',
    'Old mattress removal for {removal}',
    'Same-day pickup from our {city} showroom',
    '{warranty}-year warranty against manufacturing defects',
    'Delivered in 1 to 2 business days',
  ];
  function deliveryLines() {
    const saved = CAM.setting('deliveryInfo', null);
    const lines = Array.isArray(saved) ? saved : DELIVERY_LINES;
    const years = +p.warrantyYears || 0;
    const vals = { standard: CAM.money(meta.shipping.standardFee), removal: CAM.money(meta.shipping.removal), city: CAM.setting('store.city', 'Toronto'), warranty: years };
    return lines.map((l) => String(typeof l === 'object' && l ? l.text : l || '').trim())
      .filter((l) => l && !(l.includes('{warranty}') && !years)) // no "0-year warranty" when a product has none set
      .map((l) => l.replace(/\{(standard|removal|city|warranty)\}/g, (_, k) => vals[k]));
  }

  const delta = (n) => (n === 0 ? 'Included' : n > 0 ? `+ ${CAM.money(n)}` : `− ${CAM.money(-n)}`);

  /** A quantity add-on (e.g. pillows): "No thanks" or "Add pillows", then how many. */
  function quantityBlock(o) {
    const n = CAM.opts.count(o, sel.options[o.id]);
    const max = CAM.opts.max(o);
    const each = +o.price || 0;
    return `<div class="opt-block"><div class="opt-title">${CAM.esc(o.label)} <span>${n ? `${n} ${CAM.esc(CAM.opts.unit(o, n))}` : 'None'}</span></div>
      <div class="choice-row">
        <button class="opt-card" data-qopt="${o.id}" data-qset="0" aria-pressed="${!n}"><b>No thanks</b><span>Included</span></button>
        <button class="opt-card" data-qopt="${o.id}" data-qset="${n || CAM.opts.start(o)}" aria-pressed="${!!n}"><b>${CAM.esc(CAM.opts.addLabel(o))}</b><span>+ ${CAM.money(each)} each</span></button>
      </div>
      ${n ? `<div class="opt-qty">
        <div class="qty"><button data-qopt="${o.id}" data-qset="${n - 1}" aria-label="One less ${CAM.esc(CAM.opts.unit(o, 1))}">−</button><span aria-live="polite">${n}</span><button data-qopt="${o.id}" data-qset="${Math.min(max, n + 1)}" aria-label="One more ${CAM.esc(CAM.opts.unit(o, 1))}" ${n >= max ? 'disabled' : ''}>+</button></div>
        <span>${n} ${CAM.esc(CAM.opts.unit(o, n))} × ${CAM.money(each)} = <b>+ ${CAM.money(each * n)}</b></span>
      </div>` : ''}</div>`;
  }

  function optionBlock(o) {
    if (CAM.opts.isQty(o)) return quantityBlock(o);
    const current = o.choices.find((c) => c.id === sel.options[o.id]);
    if (o.type === 'swatch') {
      return `<div class="opt-block"><div class="opt-title">${CAM.esc(o.label)} <span>${CAM.esc(current.label)}</span></div>
        <div class="swatches">${o.choices.map((c) => `<button class="swatch" style="background:${c.swatch}" data-opt="${o.id}" data-v="${c.id}" aria-pressed="${c.id === current.id}" aria-label="${CAM.esc(c.label)}" title="${CAM.esc(c.label)}"></button>`).join('')}</div></div>`;
    }
    return `<div class="opt-block"><div class="opt-title">${CAM.esc(o.label)} <span>${CAM.esc(current.label)}</span></div>
      <div class="choice-row">${o.choices.map((c) => `<button class="opt-card" data-opt="${o.id}" data-v="${c.id}" aria-pressed="${c.id === current.id}"><b>${CAM.esc(c.label)}</b><span>${delta(c.price)}</span></button>`).join('')}</div></div>`;
  }

  function layersHTML() {
    const m = p.materials.join(' ').toLowerCase();
    const rows = [['Breathable cover', '#f1ece3']];
    if (m.includes('pillow top')) rows.push(['Pillow top comfort', '#ffffff']);
    if (m.includes('latex')) rows.push(['Natural latex', '#efe3b8']);
    if (m.includes('gel')) rows.push(['Cooling gel foam', '#cfe6f0']);
    if (m.includes('memory')) rows.push(['Adaptive memory foam', '#e9e4f2']);
    if (m.includes('coil') || m.includes('hybrid') || m.includes('innerspring')) rows.push(['Support coils', '#dfe3ea']);
    rows.push(['High-density base foam', '#d6d2ca']);
    return `<div class="layers">${rows.map(([l, c]) => `<div style="background:${c};border:1px solid rgba(0,0,0,.06)">${l}</div>`).join('')}</div>`;
  }

  /** Every picture for the gallery: all uploaded photos, or the drawn views. */
  let slide = 0; let slideKey = '';
  function slides() {
    if (p.images && p.images.length) return p.images.map((src, i) => ({ html: `<img src="${CAM.esc(src)}" alt="${CAM.esc(p.name)}${i ? ` photo ${i + 1}` : ''}" ${i ? 'loading="lazy"' : ''} draggable="false">`, label: `Photo ${i + 1}` }));
    const finish = CAM.swatchFor(p, sel.options);
    if (p.type === 'mattress') return [{ html: CAM.productArt(p, { cutaway: true }), label: 'Inside view' }, { html: CAM.productArt(p, { cutaway: false }), label: 'Plain view' }];
    const fin = p.options.find((o) => o.type === 'swatch');
    const others = fin ? fin.choices.filter((c) => c.swatch !== finish) : [];
    return [{ html: CAM.productArt(p, { finish }), label: 'Selected finish' }, ...others.map((c) => ({ html: CAM.productArt(p, { finish: c.swatch }), label: c.label }))];
  }

  function render() {
    const size = CAM.sizeById(sel.size);
    const unit = CAM.priceFor(p, sel.size, sel.options);
    const was = p.compareAt[sel.size] ? p.compareAt[sel.size] + (unit - p.prices[sel.size]) : null;
    const saving = was ? was - unit : 0;
    const onSale = !!(p.sale && (p.saleSizes || []).includes(sel.size));
    const soldOut = p.soldOut || [];
    const canBuy = p.inStock && !soldOut.includes(sel.size);
    const pics = slides();
    const key = pics.map((s) => s.label).join('|') + CAM.swatchFor(p, sel.options);
    if (key !== slideKey) { if (slideKey && !(p.images && p.images.length)) slide = 0; slideKey = key; }
    slide = Math.min(slide, pics.length - 1);
    root.innerHTML = `
    <div class="pdp">
      <div class="gallery">
        <div class="gallery-main${p.images && p.images.length ? ' has-photos' : ''}" style="--tint:${p.colors.trim}">${p.badge ? `<span class="badge${p.sale && p.sale.badge ? ' badge-sale' : ''}">${CAM.esc(p.badge)}</span>` : ''}
          <div class="g-track" tabindex="0" aria-label="Product pictures, ${pics.length} in total">${pics.map((s, i) => `<div class="g-slide" role="group" aria-label="${i + 1} of ${pics.length}">${s.html}</div>`).join('')}</div>
          ${pics.length > 1 ? `<button type="button" class="g-nav g-prev" aria-label="Previous picture"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 18l-6-6 6-6"/></svg></button>
          <button type="button" class="g-nav g-next" aria-label="Next picture"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 18l6-6-6-6"/></svg></button>
          <span class="g-count"><b>${slide + 1}</b> / ${pics.length}</span>` : ''}
          ${CAM.arAvailable(p) ? `<button type="button" class="ar-open" id="ar-open">${CAM.arIcon}<span>${CAM.arButtonLabel()}</span></button>` : ''}
        </div>
        <div class="gallery-thumbs">
          ${pics.length > 1 ? pics.map((s, i) => `<button type="button" data-slide="${i}" aria-pressed="${i === slide}" aria-label="Show ${CAM.esc(s.label)}">${s.html.replace(' loading="lazy"', '')}</button>`).join('') : ''}
          ${p.images && p.images.length ? '' : '<div class="gallery-thumbs-info">Illustrations shown. Product photos coming soon.</div>'}
        </div>
      </div>
      <div class="pdp-info">
        <div class="card-kicker">${CAM.esc(p.category)}</div>
        <h1>${CAM.esc(p.name)}</h1>
        <p class="muted" style="margin:0">${CAM.esc(p.tagline)}</p>
        <div class="rating" style="margin-top:.5rem">${CAM.stars(p.rating)} <span>${p.rating} · <a href="#reviews">${p.reviewCount.toLocaleString('en-CA')} review${p.reviewCount === 1 ? '' : 's'}</a></span></div>
        <div class="pdp-price"><span class="now">${CAM.money(unit)}</span>${was ? `<s>${CAM.money(was)}</s><span class="save">Save ${CAM.money(saving)}</span>` : ''}</div>
        ${onSale ? `<div class="sale-note"><b>${CAM.esc(p.sale.name)}</b>${p.sale.endsAt ? ` · ends ${new Date(p.sale.endsAt).toLocaleDateString('en-CA', { month: 'long', day: 'numeric' })}` : ''}</div>` : ''}
        <p class="small muted" style="margin-top:-.6rem">${size.label} · ${size.inches[0]} × ${size.inches[1]} in (${size.cm[0]} × ${size.cm[1]} cm) · or 12 payments of ${CAM.money(unit / 12)}</p>

        ${p.type === 'mattress' ? `<div class="firm-meter"><div class="opt-title" style="margin-bottom:.2rem">Firmness <span>${p.firmnessLabel} · ${p.firmness}/10</span></div>
          <div class="firm-scale">${Array.from({ length: 10 }, (_, i) => `<i class="${i < p.firmness ? 'on' : ''}"></i>`).join('')}</div>
          <div class="labels"><span>Plush</span><span>Medium</span><span>Extra firm</span></div></div>` : ''}

        <div class="opt-block">
          <div class="opt-title">Size <a href="sizes.html" class="small" style="font-weight:400">Size guide</a></div>
          <div class="size-grid">${meta.sizes.map((s) => {
            const has = p.sizes.includes(s.id);
            return `<button class="opt-card" data-size="${s.id}" aria-pressed="${s.id === sel.size}" ${has ? '' : 'disabled'}><b>${s.label}</b><span>${!has ? 'Not available' : soldOut.includes(s.id) ? 'Sold out' : CAM.money(p.prices[s.id])}</span></button>`;
          }).join('')}</div>
        </div>

        ${p.options.map(optionBlock).join('')}

        <div class="buy-row">
          <div class="qty"><button data-q="-1" aria-label="Decrease quantity">−</button><input id="qty" type="number" min="1" max="10" value="${sel.qty}" aria-label="Quantity"><button data-q="1" aria-label="Increase quantity">+</button></div>
          <button class="btn btn-primary btn-lg" id="add" ${canBuy ? '' : 'disabled'}>${canBuy ? `Add to cart · ${CAM.money(unit * sel.qty)}` : p.inStock ? 'Sold out in this size' : 'Back in stock soon'}</button>
        </div>
        <div class="perks">
          <div><b>Delivery across Canada</b>Standard ${CAM.money(meta.shipping.standardFee)}</div>
          <div><b>Every Canadian size</b>Twin to Cal King</div>
          ${+p.warrantyYears > 0 ? `<div><b>${+p.warrantyYears}-year warranty</b>Made to last</div>` : '<div><b>Quality guaranteed</b>Checked before delivery</div>'}
        </div>
      </div>
    </div>
    <div class="tabs">
      <div class="tab-list" role="tablist">
        <button role="tab" aria-selected="true" data-tab="overview">Overview</button>
        <button role="tab" aria-selected="false" data-tab="specs">Specifications</button>
        ${p.type === 'mattress' ? '<button role="tab" aria-selected="false" data-tab="layers">What\'s inside</button>' : ''}
        <button role="tab" aria-selected="false" data-tab="delivery">Delivery</button>
      </div>
      <div data-panel="overview"><p style="max-width:760px">${CAM.esc(p.description)}</p><ul class="features">${p.features.map((f) => `<li>${CAM.esc(f)}</li>`).join('')}</ul></div>
      <div data-panel="specs" hidden><table class="spec"><tbody>${Object.entries(p.specs).map(([k, v]) => `<tr><th scope="row" style="width:220px">${CAM.esc(k)}</th><td>${CAM.esc(v)}</td></tr>`).join('')}
        <tr><th scope="row">Sizes</th><td>${p.sizes.map((s) => { const z = CAM.sizeById(s); return `${z.label} (${z.inches[0]} × ${z.inches[1]} in)`; }).join(', ')}</td></tr></tbody></table></div>
      ${p.type === 'mattress' ? `<div data-panel="layers" hidden>${layersHTML()}</div>` : ''}
      <div data-panel="delivery" hidden><ul class="features">${deliveryLines().map((l) => `<li>${CAM.esc(l)}</li>`).join('')}</ul></div>
    </div>`;
    const track = root.querySelector('.g-track');
    track.scrollLeft = slide * track.clientWidth; // keep the picture the visitor was on
    bind();
  }

  function bindGallery() {
    const track = root.querySelector('.g-track');
    const n = track.children.length;
    const smooth = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    const go = (i) => { slide = (i + n) % n; track.scrollTo({ left: slide * track.clientWidth, behavior: smooth }); };
    const sync = () => {
      const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
      if (i === slide && root.querySelector('.g-count b')?.textContent === String(i + 1)) return;
      slide = i;
      root.querySelectorAll('[data-slide]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.slide === i));
      const c = root.querySelector('.g-count b'); if (c) c.textContent = i + 1;
      const t = root.querySelector(`[data-slide="${i}"]`);
      if (t) t.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: smooth });
    };
    let raf = 0;
    track.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(sync); }, { passive: true });
    root.querySelectorAll('[data-slide]').forEach((b) => b.addEventListener('click', () => go(+b.dataset.slide)));
    const prev = root.querySelector('.g-prev'); const next = root.querySelector('.g-next');
    if (prev) prev.addEventListener('click', () => go(slide - 1));
    if (next) next.addEventListener('click', () => go(slide + 1));
    track.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); go(slide + 1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(slide - 1); } });
    window.addEventListener('resize', () => { track.scrollLeft = slide * track.clientWidth; }, { once: true });
  }

  function bind() {
    root.querySelectorAll('[data-size]').forEach((b) => b.addEventListener('click', () => { sel.size = b.dataset.size; render(); }));
    root.querySelectorAll('[data-opt]').forEach((b) => b.addEventListener('click', () => { sel.options[b.dataset.opt] = b.dataset.v; render(); }));
    root.querySelectorAll('[data-qopt]').forEach((b) => b.addEventListener('click', () => { sel.options[b.dataset.qopt] = +b.dataset.qset; render(); }));
    bindGallery();
    const ar = root.querySelector('#ar-open');
    if (ar) ar.addEventListener('click', openAR);
    root.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { sel.qty = Math.max(1, Math.min(10, sel.qty + +b.dataset.q)); render(); }));
    root.querySelector('#qty').addEventListener('change', (e) => { sel.qty = Math.max(1, Math.min(10, parseInt(e.target.value, 10) || 1)); render(); });
    root.querySelectorAll('[role="tab"]').forEach((t) => t.addEventListener('click', () => {
      root.querySelectorAll('[role="tab"]').forEach((x) => x.setAttribute('aria-selected', x === t));
      root.querySelectorAll('[data-panel]').forEach((pn) => (pn.hidden = pn.dataset.panel !== t.dataset.tab));
    }));
    root.querySelector('#add').addEventListener('click', () => {
      if (CAM.flyToCart) { const cur = root.querySelectorAll('.g-slide')[slide]; CAM.flyToCart(cur && cur.querySelector('svg, img')); }
      CAM.cart.add(p.id, sel.size, { ...sel.options }, sel.qty);
      CAM.toast(`<b>${CAM.esc(p.name)}</b> (${CAM.sizeById(sel.size).label}) added to cart`, 'cart.html', 'View cart');
    });
  }

  function openAR() {
    const fin = p.options.find((o) => o.type === 'swatch');
    CAM.openAR(p, {
      sizeId: sel.size, finish: CAM.swatchFor(p, sel.options), finishId: fin ? sel.options[fin.id] : undefined,
      onSize: (s) => { sel.size = s; render(); }, // keep the page's size in step with the 3D view
    });
  }

  render();
  // Opened from the QR code on a computer: go straight to the 3D view.
  if (CAM.qs('ar') === '1' && CAM.arAvailable(p)) openAR();

  /* ---------- Reviews ---------- */
  const rv = document.createElement('section');
  rv.className = 'reviews-block'; rv.id = 'reviews';
  root.after(rv);
  async function drawReviews() {
    let data;
    try { data = await CAM.api.getReviews(p.id); } catch { data = { count: 0, reviews: [] }; }
    const n = +data.count || 0;
    const bars = [5, 4, 3, 2, 1].map((k) => { const c = +((data.breakdown || {})[k] || 0); return `<div class="rv-bar"><span>${k}★</span><i><b style="width:${n ? (c / n) * 100 : 0}%"></b></i><span>${c}</span></div>`; }).join('');
    rv.innerHTML = `<div class="section-head"><div><span class="eyebrow">Reviews</span><h2>What sleepers say</h2></div><button class="btn btn-ghost" id="rv-write">Write a review</button></div>
      <div class="rv-grid">
        <div class="card rv-summary">${n ? `<div class="rv-avg">${(+data.average).toFixed(1)}</div>${CAM.stars(+data.average)}<p class="muted small">${n} review${n === 1 ? '' : 's'}</p>${bars}` : '<p class="muted">No reviews yet. Be the first to share how you sleep on it.</p>'}</div>
        <div class="rv-list">${(data.reviews || []).map((r) => `<article class="card rv">
          <div class="rv-head">${CAM.stars(r.rating)}${r.verified ? '<span class="chip chip-soft">Verified buyer</span>' : ''}</div>
          ${r.title ? `<h3>${CAM.esc(r.title)}</h3>` : ''}<p>${CAM.esc(r.body)}</p>
          <cite>${CAM.esc(r.name)}${r.location ? ` · ${CAM.esc(r.location)}` : ''} · ${new Date(r.createdAt).toLocaleDateString('en-CA', { month: 'short', year: 'numeric' })}</cite>
          ${r.reply ? `<div class="rv-reply"><b>Call Away replied:</b> ${CAM.esc(r.reply)}</div>` : ''}</article>`).join('')}</div>
      </div>
      <form class="card rv-form" id="rv-form" hidden>
        <h3>Review the ${CAM.esc(p.name)}</h3>
        <div class="field"><label>Your rating</label><div class="rv-stars" role="radiogroup" aria-label="Rating">${[1, 2, 3, 4, 5].map((k) => `<button type="button" data-r="${k}" role="radio" aria-checked="false" aria-label="${k} star${k > 1 ? 's' : ''}">★</button>`).join('')}</div></div>
        <div class="rv-row"><div class="field"><label for="rv-name">Name</label><input id="rv-name" required maxlength="60"></div><div class="field"><label for="rv-loc">City (optional)</label><input id="rv-loc" maxlength="60" placeholder="Toronto, ON"></div></div>
        <div class="field"><label for="rv-title">Title (optional)</label><input id="rv-title" maxlength="120"></div>
        <div class="field"><label for="rv-body">Your review</label><textarea id="rv-body" rows="4" required minlength="10" maxlength="2000"></textarea></div>
        <div class="rv-row"><div class="field"><label for="rv-email">Email (optional)</label><input id="rv-email" type="email"></div><div class="field"><label for="rv-order">Order number (optional)</label><input id="rv-order" placeholder="CAM-100123"></div></div>
        <p class="small muted">Add the email and order number you bought with to get a "Verified buyer" badge. Reviews appear after a quick check by our team.</p>
        <button class="btn btn-primary">Submit review</button>
      </form>`;
    const form = rv.querySelector('#rv-form');
    let rating = 0;
    rv.querySelector('#rv-write').addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) form.querySelector('#rv-name').focus(); });
    form.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => {
      rating = +b.dataset.r;
      form.querySelectorAll('[data-r]').forEach((x) => { x.classList.toggle('on', +x.dataset.r <= rating); x.setAttribute('aria-checked', +x.dataset.r === rating); });
    }));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!rating) { CAM.toast('Please choose a star rating.'); return; }
      const btn = form.querySelector('.btn-primary'); btn.disabled = true;
      const v = (id) => form.querySelector(id).value;
      try {
        await CAM.api.submitReview({ productId: p.id, rating, name: v('#rv-name'), location: v('#rv-loc'), title: v('#rv-title'), body: v('#rv-body'), email: v('#rv-email'), orderNumber: v('#rv-order') });
        form.innerHTML = '<h3>Thank you!</h3><p class="muted">Your review will appear here once our team has checked it.</p>';
      } catch (err) { CAM.toast(CAM.esc(err.message)); btn.disabled = false; }
    });
  }
  drawReviews();

  // You may also like: other type first (mattress -> beds and vice versa), then same type, as a scrolling row.
  const others = await CAM.api.getProducts();
  const byRating = (a, b) => b.rating - a.rating;
  const related = others.filter((x) => x.id !== p.id && x.type !== p.type).sort(byRating).slice(0, 6)
    .concat(others.filter((x) => x.id !== p.id && x.type === p.type).sort(byRating).slice(0, 6));
  const relBox = document.getElementById('related');
  relBox.outerHTML = `<div class="rail" id="related"><div class="rail-track">${related.map(CAM.productCard).join('')}</div></div>`;
  CAM.rail(document.getElementById('related'));
  CAM.reveal(document.getElementById('related').parentElement);
})(window.CAM);
