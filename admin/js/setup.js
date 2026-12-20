/* Categories, promo codes, website content, settings, staff and subscribers. */
(function (CAM) {
  const A = CAM.admin;
  const saveSetting = async (key, value) => {
    await A.q(A.sb.from('site_settings').upsert({ key, value }, { onConflict: 'key' }));
    A.state.ref = null;
  };

  /** Simple repeating-rows editor. fields: [[key, label, type]] */
  function listEditor(el, items, fields, { addLabel = '+ Add', blankItem = {} } = {}) {
    const draw = () => {
      el.innerHTML = `${items.map((it, i) => `<div class="a-rep" data-i="${i}">
        <div class="a-rep-fields">${fields.map(([k, label, type, attrs]) => type === 'textarea'
          ? `<label class="a-field span-2"><span>${A.esc(label)}</span><textarea data-k="${k}" rows="1" class="autogrow">${A.esc(it[k] ?? '')}</textarea></label>`
          : `<label class="a-field"><span>${A.esc(label)}</span><input data-k="${k}" type="${type || 'text'}" value="${A.esc(it[k] ?? '')}" ${attrs || ''}></label>`).join('')}</div>
        <div class="a-rep-tools"><button type="button" class="icon-x" data-up title="Move up" ${i === 0 ? 'disabled' : ''}>↑</button><button type="button" class="icon-x" data-rm title="Remove">×</button></div></div>`).join('')}
        <button type="button" class="link-btn small" data-add>${addLabel}</button>`;
      el.querySelectorAll('.a-rep').forEach((r) => {
        const i = +r.dataset.i;
        r.querySelectorAll('[data-k]').forEach((inp) => inp.addEventListener('input', () => { items[i][inp.dataset.k] = inp.type === 'number' ? +inp.value : inp.value; }));
        r.querySelector('[data-rm]').addEventListener('click', () => { items.splice(i, 1); draw(); });
        r.querySelector('[data-up]').addEventListener('click', () => { items.splice(i - 1, 0, items.splice(i, 1)[0]); draw(); });
      });
      el.querySelector('[data-add]').addEventListener('click', () => { items.push({ ...blankItem }); draw(); });
      const grow = (t) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; };
      el.querySelectorAll('textarea.autogrow').forEach((t) => { requestAnimationFrame(() => grow(t)); t.addEventListener('input', () => grow(t)); });
    };
    draw();
    return items;
  }

  /* ================= CATEGORIES ================= */
  A.route('categories', async (view) => {
    const [cats, prods] = await Promise.all([A.q(A.sb.from('categories').select('*').order('sort_order')), A.q(A.sb.from('products').select('category_id'))]);
    const count = (id) => prods.filter((p) => p.category_id === id).length;
    view.innerHTML = `<div class="a-toolbar"><p class="muted small" style="margin:0">Categories group products on the website (shown on cards and used by the shop filter).</p><span class="spacer"></span><button class="btn btn-primary btn-sm" id="cat-new">+ New category</button></div>
      <div class="a-card flush"><table class="a-table"><thead><tr><th>Name</th><th>Type</th><th>Description</th><th class="num">Products</th><th class="num">Order</th><th>Status</th></tr></thead><tbody>
      ${cats.map((c) => `<tr class="click" data-id="${A.esc(c.id)}"><td><b>${A.esc(c.name)}</b><div class="muted small">${A.esc(c.id)}</div></td><td>${A.label(c.product_type)}</td><td class="muted small">${A.esc(c.description || '')}</td><td class="num">${count(c.id)}</td><td class="num">${c.sort_order}</td><td>${c.active ? '<span class="a-pill a-pill-ok">Active</span>' : '<span class="a-pill a-pill-muted">Hidden</span>'}</td></tr>`).join('')}
      </tbody></table></div>`;
    const edit = (c) => {
      const isNew = !c;
      c = c || { id: '', name: '', product_type: 'mattress', description: '', sort_order: (cats.length + 1) * 10, active: true };
      const m = A.modal(isNew ? 'New category' : `Edit ${c.name}`, `<form class="a-form" id="cf">
        ${A.field('name', 'Name', c.name, { attrs: 'required' })}
        ${A.field('product_type', 'For', c.product_type, { options: [['mattress', 'Mattresses'], ['bed', 'Beds and frames'], ['bedding', 'Bedding and accessories']], hint: 'Bedding and accessories covers bedsheets, pillows, protectors and similar items.' })}
        ${A.field('description', 'Description', c.description, { type: 'textarea', span: 2 })}
        ${A.field('sort_order', 'Sort order', c.sort_order, { type: 'number' })}
        ${A.field('active', 'Active', c.active, { type: 'checkbox' })}
        <div class="a-actions span-2">${!isNew ? '<button type="button" class="btn btn-ghost danger" id="cdel">Delete</button>' : ''}<button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-dark">Save</button></div></form>`);
      m.el.querySelector('#cf').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = A.formData(e.target);
        const row = { name: f.name, product_type: f.product_type, description: f.description, sort_order: f.sort_order ?? 0, active: f.active };
        const ok = await A.run(() => (isNew ? A.q(A.sb.from('categories').insert({ ...row, id: A.slug(f.name) })) : A.q(A.sb.from('categories').update(row).eq('id', c.id))), 'Category saved');
        if (ok !== undefined) { m.close(); A.state.ref = null; A.go('#/categories'); }
      });
      const del = m.el.querySelector('#cdel');
      if (del) del.addEventListener('click', async () => {
        if (count(c.id) && !(await A.confirm('Delete category?', `${count(c.id)} products use it. They will have no category.`, { okLabel: 'Delete', danger: true }))) return;
        const ok = await A.run(() => A.q(A.sb.from('categories').delete().eq('id', c.id)), 'Category deleted');
        if (ok !== undefined) { m.close(); A.state.ref = null; A.go('#/categories'); }
      });
    };
    view.querySelector('#cat-new').addEventListener('click', () => edit(null));
    view.querySelectorAll('tr[data-id]').forEach((tr) => tr.addEventListener('click', () => edit(cats.find((c) => c.id === tr.dataset.id))));
  });

  /* ================= PROMO CODES ================= */
  A.route('promos', async (view) => {
    const promos = await A.q(A.sb.from('promo_codes').select('*').order('created_at'));
    const toLocal = (d) => (d ? new Date(d).toISOString().slice(0, 16) : '');
    view.innerHTML = `<div class="a-toolbar"><p class="muted small" style="margin:0">Codes shoppers enter in the cart. Discounts are checked again on the server at checkout.</p><span class="spacer"></span><button class="btn btn-primary btn-sm" id="pr-new">+ New code</button></div>
      <div class="a-card flush"><table class="a-table"><thead><tr><th>Code</th><th>Discount</th><th>Minimum</th><th>Dates</th><th class="num">Used</th><th>Status</th></tr></thead><tbody>
      ${promos.map((p) => `<tr class="click" data-id="${A.esc(p.code)}"><td><b>${A.esc(p.code)}</b><div class="muted small">${A.esc(p.label)}</div></td><td>${p.type === 'percent' ? `${+p.value}%` : A.money(p.value)}</td><td>${p.min_subtotal ? A.money(p.min_subtotal) : '—'}</td>
        <td class="small">${p.starts_at ? `from ${A.date(p.starts_at, false)}` : ''} ${p.ends_at ? `until ${A.date(p.ends_at, false)}` : ''}${!p.starts_at && !p.ends_at ? 'Always' : ''}</td><td class="num">${p.used_count}${p.max_uses ? ` / ${p.max_uses}` : ''}</td>
        <td>${p.active ? '<span class="a-pill a-pill-ok">Active</span>' : '<span class="a-pill a-pill-muted">Off</span>'}</td></tr>`).join('') || '<tr><td colspan="6" class="muted center">No codes yet.</td></tr>'}
      </tbody></table></div>`;
    const edit = (p) => {
      const isNew = !p;
      p = p || { code: '', type: 'percent', value: 10, label: '', min_subtotal: null, active: true, starts_at: null, ends_at: null, max_uses: null };
      const m = A.modal(isNew ? 'New promo code' : `Edit ${p.code}`, `<form class="a-form" id="pf">
        ${A.field('code', 'Code', p.code, { attrs: `${isNew ? 'required pattern="[A-Za-z0-9_-]{3,30}"' : 'readonly'}` })}
        ${A.field('label', 'Shown to shopper', p.label, { attrs: 'required placeholder="e.g. 10% off"' })}
        ${A.field('type', 'Type', p.type, { options: [['percent', 'Percent off'], ['amount', 'Dollars off']] })}
        ${A.field('value', 'Value', p.value, { type: 'number', attrs: 'min="0.01" step="0.01" required' })}
        ${A.field('min_subtotal', 'Minimum subtotal', p.min_subtotal, { type: 'number', attrs: 'min="0" step="0.01"' })}
        ${A.field('max_uses', 'Maximum uses', p.max_uses, { type: 'number', attrs: 'min="1"' })}
        ${A.field('starts_at', 'Starts', toLocal(p.starts_at), { type: 'datetime-local' })}
        ${A.field('ends_at', 'Ends', toLocal(p.ends_at), { type: 'datetime-local' })}
        ${A.field('active', 'Active', p.active, { type: 'checkbox' })}
        <div class="a-actions span-2">${!isNew ? '<button type="button" class="btn btn-ghost danger" id="pdel">Delete</button>' : ''}<button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-dark">Save</button></div></form>`);
      m.el.querySelector('#pf').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = A.formData(e.target);
        const row = { label: f.label, type: f.type, value: f.value, min_subtotal: f.min_subtotal, max_uses: f.max_uses, active: f.active,
          starts_at: f.starts_at ? new Date(f.starts_at).toISOString() : null, ends_at: f.ends_at ? new Date(f.ends_at).toISOString() : null };
        const ok = await A.run(() => (isNew ? A.q(A.sb.from('promo_codes').insert({ ...row, code: f.code.toUpperCase() })) : A.q(A.sb.from('promo_codes').update(row).eq('code', p.code))), 'Promo code saved');
        if (ok !== undefined) { m.close(); A.go('#/promos'); }
      });
      const del = m.el.querySelector('#pdel');
      if (del) del.addEventListener('click', async () => {
        const ok = await A.run(() => A.q(A.sb.from('promo_codes').delete().eq('code', p.code)), 'Promo code deleted');
        if (ok !== undefined) { m.close(); A.go('#/promos'); }
      });
    };
    view.querySelector('#pr-new').addEventListener('click', () => edit(null));
    view.querySelectorAll('tr[data-id]').forEach((tr) => tr.addEventListener('click', () => edit(promos.find((p) => p.code === tr.dataset.id))));
  });

  /* ================= SALES & OFFERS ================= */
  A.route('sales', async (view) => {
    const ref = await A.ref(true);
    const [sales, products] = await Promise.all([
      A.q(A.sb.from('sales').select('*').order('created_at', { ascending: false })),
      A.q(A.sb.from('products').select('id,name,category_id,type').order('name')),
    ]);
    const cats = ref.categories; const sizes = ref.sizes.filter((z) => z.active !== false);
    const toLocal = (d) => { if (!d) return ''; const x = new Date(d); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
    const now = Date.now();
    const state = (x) => (!x.active ? ['Off', 'muted'] : x.starts_at && new Date(x.starts_at) > now ? ['Scheduled', 'info'] : x.ends_at && new Date(x.ends_at) <= now ? ['Ended', 'muted'] : ['Running', 'ok']);
    const off = (x) => (x.discount_type === 'percent' ? `${+x.value}% off` : `${A.money(x.value)} off`);
    const scope = (x) => {
      const list = (ids, src) => ids.map((id) => (src.find((r) => r.id === id) || {}).name || id);
      const what = x.applies_to === 'all' ? 'Every product' : x.applies_to === 'categories' ? list(x.category_ids, cats).join(', ') : list(x.product_ids, products).join(', ');
      const sz = x.size_ids.length ? ` · ${list(x.size_ids, sizes.map((z) => ({ id: z.id, name: z.label }))).join(', ')} only` : '';
      return A.esc(what || 'Nothing selected') + A.esc(sz);
    };
    view.innerHTML = `<div class="a-toolbar"><p class="muted small" style="margin:0">Sale prices show on the website with the old price crossed out, and apply in the cart, at checkout and in the POS. If two sales cover the same item, the lower price wins. Promo codes still apply on top.</p><span class="spacer"></span><button class="btn btn-primary btn-sm" id="sl-new">+ New sale</button></div>
      <div class="a-card flush"><table class="a-table"><thead><tr><th>Sale</th><th>Discount</th><th>Applies to</th><th>Dates</th><th>Status</th></tr></thead><tbody>
      ${sales.map((x) => { const [t, tone] = state(x); return `<tr class="click" data-id="${x.id}"><td><b>${A.esc(x.name)}</b>${x.badge ? `<div class="muted small">Badge: ${A.esc(x.badge)}</div>` : ''}</td><td>${off(x)}</td><td class="small">${scope(x)}</td>
        <td class="small">${x.starts_at ? `from ${A.date(x.starts_at)}` : 'Now'}${x.ends_at ? `<br>until ${A.date(x.ends_at)}` : '<br>No end date'}</td><td><span class="a-pill a-pill-${tone}">${t}</span></td></tr>`; }).join('') || '<tr><td colspan="5" class="muted center">No sales yet. Create one to put products on sale.</td></tr>'}
      </tbody></table></div>`;
    const checks = (name, items, on) => `<div class="a-checks sl-list" data-list="${name}">${items.map(([id, label]) => `<label class="a-check"><input type="checkbox" value="${A.esc(id)}" ${on.includes(id) ? 'checked' : ''}> ${A.esc(label)}</label>`).join('')}</div>`;
    const edit = (x) => {
      const isNew = !x;
      x = x || { name: '', badge: '', discount_type: 'percent', value: 10, applies_to: 'products', product_ids: [], category_ids: [], size_ids: [], starts_at: null, ends_at: null, active: true };
      const m = A.modal(isNew ? 'New sale' : `Edit ${x.name}`, `<form class="a-form" id="slf">
        ${A.field('name', 'Sale name', x.name, { attrs: 'required maxlength="80" placeholder="e.g. Boxing Week Sale"', hint: 'Shown on the product page.' })}
        ${A.field('badge', 'Badge on product photo', x.badge, { attrs: 'maxlength="30" placeholder="e.g. 20% off"', hint: 'Optional. Replaces the normal badge while the sale runs.' })}
        ${A.field('discount_type', 'Discount', x.discount_type, { options: [['percent', 'Percent off'], ['amount', 'Dollars off each item']] })}
        ${A.field('value', 'Amount', x.value, { type: 'number', attrs: 'min="0.01" step="0.01" required', hint: 'For example 20 for 20% off, or 150 for $150 off.' })}
        ${A.field('applies_to', 'Put on sale', x.applies_to, { options: [['products', 'Chosen products'], ['categories', 'Whole categories'], ['all', 'Every product']], span: 2 })}
        <div class="a-field span-2" data-scope="products"><label>Products</label><input type="search" placeholder="Filter products" id="sl-pq" style="margin-bottom:.4rem">${checks('products', products.map((p) => [p.id, p.name]), x.product_ids)}</div>
        <div class="a-field span-2" data-scope="categories"><label>Categories</label>${checks('categories', cats.map((c) => [c.id, c.name]), x.category_ids)}</div>
        <div class="a-field span-2"><label>Sizes</label>${checks('sizes', sizes.map((z) => [z.id, z.label]), x.size_ids)}<small>Leave all unticked to include every size.</small></div>
        ${A.field('starts_at', 'Starts', toLocal(x.starts_at), { type: 'datetime-local', hint: 'Blank = starts now' })}
        ${A.field('ends_at', 'Ends', toLocal(x.ends_at), { type: 'datetime-local', hint: 'Blank = runs until you turn it off' })}
        ${A.field('active', 'Sale is on', x.active, { type: 'checkbox', span: 2 })}
        <div class="a-actions span-2">${!isNew ? '<button type="button" class="btn btn-ghost danger" id="sl-del">Delete</button>' : ''}<button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-dark">Save sale</button></div></form>`, { wide: true });
      const f = m.el.querySelector('#slf');
      const sync = () => { const v = f.applies_to.value; f.querySelectorAll('[data-scope]').forEach((d) => { d.hidden = d.dataset.scope !== v; }); };
      f.applies_to.addEventListener('change', sync); sync();
      m.el.querySelector('#sl-pq').addEventListener('input', (e) => { const q = e.target.value.toLowerCase(); f.querySelectorAll('[data-list=products] label').forEach((l) => { l.hidden = !l.textContent.toLowerCase().includes(q); }); });
      const picked = (name) => [...f.querySelectorAll(`[data-list=${name}] input:checked`)].map((i) => i.value);
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const d = A.formData(f);
        const row = { name: d.name.trim(), badge: (d.badge || '').trim() || null, discount_type: d.discount_type, value: d.value, applies_to: d.applies_to,
          product_ids: d.applies_to === 'products' ? picked('products') : [], category_ids: d.applies_to === 'categories' ? picked('categories') : [], size_ids: picked('sizes'),
          starts_at: d.starts_at ? new Date(d.starts_at).toISOString() : null, ends_at: d.ends_at ? new Date(d.ends_at).toISOString() : null, active: d.active };
        if (row.discount_type === 'percent' && row.value > 90) { A.toast('Percent off can be at most 90.', 'error'); return; }
        if (row.applies_to === 'products' && !row.product_ids.length) { A.toast('Tick at least one product.', 'error'); return; }
        if (row.applies_to === 'categories' && !row.category_ids.length) { A.toast('Tick at least one category.', 'error'); return; }
        if (row.starts_at && row.ends_at && row.ends_at <= row.starts_at) { A.toast('The end must be after the start.', 'error'); return; }
        const ok = await A.run(() => (isNew ? A.q(A.sb.from('sales').insert(row)) : A.q(A.sb.from('sales').update(row).eq('id', x.id))), 'Sale saved. The website updates within a minute.');
        if (ok !== undefined) { m.close(); A.go('#/sales'); }
      });
      const del = m.el.querySelector('#sl-del');
      if (del) del.addEventListener('click', async () => {
        if (!(await A.confirm(`Delete ${x.name}?`, 'Prices go back to normal. Orders already placed keep their sale price.', { okLabel: 'Delete sale', danger: true }))) return;
        const ok = await A.run(() => A.q(A.sb.from('sales').delete().eq('id', x.id)), 'Sale deleted');
        if (ok !== undefined) { m.close(); A.go('#/sales'); }
      });
    };
    view.querySelector('#sl-new').addEventListener('click', () => edit(null));
    view.querySelectorAll('tr[data-id]').forEach((tr) => tr.addEventListener('click', () => edit(sales.find((x) => x.id === tr.dataset.id))));
  });

  /* ================= WEBSITE CONTENT ================= */
  A.route('content', async (view) => {
    const ref = await A.ref(true);
    const home = JSON.parse(JSON.stringify(ref.settings.home || {}));
    home.hero = home.hero || {}; home.visit = home.visit || {}; home.newsletter = home.newsletter || {};
    home.floatCards = home.floatCards || [{}, {}]; home.trust = home.trust || [{}, {}, {}, {}];
    home.reviews = home.reviews || []; home.faq = home.faq || [];
    const ann = { enabled: true, showPhone: true, text: '', ...(ref.settings.announcement || {}) };
    const products = await A.q(A.sb.from('products').select('id,name').eq('active', true).order('name'));
    const DEFAULT_MENU = [
      { label: 'Mattresses', link: 'shop.html?type=mattress' }, { label: 'Beds & Frames', link: 'shop.html?type=bed' },
      { label: 'Shop all', link: 'shop.html' }, { label: 'Size guide', link: 'sizes.html' }, { label: 'Visit us', link: 'index.html#visit' },
    ];
    const menu = JSON.parse(JSON.stringify(Array.isArray(ref.settings.menu) && ref.settings.menu.length ? ref.settings.menu : DEFAULT_MENU));
    const menuLinks = [
      ['shop.html', 'Shop all products'], ['shop.html?type=mattress', 'All mattresses'], ['shop.html?type=bed', 'All beds and frames'], ['shop.html?type=bedding', 'All bedding and accessories'],
      ...ref.categories.filter((c) => c.active).map((c) => [`shop.html?category=${encodeURIComponent(c.name)}`, `Category: ${c.name}`]),
      ['shop.html?sort=savings', 'Deals (biggest savings)'], ['sizes.html', 'Size guide'], ['track.html', 'Track your order'], ['index.html#visit', 'Visit us'], ['index.html#faq', 'Questions'],
    ];
    const h = home.hero;
    view.innerHTML = `<form id="ct" class="a-editor">
      <div class="a-toolbar sticky"><p class="muted small" style="margin:0">Changes show on the website within a minute of saving.</p><span class="spacer"></span><a class="btn btn-ghost btn-sm" href="../index.html" target="_blank" rel="noopener">Open home page ↗</a><button class="btn btn-primary btn-sm">Save content</button></div>
      <div class="a-editor-grid"><div class="a-col">
        <section class="a-card"><h3>Announcement bar</h3><div class="a-form">
          ${A.field('ann_text', 'Text', ann.text, { span: 2 })}
          ${A.field('ann_enabled', 'Show the bar', ann.enabled, { type: 'checkbox' })}
          ${A.field('ann_phone', 'Add the store phone number', ann.showPhone, { type: 'checkbox' })}
        </div></section>
        <section class="a-card"><h3>Website menu</h3><p class="muted small" style="margin-top:0">The links across the top of the website (and in the phone menu). Use ↑ to change the order. Click in a Link box to pick a category, product type or page, or type any web address.</p>
          <div id="ed-menu"></div>
          <datalist id="menu-links">${menuLinks.map(([v, l]) => `<option value="${A.esc(v)}">${A.esc(l)}</option>`).join('')}</datalist>
          <button type="button" class="link-btn small" id="menu-reset">Reset to the standard menu</button></section>
        <section class="a-card"><h3>Product page: Delivery tab</h3><p class="muted small" style="margin-top:0">The list shown under "Delivery" on every product page. Add, edit, delete or reorder lines. You can use {standard}, {removal}, {city} and {warranty} and they fill in from Settings and each product. Lines with {warranty} are hidden when a product has no warranty set.</p>
          <div id="ed-delivery"></div></section>
        <section class="a-card"><h3>Home page hero</h3><div class="a-form">
          ${A.field('eyebrow', 'Small heading', h.eyebrow)}
          ${A.field('productId', 'Product in the picture', h.productId, { options: products.map((p) => [p.id, p.name]) })}
          ${A.field('title', 'Headline', h.title, { span: 2 })}
          ${A.field('lead', 'Intro text', h.lead, { type: 'textarea', span: 2 })}
          ${A.field('primaryLabel', 'Main button text', h.primaryLabel)}
          ${A.field('primaryLink', 'Main button link', h.primaryLink)}
          ${A.field('secondaryLabel', 'Second button text', h.secondaryLabel)}
          ${A.field('secondaryLink', 'Second button link', h.secondaryLink)}
          ${A.field('proof', 'Rating line', h.proof, { span: 2, hint: 'Starts with the rating number, e.g. "4.8 from 6,000+ reviews"' })}
        </div>
        <h4>Badges on the picture</h4><div id="ed-float"></div></section>
        <section class="a-card"><h3>Trust bar (4 items under the hero)</h3><div id="ed-trust"></div></section>
        <section class="a-card"><h3>Reviews</h3><div id="ed-reviews"></div></section>
        <section class="a-card"><h3>Questions and answers</h3><div id="ed-faq"></div></section>
      </div><div class="a-col side">
                <section class="a-card"><h3>Best sellers</h3><div class="a-form one">${A.field('featuredTitle', 'Section title', home.featuredTitle)}</div><p class="muted small">Choose which products appear with "Feature in home page best sellers" on each product.</p></section>
        <section class="a-card"><h3>Visit us</h3><div class="a-form one">${A.field('visit_title', 'Title', home.visit.title)}${A.field('visit_text', 'Text', home.visit.text, { type: 'textarea' })}</div><p class="muted small">Address, phone and hours come from Settings.</p></section>
        <section class="a-card"><h3>Newsletter</h3><div class="a-form one">${A.field('nl_title', 'Title', home.newsletter.title)}${A.field('nl_text', 'Text', home.newsletter.text, { type: 'textarea' })}</div></section>
      </div></div></form>`;
    const deliveryInfo = (Array.isArray(ref.settings.deliveryInfo) ? ref.settings.deliveryInfo : [
      'Standard delivery for {standard} per order', 'Old mattress removal for {removal}', 'Same-day pickup from our {city} showroom',
      '{warranty}-year warranty against manufacturing defects', 'Delivered in 3 to 7 business days in most of Canada',
    ]).map((t) => ({ text: typeof t === 'string' ? t : (t && t.text) || '' }));
    listEditor(view.querySelector('#ed-delivery'), deliveryInfo, [['text', 'Line', 'textarea']], { addLabel: '+ Add line' });
    const menuEd = view.querySelector('#ed-menu');
    listEditor(menuEd, menu, [['label', 'Menu text'], ['link', 'Link', 'text', 'list="menu-links" placeholder="shop.html?category=Bedsheets"']], { addLabel: '+ Add menu item' });
    view.querySelector('#menu-reset').addEventListener('click', () => { menu.splice(0, menu.length, ...JSON.parse(JSON.stringify(DEFAULT_MENU))); listEditor(menuEd, menu, [['label', 'Menu text'], ['link', 'Link', 'text', 'list="menu-links"']], { addLabel: '+ Add menu item' }); });
    listEditor(view.querySelector('#ed-float'), home.floatCards, [['title', 'Title'], ['text', 'Text']], { addLabel: '+ Add badge' });
    listEditor(view.querySelector('#ed-trust'), home.trust, [['title', 'Title'], ['text', 'Text']], { addLabel: '+ Add item' });
    listEditor(view.querySelector('#ed-reviews'), home.reviews, [['name', 'Name'], ['location', 'Location'], ['rating', 'Stars (1 to 5)', 'number'], ['quote', 'Review', 'textarea']], { addLabel: '+ Add review', blankItem: { rating: 5 } });
    listEditor(view.querySelector('#ed-faq'), home.faq, [['q', 'Question', 'textarea'], ['a', 'Answer', 'textarea']], { addLabel: '+ Add question' });
    view.querySelector('#ct').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = A.formData(e.target);
      const next = {
        ...home,
        hero: { ...h, eyebrow: f.eyebrow, title: f.title, lead: f.lead, primaryLabel: f.primaryLabel, primaryLink: f.primaryLink, secondaryLabel: f.secondaryLabel, secondaryLink: f.secondaryLink, proof: f.proof, productId: f.productId },
        featuredTitle: f.featuredTitle,
        visit: { title: f.visit_title, text: f.visit_text },
        newsletter: { title: f.nl_title, text: f.nl_text },
        floatCards: home.floatCards.filter((x) => x.title).slice(0, 2),
        trust: home.trust.filter((x) => x.title).slice(0, 4),
        reviews: home.reviews.filter((x) => x.quote).map((r) => ({ ...r, rating: Math.max(1, Math.min(5, +r.rating || 5)) })),
        faq: home.faq.filter((x) => x.q && x.a),
      };
      const btn = e.target.querySelector('.btn-primary'); A.busy(btn, true);
      await A.run(async () => { await saveSetting('home', next); await saveSetting('announcement', { text: f.ann_text || '', enabled: f.ann_enabled, showPhone: f.ann_phone }); await saveSetting('deliveryInfo', deliveryInfo.map((d) => (d.text || '').trim()).filter(Boolean)); await saveSetting('menu', menu.filter((m) => m.label && m.link).map((m) => ({ label: m.label.trim(), link: m.link.trim() }))); }, 'Content saved');
      A.busy(btn, false);
    });
  });

  /* ================= SETTINGS ================= */
  A.route('settings', async (view) => {
    const ref = await A.ref(true);
    const st = ref.settings.store || {};
    const sh = ref.settings.shipping || {};
    const pos = ref.settings.pos || {};
    const dl = ref.settings.delivery || { slots: [], drivers: [], maxPerSlot: 4 };
    const provinces = JSON.parse(JSON.stringify(ref.provinces));
    const sizes = JSON.parse(JSON.stringify(ref.sizes));
    view.innerHTML = `
      <div class="a-tabs"><button data-tab="store" class="on">Store</button><button data-tab="delivery">Delivery and tax</button><button data-tab="sizes">Sizes</button><button data-tab="payments">Payments</button><button data-tab="pos">POS</button></div>
      <div id="set-body"></div>`;
    const body = view.querySelector('#set-body');
    const tabs = {
      store() {
        body.innerHTML = `<form class="a-card" id="sf"><h3>Store details</h3><div class="a-form">
          ${A.field('name', 'Store name', st.name)}${A.field('legalName', 'Legal business name', st.legalName, { hint: 'Used on receipts and the copyright line.' })}
          ${A.field('showroomName', 'Showroom name', st.showroomName, { span: 2 })}
          ${A.field('tagline', 'Footer tagline', st.tagline, { span: 2 })}
          ${A.field('phone', 'Phone', st.phone)}${A.field('email', 'Email', st.email, { type: 'email' })}
          ${A.field('address', 'Street address', st.address, { span: 2 })}
          ${A.field('city', 'City', st.city)}${A.field('province', 'Province', st.province, { options: provinces.map((p) => [p.code, p.name]) })}
          ${A.field('postal', 'Postal code', st.postal)}${A.field('hours', 'Opening hours', st.hours)}
          ${A.field('taxProvince', 'In-store sales are taxed as', st.taxProvince || st.province, { options: provinces.map((p) => [p.code, p.name]) })}
          ${A.field('timezone', 'Time zone', st.timezone || 'America/Toronto', { options: ['America/St_Johns', 'America/Halifax', 'America/Toronto', 'America/Winnipeg', 'America/Regina', 'America/Edmonton', 'America/Vancouver', 'America/Whitehorse'] })}
          ${A.field('taxNumber', 'GST/HST registration number', st.taxNumber, { hint: 'Printed on receipts. Leave blank to hide.' })}${A.field('website', 'Website shown on receipts', st.website, { hint: 'For example: callawaymattress.ca' })}
          ${A.field('footerNote', 'Footer note', st.footerNote, { span: 2 })}
          <div class="a-actions span-2"><button class="btn btn-dark">Save store details</button></div></div></form>`;
        body.querySelector('#sf').addEventListener('submit', async (e) => { e.preventDefault(); await A.run(() => saveSetting('store', { ...st, ...A.formData(e.target) }), 'Store details saved'); });
        const wa = { enabled: false, phone: '', message: 'Hi! I have a question about a mattress.', ...(ref.settings.whatsapp || {}) };
        body.insertAdjacentHTML('beforeend', `<form class="a-card" id="wf"><h3>WhatsApp chat button</h3>
          <p class="muted small">Shows a green WhatsApp button in the corner of every page of the website. Shoppers tap it to message you.</p><div class="a-form">
          ${A.field('enabled', 'Show the WhatsApp button on the website', wa.enabled, { type: 'checkbox', span: 2 })}
          ${A.field('phone', 'WhatsApp number', wa.phone, { attrs: 'inputmode="tel" placeholder="+1 905 555 0000"', hint: 'Include the country code. +1 for Canada.' })}
          ${A.field('message', 'Starting message (optional)', wa.message, { hint: 'Pre-filled in the chat. The shopper can change it.' })}
          <div class="a-actions span-2"><button class="btn btn-dark">Save WhatsApp button</button></div></div></form>`);
        body.querySelector('#wf').addEventListener('submit', async (e) => {
          e.preventDefault();
          const f = A.formData(e.target);
          const digits = (f.phone || '').replace(/\D/g, '');
          if (f.enabled && (digits.length < 10 || digits.length > 15)) { A.toast('Enter the WhatsApp number with its country code, e.g. +1 905 555 0000.', 'error'); e.target.phone.focus(); return; }
          const value = { enabled: !!f.enabled, phone: (f.phone || '').trim(), message: (f.message || '').trim() };
          await A.run(() => A.q(A.sb.from('site_settings').upsert({ key: 'whatsapp', value, is_public: true }, { onConflict: 'key' })).then(() => { A.state.ref = null; ref.settings.whatsapp = value; }), value.enabled ? 'WhatsApp button is on. The website shows it within a minute.' : 'WhatsApp button saved (hidden on the website)');
        });
      },
      delivery() {
        body.innerHTML = `<form class="a-card" id="df"><h3>Delivery fees</h3><div class="a-form three">
            ${A.field('standardFee', 'Standard delivery', sh.standardFee, { type: 'number', attrs: 'min="0" step="0.01"' })}
            ${A.field('removal', 'Old mattress removal', sh.removal, { type: 'number', attrs: 'min="0" step="0.01"' })}</div>
          <h3 style="margin-top:1.5rem">Provinces: sales tax and remote surcharge</h3>
          <p class="muted small">Enter each tax as a label and a percent. Remote surcharge is added to delivery for that province.</p>
          <div class="a-scroll"><table class="a-table compact"><thead><tr><th>Province</th><th>Taxes</th><th>Remote surcharge</th></tr></thead><tbody>
          ${provinces.map((p, i) => `<tr data-i="${i}"><td><b>${A.esc(p.code)}</b> ${A.esc(p.name)}</td>
            <td>${(p.taxes || []).map((t, j) => `<span class="a-taxrow" data-j="${j}"><input data-t="label" value="${A.esc(t.label)}" size="9"> <input data-t="rate" type="number" step="0.001" min="0" value="${A.round2(t.rate * 100 * 1000) / 1000}" size="5">%</span>`).join(' ')}
              <button type="button" class="link-btn small" data-addtax>+ tax</button></td>
            <td><input data-r type="number" min="0" step="0.01" value="${p.remote_surcharge}" size="6"></td></tr>`).join('')}</tbody></table></div>
          <h3 style="margin-top:1.5rem">Delivery booking</h3><div class="a-form">
            ${A.field('slots', 'Time slots (one per line)', (dl.slots || []).join('\n'), { type: 'textarea' })}
            ${A.field('drivers', 'Drivers / crews (one per line)', (dl.drivers || []).join('\n'), { type: 'textarea' })}
            ${A.field('maxPerSlot', 'Deliveries per slot (warning only)', dl.maxPerSlot, { type: 'number', attrs: 'min="1"' })}</div>
          <div class="a-actions"><button class="btn btn-dark">Save delivery and tax</button></div></form>`;
        const read = () => body.querySelectorAll('tr[data-i]').forEach((tr) => {
          const p = provinces[+tr.dataset.i];
          p.taxes = [...tr.querySelectorAll('.a-taxrow')].map((r) => ({ label: r.querySelector('[data-t="label"]').value.trim(), rate: Math.round(+r.querySelector('[data-t="rate"]').value * 1000) / 100000 })).filter((t) => t.label && t.rate > 0);
          p.remote_surcharge = +tr.querySelector('[data-r]').value || 0;
        });
        body.querySelectorAll('[data-addtax]').forEach((b) => b.addEventListener('click', () => { read(); provinces[+b.closest('tr').dataset.i].taxes.push({ label: 'PST', rate: 0 }); tabs.delivery(); }));
        body.querySelector('#df').addEventListener('submit', async (e) => {
          e.preventDefault(); read();
          const f = A.formData(e.target);
          await A.run(async () => {
            await saveSetting('shipping', { ...sh, standardFee: f.standardFee ?? 0, removal: f.removal ?? 0 });
            await saveSetting('delivery', { ...dl, slots: A.lines(body.querySelector('[name=slots]').value), drivers: A.lines(body.querySelector('[name=drivers]').value), maxPerSlot: f.maxPerSlot || 4 });
            await A.q(A.sb.from('provinces').upsert(provinces.map((p) => ({ code: p.code, name: p.name, taxes: p.taxes, remote_surcharge: p.remote_surcharge, sort_order: p.sort_order }))));
          }, 'Delivery and tax saved');
        });
      },
      sizes() {
        body.innerHTML = `<form class="a-card" id="zf"><h3>Mattress sizes</h3><p class="muted small">Sizes used by every product. Hide a size to remove it from the website without losing its prices.</p>
          <div class="a-scroll"><table class="a-table compact"><thead><tr><th>Id</th><th>Name</th><th>SKU code</th><th>Width in</th><th>Length in</th><th>Width cm</th><th>Length cm</th><th>Note</th><th>Order</th><th>Show</th></tr></thead><tbody>
          ${sizes.map((s, i) => `<tr data-i="${i}"><td>${s.created ? `<input data-k="id" value="${A.esc(s.id)}" size="8">` : `<b>${A.esc(s.id)}</b>`}</td><td><input data-k="label" value="${A.esc(s.label)}" size="12"></td><td><input data-k="code" value="${A.esc(s.code)}" size="4"></td>
            ${['width_in', 'length_in', 'width_cm', 'length_cm'].map((k) => `<td><input data-k="${k}" type="number" step="0.1" value="${s[k]}" size="4"></td>`).join('')}
            <td><input data-k="note" value="${A.esc(s.note || '')}" size="18"></td><td><input data-k="sort_order" type="number" value="${s.sort_order}" size="3"></td><td><input data-k="active" type="checkbox" ${s.active ? 'checked' : ''}></td></tr>`).join('')}
          </tbody></table></div><div class="a-actions"><button type="button" class="btn btn-ghost" id="z-add">+ Add size</button><button class="btn btn-dark">Save sizes</button></div></form>`;
        const read = () => body.querySelectorAll('tr[data-i]').forEach((tr) => {
          const s = sizes[+tr.dataset.i];
          tr.querySelectorAll('[data-k]').forEach((i) => { s[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? +i.value : i.value.trim(); });
        });
        body.querySelector('#z-add').addEventListener('click', () => { read(); sizes.push({ id: '', label: '', code: '', width_in: 0, length_in: 0, width_cm: 0, length_cm: 0, note: '', sort_order: (sizes.length + 1), active: true, created: true }); tabs.sizes(); });
        body.querySelector('#zf').addEventListener('submit', async (e) => {
          e.preventDefault(); read();
          const rows = sizes.map(({ created, ...s }) => ({ ...s, id: created ? A.slug(s.id || s.label) : s.id }));
          if (rows.some((s) => !s.id || !s.label || !s.code)) { A.toast('Every size needs an id, a name and a SKU code.', 'error'); return; }
          const ok = await A.run(() => A.q(A.sb.from('sizes').upsert(rows)), 'Sizes saved');
          if (ok !== undefined) { A.state.ref = null; A.go('#/settings'); }
        });
      },
      async payments() {
        const def = {
          card: ['Credit or debit card', 'Visa, Mastercard, American Express.'],
          paypal: ['PayPal', 'Pay with your PayPal account.'],
          interac: ['Interac e-Transfer', 'We email you payment instructions after you order.'],
          financing: ['Monthly financing', '0% for 12 months on approved credit. We contact you to apply.'],
          pay_later: ['Pay in store or on delivery', 'Pay by debit, credit or cash when you pick up or when we deliver.'],
        };
        const pc = JSON.parse(JSON.stringify(ref.settings.payments || {}));
        pc.mode = pc.mode || 'test'; pc.provider = pc.provider || 'none'; pc.methods = pc.methods || {};
        Object.keys(def).forEach((k) => { pc.methods[k] = { enabled: k !== 'pay_later', label: def[k][0], note: def[k][1], ...(pc.methods[k] || {}) }; });
        const secrets = (await A.run(() => A.q(A.sb.from('payment_secrets').select('name, value, updated_at')))) || [];
        const sec = Object.fromEntries(secrets.map((r) => [r.name, r]));
        const mask = (n) => (sec[n] ? `Saved (ending ${A.esc(sec[n].value.slice(-4))}). To keep it, leave this blank. Last updated ${A.date(sec[n].updated_at)}` : 'Not saved yet.');
        const testCount = (await A.run(() => A.sb.from('orders').select('id', { count: 'exact', head: true }).eq('is_test', true)))?.count || 0;
        const providers = [['none', 'None yet'], ['stripe', 'Stripe'], ['moneris', 'Moneris'], ['square', 'Square'], ['helcim', 'Helcim'], ['paypal', 'PayPal Checkout']];
        body.innerHTML = `<form class="a-card" id="payf"><h3>Payment mode</h3>
          <div class="a-checks pay-mode">
            <label class="a-check"><input type="radio" name="mode" value="test" ${pc.mode !== 'live' ? 'checked' : ''}> <b>Test mode</b><small>Card and PayPal payments are simulated, so you can try the whole checkout. No money moves. Orders are marked Test.</small></label>
            <label class="a-check"><input type="radio" name="mode" value="live" ${pc.mode === 'live' ? 'checked' : ''}> <b>Production (live)</b><small>Real orders. Card and PayPal only show once a payment provider is connected. Until then shoppers can use the offline methods below.</small></label>
          </div>
          <div class="a-note pay-status">${pc.mode === 'live' ? 'Live mode is on.' : 'Test mode is on.'} Payment provider: <b>${A.esc((providers.find((p) => p[0] === pc.provider) || providers[0])[1])}</b>, ${pc.connected ? 'connected' : 'not connected yet'}. Online card payments need a developer step to connect the provider; your keys below are stored ready for that.</div>

          <h3 style="margin-top:1.4rem">Checkout payment methods</h3>
          <div class="a-scroll"><table class="a-table compact"><thead><tr><th>Show</th><th>Method</th><th>Name shown to shoppers</th><th>Short note</th></tr></thead><tbody>
          ${Object.keys(def).map((k) => `<tr data-pm="${k}"><td><input type="checkbox" data-en ${pc.methods[k].enabled ? 'checked' : ''}></td><td>${A.esc(def[k][0])}</td>
            <td><input data-lb value="${A.esc(pc.methods[k].label)}"></td><td><input data-nt value="${A.esc(pc.methods[k].note)}" style="min-width:260px"></td></tr>`).join('')}
          </tbody></table></div>
          <div class="a-form" style="margin-top:1rem">
            ${A.field('interac_email', 'Interac e-Transfer email', pc.methods.interac.email, { type: 'email', hint: 'Shown at checkout and on the confirmation page.' })}
            ${A.field('interac_instructions', 'Interac instructions', pc.methods.interac.instructions, { hint: 'For example: Use password "mattress" if autodeposit is off.' })}
          </div>

          <h3 style="margin-top:1.4rem">Payment provider details</h3>
          <div class="a-form">
            ${A.field('provider', 'Provider', pc.provider, { options: providers })}
            ${A.field('accountId', 'Account or merchant ID', pc.accountId, { hint: 'Optional.' })}
            ${A.field('publishableKeyTest', 'Test publishable key', pc.publishableKeyTest, { hint: 'Safe to show on the website (starts with pk_test_ for Stripe).' })}
            ${A.field('publishableKeyLive', 'Live publishable key', pc.publishableKeyLive, { hint: 'Starts with pk_live_ for Stripe.' })}
            ${A.field('secret_test', 'Test secret key', '', { type: 'password', attrs: 'autocomplete="new-password"', hint: mask('secret_test') })}
            ${A.field('secret_live', 'Live secret key', '', { type: 'password', attrs: 'autocomplete="new-password"', hint: mask('secret_live') })}
            ${A.field('secret_webhook', 'Webhook signing secret', '', { type: 'password', attrs: 'autocomplete="new-password"', hint: mask('secret_webhook') })}
            <p class="small muted span-2">Secret keys are saved in a private table only admins can read. They are never sent to the website.</p>
            <div class="a-actions span-2"><button class="btn btn-dark">Save payment settings</button></div>
          </div></form>
          <section class="a-card"><h3>Test orders</h3><p class="muted">There ${testCount === 1 ? 'is 1 test order' : `are ${testCount} test orders`}. Delete them before you go live. Stock they used is put back.</p>
          <div class="a-actions" style="justify-content:flex-start"><button type="button" class="btn btn-danger" id="del-test" ${testCount ? '' : 'disabled'}>Delete all test orders</button></div></section>`;
        const form = body.querySelector('#payf');
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const f = A.formData(form);
          const mode = form.querySelector('[name=mode]:checked').value;
          if (mode === 'live' && pc.mode !== 'live') {
            const go = await A.confirm('Switch to production?', 'Shoppers will place real orders. Card and PayPal stay hidden until a payment provider is connected.', { okLabel: 'Switch to live' });
            if (!go) return;
          }
          const methods = {};
          form.querySelectorAll('[data-pm]').forEach((r) => {
            const k = r.dataset.pm;
            methods[k] = { ...pc.methods[k], enabled: r.querySelector('[data-en]').checked, label: r.querySelector('[data-lb]').value.trim() || def[k][0], note: r.querySelector('[data-nt]').value.trim() };
          });
          methods.interac.email = (f.interac_email || '').trim(); methods.interac.instructions = (f.interac_instructions || '').trim();
          if (!Object.values(methods).some((m) => m.enabled)) { A.toast('Turn on at least one payment method.', 'error'); return; }
          const value = { ...pc, mode, methods, provider: f.provider, accountId: (f.accountId || '').trim(), publishableKeyTest: (f.publishableKeyTest || '').trim(), publishableKeyLive: (f.publishableKeyLive || '').trim() };
          const newSecrets = ['secret_test', 'secret_live', 'secret_webhook'].filter((n) => (f[n] || '').trim()).map((n) => ({ name: n, value: f[n].trim(), updated_at: new Date().toISOString() }));
          const ok = await A.run(async () => {
            await A.q(A.sb.from('site_settings').upsert({ key: 'payments', value, is_public: true }, { onConflict: 'key' }));
            if (newSecrets.length) await A.q(A.sb.from('payment_secrets').upsert(newSecrets, { onConflict: 'name' }));
            return true;
          }, 'Payment settings saved');
          if (ok) { A.state.ref = null; ref.settings.payments = value; tabs.payments(); }
        });
        body.querySelector('#del-test').addEventListener('click', async () => {
          const go = await A.confirm('Delete all test orders?', `This permanently deletes ${testCount} test order${testCount === 1 ? '' : 's'} and their test payments, and returns their stock.`, { okLabel: 'Delete test orders', danger: true });
          if (!go) return;
          const n = await A.run(() => A.rpc('delete_test_orders'));
          if (n !== undefined) { A.toast(`${n} test order${n === 1 ? '' : 's'} deleted`); tabs.payments(); }
        });
      },
      pos() {
        const all = ['cash', 'debit', 'credit', 'e-transfer', 'financing', 'cheque', 'gift-card', 'other'];
        const on = pos.paymentMethods || all.slice(0, 5);
        body.innerHTML = `<form class="a-card" id="pf"><h3>Point of sale</h3><div class="a-form">
          <div class="a-field span-2"><label>Payment methods shown at the till</label><div class="a-checks">${all.map((m) => `<label class="a-check"><input type="checkbox" value="${m}" data-m ${on.includes(m) ? 'checked' : ''}> ${A.label(m)}</label>`).join('')}</div></div>
          ${A.field('receiptFormat', 'Receipt printer', pos.receiptFormat || 'thermal', { options: [['thermal', '80 mm receipt printer'], ['letter', 'Regular printer (Letter / A4)']] })}
          ${A.field('receiptFooter', 'Receipt footer', pos.receiptFooter, { type: 'textarea', span: 2 })}
          <div class="a-actions span-2"><button class="btn btn-dark">Save POS settings</button></div></div></form>`;
        body.querySelector('#pf').addEventListener('submit', async (e) => {
          e.preventDefault();
          const methods = [...body.querySelectorAll('[data-m]:checked')].map((i) => i.value);
          if (!methods.length) { A.toast('Choose at least one payment method.', 'error'); return; }
          await A.run(() => A.q(A.sb.from('site_settings').upsert({ key: 'pos', value: { ...pos, paymentMethods: methods, receiptFooter: e.target.receiptFooter.value, receiptFormat: e.target.receiptFormat.value }, is_public: false }, { onConflict: 'key' })).then(() => { A.state.ref = null; }), 'POS settings saved');
        });
      },
    };
    view.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { view.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('on', x === b)); tabs[b.dataset.tab](); }));
    tabs.store();
  });

  /* ================= STAFF ================= */
  A.route('staff', async (view) => {
    const people = (await A.run(() => A.rpc('admin_list_users'))) || [];
    const me = A.state.profile.id;
    const ROLE = { admin: 'Admin', staff: 'Staff', customer: 'No access' };
    const genPass = () => { const c = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'; const r = crypto.getRandomValues(new Uint32Array(10)); return [...r].map((n) => c[n % c.length]).join(''); };
    const roleHelp = '<b>Staff</b> can use the POS, orders, customers, deliveries, stock and reports. <b>Admin</b> can also change products, prices, sales, website content, settings and the team.';
    const status = (p) => (!p.active ? '<span class="a-pill a-pill-muted">Access off</span>' : p.role === 'customer' ? '<span class="a-pill a-pill-muted">No access</span>' : `<span class="a-pill ${p.role === 'admin' ? 'a-pill-navy' : 'a-pill-info'}">${ROLE[p.role]}</span>`);
    view.innerHTML = `<div class="a-toolbar"><p class="muted small" style="margin:0">Everyone who can sign in to this admin. ${roleHelp}</p><span class="spacer"></span><button class="btn btn-primary btn-sm" id="st-new">+ Add team member</button></div>
      <div class="a-card flush"><table class="a-table"><thead><tr><th>Person</th><th>Access</th><th>Last sign-in</th><th></th></tr></thead><tbody>
      ${people.map((p) => `<tr class="click" data-id="${p.id}"><td><b>${A.esc(p.fullName || p.email)}</b>${p.id === me ? ' <span class="muted small">(you)</span>' : ''}<div class="muted small">${A.esc(p.email)}${p.phone ? ` · ${A.esc(p.phone)}` : ''}</div></td>
        <td>${status(p)}</td><td class="small">${p.lastSignIn ? A.date(p.lastSignIn) : '<span class="muted">Never</span>'}</td><td class="num"><button class="btn btn-ghost btn-sm">Manage</button></td></tr>`).join('') || '<tr><td colspan="4" class="muted center">No team members yet.</td></tr>'}
      </tbody></table></div>`;

    const passField = (name, label) => `<div class="a-field span-2"><label for="f-${name}">${label}</label><div class="a-inline st-pass"><input name="${name}" id="f-${name}" type="text" minlength="8" required autocomplete="new-password" value="${genPass()}"><button type="button" class="btn btn-ghost btn-sm" data-gen>New</button><button type="button" class="btn btn-ghost btn-sm" data-copy>Copy</button></div><small>At least 8 characters. A strong one is filled in for you; you can type your own.</small></div>`;
    const bindPass = (root) => {
      root.querySelector('[data-gen]').addEventListener('click', () => { root.querySelector('[name$=password]').value = genPass(); });
      root.querySelector('[data-copy]').addEventListener('click', async () => { try { await navigator.clipboard.writeText(root.querySelector('[name$=password]').value); A.toast('Password copied'); } catch { A.toast('Select the password and copy it.'); } });
    };
    const shareBox = (email, pass) => `<div class="st-share"><p><b>Share these sign-in details with them:</b></p>
      <p>Website: <b>${A.esc(location.origin + location.pathname)}</b><br>Email: <b>${A.esc(email)}</b><br>Password: <b>${A.esc(pass)}</b></p>
      <button type="button" class="btn btn-ghost btn-sm" data-copy-all>Copy all</button></div>`;
    const bindShare = (root, email, pass) => root.querySelector('[data-copy-all]').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(`Call Away admin\n${location.origin + location.pathname}\nEmail: ${email}\nPassword: ${pass}`); A.toast('Copied'); } catch { A.toast('Select the text and copy it.'); }
    });

    const add = () => {
      const m = A.modal('Add team member', `<form class="a-form" id="stf">
        ${A.field('full_name', 'Full name', '', { attrs: 'required maxlength="80"' })}
        ${A.field('phone', 'Phone (optional)', '', { attrs: 'inputmode="tel"' })}
        ${A.field('email', 'Email (they sign in with this)', '', { type: 'email', attrs: 'required', span: 2 })}
        <div class="a-field span-2"><label>Access</label><div class="pos-seg st-role"><button type="button" data-r="staff" class="on">Staff</button><button type="button" data-r="admin">Admin</button></div><small>${roleHelp}</small></div>
        ${passField('password', 'Password')}
        <div class="a-actions span-2"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-dark">Create account</button></div></form>`, { wide: true });
      const f = m.el.querySelector('#stf'); let role = 'staff';
      f.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => { role = b.dataset.r; f.querySelectorAll('[data-r]').forEach((x) => x.classList.toggle('on', x === b)); }));
      bindPass(f);
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const d = A.formData(f);
        const btn = f.querySelector('.btn-dark'); A.busy(btn, true, 'Creating…');
        const r = await A.run(() => A.rpc('admin_create_user', { p_email: d.email, p_password: d.password, p_full_name: d.full_name, p_role: role, p_phone: d.phone || null }));
        A.busy(btn, false);
        if (!r) return;
        m.el.querySelector('.a-modal-body').innerHTML = `<div class="pos-done"><div class="tick">✓</div><h2>${A.esc(d.full_name)} can now sign in</h2><p class="muted">as ${role === 'admin' ? 'an Admin' : 'Staff'}.</p>${shareBox(r.email, d.password)}
          <div class="a-actions center"><button class="btn btn-primary" data-done>Done</button></div></div>`;
        bindShare(m.el, r.email, d.password);
        m.el.querySelector('[data-done]').addEventListener('click', () => { m.close(); A.go('#/staff'); });
      });
    };

    const manage = (p) => {
      const self = p.id === me;
      const m = A.modal(p.fullName || p.email, `<form class="a-form" id="stm">
        ${A.field('full_name', 'Full name', p.fullName || '')}
        ${A.field('phone', 'Phone', p.phone || '', { attrs: 'inputmode="tel"' })}
        <div class="a-field span-2"><label>Email</label><input value="${A.esc(p.email)}" readonly></div>
        <div class="a-field span-2"><label>Access</label>${self ? '<p class="muted small" style="margin:.2rem 0">You are an Admin. Another admin can change your access.</p>' : `<div class="pos-seg st-role three">${['staff', 'admin', 'customer'].map((r) => `<button type="button" data-r="${r}" class="${p.role === r ? 'on' : ''}">${ROLE[r]}</button>`).join('')}</div>`}<small>${roleHelp}</small></div>
        <div class="a-actions span-2"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-dark">Save changes</button></div></form>
        <div class="st-more">
          <div id="st-pwbox"><b>Password</b><p class="muted small">Set a new password if they forgot theirs.</p><button type="button" class="btn btn-ghost btn-sm" id="st-pw">Set new password</button></div>
          ${self ? '' : `<div><b>${p.active ? 'Turn off access' : 'Access is off'}</b><p class="muted small">${p.active ? 'Signs them out and stops them signing in. Their sales and history stay.' : 'They cannot sign in. Turn it back on any time.'}</p><button type="button" class="btn ${p.active ? 'btn-danger' : 'btn-dark'} btn-sm" id="st-act">${p.active ? 'Turn off access' : 'Turn access back on'}</button></div>`}
        </div>`, { wide: true });
      let role = p.role;
      m.el.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => { role = b.dataset.r; m.el.querySelectorAll('[data-r]').forEach((x) => x.classList.toggle('on', x === b)); }));
      m.el.querySelector('#stm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const d = A.formData(e.target);
        const ok = await A.run(() => A.rpc('admin_update_user', { p_id: p.id, p_full_name: d.full_name, p_role: self ? 'admin' : role, p_phone: d.phone || null }), 'Saved');
        if (ok !== undefined) { m.close(); A.go('#/staff'); }
      });
      m.el.querySelector('#st-pw').addEventListener('click', () => {
        const box = m.el.querySelector('#st-pwbox');
        box.innerHTML = `<form class="a-form" id="stp">${passField('new_password', 'New password')}<div class="a-actions span-2"><button class="btn btn-dark btn-sm">Save new password</button></div></form>`;
        const f = box.querySelector('#stp'); bindPass(f);
        f.addEventListener('submit', async (e) => {
          e.preventDefault();
          const pass = f.new_password.value;
          const ok = await A.run(() => A.rpc('admin_set_password', { p_id: p.id, p_password: pass }), 'Password changed');
          if (ok !== undefined) { box.innerHTML = shareBox(p.email, pass); bindShare(box, p.email, pass); }
        });
      });
      const act = m.el.querySelector('#st-act');
      if (act) act.addEventListener('click', async () => {
        if (p.active && !(await A.confirm(`Turn off access for ${p.fullName || p.email}?`, 'They are signed out and cannot sign in until you turn access back on.', { okLabel: 'Turn off access', danger: true }))) return;
        const ok = await A.run(() => A.rpc('admin_set_active', { p_id: p.id, p_active: !p.active }), p.active ? 'Access turned off' : 'Access turned back on');
        if (ok !== undefined) { m.close(); A.go('#/staff'); }
      });
    };

    view.querySelector('#st-new').addEventListener('click', add);
    view.querySelectorAll('tr[data-id]').forEach((tr) => tr.addEventListener('click', () => manage(people.find((x) => x.id === tr.dataset.id))));
  });

  /* ================= SUBSCRIBERS ================= */
  A.route('subscribers', async (view) => {
    const subs = await A.q(A.sb.from('newsletter_subscribers').select('*').order('created_at', { ascending: false }));
    view.innerHTML = `<div class="a-toolbar"><span class="muted small">${subs.length} people signed up from the website.</span><span class="spacer"></span><button class="btn btn-ghost btn-sm" id="csv" ${subs.length ? '' : 'disabled'}>Download CSV</button></div>
      <div class="a-card flush"><table class="a-table"><thead><tr><th>Email</th><th>Signed up</th></tr></thead><tbody>
      ${subs.map((s) => `<tr><td>${A.esc(s.email)}</td><td>${A.date(s.created_at)}</td></tr>`).join('') || '<tr><td colspan="2" class="muted center">No sign-ups yet.</td></tr>'}</tbody></table></div>`;
    view.querySelector('#csv').addEventListener('click', () => {
      const csv = 'email,signed_up\n' + subs.map((s) => `${s.email},${s.created_at}`).join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'subscribers.csv'; a.click();
    });
  });
})(window.CAM);
