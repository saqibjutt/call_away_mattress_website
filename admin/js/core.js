/* Call Away Mattress & Furniture admin: shared core (Supabase client, auth, router, UI helpers). */
window.CAM = window.CAM || {};
(function (CAM) {
  const cfg = CAM.config;
  const A = (CAM.admin = { views: {}, state: {} });

  /* ---------- formatting ---------- */
  const money = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' });
  CAM.money = (n) => money.format(+n || 0);
  CAM.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  A.esc = CAM.esc;
  A.money = CAM.money;
  A.date = (d, withTime = true) => (d ? new Date(d).toLocaleString('en-CA', withTime
    ? { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }
    : { month: 'short', day: 'numeric', year: 'numeric' }) : '');
  A.round2 = (n) => Math.round((+n || 0) * 100) / 100;
  A.slug = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  A.debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  A.label = (s) => String(s || '').replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase());

  const STATUS_TONE = {
    pending: 'warn', confirmed: 'info', processing: 'info', ready: 'info', out_for_delivery: 'info',
    completed: 'ok', cancelled: 'muted', refunded: 'muted', unpaid: 'warn', partially_paid: 'info', paid: 'ok',
    web: 'info', pos: 'navy', phone: 'navy', admin: 'navy', staff: 'info', customer: 'muted',
  };
  const PILL_TEXT = { pos: 'In store', web: 'Website', customer: 'No access', out_for_delivery: 'Out for delivery', partially_paid: 'Part paid' };
  A.pill = (s) => `<span class="a-pill a-pill-${STATUS_TONE[s] || 'muted'}">${A.esc(PILL_TEXT[s] || A.label(s))}</span>`;
  A.ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'ready', 'out_for_delivery', 'completed', 'cancelled', 'refunded'];

  /* ---------- Supabase ---------- */
  A.sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'cam-admin-auth' },
  });

  function friendly(error) {
    const m = (error && (error.message || error.error_description)) || 'Something went wrong.';
    if (error && (error.code === 'PGRST202' || error.code === '42P01' || error.code === 'PGRST205' || /schema cache/i.test(m))) {
      return 'The store system is still being set up. Please try again later or contact the store admin.';
    }
    if (error && error.code === '42501') return 'You do not have permission to do that.';
    if (error && error.code === '23505') return 'That already exists (duplicate). ' + (error.details || '');
    if (error && error.code === '23503') return 'This is still used somewhere else, so it cannot be removed. Try hiding it instead.';
    return m;
  }
  /** Await a Supabase query and throw a readable Error on failure. */
  A.q = async (promise) => {
    const { data, error, count } = await promise;
    if (error) { const e = new Error(friendly(error)); e.raw = error; throw e; }
    return count != null && data == null ? count : data;
  };
  A.rpc = (fn, args) => A.q(A.sb.rpc(fn, args));
  A.isAdmin = () => A.state.profile && A.state.profile.role === 'admin';

  /** Run an async action, showing errors as a toast. Returns the result or undefined. */
  A.run = async (fn, okMsg) => {
    try { const r = await fn(); if (okMsg) A.toast(okMsg); return r; }
    catch (e) { console.error(e); A.toast(e.message, 'error'); return undefined; }
  };

  /* ---------- reference data cache ---------- */
  A.ref = async (force = false) => {
    if (A.state.ref && !force) return A.state.ref;
    const [sizes, categories, provinces, settings] = await Promise.all([
      A.q(A.sb.from('sizes').select('*').order('sort_order')),
      A.q(A.sb.from('categories').select('*').order('sort_order')),
      A.q(A.sb.from('provinces').select('*').order('sort_order')),
      A.q(A.sb.from('site_settings').select('*')),
    ]);
    const s = {}; settings.forEach((r) => { s[r.key] = r.value; });
    A.state.ref = { sizes, categories, provinces, settings: s };
    return A.state.ref;
  };

  /* ---------- toasts, modal, confirm ---------- */
  A.toast = (msg, tone = 'ok') => {
    let box = document.querySelector('.a-toasts');
    if (!box) { box = document.createElement('div'); box.className = 'a-toasts'; box.setAttribute('aria-live', 'polite'); document.body.append(box); }
    const t = document.createElement('div');
    t.className = `a-toast a-toast-${tone}`; t.textContent = msg;
    box.append(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, tone === 'error' ? 6000 : 3200);
  };

  /** Open a modal. Returns { el, close }. `wide` for big forms. */
  A.modal = (title, bodyHTML, { wide = false, onClose } = {}) => {
    const wrap = document.createElement('div');
    wrap.className = 'a-modal-wrap';
    wrap.innerHTML = `<div class="a-modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${A.esc(title)}">
      <div class="a-modal-head"><h3>${A.esc(title)}</h3><button class="icon-x" data-close aria-label="Close">×</button></div>
      <div class="a-modal-body">${bodyHTML}</div></div>`;
    document.body.append(wrap);
    requestAnimationFrame(() => wrap.classList.add('show'));
    const close = () => { wrap.classList.remove('show'); setTimeout(() => wrap.remove(), 200); document.removeEventListener('keydown', esc); onClose && onClose(); };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc);
    wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(); });
    wrap.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    const first = wrap.querySelector('input:not([type=hidden]),select,textarea');
    if (first) setTimeout(() => first.focus(), 50);
    return { el: wrap.querySelector('.a-modal'), close };
  };

  /** In-page confirm (no browser dialog). Resolves true/false. */
  A.confirm = (title, text, { okLabel = 'Confirm', danger = false } = {}) => new Promise((resolve) => {
    let done = false;
    const m = A.modal(title, `<p>${A.esc(text)}</p><div class="a-actions"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn ${danger ? 'btn-danger' : 'btn-dark'}" data-ok>${A.esc(okLabel)}</button></div>`,
      { onClose: () => { if (!done) resolve(false); } });
    m.el.querySelector('[data-ok]').addEventListener('click', () => { done = true; resolve(true); m.close(); });
  });

  /* ---------- form helpers ---------- */
  A.field = (name, label, value = '', { type = 'text', attrs = '', hint = '', options = null, span = 1 } = {}) => {
    let input;
    if (options) {
      input = `<select name="${name}" id="f-${name}" ${attrs}>${options.map((o) => {
        const [v, l] = Array.isArray(o) ? o : [o, o];
        return `<option value="${A.esc(v)}" ${String(v) === String(value ?? '') ? 'selected' : ''}>${A.esc(l)}</option>`;
      }).join('')}</select>`;
    } else if (type === 'textarea') {
      input = `<textarea name="${name}" id="f-${name}" rows="3" ${attrs}>${A.esc(value)}</textarea>`;
    } else if (type === 'checkbox') {
      return `<label class="a-check ${span > 1 ? `span-${span}` : ''}"><input type="checkbox" name="${name}" ${value ? 'checked' : ''} ${attrs}> ${A.esc(label)}${hint ? `<small>${A.esc(hint)}</small>` : ''}</label>`;
    } else {
      input = `<input type="${type}" name="${name}" id="f-${name}" value="${A.esc(value)}" ${attrs}>`;
    }
    return `<div class="a-field ${span > 1 ? `span-${span}` : ''}"><label for="f-${name}">${A.esc(label)}</label>${input}${hint ? `<small>${A.esc(hint)}</small>` : ''}</div>`;
  };
  /** Read a form into an object. Numbers for type=number, booleans for checkboxes, '' -> null. */
  A.formData = (form) => {
    const o = {};
    form.querySelectorAll('[name]').forEach((el) => {
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else if (el.type === 'number') o[el.name] = el.value === '' ? null : +el.value;
      else o[el.name] = el.value.trim() === '' ? null : el.value.trim();
    });
    return o;
  };
  A.lines = (v) => (v || '').split('\n').map((x) => x.trim()).filter(Boolean);
  A.busy = (btn, on, label) => {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.innerHTML = label || 'Saving…'; }
    else { btn.disabled = false; btn.innerHTML = btn.dataset.label || btn.innerHTML; }
  };

  /* ---------- router and shell ---------- */
  const NAV = [
    ['dashboard', 'Dashboard', 'M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10', 'staff'],
    ['pos', 'Point of sale', 'M3 5h18v10H3zM7 19h10M12 15v4', 'staff'],
    ['orders', 'Orders', 'M6 3h12l1 18H5zM9 7h6', 'staff'],
    ['customers', 'Customers', 'M16 19v-1a4 4 0 0 0-8 0v1M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M20 19v-1a3 3 0 0 0-2-2.8M4 19v-1a3 3 0 0 1 2-2.8', 'staff'],
    ['deliveries', 'Deliveries', 'M1 7h13v9H1zM14 10h4l3 3v3h-7zM5 18a2 2 0 1 0 0 .01M17 18a2 2 0 1 0 0 .01', 'staff'],
    ['inventory', 'Inventory', 'M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10', 'staff'],
    ['reports', 'Reports', 'M4 20V10M10 20V4M16 20v-7M22 20H2', 'staff'],
    ['products', 'Products', 'M3 14h18v4H3zM5 14v-3a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3', 'admin'],
    ['categories', 'Categories', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', 'admin'],
    ['reviews', 'Reviews', 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z', 'admin'],
    ['sales', 'Sales & offers', 'M19 5L5 19M7 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4M17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4', 'admin'],
    ['promos', 'Promo codes', 'M20 12l-8 8-9-9V3h8zM7.5 7.5h.01', 'admin'],
    ['content', 'Website content', 'M4 5h16M4 10h16M4 15h10M4 20h7', 'admin'],
    ['settings', 'Settings', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19 12l2-1-2-4-2 1-2-2V4h-4v2L9 8 7 7 5 11l2 1v2l-2 1 2 4 2-1 2 2v2h4v-2l2-2 2 1 2-4-2-1z', 'admin'],
    ['staff', 'Staff & access', 'M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z', 'admin'],
    ['subscribers', 'Subscribers', 'M4 6h16v12H4zM4 7l8 6 8-6', 'staff'],
  ];
  A.NAV = NAV;

  A.route = (name, render) => { A.views[name] = render; };
  A.go = (hash) => { if (location.hash === hash) router(); else location.hash = hash; };
  A.parts = () => location.hash.replace(/^#\/?/, '').split('?')[0].split('/').map(decodeURIComponent);
  A.hq = () => new URLSearchParams(location.hash.split('?')[1] || '');

  function shell() {
    const p = A.state.profile;
    document.body.innerHTML = `
      <div class="a-app">
        <aside class="a-side">
          <a class="a-brand a-brand-logo" href="#/dashboard"><img src="../assets/img/brand/logo-white.png" alt="Call Away Mattress &amp; Furniture" width="150" height="83"><small>Admin &amp; POS</small></a>
          <nav>${NAV.filter((n) => n[3] === 'staff' || A.isAdmin()).map(([k, label, d]) => `<a href="#/${k}" data-nav="${k}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>${label}</a>`).join('')}</nav>
          <div class="a-side-foot"><a href="../index.html" target="_blank" rel="noopener">View website ↗</a></div>
        </aside>
        <div class="a-main">
          <header class="a-top">
            <button class="a-menu" aria-label="Menu">☰</button>
            <h1 id="a-title">Dashboard</h1>
            <div class="a-user"><span>${A.esc(p.full_name || p.email)}</span>${A.pill(p.role)}<button class="btn btn-ghost btn-sm" id="a-logout">Sign out</button></div>
          </header>
          <main id="a-view" class="a-view"></main>
        </div>
      </div>`;
    document.getElementById('a-logout').addEventListener('click', async () => { await A.sb.auth.signOut(); location.hash = ''; location.reload(); });
    const shade = document.createElement('div'); shade.className = 'a-shade'; document.body.append(shade);
    shade.addEventListener('click', () => document.body.classList.remove('a-nav-open'));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.body.classList.remove('a-nav-open'); });
    document.querySelector('.a-menu').addEventListener('click', () => document.body.classList.toggle('a-nav-open'));
    document.querySelectorAll('.a-side nav a').forEach((a) => a.addEventListener('click', () => document.body.classList.remove('a-nav-open')));
  }

  let renderId = 0;
  async function router() {
    document.querySelectorAll('.a-modal-wrap').forEach((m) => m.remove());
    const [name] = A.parts();
    const nav = NAV.find((n) => n[0] === name);
    if (!nav || (nav[3] === 'admin' && !A.isAdmin()) || !A.views[name]) { location.hash = '#/dashboard'; return; }
    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === name));
    document.getElementById('a-title').textContent = nav[1];
    document.title = `${nav[1]} | Call Away Admin`;
    document.body.dataset.view = name;
    const view = document.getElementById('a-view');
    const id = ++renderId;
    view.innerHTML = '<div class="a-loading"><span></span><span></span><span></span></div>';
    try {
      await A.views[name](view, A.parts().slice(1), () => id !== renderId);
    } catch (e) {
      console.error(e);
      if (id === renderId) view.innerHTML = `<div class="a-card a-empty"><h3>Could not load this page</h3><p class="muted">${A.esc(e.message)}</p><button class="btn btn-dark" onclick="location.reload()">Try again</button></div>`;
    }
    view.classList.remove('a-in'); void view.offsetWidth; view.classList.add('a-in');
  }

  /* ---------- sign in ---------- */
  function loginScreen(message = '') {
    document.body.dataset.view = 'login';
    document.body.innerHTML = `
      <div class="a-login">
        <form class="a-card a-login-card" id="login">
          <div class="a-brand dark a-brand-logo"><img src="../assets/img/brand/logo.png" alt="Call Away Mattress &amp; Furniture" width="170" height="94"><small>Admin &amp; POS</small></div>
          <h2>Sign in</h2>
          ${message ? `<div class="a-note">${message}</div>` : ''}
          ${A.field('email', 'Email', '', { type: 'email', attrs: 'required autocomplete="username"' })}
          ${A.field('password', 'Password', '', { type: 'password', attrs: 'required autocomplete="current-password"' })}
          <button class="btn btn-primary btn-block">Sign in</button>
          <button type="button" class="link-btn small" id="forgot">Forgot password?</button>
          <p class="small muted" style="margin:1rem 0 0">Accounts are created by the store admin. <a href="../index.html">Back to the website</a></p>
        </form>
      </div>`;
    const form = document.getElementById('login');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('.btn-primary'); A.busy(btn, true, 'Signing in…');
      const { email, password } = A.formData(form);
      const { error } = await A.sb.auth.signInWithPassword({ email, password });
      A.busy(btn, false);
      if (error) { A.toast(error.message === 'Invalid login credentials' ? 'Wrong email or password.' : error.message, 'error'); return; }
      boot();
    });
    document.getElementById('forgot').addEventListener('click', async () => {
      const email = form.email.value.trim();
      if (!email) { A.toast('Type your email first.', 'error'); return; }
      const { error } = await A.sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split('#')[0] + '#/reset' });
      A.toast(error ? error.message : 'If that account exists, a reset link is on its way.', error ? 'error' : 'ok');
    });
  }

  function resetScreen() {
    document.body.innerHTML = `<div class="a-login"><form class="a-card a-login-card" id="reset"><h2>Choose a new password</h2>
      ${A.field('password', 'New password', '', { type: 'password', attrs: 'required minlength="8" autocomplete="new-password"' })}
      <button class="btn btn-primary btn-block">Save password</button></form></div>`;
    document.getElementById('reset').addEventListener('submit', async (e) => {
      e.preventDefault();
      const { error } = await A.sb.auth.updateUser({ password: e.target.password.value });
      if (error) { A.toast(error.message, 'error'); return; }
      A.toast('Password saved.'); location.hash = '#/dashboard'; boot();
    });
  }

  async function boot() {
    const { data: { session } } = await A.sb.auth.getSession();
    if (location.hash.startsWith('#/reset') && session) { resetScreen(); return; }
    if (!session) { loginScreen(); return; }
    const { data: profile, error } = await A.sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
    if (error) {
      loginScreen(A.esc(friendly(error)));
      await A.sb.auth.signOut();
      return;
    }
    if (profile && profile.active === false) {
      await A.sb.auth.signOut();
      loginScreen('Your access to the admin has been turned off. Please talk to the store admin.');
      return;
    }
    if (!profile || !['staff', 'admin'].includes(profile.role)) {
      const email = session.user.email;
      await A.sb.auth.signOut();
      loginScreen(`<b>${A.esc(email)}</b> does not have access to the admin yet. Ask the store admin to give you access in Staff &amp; access.`);
      return;
    }
    A.state.profile = profile;
    shell();
    window.addEventListener('hashchange', router);
    if (!location.hash || location.hash === '#/' || location.hash.startsWith('#/reset')) location.hash = '#/dashboard';
    else router();
  }

  A.sb.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') { location.hash = '#/reset'; resetScreen(); }
  });

  A.start = boot;
})(window.CAM);
