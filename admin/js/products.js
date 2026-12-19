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
  const OPTION_TYPES = [['choice', 'Choice (buttons)'], ['swatch', 'Colour swatch'], ['toggle', 'Yes / no add-on']];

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
    const options = JSON.parse(JSON.stringify(p.options || []));
    const images = [...(p.images || [])];
    // 3D & AR ("View in your room"). The column comes from supabase/update_ar.sql.
    const arReady = id ? 'ar_model' in p : !(await A.sb.from('products').select('ar_model').limit(1)).error;
    const ar = { off: false, glb: '', usdz: '', sizeId: '', ...(p.ar_model || {}) };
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
              <p class="muted small">Shoppers pick one choice per option. The choice price is added to the size price (use a negative number for a discount).</p>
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
            <section class="a-card" id="ar-card"><h3>3D &amp; AR</h3><p class="muted small">Checking…</p></section>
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
          <table class="a-table compact"><thead><tr><th>Choice</th><th>Extra price</th>${o.type === 'swatch' ? '<th>Colour</th>' : ''}<th></th></tr></thead><tbody>
          ${o.choices.map((c, ci) => `<tr data-ci="${ci}"><td><input data-c="label" value="${A.esc(c.label)}"></td>
            <td><input data-c="price" type="number" step="1" value="${+c.price || 0}" size="6"></td>
            ${o.type === 'swatch' ? `<td><input data-c="swatch" type="color" value="${A.esc(c.swatch || '#cccccc')}"></td>` : ''}
            <td><button type="button" class="icon-x" data-rm-choice title="Remove choice">×</button></td></tr>`).join('')}
          </tbody></table>
          <button type="button" class="link-btn small" data-add-choice>+ Add choice</button>
        </div>`).join('') || '<p class="muted small">No options. Add finishes, foundations, assembly or other add-ons.</p>';
      $('#opts').querySelectorAll('.a-opt').forEach((el) => {
        const oi = +el.dataset.oi;
        el.querySelector('[data-o="label"]').addEventListener('input', (e) => { options[oi].label = e.target.value; });
        el.querySelector('[data-o="type"]').addEventListener('change', (e) => { collectOptions(); options[oi].type = e.target.value; drawOptions(); drawArt(); });
        el.querySelector('[data-rm-opt]').addEventListener('click', () => { collectOptions(); options.splice(oi, 1); drawOptions(); drawArt(); });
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

    /* 3D & AR */
    const MODEL_TYPES = { glb: 'model/gltf-binary', usdz: 'model/vnd.usdz+zip' };
    function drawAR() {
      const box = $('#ar-card');
      if (!arReady) {
        box.innerHTML = '<h3>3D &amp; AR</h3><p class="muted small">Mattresses and beds already show a true-size "View in your room" preview on the website. To upload your own 3D models or switch the preview off, run <b>supabase/update_ar.sql</b> once in the Supabase SQL editor, then reload this page.</p>';
        return;
      }
      const t = form.type.value;
      const auto = t === 'mattress' || (t === 'bed' && String(form.elements.style.value || '').toLowerCase() !== 'bunk');
      const link = (k) => (ar[k] ? `<a href="${A.esc(ar[k])}" target="_blank" rel="noopener">${A.esc(decodeURIComponent(ar[k].split('/').pop()))}</a> <button type="button" class="icon-x" data-ar-rm="${k}" title="Remove">×</button>` : '<span class="muted">None</span>');
      const sizeOpts = [['', 'Not set']].concat(ref.sizes.map((z) => [z.id, z.label]));
      box.innerHTML = `<h3>3D &amp; AR</h3>
        <label class="a-check"><input type="checkbox" id="ar-on" ${ar.off ? '' : 'checked'}> Show "View in your room" on the product page</label>
        <p class="muted small">${ar.glb ? 'Your uploaded 3D model is used.' : auto ? 'No model uploaded, so the website builds a simple true-size model from the size the customer picks.' : 'Upload a 3D model to show this product in 3D and AR.'}</p>
        <div class="a-field"><label>3D model (.glb) for Android, desktop and iPhone</label><div class="a-inline" style="margin-top:0">${link('glb')}<label class="btn btn-ghost btn-sm">Upload<input type="file" accept=".glb,model/gltf-binary" hidden data-ar-up="glb"></label></div></div>
        <div class="a-field"><label>iPhone model (.usdz), optional</label><div class="a-inline" style="margin-top:0">${link('usdz')}<label class="btn btn-ghost btn-sm">Upload<input type="file" accept=".usdz,model/vnd.usdz+zip" hidden data-ar-up="usdz"></label></div><small>Without it, iPhones convert the .glb automatically.</small></div>
        ${A.field('ar_size_hint', 'The model shows which size?', ar.sizeId, { options: sizeOpts, hint: 'Shown to customers next to the 3D view.' })}
        <p class="muted small">Models must be built at real size in metres, standing on the floor, under 40 MB (aim for under 10 MB so phones load them fast).</p>`;
      box.querySelector('#ar-on').addEventListener('change', (e) => { ar.off = !e.target.checked; });
      box.querySelector('[name="ar_size_hint"]').addEventListener('change', (e) => { ar.sizeId = e.target.value; });
      box.querySelectorAll('[data-ar-rm]').forEach((b) => b.addEventListener('click', () => { ar[b.dataset.arRm] = ''; drawAR(); }));
      box.querySelectorAll('[data-ar-up]').forEach((inp) => inp.addEventListener('change', async () => {
        const k = inp.dataset.arUp; const f = inp.files[0]; inp.value = '';
        if (!f) return;
        if (!f.name.toLowerCase().endsWith(`.${k}`)) { A.toast(`Choose a .${k} file.`, 'error'); return; }
        if (f.size > 40 * 1024 * 1024) { A.toast(`${f.name} is over 40 MB.`, 'error'); return; }
        const pid = form.id.value || A.slug(form.name.value) || 'product';
        const path = `${pid}/3d/${Date.now()}-${A.slug(f.name.replace(/\.[^.]+$/, ''))}.${k}`;
        A.toast('Uploading 3D model…');
        const url = await A.run(async () => {
          await A.q(A.sb.storage.from(BUCKET).upload(path, f, { cacheControl: '31536000', upsert: false, contentType: MODEL_TYPES[k] }));
          return A.sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
        });
        if (url) { ar[k] = url; drawAR(); A.toast('3D model uploaded. Save the product to keep it.'); }
      }));
    }
    drawAR();
    form.type.addEventListener('change', drawAR);
    form.elements.style.addEventListener('change', drawAR);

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
      const opts = collectOptions().filter((o) => o.label && o.choices.some((c) => c.label));
      opts.forEach((o) => { o.choices = o.choices.filter((c) => c.label); });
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
      if (arReady) {
        const m = {}; if (ar.off) m.off = true; if (ar.glb) m.glb = ar.glb; if (ar.usdz) m.usdz = ar.usdz; if (ar.sizeId && ar.glb) m.sizeId = ar.sizeId;
        row.ar_model = Object.keys(m).length ? m : null;
      }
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
