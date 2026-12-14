(async function (CAM) {
  const [all, meta] = await Promise.all([CAM.api.getProducts(), CAM.api.getCatalogMeta()]);
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const list = (k) => (params.get(k) ? params.get(k).split(',') : []);

  const state = {
    type: params.get('type') || '',
    size: list('size'),
    firmness: list('firmness'),
    style: list('style'),
    material: list('material'),
    category: params.get('category') || '',
    q: params.get('q') || '',
    min: params.get('min') || '',
    max: params.get('max') || '',
    stock: params.get('stock') === '1',
    sort: params.get('sort') || 'featured',
  };
  if (state.type) document.body.dataset.page = state.type;

  const FIRM = [['soft', 'Soft / plush'], ['medium', 'Medium'], ['medium-firm', 'Medium-firm'], ['firm', 'Firm']];
  const uniq = (arr) => [...new Set(arr)].sort();

  function scoped() { return all.filter((p) => !state.type || p.type === state.type); }

  function checkboxList(el, key, options) {
    el.innerHTML = options.map(([v, label]) => {
      const n = scoped().filter((p) => matches(p, { ...state, [key]: [v] })).length;
      return `<label class="check"><input type="checkbox" value="${CAM.esc(v)}" ${state[key].includes(v) ? 'checked' : ''}> ${CAM.esc(label)} <span class="count">${n}</span></label>`;
    }).join('');
    el.querySelectorAll('input').forEach((i) => i.addEventListener('change', () => {
      state[key] = [...el.querySelectorAll('input:checked')].map((x) => x.value);
      update();
    }));
  }

  function matches(p, s) {
    if (s.type && p.type !== s.type) return false;
    if (s.category && p.category !== s.category) return false;
    if (s.size.length && !s.size.some((z) => p.sizes.includes(z))) return false;
    if (s.firmness.length && (p.type !== 'mattress' || !s.firmness.includes(p.firmnessGroup))) return false;
    if (s.style.length && (p.type !== 'bed' || !s.style.includes(p.style))) return false;
    if (s.material.length && !s.material.some((m) => p.materials.includes(m))) return false;
    const from = CAM.fromPrice(p);
    if (s.min && from < +s.min) return false;
    if (s.max && from > +s.max) return false;
    if (s.stock && !p.inStock) return false;
    if (s.q) {
      const hay = [p.name, p.tagline, p.category, p.style, ...p.materials].join(' ').toLowerCase();
      if (!s.q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  }

  function sortFn(a, b) {
    switch (state.sort) {
      case 'price-asc': return CAM.fromPrice(a) - CAM.fromPrice(b);
      case 'price-desc': return CAM.fromPrice(b) - CAM.fromPrice(a);
      case 'savings': return CAM.bestSaving(b) - CAM.bestSaving(a) || CAM.fromPrice(a) - CAM.fromPrice(b);
      case 'rating': return b.rating - a.rating || b.reviewCount - a.reviewCount;
      case 'firm-asc': return (a.firmness ?? 99) - (b.firmness ?? 99);
      case 'firm-desc': return (b.firmness ?? -1) - (a.firmness ?? -1);
      default: return (b.badge ? 1 : 0) - (a.badge ? 1 : 0) || b.reviewCount - a.reviewCount;
    }
  }

  function renderFilters() {
    $('f-type').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === state.type));
    $('f-size').innerHTML = meta.sizes.map((s) => `<button class="pill" data-v="${s.id}" aria-pressed="${state.size.includes(s.id)}" title="${s.inches[0]} × ${s.inches[1]} in">${s.label}</button>`).join('');
    $('f-size').querySelectorAll('.pill').forEach((b) => b.addEventListener('click', () => {
      const v = b.dataset.v;
      state.size = state.size.includes(v) ? state.size.filter((x) => x !== v) : [...state.size, v];
      update();
    }));
    $('g-firmness').hidden = state.type === 'bed';
    $('g-style').hidden = state.type === 'mattress';
    checkboxList($('f-firmness'), 'firmness', FIRM);
    checkboxList($('f-style'), 'style', uniq(all.filter((p) => p.type === 'bed').map((p) => p.style)).map((s) => [s, s]));
    checkboxList($('f-material'), 'material', uniq(scoped().flatMap((p) => p.materials)).map((m) => [m, m]));
    $('f-min').value = state.min; $('f-max').value = state.max; $('f-stock').checked = state.stock; $('sort').value = state.sort;
  }

  function renderActive() {
    const chips = [];
    const add = (label, clear) => chips.push({ label, clear });
    if (state.q) add(`“${state.q}”`, () => (state.q = ''));
    if (state.category) add(state.category, () => (state.category = ''));
    state.size.forEach((v) => add(CAM.sizeById(v).label, () => (state.size = state.size.filter((x) => x !== v))));
    state.firmness.forEach((v) => add(FIRM.find((f) => f[0] === v)[1], () => (state.firmness = state.firmness.filter((x) => x !== v))));
    state.style.forEach((v) => add(v, () => (state.style = state.style.filter((x) => x !== v))));
    state.material.forEach((v) => add(v, () => (state.material = state.material.filter((x) => x !== v))));
    if (state.min) add(`From ${CAM.money(state.min)}`, () => (state.min = ''));
    if (state.max) add(`Up to ${CAM.money(state.max)}`, () => (state.max = ''));
    if (state.stock) add('In stock', () => (state.stock = false));
    $('active').innerHTML = chips.map((c, i) => `<button data-i="${i}" aria-label="Remove filter ${CAM.esc(c.label)}">${CAM.esc(c.label)} ✕</button>`).join('');
    $('active').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { chips[b.dataset.i].clear(); update(); }));
  }

  function syncUrl() {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(state)) {
      if (Array.isArray(v) ? v.length : v && !(k === 'sort' && v === 'featured')) p.set(k, Array.isArray(v) ? v.join(',') : v === true ? '1' : v);
    }
    history.replaceState(null, '', p.toString() ? `?${p}` : location.pathname);
  }

  function update() {
    const titles = { mattress: ['Mattresses', 'Memory foam, hybrid, latex and innerspring in every Canadian size.'], bed: ['Beds & frames', 'Platform, storage, upholstered, metal, bunk and adjustable bases.'], '': ['Shop all', 'Mattresses and beds in every Canadian size.'] };
    let [title, sub] = titles[state.type];
    if (state.category) title = `${state.category} ${state.type === 'bed' ? 'beds' : 'products'}`;
    if (state.q) title = `Results for “${state.q}”`;
    $('shop-title').textContent = title; $('crumb').textContent = title; $('shop-sub').textContent = sub;
    document.title = `${title} | Call Away Mattress & Furniture`;

    const results = all.filter((p) => matches(p, state)).sort(sortFn);
    $('result-count').textContent = `${results.length} product${results.length === 1 ? '' : 's'}`;
    $('results').innerHTML = results.length
      ? results.map(CAM.productCard).join('')
      : `<div class="empty" style="grid-column:1/-1"><h3>No matches</h3><p class="muted">Try removing a filter or two.</p><button class="btn btn-dark" id="empty-clear">Clear filters</button></div>`;
    const ec = $('empty-clear'); if (ec) ec.addEventListener('click', clearAll);
    renderFilters(); renderActive(); syncUrl();
    CAM.reveal($('results'));
  }

  function clearAll() {
    Object.assign(state, { size: [], firmness: [], style: [], material: [], category: '', q: '', min: '', max: '', stock: false });
    update();
  }

  $('f-type').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    state.type = b.dataset.v;
    if (state.type === 'bed') state.firmness = [];
    if (state.type === 'mattress') state.style = [];
    state.material = state.material.filter((m) => scoped().some((p) => p.materials.includes(m)));
    update();
  }));
  $('f-min').addEventListener('change', (e) => { state.min = e.target.value; update(); });
  $('f-max').addEventListener('change', (e) => { state.max = e.target.value; update(); });
  $('f-stock').addEventListener('change', (e) => { state.stock = e.target.checked; update(); });
  $('sort').addEventListener('change', (e) => { state.sort = e.target.value; update(); });
  $('clear-all').addEventListener('click', clearAll);
  $('filters-open').addEventListener('click', () => document.body.classList.add('filters-visible'));
  $('filters-done').addEventListener('click', () => document.body.classList.remove('filters-visible'));
  document.addEventListener('keydown', (e) => e.key === 'Escape' && document.body.classList.remove('filters-visible'));

  update();
})(window.CAM);
