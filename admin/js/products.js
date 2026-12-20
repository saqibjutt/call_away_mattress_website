(function (CAM) {
  const A = CAM.admin;
  const BUCKET = 'product-images';

  /** Build a storefront-shaped product from DB rows, for the illustration. */
  const artProduct = (p) => ({
    ...p, materials: p.materials || [], colors: p.colors || { base: '#f4efe6', accent: '#3b5b8c', trim: '#c8d3e6' },
    options: p.options || [], images: p.images || [], firmness: p.firmness, style: p.style, height: p.height, name: p.name || '',
  });
  A.thumb = (p, opts) => `<span class="a-thumb">${CAM.productArt(artProduct(p), opts || {})}</span>`;

  /* ================= LIST ================= */
  A.route('products', async (view, [id]) => {
    if (id) return editor(view, id === 'new' ? null : id);
    const [products, variants, ref] = await Promise.all([
      A.q(A.sb.from('products').select('*').order('sort_order').order('name')),
      A.q(A.sb.from('product_variants').select('product_id,price,stock_qty,active')),
      A.ref(),
    ]);
    const catName = (id) => (ref.categories.find((c) => c.id === id) || {}).name || '—';
    const stats = (pid) => {
      const vs = variants.filter((v) => v.product_id === pid && v.active);
      return { sizes: vs.length, from: vs.length ? Math.min(...vs.map((v) => +v.price)) : 0, stock: vs.reduce((n, v) => n + v.stock_qty, 0) };
    };
    const state = { q: '', type: '', status: '' };
    view.innerHTML = `
      <div class="a-toolbar">
        <input type="search" placeholder="Search products" id="p-q">
        <select id="p-type"><option value="">All types</option><option value="mattress">Mattresses</option><option value="bed">Beds</option><option value="bedding">Bedding &amp; accessories</option></select>
        <select id="p-status"><option value="">Active and hidden</option><option value="active">Active only</option><option value="hidden">Hidden only</option></select>
        <span class="spacer"></span>
        <a class="btn btn-primary btn-sm" href="#/products/new">+ New product</a>
      </div>
      <div class="a-card flush"><table class="a-table"><thead><tr><th></th><th>Product</th><th>Category</th><th class="num">Sizes</th><th class="num">From</th><th class="num">Stock</th><th>Status</th></tr></thead><tbody id="p-rows"></tbody></table></div>`;
    const draw = () => {
      const rows = products.filter((p) => (!state.type || p.type === state.type)
        && (!state.status || (state.status === 'active' ? p.active : !p.active))
        && (!state.q || `${p.name} ${p.id} ${p.tagline}`.toLowerCase().includes(state.q.toLowerCase())));
      view.querySelector('#p-rows').innerHTML = rows.map((p) => {
        const s = stats(p.id);
        return `<tr class="click" data-id="${A.esc(p.id)}"><td style="width:72px">${A.thumb(p)}</td>
          <td><b>${A.esc(p.name)}</b><div class="muted small">${A.esc(p.tagline || '')}</div></td>
          <td>${A.esc(catName(p.category_id))}<div class="muted small">${A.label(p.type)}</div></td>
          <td class="num">${s.sizes}</td><td class="num">${A.money(s.from)}</td>
          <td class="num"><span class="stock ${s.stock <= 0 ? 'out' : ''}">${s.stock}</span></td>
          <td>${p.active ? A.pill('completed').replace('Completed', 'Active') : '<span class="a-pill a-pill-muted">Hidden</span>'} ${p.featured ? '<span class="a-pill a-pill-info">Featured</span>' : ''}</td></tr>`;
      }).join('') || '<tr><td colspan="7" class="muted center">No products match.</td></tr>';
      view.querySelectorAll('tr[data-id]').forEach((tr) => tr.addEventListener('click', () => { location.hash = `#/products/${encodeURIComponent(tr.dataset.id)}`; }));
    };
    view.querySelector('#p-q').addEventListener('input', A.debounce((e) => { state.q = e.target.value; draw(); }, 150));
    view.querySelector('#p-type').addEventListener('change', (e) => { state.type = e.target.value; draw(); });
    view.querySelector('#p-status').addEventListener('change', (e) => { state.status = e.target.value; draw(); });
    draw();
  });

  /* ================= EDITOR ================= */
  const OPTION_TYPES = [['choice', 'Choice (buttons)'], ['swatch', 'Colour swatch'], ['toggle', 'Yes / no add-on'], ['quantity', 'Add-on with quantity (e.g. pillows)']];

  async function editor(view, id) {
    const ref = await A.ref();
    let p; let variants = [];
    if (id) {
      p = await A.q(A.sb.from('products').select('*').eq('id', id).maybeSingle());
      if (!p) { view.innerHTML = '<div class="a-card a-empty"><h3>Product not found</h3><a href="#/products" class="btn btn-dark">Back to products</a></div>'; return; }
      variants = await A.q(A.sb.from('product_variants').select('*').eq('product_id', id));
    } else {
      p = { id: '', type: 'mattress', name: '', tagline: '', description: '', category_id: null, firmness: 6, firmness_label: 'Medium-firm', firmness_group: 'medium-firm',
        materials: [], style: null, height: 12, features: [], specs: {}, rating: 0, review_count: 0, badge: '', colors: { base: '#f4efe6', accent: '#3b5b8c', trim: '#c8d3e6' },
        options: [], warranty_years: 10, images: [], allow_backorder: false, featured: false, active: true, sort_order: 100 };
    }
    const options = JSON.parse(JSON.stringify(p.options || [])).map((o) => ({ ...o, choices: o.choices || [] }));
    const images = [...(p.images || [])];
    // 3D & AR ("View in your room"). The column comes from supabase/update_ar.sql.
    const arReady = id ? 'ar_model' in p : !(await A.sb.from('products').select('ar_model').limit(1)).error;
    const ar = CAM.arSettings(p); // every AR setting with its default filled in
    let arTouched = !!p.ar_model; // only save AR settings once someone has looked at or changed them
    const vBySize = Object.fromEntries(variants.map((v) => [v.size_id, v]));

    view.innerHTML = `
      <form id="pf" class="a-editor" autocomplete="off">
        <div class="a-toolbar sticky">
          <a href="#/products" class="link-btn">← Products</a>
          <h2 class="a-h2">${id ? A.esc(p.name) : 'New product'}</h2>
          <span class="spacer"></span>
          ${id ? `<a class="btn btn-ghost btn-sm" href="../product.html?id=${encodeURIComponent(id)}" target="_blank" rel="noopener">View on site ↗</a><button type="button" class="btn btn-ghost btn-sm danger" id="p-del">Delete</button>` : ''}
          <button class="btn btn-primary btn-sm" id="p-save">Save product</button>
        </div>
        <div class="a-editor-grid">
          <div class="a-col">
            <section class="a-card"><h3>Basics</h3><div class="a-form">
              ${A.field('name', 'Name', p.name, { attrs: 'required', span: 2 })}
              ${A.field('id', 'URL id', p.id, { attrs: `${id ? 'readonly' : 'required pattern="[a-z0-9]+(-[a-z0-9]+)*"'}`, hint: id ? 'Used in links. Fixed once created.' : 'Lowercase letters, numbers and dashes. Filled from the name.' })}
              ${A.field('type', 'Type', p.type, { options: [['mattress', 'Mattress'], ['bed', 'Bed / frame'], ['bedding', 'Bedding / accessory']] })}
              ${A.field('category_id', 'Category', p.category_id, { options: [['', '—'], ...ref.categories.map((c) => [c.id, `${c.name} (${c.product_type})`])] })}
              ${A.field('badge', 'Badge', p.badge, { hint: 'Short label on the card, e.g. "Best seller". Leave empty for none.' })}
              ${A.field('tagline', 'Tagline', p.tagline, { span: 2 })}
              ${A.field('description', 'Description', p.description, { type: 'textarea', span: 2 })}
            </div></section>

            <section class="a-card"><h3>Sizes, prices and stock</h3>
              <p class="muted small">Tick each size you sell. "Was" shows a crossed-out price. Stock changes made here are logged as adjustments; use Inventory for deliveries and counts.</p>
              <div class="a-scroll"><table class="a-table compact a-variants"><thead><tr><th>Sell</th><th>Size</th><th>SKU</th><th>Price</th><th>Was</th><th>Cost</th><th>Stock</th><th>Low at</th><th>Barcode</th></tr></thead><tbody>
              ${ref.sizes.map((s) => {
                const v = vBySize[s.id];
                const on = v ? v.active : !id;
                return `<tr data-size="${s.id}" class="${on ? '' : 'off'}">
                  <td><input type="checkbox" data-k="on" ${on ? 'checked' : ''} aria-label="Sell ${A.esc(s.label)}"></td>
                  <td><b>${A.esc(s.label)}</b><div class="muted small">${s.width_in}×${s.length_in} in</div></td>
                  <td><input data-k="sku" value="${A.esc(v ? v.sku : '')}" placeholder="auto" size="14"></td>
                  <td><input data-k="price" type="number" min="0" step="0.01" value="${v ? v.price : ''}" size="7"></td>
                  <td><input data-k="compare_at" type="number" min="0" step="0.01" value="${v && v.compare_at != null ? v.compare_at : ''}" size="7"></td>
                  <td><input data-k="cost" type="number" min="0" step="0.01" value="${v && v.cost != null ? v.cost : ''}" size="7"></td>
                  <td><input data-k="stock_qty" type="number" step="1" value="${v ? v.stock_qty : 0}" size="4"></td>
                  <td><input data-k="low_stock_threshold" type="number" min="0" step="1" value="${v ? v.low_stock_threshold : 2}" size="3"></td>
                  <td><input data-k="barcode" value="${A.esc(v && v.barcode ? v.barcode : '')}" size="12"></td></tr>`;
              }).join('')}</tbody></table></div>
              <div class="a-inline"><button type="button" class="btn btn-ghost btn-sm" id="p-ladder">Fill other sizes from the Queen price</button><span class="muted small">Uses a typical size ladder. Check before saving.</span></div>
            </section>

            <section class="a-card"><div class="a-card-head"><h3>Options and add-ons</h3><button type="button" class="btn btn-ghost btn-sm" id="opt-add">+ Add option</button></div>
              <p class="muted small">Shoppers pick one choice per option. The choice price is added to the size price (use a negative number for a discount). An <b>add-on with quantity</b> shows "No thanks" and an add button, then lets the shopper pick how many (for example 1, 2 or 3 pillows), charged per item.</p>
              <div id="opts"></div>
            </section>

            <section class="a-card"><h3>Details</h3><div class="a-form">
              <div data-for="mattress" class="span-2 a-form inner">
                ${A.field('firmness', 'Firmness (1 soft to 10 firm)', p.firmness, { type: 'number', attrs: 'min="1" max="10"' })}
                ${A.field('firmness_group', 'Firmness filter group', p.firmness_group, { options: [['', '—'], ['soft', 'Soft / plush'], ['medium', 'Medium'], ['medium-firm', 'Medium-firm'], ['firm', 'Firm']] })}
                ${A.field('firmness_label', 'Firmness label', p.firmness_label)}
                ${A.field('height', 'Height (inches)', p.height, { type: 'number', attrs: 'step="0.5" min="0"' })}
                <div class="span-2 feel-admin" id="feel-preview"><b>Press to feel preview</b>
                  <p class="muted small" style="margin:.2rem 0 0">This is what shoppers see on the product page. How deep it sinks and the sound come from the firmness number. How it moves comes from the materials: memory or gel foam sinks slowly, coils and innerspring bounce, latex springs back fast. Changing the number fills in the label and filter group for you.</p></div>
              </div>
              <div data-for="bed bedding" class="span-2 a-form inner">
                ${A.field('style', 'Style or kind', p.style, { hint: 'Used by the shop filter. Beds: Platform, Storage, Upholstered, Metal, Adjustable, Bunk. Bedding: Sheet set, Pillow, Protector, Duvet…' })}
              </div>
              ${A.field('materials', 'Materials (comma separated)', (p.materials || []).join(', '), { span: 2, hint: 'Also drives the illustration: memory, gel, latex, coil, hybrid, pillow top, wood, metal…' })}
              ${A.field('features', 'Features (one per line)', (p.features || []).join('\n'), { type: 'textarea', span: 2 })}
              ${A.field('specs', 'Specifications (one per line, "Name: value")', Object.entries(p.specs || {}).map(([k, v]) => `${k}: ${v}`).join('\n'), { type: 'textarea', span: 2 })}
              ${A.field('warranty_years', 'Warranty (years)', p.warranty_years, { type: 'number', attrs: 'min="0"' })}
              ${A.field('sort_order', 'Sort order', p.sort_order, { type: 'number', hint: 'Lower shows first.' })}
              ${A.field('rating', 'Rating (0 to 5)', p.rating, { type: 'number', attrs: 'min="0" max="5" step="0.1"' })}
              ${A.field('review_count', 'Number of reviews', p.review_count, { type: 'number', attrs: 'min="0"' })}
            </div></section>

            <section class="a-card a-ar" id="ar-card"></section>
          </div>

          <div class="a-col side">
            <section class="a-card"><h3>Visibility</h3>
              ${A.field('active', 'Show on the website', p.active, { type: 'checkbox' })}
              ${A.field('featured', 'Feature in home page best sellers', p.featured, { type: 'checkbox' })}
              ${A.field('allow_backorder', 'Allow orders when out of stock', p.allow_backorder, { type: 'checkbox', hint: 'Otherwise sold-out sizes cannot be ordered online.' })}
            </section>
            <section class="a-card"><h3>Look</h3>
              <div class="a-art" id="p-art"></div>
              <div class="a-form three">
                ${A.field('c_base', 'Base', p.colors.base, { type: 'color' })}
                ${A.field('c_accent', 'Accent', p.colors.accent, { type: 'color' })}
                ${A.field('c_trim', 'Background', p.colors.trim, { type: 'color' })}
              </div>
              <p class="muted small">The illustration is used until you add photos.</p>
            </section>
            <section class="a-card"><div class="a-card-head"><h3>Photos</h3><label class="btn btn-ghost btn-sm">Upload<input type="file" accept="image/*" multiple hidden id="img-up"></label></div>
              <div id="imgs" class="a-imgs"></div>
              <div class="a-inline"><input id="img-url" placeholder="…or paste an image URL"><button type="button" class="btn btn-ghost btn-sm" id="img-add">Add</button></div>
            </section>
          </div>
        </div>
      </form>`;

    const form = view.querySelector('#pf');
    const $ = (s) => view.querySelector(s);

    /* type-specific fields */
    const syncType = () => {
      const t = form.type.value;
      view.querySelectorAll('[data-for]').forEach((el) => { el.hidden = !el.dataset.for.split(' ').includes(t); });
      const cat = form.category_id; const cur = cat.value;
      cat.innerHTML = `<option value="">—</option>` + ref.categories.filter((c) => c.product_type === t).map((c) => `<option value="${A.esc(c.id)}" ${c.id === cur ? 'selected' : ''}>${A.esc(c.name)}</option>`).join('');
    };
    form.type.addEventListener('change', () => { syncType(); drawArt(); });
    syncType();

    if (!id) form.name.addEventListener('input', () => { if (!form.id.dataset.touched) form.id.value = A.slug(form.name.value); });
    form.id.addEventListener('input', () => { form.id.dataset.touched = '1'; });

    /* live art */
    const current = () => ({
      ...p, type: form.type.value, name: form.name.value, materials: form.materials.value.split(',').map((x) => x.trim()).filter(Boolean),
      colors: { base: form.c_base.value, accent: form.c_accent.value, trim: form.c_trim.value }, images, options: collectOptions(),
      height: +form.height.value || null, firmness: +form.firmness.value || null, style: form.elements.style.value,
    });
    const drawArt = () => { const c = current(); $('#p-art').style.setProperty('--tint', c.colors.trim); $('#p-art').innerHTML = CAM.productArt(artProduct(c), { cutaway: true }); };
    ['c_base', 'c_accent', 'c_trim', 'materials', 'name'].forEach((n) => form[n].addEventListener('input', A.debounce(drawArt, 120)));

    /* "Press to feel" preview (assets/js/feel.js). Label and filter group follow the number unless you typed your own. */
    if (CAM.feel) {
      const feelProduct = () => ({ name: form.name.value, firmness: +form.firmness.value || 6, firmnessLabel: form.firmness_label.value, materials: form.materials.value.split(',').map((x) => x.trim()).filter(Boolean) });
      const feel = CAM.feel.mount($('#feel-preview'), feelProduct());
      let lastF = +form.firmness.value || 6;
      form.firmness.addEventListener('input', () => {
        const n = Math.round(+form.firmness.value);
        if (!(n >= 1 && n <= 10)) return;
        if (!form.firmness_label.value.trim() || form.firmness_label.value === CAM.feel.labelFor(lastF)) form.firmness_label.value = CAM.feel.labelFor(n);
        if (!form.firmness_group.value || form.firmness_group.value === CAM.feel.groupFor(lastF)) form.firmness_group.value = CAM.feel.groupFor(n);
        lastF = n;
      });
      ['firmness', 'firmness_label', 'materials', 'name'].forEach((n) => form[n].addEventListener('input', A.debounce(() => feel.update(feelProduct()), 150)));
    }

    /* variants */
    view.querySelectorAll('.a-variants tr[data-size] [data-k="on"]').forEach((cb) => cb.addEventListener('change', () => cb.closest('tr').classList.toggle('off', !cb.checked)));
    $('#p-ladder').addEventListener('click', () => {
      // Typical Canadian price ladder relative to Queen.
      const L = { twin: 0.6, 'twin-xl': 0.66, double: 0.84, queen: 1, king: 1.24, 'cal-king': 1.28 };
      const q = +view.querySelector('tr[data-size="queen"] [data-k="price"]').value;
      if (!q) { A.toast('Enter the Queen price first.', 'error'); return; }
      view.querySelectorAll('.a-variants tr[data-size]').forEach((tr) => {
        if (L[tr.dataset.size] && tr.querySelector('[data-k="on"]').checked) { if (tr.dataset.size !== 'queen') tr.querySelector('[data-k="price"]').value = Math.round((q * L[tr.dataset.size]) / 10) * 10 - 1; }
      });
      A.toast('Prices filled from the Queen price. Check them before saving.');
    });

    /* options editor */
    function drawOptions() {
      $('#opts').innerHTML = options.map((o, oi) => `
        <div class="a-opt" data-oi="${oi}">
          <div class="a-opt-head">
            <input data-o="label" value="${A.esc(o.label)}" placeholder="Option name, e.g. Finish">
            <select data-o="type">${OPTION_TYPES.map(([v, l]) => `<option value="${v}" ${o.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
            <button type="button" class="icon-x" data-rm-opt title="Remove option">×</button>
          </div>
          ${CAM.opts.isQty(o) ? `<div class="a-optqty">
            <div class="a-field"><label>Price each ($)</label><input data-q="price" type="number" min="0" step="0.01" value="${+o.price || 0}"></div>
            <div class="a-field"><label>Most per item</label><input data-q="max" type="number" min="1" max="99" step="1" value="${CAM.opts.max(o)}"></div>
            <div class="a-field"><label>Starts at</label><input data-q="startQty" type="number" min="1" max="99" step="1" value="${CAM.opts.start(o)}"><small>How many are added when the add button is tapped.</small></div>
            <div class="a-field"><label>One is called</label><input data-q="unit" value="${A.esc(o.unit || '')}" placeholder="pillow"></div>
            <div class="a-field"><label>More than one</label><input data-q="unitPlural" value="${A.esc(o.unitPlural || '')}" placeholder="pillows"></div>
            <div class="a-field" style="grid-column:1/-1"><label>Add button text</label><input data-q="addLabel" value="${A.esc(o.addLabel || '')}" placeholder="Add pillows"><small>Shoppers see "No thanks" and this button, then − 2 + to choose how many.</small></div>
          </div>` : `<table class="a-table compact"><thead><tr><th>Choice</th><th>Extra price</th>${o.type === 'swatch' ? '<th>Colour</th>' : ''}<th></th></tr></thead><tbody>
          ${o.choices.map((c, ci) => `<tr data-ci="${ci}"><td><input data-c="label" value="${A.esc(c.label)}"></td>
            <td><input data-c="price" type="number" step="1" value="${+c.price || 0}" size="6"></td>
            ${o.type === 'swatch' ? `<td><input data-c="swatch" type="color" value="${A.esc(c.swatch || '#cccccc')}"></td>` : ''}
            <td><button type="button" class="icon-x" data-rm-choice title="Remove choice">×</button></td></tr>`).join('')}
          </tbody></table>
          <button type="button" class="link-btn small" data-add-choice>+ Add choice</button>`}
        </div>`).join('') || '<p class="muted small">No options. Add finishes, foundations, assembly or other add-ons.</p>';
      $('#opts').querySelectorAll('.a-opt').forEach((el) => {
        const oi = +el.dataset.oi;
        el.querySelector('[data-o="label"]').addEventListener('input', (e) => { options[oi].label = e.target.value; });
        el.querySelector('[data-o="type"]').addEventListener('change', (e) => {
          collectOptions(); const o = options[oi]; o.type = e.target.value;
          if (o.type === 'quantity') {
            // Start from the old add-on price, e.g. a "Add 2 pillows +$99" toggle becomes $99 each; adjust as needed.
            if (o.price == null) o.price = Math.max(0, ...o.choices.map((c) => +c.price || 0));
            if (!o.unit) o.unit = 'item'; if (!o.max) o.max = 10;
          } else if (!o.choices.length) o.choices.push({ id: '', label: '', price: 0 });
          drawOptions(); drawArt();
        });
        el.querySelector('[data-rm-opt]').addEventListener('click', () => { collectOptions(); options.splice(oi, 1); drawOptions(); drawArt(); });
        if (CAM.opts.isQty(options[oi])) return;
        el.querySelector('[data-add-choice]').addEventListener('click', () => { collectOptions(); options[oi].choices.push({ id: '', label: '', price: 0 }); drawOptions(); });
        el.querySelectorAll('[data-rm-choice]').forEach((b) => b.addEventListener('click', () => { collectOptions(); options[oi].choices.splice(+b.closest('tr').dataset.ci, 1); drawOptions(); drawArt(); }));
        el.querySelectorAll('[data-c="swatch"]').forEach((i) => i.addEventListener('input', A.debounce(drawArt, 120)));
      });
    }
    /** Read the option editor back into `options`, keeping existing ids so carts keep working. */
    function collectOptions() {
      view.querySelectorAll('#opts .a-opt').forEach((el) => {
        const o = options[+el.dataset.oi]; if (!o) return;
        o.label = el.querySelector('[data-o="label"]').value.trim();
        o.type = el.querySelector('[data-o="type"]').value;
        if (CAM.opts.isQty(o)) {
          const q = (k) => el.querySelector(`[data-q="${k}"]`);
          if (q('price')) {
            o.price = Math.max(0, +q('price').value || 0);
            o.max = Math.max(1, Math.min(99, parseInt(q('max').value, 10) || 10));
            o.startQty = Math.max(1, Math.min(o.max, parseInt(q('startQty').value, 10) || 2));
            o.unit = q('unit').value.trim() || 'item';
            o.unitPlural = q('unitPlural').value.trim(); if (!o.unitPlural) delete o.unitPlural;
            o.addLabel = q('addLabel').value.trim(); if (!o.addLabel) delete o.addLabel;
          }
          return;
        }
        el.querySelectorAll('tr[data-ci]').forEach((tr) => {
          const c = o.choices[+tr.dataset.ci]; if (!c) return;
          c.label = tr.querySelector('[data-c="label"]').value.trim();
          c.price = +tr.querySelector('[data-c="price"]').value || 0;
          const sw = tr.querySelector('[data-c="swatch"]'); if (sw) c.swatch = sw.value; else delete c.swatch;
        });
      });
      options.forEach((o) => {
        if (!o.id) o.id = A.slug(o.label) || `option-${Math.random().toString(36).slice(2, 6)}`;
        o.choices.forEach((c) => { if (!c.id) c.id = A.slug(c.label) || `choice-${Math.random().toString(36).slice(2, 6)}`; });
      });
      return options;
    }
    $('#opt-add').addEventListener('click', () => { collectOptions(); options.push({ id: '', label: '', type: 'choice', choices: [{ id: '', label: '', price: 0 }] }); drawOptions(); });
    drawOptions();

    /* images */
    function drawImages() {
      $('#imgs').innerHTML = images.map((u, i) => `<figure><img src="${A.esc(u)}" alt=""><figcaption>${i === 0 ? '<span class="a-pill a-pill-info">Main</span>' : `<button type="button" class="link-btn small" data-first="${i}">Make main</button>`}<button type="button" class="icon-x" data-rm-img="${i}" title="Remove">×</button></figcaption></figure>`).join('') || '<p class="muted small">No photos yet.</p>';
      $('#imgs').querySelectorAll('[data-rm-img]').forEach((b) => b.addEventListener('click', () => { images.splice(+b.dataset.rmImg, 1); drawImages(); drawArt(); }));
      $('#imgs').querySelectorAll('[data-first]').forEach((b) => b.addEventListener('click', () => { images.unshift(...images.splice(+b.dataset.first, 1)); drawImages(); drawArt(); }));
    }
    $('#img-add').addEventListener('click', () => {
      const u = $('#img-url').value.trim();
      if (!/^https?:\/\//.test(u)) { A.toast('Paste a full image link starting with https://', 'error'); return; }
      images.push(u); $('#img-url').value = ''; drawImages(); drawArt();
    });
    $('#img-up').addEventListener('change', async (e) => {
      const files = [...e.target.files];
      const pid = form.id.value || A.slug(form.name.value) || 'product';
      for (const f of files) {
        if (f.size > 5 * 1024 * 1024) { A.toast(`${f.name} is over 5 MB.`, 'error'); continue; }
        const path = `${pid}/${Date.now()}-${A.slug(f.name.replace(/\.[^.]+$/, ''))}.${(f.name.split('.').pop() || 'jpg').toLowerCase()}`;
        const ok = await A.run(async () => {
          await A.q(A.sb.storage.from(BUCKET).upload(path, f, { cacheControl: '31536000', upsert: false }));
          return A.sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
        });
        if (ok) images.push(ok);
      }
      e.target.value = ''; drawImages(); drawArt();
      if (files.length) A.toast('Photos uploaded. Save the product to keep them.');
    });
    drawImages();
    drawArt();

    /* View in your room (3D & AR) */
    const MODEL_TYPES = { glb: 'model/gltf-binary', usdz: 'model/vnd.usdz+zip' };
    const IMG_TYPES = 'image/jpeg,image/png,image/webp';
    const arSize = (sid) => { const z = ref.sizes.find((x) => x.id === sid) || ref.sizes[0]; return { id: z.id, label: z.label, inches: [+z.width_in, +z.length_in], cm: [+z.width_cm, +z.length_cm] }; };
    const sellSizes = () => [...view.querySelectorAll('.a-variants tr[data-size]')].filter((tr) => tr.querySelector('[data-k="on"]').checked).map((tr) => tr.dataset.size);
    const finishOption = () => collectOptions().find((o) => o.type === 'swatch');
    /** The AR settings as they will be saved. */
    const arValue = () => {
      const t = form.type.value; const v = { on: ar.on, source: ar.source };
      if (ar.glb) v.glb = ar.glb; if (ar.usdz) v.usdz = ar.usdz; if (ar.glb && ar.sizeId) v.sizeId = ar.sizeId;
      if (t === 'mattress') v.mattress = { topStyle: ar.mattress.topStyle, ...(ar.mattress.topIn > 0 ? { topIn: ar.mattress.topIn } : {}) };
      if (t === 'bed') v.frame = { ...ar.frame };
      const fin = {}; const keep = new Set(((finishOption() || {}).choices || []).map((c) => c.id));
      Object.entries(ar.tex.finishes).forEach(([k, u]) => { if (u && keep.has(k)) fin[k] = u; });
      const tex = {}; if (ar.tex.main) tex.main = ar.tex.main; if (t === 'mattress' && ar.tex.top) tex.top = ar.tex.top; if (t === 'bed' && Object.keys(fin).length) tex.finishes = fin;
      if (Object.keys(tex).length) { v.tex = tex; v.tileCm = ar.tileCm; }
      return v;
    };
    /** What is still missing before customers can use it. */
    const arProblems = () => {
      const t = form.type.value; const out = [];
      if (ar.source === 'upload' && !ar.glb) out.push('Upload a .glb 3D model, or switch to the automatic model.');
      if (ar.source === 'auto' && t === 'bedding') out.push('Bedding needs an uploaded 3D model.');
      if (ar.source === 'auto' && t === 'mattress' && !(+form.height.value > 0)) out.push('Enter the mattress Height in Details.');
      if (!sellSizes().length) out.push('Tick at least one size above.');
      return out;
    };
    const num = (label, path, val, attrs = 'min="0" step="0.5"', hint = '') => `<div class="a-field"><label>${label}</label><input type="number" ${attrs} data-ar="${path}" value="${val ?? ''}">${hint ? `<small>${hint}</small>` : ''}</div>`;
    const fileRow = (label, path, url, accept, hint = '') => `<div class="a-field span-2"><label>${label}</label>
      <div class="a-ar-file">${url ? (/\.(glb|usdz)$/i.test(url) ? '' : `<img src="${A.esc(url)}" alt="">`) + `<a href="${A.esc(url)}" target="_blank" rel="noopener">${A.esc(decodeURIComponent(url.split('/').pop()).replace(/^\d+-/, ''))}</a><button type="button" class="icon-x" data-ar-rm="${path}" title="Remove">×</button>` : '<span class="muted small">None</span>'}
      <label class="btn btn-ghost btn-sm">${url ? 'Replace' : 'Upload'}<input type="file" accept="${accept}" hidden data-ar-up="${path}"></label></div>${hint ? `<small>${hint}</small>` : ''}</div>`;

    function drawAR() {
      const box = $('#ar-card');
      const head = `<div class="a-card-head"><h3>View in your room (3D &amp; AR)</h3>${arReady ? '<button type="button" class="btn btn-ghost btn-sm" id="ar-preview">Preview in 3D</button>' : ''}</div>`;
      if (!arReady) {
        box.innerHTML = `${head}<p class="muted small">Mattresses and beds already show a true-size "View in your room" preview on the website. To change its settings, add measurements and material photos, or upload your own 3D models, run <b>supabase/update_ar.sql</b> once in the Supabase SQL editor, then reload this page.</p>`;
        return;
      }
      const t = form.type.value;
      let body = '';
      if (ar.on) {
        body += `<div class="a-ar-src" role="radiogroup" aria-label="3D model">
          <label class="a-check"><input type="radio" name="ar_src_pick" value="auto" ${ar.source === 'auto' ? 'checked' : ''} ${t === 'bedding' ? 'disabled' : ''}> Automatic true-size model<small>Built from the sizes and measurements below. Nothing to make or buy.</small></label>
          <label class="a-check"><input type="radio" name="ar_src_pick" value="upload" ${ar.source === 'upload' ? 'checked' : ''}> My own 3D model<small>Most realistic. Ask the supplier for a .glb file, or have one made.</small></label></div>`;
        if (ar.source === 'auto' && t === 'mattress') {
          body += `<h4>Mattress shape</h4><div class="a-form three">
            <div class="a-field"><label>Height</label><input value="${A.esc(form.height.value || '')} in" disabled><small>From Details above.</small></div>
            <div class="a-field"><label>Top</label><select data-ar="mattress.topStyle">${[['tight', 'Tight top'], ['pillow', 'Pillow top'], ['euro', 'Euro top']].map(([v, l]) => `<option value="${v}" ${ar.mattress.topStyle === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
            ${num('Top layer thickness (in)', 'mattress.topIn', ar.mattress.topIn || '', 'min="0" step="0.5" placeholder="auto"', 'Leave empty for automatic.')}
          </div>`;
        }
        if (ar.source === 'auto' && t === 'bed') {
          body += `<h4>Frame measurements <span class="muted small">(inches)</span></h4>
            <div class="a-inline" style="margin-top:0"><select id="ar-preset"><option value="">Fill from a typical frame…</option>${Object.entries(CAM.AR_FRAME_PRESETS).map(([k, v]) => `<option value="${k}">${A.esc(v.label)}</option>`).join('')}</select></div>
            <div class="a-form three">
            ${num('Frame wider than the mattress by', 'frame.addW', ar.frame.addW, undefined, 'Total, both sides.')}
            ${num('Frame longer than the mattress by', 'frame.addL', ar.frame.addL, undefined, 'Not counting the headboard.')}
            ${num('Mattress sits at (from floor)', 'frame.deck', ar.frame.deck)}
            ${num('Side rail depth', 'frame.rail', ar.frame.rail, undefined, 'Legs fill the gap to the floor.')}
            ${num('Headboard height (from floor)', 'frame.head', ar.frame.head, undefined, '0 for none.')}
            ${num('Headboard thickness', 'frame.headT', ar.frame.headT)}
            ${num('Footboard height (from floor)', 'frame.foot', ar.frame.foot, undefined, '0 for none.')}
            <label class="a-check"><input type="checkbox" data-ar="frame.solid" ${ar.frame.solid ? 'checked' : ''}> Sides go down to the floor<small>Storage and upholstered beds. No legs.</small></label>
          </div>`;
        }
        if (ar.source === 'auto' && t !== 'bedding') {
          const fin = t === 'bed' ? finishOption() : null;
          body += `<h4>Material photos <span class="muted small">(optional)</span></h4>
            <p class="muted small">A flat, straight-on close-up of the real ${t === 'bed' ? 'wood, metal or fabric' : 'cover fabric'}, in good light, with no shadows or edges in the picture (at least 1000 px wide). It is repeated across the model. Without a photo the model uses the product colours.</p>
            <div class="a-form">
            ${t === 'mattress' ? fileRow('Side fabric photo', 'tex.main', ar.tex.main, IMG_TYPES) + fileRow('Top (quilted) fabric photo', 'tex.top', ar.tex.top, IMG_TYPES, 'Leave empty to use the side photo.') : ''}
            ${t === 'bed' ? (fin && fin.choices.length ? fin.choices.filter((c) => c.label).map((c) => fileRow(`<span class="a-ar-dot" style="background:${A.esc(c.swatch || '#ccc')}"></span>${A.esc(c.label)} finish photo`, `tex.finishes.${c.id}`, ar.tex.finishes[c.id], IMG_TYPES)).join('') + fileRow('Photo for any other finish', 'tex.main', ar.tex.main, IMG_TYPES) : fileRow('Frame and headboard photo', 'tex.main', ar.tex.main, IMG_TYPES)) : ''}
            ${num('One photo covers (cm)', 'tileCm', ar.tileCm, 'min="5" max="300" step="1"', 'Real width of the area in the photo, e.g. 30 for a 30 cm wide close-up.')}
            </div>`;
        }
        if (ar.source === 'upload') {
          const sizeOpts = [['', 'Not set']].concat(ref.sizes.map((z) => [z.id, z.label]));
          body += `<h4>3D model files</h4><div class="a-form">
            ${fileRow('3D model (.glb) for Android, computers and iPhone', 'glb', ar.glb, '.glb,model/gltf-binary', 'Built at real size in metres, standing on the floor. Under 10 MB loads fastest (40 MB at most).')}
            ${fileRow('iPhone model (.usdz), optional', 'usdz', ar.usdz, '.usdz,model/vnd.usdz+zip', 'Without it, iPhones convert the .glb automatically.')}
            <div class="a-field"><label>The model shows which size?</label><select data-ar="sizeId">${sizeOpts.map(([v, l]) => `<option value="${v}" ${ar.sizeId === v ? 'selected' : ''}>${A.esc(l)}</option>`).join('')}</select><small>Shown to customers next to the 3D view.</small></div>
          </div>`;
        }
        const probs = arProblems();
        body += probs.length ? `<div class="a-ar-status warn"><b>Not shown yet:</b> ${probs.map(A.esc).join(' ')}</div>`
          : '<div class="a-ar-status ok"><b>Ready.</b> Customers see a "View in your room" button on the product page once you save.</div>';
      }
      box.innerHTML = `${head}
        <label class="a-check a-ar-on"><input type="checkbox" id="ar-on" ${ar.on ? 'checked' : ''}> Allow customers to see this product in their room with their phone camera (AR)<small>Works on iPhone (Safari) and most Android phones (Chrome). Computers show a 3D view and a QR code.</small></label>
        ${body}`;

      const pv = box.querySelector('#ar-preview'); if (pv) pv.addEventListener('click', previewAR);
      box.querySelector('#ar-on').addEventListener('change', (e) => { ar.on = e.target.checked; arTouched = true; if (ar.on && form.type.value === 'bedding') ar.source = 'upload'; drawAR(); });
      box.querySelectorAll('[name="ar_src_pick"]').forEach((r) => r.addEventListener('change', () => { ar.source = r.value; arTouched = true; drawAR(); }));
      const preset = box.querySelector('#ar-preset');
      if (preset) preset.addEventListener('change', () => { const v = CAM.AR_FRAME_PRESETS[preset.value]; if (!v) return; ['addW', 'addL', 'deck', 'rail', 'head', 'headT', 'foot', 'solid'].forEach((k) => { ar.frame[k] = v[k]; }); arTouched = true; drawAR(); });
      box.querySelectorAll('[data-ar]').forEach((el) => el.addEventListener('change', () => {
        const keys = el.dataset.ar.split('.'); const last = keys.pop(); const obj = keys.reduce((o, k) => o[k], ar);
        obj[last] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? 0 : +el.value) : el.value;
        arTouched = true;
        if (el.dataset.ar === 'sizeId') return;
        drawAR();
      }));
      box.querySelectorAll('[data-ar-rm]').forEach((b) => b.addEventListener('click', () => { setPath(b.dataset.arRm, ''); arTouched = true; drawAR(); }));
      box.querySelectorAll('[data-ar-up]').forEach((inp) => inp.addEventListener('change', () => uploadAR(inp)));
    }
    function setPath(path, v) { const keys = path.split('.'); const last = keys.pop(); keys.reduce((o, k) => (o[k] = o[k] || {}), ar)[last] = v; }

    async function uploadAR(inp) {
      const path = inp.dataset.arUp; const f = inp.files[0]; inp.value = '';
      if (!f) return;
      const model = path === 'glb' || path === 'usdz';
      if (model && !f.name.toLowerCase().endsWith(`.${path}`)) { A.toast(`Choose a .${path} file.`, 'error'); return; }
      if (!model && !/^image\/(jpeg|png|webp)$/.test(f.type)) { A.toast('Choose a JPG, PNG or WebP photo.', 'error'); return; }
      if (f.size > (model ? 40 : 8) * 1024 * 1024) { A.toast(`${f.name} is over ${model ? 40 : 8} MB.`, 'error'); return; }
      const pid = form.id.value || A.slug(form.name.value) || 'product';
      const ext = model ? path : (f.name.split('.').pop() || 'jpg').toLowerCase();
      const key = `${pid}/3d/${Date.now()}-${A.slug(f.name.replace(/\.[^.]+$/, '')) || 'file'}.${ext}`;
      A.toast(model ? 'Uploading 3D model…' : 'Uploading photo…');
      const url = await A.run(async () => {
        await A.q(A.sb.storage.from(BUCKET).upload(key, f, { cacheControl: '31536000', upsert: false, contentType: model ? MODEL_TYPES[path] : f.type }));
        return A.sb.storage.from(BUCKET).getPublicUrl(key).data.publicUrl;
      });
      if (url) { setPath(path, url); arTouched = true; drawAR(); A.toast('Uploaded. Save the product to keep it.'); }
    }

    function previewAR() {
      const sizes = sellSizes();
      if (!sizes.length) { A.toast('Tick at least one size first.', 'error'); return; }
      const fin = finishOption();
      const c = current();
      const prod = { ...c, id: form.id.value || 'preview', sizes, arModel: { ...arValue(), on: true } };
      if (ar.source === 'upload' && !ar.glb) { A.toast('Upload a .glb model first.', 'error'); return; }
      if (ar.source === 'auto' && prod.type === 'bedding') { A.toast('Bedding needs an uploaded 3D model.', 'error'); return; }
      CAM.openAR(prod, { sizeId: sizes.includes('queen') ? 'queen' : sizes[0], sizeById: arSize, qrUrl: false,
        finish: fin && fin.choices[0] ? fin.choices[0].swatch : undefined, finishId: fin && fin.choices[0] ? fin.choices[0].id : undefined });
    }

    drawAR();
    form.type.addEventListener('change', () => {
      const t = form.type.value;
      // Until someone sets AR up, follow the type: on for mattresses and beds, off for bedding.
      if (!arTouched) { ar.on = t !== 'bedding'; ar.source = t === 'bedding' ? 'upload' : (ar.glb ? 'upload' : 'auto'); }
      else if (t === 'bedding' && ar.source === 'auto') ar.source = 'upload';
      drawAR();
    });
    form.elements.style.addEventListener('change', () => { if (!p.ar_model || !p.ar_model.frame) { const v = CAM.arPresetFor(form.elements.style.value); Object.assign(ar.frame, { addW: v.addW, addL: v.addL, deck: v.deck, rail: v.rail, head: v.head, headT: v.headT, foot: v.foot, solid: v.solid }); } drawAR(); });
    form.height.addEventListener('change', drawAR);
    view.querySelectorAll('.a-variants [data-k="on"]').forEach((cb) => cb.addEventListener('change', drawAR));
    $('#opts').addEventListener('change', A.debounce(drawAR, 300));

    /* delete */
    if (id) $('#p-del').addEventListener('click', async () => {
      if (!(await A.confirm('Delete this product?', 'It disappears from the website, admin and POS. Past orders keep their line items. To hide it instead, untick "Show on the website".', { okLabel: 'Delete', danger: true }))) return;
      const done = await A.run(() => A.q(A.sb.from('products').delete().eq('id', id)), 'Product deleted');
      if (done !== undefined) location.hash = '#/products';
    });

    /* save */
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = A.formData(form);
      const pid = id || f.id;
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(pid || '')) { A.toast('The URL id can only use lowercase letters, numbers and dashes.', 'error'); return; }
      const specs = {};
      A.lines(form.specs.value).forEach((l) => { const i = l.indexOf(':'); if (i > 0) specs[l.slice(0, i).trim()] = l.slice(i + 1).trim(); });
      const opts = JSON.parse(JSON.stringify(collectOptions())).filter((o) => o.label && (CAM.opts.isQty(o) || o.choices.some((c) => c.label)));
      opts.forEach((o) => {
        if (CAM.opts.isQty(o)) { o.choices = []; return; }
        o.choices = o.choices.filter((c) => c.label);
        ['price', 'max', 'startQty', 'unit', 'unitPlural', 'addLabel'].forEach((k) => delete o[k]);
      });
      const isM = f.type === 'mattress';
      const row = {
        id: pid, type: f.type, name: f.name, tagline: f.tagline, description: f.description, category_id: f.category_id, badge: f.badge,
        firmness: isM ? f.firmness : null, firmness_label: isM ? f.firmness_label : null, firmness_group: isM ? f.firmness_group : null,
        height: isM ? f.height : null, style: isM ? null : f.style,
        materials: (f.materials || '').split(',').map((x) => x.trim()).filter(Boolean), features: A.lines(form.features.value), specs,
        warranty_years: f.warranty_years, sort_order: f.sort_order ?? 100, rating: f.rating ?? 0, review_count: f.review_count ?? 0,
        colors: { base: f.c_base, accent: f.c_accent, trim: f.c_trim }, options: opts, images,
        active: f.active, featured: f.featured, allow_backorder: f.allow_backorder,
      };
      if (arReady && arTouched) row.ar_model = arValue();
      const vrows = []; let bad = '';
      view.querySelectorAll('.a-variants tr[data-size]').forEach((tr) => {
        const g = (k) => tr.querySelector(`[data-k="${k}"]`);
        const size = ref.sizes.find((s) => s.id === tr.dataset.size);
        const existing = vBySize[size.id];
        const on = g('on').checked;
        if (!on && !existing) return;
        const price = g('price').value === '' ? null : +g('price').value;
        if (on && price == null) bad = `Enter a price for ${size.label}, or untick it.`;
        const num = (k) => (g(k).value === '' ? null : +g(k).value);
        vrows.push({
          product_id: pid, size_id: size.id, active: on, price: price ?? (existing ? existing.price : 0),
          sku: g('sku').value.trim() || `${pid.toUpperCase()}-${size.code}`, compare_at: num('compare_at'), cost: num('cost'),
          stock_qty: num('stock_qty') ?? 0, low_stock_threshold: num('low_stock_threshold') ?? 2, barcode: g('barcode').value.trim() || null,
        });
      });
      if (bad) { A.toast(bad, 'error'); return; }
      if (!vrows.some((v) => v.active)) { A.toast('Tick at least one size.', 'error'); return; }
      const btn = $('#p-save'); A.busy(btn, true);
      const ok = await A.run(async () => {
        if (id) await A.q(A.sb.from('products').update(row).eq('id', id));
        else await A.q(A.sb.from('products').insert(row));
        // Only send stock when it changed, so the movement log stays clean.
        const send = vrows.map((v) => { const ex = vBySize[v.size_id]; const r = { ...v }; if (ex && ex.stock_qty === v.stock_qty) delete r.stock_qty; return r; });
        const withStock = send.filter((r) => 'stock_qty' in r); const without = send.filter((r) => !('stock_qty' in r));
        if (withStock.length) await A.q(A.sb.from('product_variants').upsert(withStock, { onConflict: 'product_id,size_id' }));
        if (without.length) await A.q(A.sb.from('product_variants').upsert(without, { onConflict: 'product_id,size_id' }));
        return true;
      }, 'Product saved');
      A.busy(btn, false);
      if (ok) { if (!id) location.hash = `#/products/${pid}`; else A.go(location.hash); }
    });
  }
})(window.CAM);
