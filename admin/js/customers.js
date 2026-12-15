(function (CAM) {
  const A = CAM.admin;
  const PAGE = 50;

  /** Customer form fields, shared with the POS "new customer" dialog. */
  A.customerFields = (c, provinces) => `
    ${A.field('first_name', 'First name', c.first_name)}
    ${A.field('last_name', 'Last name', c.last_name)}
    ${A.field('email', 'Email', c.email, { type: 'email' })}
    ${A.field('phone', 'Phone', c.phone, { type: 'tel' })}
    ${A.field('address', 'Address', c.address, { span: 2 })}
    ${A.field('apt', 'Apt / unit', c.apt)}
    ${A.field('city', 'City', c.city)}
    ${A.field('province', 'Province', c.province || 'ON', { options: provinces.map((p) => [p.code, p.name]) })}
    ${A.field('postal', 'Postal code', c.postal)}`;

  A.saveCustomer = async (id, f) => {
    const row = { first_name: f.first_name, last_name: f.last_name, email: f.email ? f.email.toLowerCase() : null, phone: f.phone,
      address: f.address, apt: f.apt, city: f.city, province: f.province, postal: f.postal ? f.postal.toUpperCase() : null };
    if ('notes' in f) row.notes = f.notes;
    if ('tags' in f) row.tags = (f.tags || '').split(',').map((t) => t.trim()).filter(Boolean);
    if ('marketing_opt_in' in f) row.marketing_opt_in = f.marketing_opt_in;
    if (!row.first_name && !row.last_name && !row.email && !row.phone) throw new Error('Enter at least a name, email or phone.');
    if (id) return A.q(A.sb.from('customers').update(row).eq('id', id).select().single());
    return A.q(A.sb.from('customers').insert({ ...row, source: 'pos' }).select().single());
  };

  A.route('customers', async (view, [id]) => {
    const ref = await A.ref();
    if (id) return detail(view, id === 'new' ? null : id, ref);
    const state = { q: '', page: 0, sort: 'created_at' };
    view.innerHTML = `<div class="a-toolbar">
        <input type="search" placeholder="Name, email, phone or city" id="c-q">
        <select id="c-sort"><option value="created_at">Newest first</option><option value="total_spent">Top spenders</option><option value="last_order_at">Recent buyers</option></select>
        <span class="spacer"></span><a class="btn btn-primary btn-sm" href="#/customers/new">+ New customer</a></div>
      <div class="a-card flush"><table class="a-table"><thead><tr><th>Customer</th><th>Contact</th><th>City</th><th class="num">Orders</th><th class="num">Spent</th><th>Last order</th></tr></thead><tbody id="c-rows"></tbody></table></div>
      <div class="a-pager"><button class="btn btn-ghost btn-sm" id="c-prev">← Previous</button><span id="c-count" class="muted small"></span><button class="btn btn-ghost btn-sm" id="c-next">Next →</button></div>`;
    async function load() {
      let q = A.sb.from('customers_with_stats').select('*', { count: 'exact' })
        .order(state.sort, { ascending: false, nullsFirst: false }).range(state.page * PAGE, state.page * PAGE + PAGE - 1);
      const s = state.q.replace(/[,()*%]/g, ' ').trim();
      if (s) q = q.or(`first_name.ilike.%${s}%,last_name.ilike.%${s}%,email.ilike.%${s}%,phone.ilike.%${s}%,city.ilike.%${s}%`);
      const { data, error, count } = await q;
      const el = view.querySelector('#c-rows');
      if (error) { el.innerHTML = `<tr><td colspan="6">${A.esc(error.message)}</td></tr>`; return; }
      el.innerHTML = data.map((c) => `<tr class="click" data-id="${c.id}"><td><b>${A.esc([c.first_name, c.last_name].filter(Boolean).join(' ') || '—')}</b> ${A.pill(c.source)}</td>
        <td>${A.esc(c.email || '')}<div class="muted small">${A.esc(c.phone || '')}</div></td><td>${A.esc([c.city, c.province].filter(Boolean).join(', '))}</td>
        <td class="num">${c.order_count}</td><td class="num">${A.money(c.total_spent)}</td><td>${c.last_order_at ? A.date(c.last_order_at, false) : '<span class="muted">—</span>'}</td></tr>`).join('')
        || '<tr><td colspan="6" class="muted center">No customers yet. They are added automatically from website orders and POS sales.</td></tr>';
      el.querySelectorAll('tr[data-id]').forEach((tr) => tr.addEventListener('click', () => { location.hash = `#/customers/${tr.dataset.id}`; }));
      view.querySelector('#c-count').textContent = count ? `${state.page * PAGE + 1}–${Math.min(count, (state.page + 1) * PAGE)} of ${count}` : '';
      view.querySelector('#c-prev').disabled = state.page === 0;
      view.querySelector('#c-next').disabled = (state.page + 1) * PAGE >= (count || 0);
    }
    view.querySelector('#c-q').addEventListener('input', A.debounce((e) => { state.q = e.target.value; state.page = 0; load(); }, 300));
    view.querySelector('#c-sort').addEventListener('change', (e) => { state.sort = e.target.value; state.page = 0; load(); });
    view.querySelector('#c-prev').addEventListener('click', () => { state.page--; load(); });
    view.querySelector('#c-next').addEventListener('click', () => { state.page++; load(); });
    await load();
  });

  async function detail(view, id, ref) {
    let c = { province: 'ON', tags: [] }; let orders = [];
    if (id) {
      c = await A.q(A.sb.from('customers_with_stats').select('*').eq('id', id).maybeSingle());
      if (!c) { view.innerHTML = '<div class="a-card a-empty"><h3>Customer not found</h3><a href="#/customers" class="btn btn-dark">Back</a></div>'; return; }
      orders = await A.q(A.sb.from('orders').select('id,number,channel,status,payment_status,total,amount_paid,created_at').eq('customer_id', id).order('created_at', { ascending: false }).limit(50));
    }
    const owing = orders.filter((o) => !['cancelled', 'refunded'].includes(o.status)).reduce((n, o) => n + Math.max(0, o.total - o.amount_paid), 0);
    view.innerHTML = `<div class="a-toolbar"><a href="#/customers" class="link-btn">← Customers</a><h2 class="a-h2">${id ? A.esc([c.first_name, c.last_name].filter(Boolean).join(' ') || c.email || 'Customer') : 'New customer'}</h2>
      <span class="spacer"></span>${id ? `<a class="btn btn-primary btn-sm" href="#/pos?customer=${id}">New sale for this customer</a>` : ''}</div>
      <div class="a-editor-grid"><div class="a-col">
        <section class="a-card"><h3>Details</h3><form id="cf" class="a-form">
          ${A.customerFields(c, ref.provinces)}
          ${A.field('tags', 'Tags (comma separated)', (c.tags || []).join(', '), { span: 2, hint: 'e.g. VIP, trade, financing' })}
          ${A.field('notes', 'Notes', c.notes, { type: 'textarea', span: 2 })}
          ${A.field('marketing_opt_in', 'Agreed to receive marketing emails', c.marketing_opt_in, { type: 'checkbox', span: 2 })}
          <div class="a-actions span-2">${id && A.isAdmin() ? '<button type="button" class="btn btn-ghost danger" id="c-del">Delete</button>' : ''}<button class="btn btn-dark">Save customer</button></div>
        </form></section>
      </div><div class="a-col side">
        ${id ? `<section class="a-card"><h3>Summary</h3><div class="a-mini-kpis"><div><b>${c.order_count}</b><span>orders</span></div><div><b>${A.money(c.total_spent)}</b><span>spent</span></div><div><b>${A.money(owing)}</b><span>owing</span></div></div>
          <p class="muted small">Customer since ${A.date(c.created_at, false)} · from ${A.esc(A.label(c.source))}</p></section>
        <section class="a-card"><h3>Orders</h3>${orders.length ? `<table class="a-table compact"><tbody>${orders.map((o) => `<tr class="click" data-href="#/orders/${o.id}"><td><b>${A.esc(o.number)}</b><div class="muted small">${A.date(o.created_at, false)}</div></td><td>${A.pill(o.status)}</td><td class="num">${A.money(o.total)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No orders yet.</p>'}</section>` : ''}
      </div></div>`;
    view.querySelectorAll('tr[data-href]').forEach((tr) => tr.addEventListener('click', () => { location.hash = tr.dataset.href; }));
    view.querySelector('#cf').addEventListener('submit', async (e) => {
      e.preventDefault();
      const saved = await A.run(() => A.saveCustomer(id, A.formData(e.target)), 'Customer saved');
      if (saved && !id) location.hash = `#/customers/${saved.id}`;
    });
    const del = view.querySelector('#c-del');
    if (del) del.addEventListener('click', async () => {
      if (!(await A.confirm('Delete this customer?', 'Their past orders stay, without the link to this profile.', { okLabel: 'Delete', danger: true }))) return;
      const ok = await A.run(() => A.q(A.sb.from('customers').delete().eq('id', id)), 'Customer deleted');
      if (ok !== undefined) location.hash = '#/customers';
    });
  }
})(window.CAM);
