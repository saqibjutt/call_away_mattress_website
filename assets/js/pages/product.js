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
  document.title = `${p.name} | Call Away Mattress`;
  const typeLabel = p.type === 'bed' ? 'Beds & frames' : 'Mattresses';
  document.getElementById('crumbs').innerHTML = `<a href="index.html">Home</a> / <a href="shop.html?type=${p.type}">${typeLabel}</a> / <span>${CAM.esc(p.name)}</span>`;

  // Initial selection: Queen if offered, else first size; first choice of each option.
  const sel = { size: p.sizes.includes('queen') ? 'queen' : p.sizes[0], options: {}, qty: 1 };
  p.options.forEach((o) => (sel.options[o.id] = o.choices[0].id));
  if (CAM.qs('size') && p.sizes.includes(CAM.qs('size'))) sel.size = CAM.qs('size');
  let view = 'main';

  const delta = (n) => (n === 0 ? 'Included' : n > 0 ? `+ ${CAM.money(n)}` : `− ${CAM.money(-n)}`);

  function optionBlock(o) {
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

  function art() {
    const finish = CAM.swatchFor(p, sel.options);
    return view === 'layers' && p.type === 'mattress' ? CAM.productArt(p, { cutaway: true }) : CAM.productArt(p, { finish, cutaway: view !== 'plain' });
  }

  let lastArt = '';
  function render() {
    const size = CAM.sizeById(sel.size);
    const unit = CAM.priceFor(p, sel.size, sel.options);
    const was = p.compareAt[sel.size] ? p.compareAt[sel.size] + (unit - p.prices[sel.size]) : null;
    const saving = was ? was - unit : 0;
    root.innerHTML = `
    <div class="pdp">
      <div class="gallery">
        <div class="gallery-main" style="--tint:${p.colors.trim}">${p.badge ? `<span class="badge">${CAM.esc(p.badge)}</span>` : ''}${art()}</div>
        <div class="gallery-thumbs">
          ${['main', 'plain'].map((v) => `<button data-view="${v}" aria-pressed="${view === v}" aria-label="${v} view">${v === 'main' ? CAM.productArt(p, { finish: CAM.swatchFor(p, sel.options), cutaway: true }) : CAM.productArt(p, { finish: CAM.swatchFor(p, sel.options), cutaway: false })}</button>`).join('')}
          <div class="gallery-thumbs-info" style="grid-column:span 2;align-self:center;font-size:.8rem;color:var(--muted)">Illustrations shown. Product photos coming soon.</div>
        </div>
      </div>
      <div class="pdp-info">
        <div class="card-kicker">${CAM.esc(p.category)}</div>
        <h1>${CAM.esc(p.name)}</h1>
        <p class="muted" style="margin:0">${CAM.esc(p.tagline)}</p>
        <div class="rating" style="margin-top:.5rem">${CAM.stars(p.rating)} <span>${p.rating} · ${p.reviewCount.toLocaleString('en-CA')} reviews</span></div>
        <div class="pdp-price"><span class="now">${CAM.money(unit)}</span>${was ? `<s>${CAM.money(was)}</s><span class="save">Save ${CAM.money(saving)}</span>` : ''}</div>
        <p class="small muted" style="margin-top:-.6rem">${size.label} · ${size.inches[0]} × ${size.inches[1]} in (${size.cm[0]} × ${size.cm[1]} cm) · or 12 payments of ${CAM.money(unit / 12)}</p>

        ${p.type === 'mattress' ? `<div class="firm-meter"><div class="opt-title" style="margin-bottom:.2rem">Firmness <span>${p.firmnessLabel} · ${p.firmness}/10</span></div>
          <div class="firm-scale">${Array.from({ length: 10 }, (_, i) => `<i class="${i < p.firmness ? 'on' : ''}"></i>`).join('')}</div>
          <div class="labels"><span>Plush</span><span>Medium</span><span>Extra firm</span></div></div>` : ''}

        <div class="opt-block">
          <div class="opt-title">Size <a href="sizes.html" class="small" style="font-weight:400">Size guide</a></div>
          <div class="size-grid">${meta.sizes.map((s) => {
            const has = p.sizes.includes(s.id);
            return `<button class="opt-card" data-size="${s.id}" aria-pressed="${s.id === sel.size}" ${has ? '' : 'disabled'}><b>${s.label}</b><span>${has ? CAM.money(p.prices[s.id]) : 'Not available'}</span></button>`;
          }).join('')}</div>
        </div>

        ${p.options.map(optionBlock).join('')}

        <div class="buy-row">
          <div class="qty"><button data-q="-1" aria-label="Decrease quantity">−</button><input id="qty" type="number" min="1" max="10" value="${sel.qty}" aria-label="Quantity"><button data-q="1" aria-label="Increase quantity">+</button></div>
          <button class="btn btn-primary btn-lg" id="add" ${p.inStock ? '' : 'disabled'}>${p.inStock ? `Add to cart · ${CAM.money(unit * sel.qty)}` : 'Back in stock soon'}</button>
        </div>
        <div class="perks">
          <div><b>${unit >= meta.shipping.freeThreshold ? 'Free delivery' : 'Fast delivery'}</b>${unit >= meta.shipping.freeThreshold ? 'Anywhere in Canada' : `Free over ${CAM.money(meta.shipping.freeThreshold)}`}</div>
          <div><b>${p.trialNights ? p.trialNights + '-night trial' : '30-day returns'}</b>Risk free</div>
          <div><b>${p.warrantyYears}-year warranty</b>Made to last</div>
        </div>
      </div>
    </div>
    <div class="tabs">
      <div class="tab-list" role="tablist">
        <button role="tab" aria-selected="true" data-tab="overview">Overview</button>
        <button role="tab" aria-selected="false" data-tab="specs">Specifications</button>
        ${p.type === 'mattress' ? '<button role="tab" aria-selected="false" data-tab="layers">What\'s inside</button>' : ''}
        <button role="tab" aria-selected="false" data-tab="delivery">Delivery &amp; returns</button>
      </div>
      <div data-panel="overview"><p style="max-width:760px">${CAM.esc(p.description)}</p><ul class="features">${p.features.map((f) => `<li>${CAM.esc(f)}</li>`).join('')}</ul></div>
      <div data-panel="specs" hidden><table class="spec"><tbody>${Object.entries(p.specs).map(([k, v]) => `<tr><th scope="row" style="width:220px">${CAM.esc(k)}</th><td>${CAM.esc(v)}</td></tr>`).join('')}
        <tr><th scope="row">Sizes</th><td>${p.sizes.map((s) => { const z = CAM.sizeById(s); return `${z.label} (${z.inches[0]} × ${z.inches[1]} in)`; }).join(', ')}</td></tr></tbody></table></div>
      ${p.type === 'mattress' ? `<div data-panel="layers" hidden>${layersHTML()}</div>` : ''}
      <div data-panel="delivery" hidden><ul class="features">
        <li>Free standard delivery on orders over ${CAM.money(meta.shipping.freeThreshold)}, otherwise ${CAM.money(meta.shipping.standardFee)}</li>
        <li>White glove delivery and setup for ${CAM.money(meta.shipping.whiteGlove)}</li>
        <li>Old mattress removal for ${CAM.money(meta.shipping.removal)}</li>
        <li>Free pickup from our Toronto showroom</li>
        <li>${p.trialNights ? `${p.trialNights}-night sleep trial, free returns after 30 nights` : '30-day returns on unassembled frames'}</li>
        <li>Delivered in 3 to 7 business days in most of Canada</li></ul></div>
    </div>`;
    const artKey = view + '|' + CAM.swatchFor(p, sel.options);
    const g = root.querySelector('.gallery-main svg');
    if (g && artKey === lastArt) g.style.animation = 'none';
    lastArt = artKey;
    bind();
  }

  function bind() {
    root.querySelectorAll('[data-size]').forEach((b) => b.addEventListener('click', () => { sel.size = b.dataset.size; render(); }));
    root.querySelectorAll('[data-opt]').forEach((b) => b.addEventListener('click', () => { sel.options[b.dataset.opt] = b.dataset.v; render(); }));
    root.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; render(); }));
    root.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { sel.qty = Math.max(1, Math.min(10, sel.qty + +b.dataset.q)); render(); }));
    root.querySelector('#qty').addEventListener('change', (e) => { sel.qty = Math.max(1, Math.min(10, parseInt(e.target.value, 10) || 1)); render(); });
    root.querySelectorAll('[role="tab"]').forEach((t) => t.addEventListener('click', () => {
      root.querySelectorAll('[role="tab"]').forEach((x) => x.setAttribute('aria-selected', x === t));
      root.querySelectorAll('[data-panel]').forEach((pn) => (pn.hidden = pn.dataset.panel !== t.dataset.tab));
    }));
    root.querySelector('#add').addEventListener('click', () => {
      CAM.cart.add(p.id, sel.size, { ...sel.options }, sel.qty);
      CAM.toast(`<b>${CAM.esc(p.name)}</b> (${CAM.sizeById(sel.size).label}) added to cart`, 'cart.html', 'View cart');
    });
  }

  render();

  // Related: other type first (mattress -> beds and vice versa), then same type.
  const others = await CAM.api.getProducts();
  const related = others.filter((x) => x.id !== p.id && x.type !== p.type).slice(0, 2)
    .concat(others.filter((x) => x.id !== p.id && x.type === p.type).sort((a, b) => b.rating - a.rating).slice(0, 2));
  document.getElementById('related').innerHTML = related.map(CAM.productCard).join('');
  CAM.reveal(document.querySelector('main > section'));
})(window.CAM);
