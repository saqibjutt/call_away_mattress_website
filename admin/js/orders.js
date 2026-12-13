(function (CAM) {
  const A = CAM.admin;
  const PAGE = 50;
  const PAY_METHODS = ['cash', 'debit', 'credit', 'e-transfer', 'financing', 'cheque', 'gift-card', 'other'];
  A.PAY_METHODS = PAY_METHODS;
  const DELIVERY = { standard: 'Standard delivery', 'white-glove': 'White glove delivery', pickup: 'Store pickup', 'carry-out': 'Taken today', 'pickup-later': 'Pickup later', delivery: 'Delivery' };
  A.DELIVERY = DELIVERY;
  const custName = (c) => [c && c.firstName, c && c.lastName].filter(Boolean).join(' ');
  A.custName = custName;

  /* ---------- printable receipt (used by orders and POS) ---------- */
  A.printReceipt = async (o) => {
    const ref = await A.ref();
    const store = ref.settings.store || {};
    const pos = ref.settings.pos || {};
    let area = document.getElementById('print-area');
    if (!area) { area = document.createElement('div'); area.id = 'print-area'; document.body.append(area); }
    const sh = o.shipping || {};
    area.innerHTML = `<div class="receipt">
      <h2>${A.esc(store.name || 'Call Away Mattress')}</h2>
      <p>${A.esc(store.address || '')}<br>${A.esc([store.city, store.province, store.postal].filter(Boolean).join(' '))}<br>${A.esc(store.phone || '')}</p>
      <p><b>${o.channel === 'pos' ? 'Sales receipt' : 'Order'} ${A.esc(o.number)}</b><br>${A.date(o.createdAt || o.created_at)}</p>
      ${custName(o.customer) ? `<p>Customer: ${A.esc(custName(o.customer))}${o.customer.phone ? `<br>${A.esc(o.customer.phone)}` : ''}</p>` : ''}
      <table>${(o.items || []).map((i) => `<tr><td>${i.qty} × ${A.esc(i.name)} (${A.esc(i.sizeLabel || '')})${(i.optionsText || []).map((t) => `<br><small>${A.esc(t)}</small>`).join('')}${+i.discount ? `<br><small>Discount −${A.money(i.discount)}</small>` : ''}</td><td>${A.money(i.total)}</td></tr>`).join('')}</table>
      <table class="tot">
        <tr><td>Subtotal</td><td>${A.money(o.totals.subtotal)}</td></tr>
        ${+o.totals.discount ? `<tr><td>Discount</td><td>−${A.money(o.totals.discount)}</td></tr>` : ''}
        ${+o.totals.delivery ? `<tr><td>Delivery</td><td>${A.money(o.totals.delivery)}</td></tr>` : ''}
        ${(o.totals.taxes || []).map((t) => `<tr><td>${A.esc(t.label)}</td><td>${A.money(t.amount)}</td></tr>`).join('')}
        <tr class="big"><td>Total</td><td>${A.money(o.totals.total)}</td></tr>
        <tr><td>Paid</td><td>${A.money(o.totals.paid ?? o.amountPaid)}</td></tr>
        ${+o.totals.balance > 0.004 ? `<tr class="big"><td>Balance owing</td><td>${A.money(o.totals.balance)}</td></tr>` : ''}
      </table>
      <p>${A.esc(DELIVERY[o.delivery.method] || o.delivery.method)}${sh.address ? `<br>${A.esc(sh.address)}${sh.apt ? `, ${A.esc(sh.apt)}` : ''}, ${A.esc(sh.city || '')} ${A.esc(sh.province || '')} ${A.esc(sh.postal || '')}` : ''}</p>
      <p class="foot">${A.esc(pos.receiptFooter || 'Thank you!')}</p></div>`;
    window.print();
  };

  /* ---------- list ---------- */
  A.route('orders', async (view, [id]) => {
    if (id) return detail(view, id);
    const hq = A.hq();
    const state = { q: hq.get('q') || '', status: hq.get('status') || '', channel: '', page: 0, customer: hq.get('customer') || '' };
    view.innerHTML = `
      <div class="a-toolbar">
        <input type="search" placeholder="Order number, name or email" id="o-q" value="${A.esc(state.q)}">
        <select id="o-status"><option value="">All statuses</option><option value="open">Open (not completed)</option>${A.ORDER_STATUSES.map((s) => `<option value="${s}" ${state.status === s ? 'selected' : ''}>${A.label(s)}</option>`).join('')}</select>
        <select id="o-channel"><option value="">Website and store</option><option value="web">Website</option><option value="pos">In store (POS)</option></select>
        <span class="spacer"></span><a href="#/pos" class="btn btn-primary btn-sm">+ New sale</a>
      </div>
      <div class="a-card flush"><table class="a-table"><thead><tr><th>Order</th><th>Customer</th><th>Status</th><th>Payment</th><th>Fulfilment</th><th class="num">Total</th></tr></thead><tbody id="o-rows"></tbody></table></div>
      <div class="a-pager"><button class="btn btn-ghost btn-sm" id="o-prev">← Newer</button><span id="o-count" class="muted small"></span><button class="btn btn-ghost btn-sm" id="o-next">Older →</button></div>`;
    async function load() {
      const rowsEl = view.querySelector('#o-rows');
      rowsEl.innerHTML = '<tr><td colspan="6"><div class="a-loading"><span></span><span></span><span></span></div></td></tr>';
      let q = A.sb.from('orders').select('id,number,channel,status,payment_status,total,amount_paid,customer,delivery_method,created_at,is_test', { count: 'exact' })
        .order('created_at', { ascending: false }).range(state.page * PAGE, state.page * PAGE + PAGE - 1);
      if (state.status === 'open') q = q.in('status', ['pending', 'confirmed', 'processing', 'ready', 'out_for_delivery']);
      else if (state.status) q = q.eq('status', state.status);
      if (state.channel) q = q.eq('channel', state.channel);
      if (state.customer) q = q.eq('customer_id', state.customer);
      const s = state.q.replace(/[,()*%]/g, ' ').trim();
      if (s) q = q.or(`number.ilike.%${s}%,customer->>email.ilike.%${s}%,customer->>firstName.ilike.%${s}%,customer->>lastName.ilike.%${s}%,customer->>phone.ilike.%${s}%`);
      const { data, error, count } = await q;
      if (error) { rowsEl.innerHTML = `<tr><td colspan="6" class="muted">${A.esc(error.message)}</td></tr>`; return; }
      rowsEl.innerHTML = data.map((o) => `<tr class="click" data-id="${o.id}">
          <td><b>${A.esc(o.number)}</b>${o.is_test ? ' <span class="a-pill a-pill-warn">Test</span>' : ''}<div class="muted small">${A.date(o.created_at)}</div></td>
          <td>${A.esc(custName(o.customer) || 'Walk-in')}<div class="muted small">${A.esc(o.customer.email || o.customer.phone || '')}</div></td>
          <td>${A.pill(o.status)}</td><td>${A.pill(o.payment_status)}${+o.total - +o.amount_paid > 0.004 && o.amount_paid > 0 ? `<div class="muted small">owing ${A.money(o.total - o.amount_paid)}</div>` : ''}</td>
          <td>${A.pill(o.channel)} <span class="small">${A.esc(DELIVERY[o.delivery_method] || o.delivery_method)}</span></td>
          <td class="num"><b>${A.money(o.total)}</b></td></tr>`).join('') || '<tr><td colspan="6" class="muted center">No orders found.</td></tr>';
      rowsEl.querySelectorAll('tr[data-id]').forEach((tr) => tr.addEventListener('click', () => { location.hash = `#/orders/${tr.dataset.id}`; }));
      view.querySelector('#o-count').textContent = count ? `${state.page * PAGE + 1}–${Math.min(count, (state.page + 1) * PAGE)} of ${count}` : '';
      view.querySelector('#o-prev').disabled = state.page === 0;
      view.querySelector('#o-next').disabled = (state.page + 1) * PAGE >= (count || 0);
    }
    view.querySelector('#o-q').addEventListener('input', A.debounce((e) => { state.q = e.target.value; state.page = 0; load(); }, 300));
    view.querySelector('#o-status').addEventListener('change', (e) => { state.status = e.target.value; state.page = 0; load(); });
    view.querySelector('#o-channel').addEventListener('change', (e) => { state.channel = e.target.value; state.page = 0; load(); });
    view.querySelector('#o-prev').addEventListener('click', () => { state.page--; load(); });
    view.querySelector('#o-next').addEventListener('click', () => { state.page++; load(); });
    await load();
  });

  /* ---------- detail ---------- */
  async function detail(view, id) {
    const row = await A.q(A.sb.from('orders').select('*').eq('id', id).maybeSingle());
    if (!row) { view.innerHTML = '<div class="a-card a-empty"><h3>Order not found</h3><a href="#/orders" class="btn btn-dark">Back to orders</a></div>'; return; }
    const [items, payments, staff] = await Promise.all([
      A.q(A.sb.from('order_items').select('*').eq('order_id', id)),
      A.q(A.sb.from('payments').select('*').eq('order_id', id).order('created_at')),
      A.q(A.sb.from('profiles').select('id,email,full_name')),
    ]);
    const who = (uid) => { const s = staff.find((x) => x.id === uid); return s ? (s.full_name || s.email) : ''; };
    const o = {
      ...row, createdAt: row.created_at, customer: row.customer || {}, shipping: row.shipping || {},
      delivery: { method: row.delivery_method, removal: row.removal, window: row.delivery_window },
      items: items.map((i) => ({ name: i.product_name, sizeLabel: i.size_label, qty: i.qty, total: i.line_total, discount: i.discount, optionsText: i.options_text, unit: i.unit_price, sku: i.sku, product_id: i.product_id })),
      totals: { subtotal: row.subtotal, discount: row.discount, delivery: row.delivery_fee, taxes: row.taxes, tax: row.tax, total: row.total, paid: row.amount_paid, balance: row.total - row.amount_paid },
    };
    const sh = o.shipping;
    const balance = A.round2(row.total - row.amount_paid);
    const closed = ['cancelled', 'refunded'].includes(row.status);
    view.innerHTML = `
      <div class="a-toolbar">
        <a href="#/orders" class="link-btn">← Orders</a>
        <h2 class="a-h2">${A.esc(row.number)}</h2>${A.pill(row.status)} ${A.pill(row.payment_status)} ${A.pill(row.channel)}${row.is_test ? ' <span class="a-pill a-pill-warn">Test</span>' : ''}
        <span class="spacer"></span>
        <button class="btn btn-ghost btn-sm" id="o-print">Print receipt</button>
      </div>
      <div class="a-editor-grid">
        <div class="a-col">
          <section class="a-card"><h3>Items</h3>
            <table class="a-table compact"><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Unit</th><th class="num">Total</th></tr></thead><tbody>
            ${o.items.map((i) => `<tr><td><b>${A.esc(i.name)}</b> · ${A.esc(i.sizeLabel || '')}<div class="muted small">${A.esc(i.sku || '')}${(i.optionsText || []).map((t) => `<br>${A.esc(t)}`).join('')}${+i.discount ? `<br>Line discount −${A.money(i.discount)}` : ''}</div></td><td class="num">${i.qty}</td><td class="num">${A.money(i.unit)}</td><td class="num">${A.money(i.total)}</td></tr>`).join('')}
            </tbody></table>
            <div class="a-totals">
              <div><span>Subtotal</span><span>${A.money(row.subtotal)}</span></div>
              ${+row.discount ? `<div><span>Discount${row.promo_code ? ` (${A.esc(row.promo_code)})` : ''}${row.discount_reason ? ` · ${A.esc(row.discount_reason)}` : ''}</span><span>−${A.money(row.discount)}</span></div>` : ''}
              ${+row.delivery_fee || ['standard', 'white-glove', 'delivery'].includes(row.delivery_method) ? `<div><span>${A.esc(DELIVERY[row.delivery_method] || row.delivery_method)}${row.removal ? ' + old mattress removal' : ''}</span><span>${A.money(row.delivery_fee)}</span></div>` : ''}
              ${(row.taxes || []).map((t) => `<div><span>${A.esc(t.label)}</span><span>${A.money(t.amount)}</span></div>`).join('')}
              <div class="big"><span>Total</span><span>${A.money(row.total)}</span></div>
              <div><span>Paid</span><span>${A.money(row.amount_paid)}</span></div>
              ${balance > 0.004 ? `<div class="big owing"><span>Balance owing</span><span>${A.money(balance)}</span></div>` : ''}
            </div>
          </section>
          <section class="a-card"><div class="a-card-head"><h3>Payments</h3><div><button class="btn btn-ghost btn-sm" id="pay-add">Record payment</button> <button class="btn btn-ghost btn-sm" id="pay-refund">Refund</button></div></div>
            ${payments.length ? `<table class="a-table compact"><tbody>${payments.map((p) => `<tr><td>${A.date(p.created_at)}</td><td>${A.esc(A.label(p.method))}${p.reference ? ` <span class="muted">· ${A.esc(p.reference)}</span>` : ''}</td><td class="muted small">${A.esc(who(p.created_by))}</td><td class="num ${p.amount < 0 ? 'neg' : ''}">${A.money(p.amount)}</td></tr>`).join('')}</tbody></table>`
              : `<p class="muted">${row.channel === 'web' ? `No payment recorded yet. The shopper chose <b>${A.esc(A.label(row.payment_method || ''))}</b>${row.payment_ref ? ` ending ${A.esc(row.payment_ref)}` : ''}.` : 'No payments recorded.'}</p>`}
          </section>
          <section class="a-card"><h3>History</h3><ol class="a-timeline">
            ${(row.history || []).slice().reverse().map((h) => `<li><b>${h.status ? A.esc(A.label(h.status)) : 'Note'}</b> ${h.note ? `· ${A.esc(h.note)}` : ''}<div class="muted small">${A.date(h.at)}${h.by ? ` · ${A.esc(who(h.by))}` : ''}</div></li>`).join('')}
          </ol></section>
        </div>
        <div class="a-col side">
          <section class="a-card"><h3>Status</h3>
            <form id="st" class="a-form one">
              ${A.field('status', 'Change status to', row.status, { options: A.ORDER_STATUSES.map((s) => [s, A.label(s)]) })}
              ${A.field('note', 'Note (optional)', '')}
              <button class="btn btn-dark btn-sm">Update status</button>
              <small class="muted">Cancelling or refunding puts the items back in stock once.</small>
            </form>
          </section>
          <section class="a-card"><h3>Customer</h3>
            <p><b>${A.esc(custName(o.customer) || 'Walk-in')}</b><br>${o.customer.email ? `<a href="mailto:${A.esc(o.customer.email)}">${A.esc(o.customer.email)}</a><br>` : ''}${o.customer.phone ? `<a href="tel:${A.esc(o.customer.phone)}">${A.esc(o.customer.phone)}</a>` : ''}</p>
            ${row.customer_id ? `<a href="#/customers/${row.customer_id}" class="small">Customer profile →</a>` : ''}
          </section>
          <section class="a-card"><h3>Delivery</h3>
            <p>${A.esc(DELIVERY[row.delivery_method] || row.delivery_method)}${row.delivery_window ? ` · ${A.esc(row.delivery_window)}` : ''}${row.removal ? '<br>Old mattress removal' : ''}</p>
            ${sh.address ? `<p>${A.esc(sh.address)}${sh.apt ? `, ${A.esc(sh.apt)}` : ''}<br>${A.esc(sh.city || '')}, ${A.esc(sh.province || '')} ${A.esc(sh.postal || '')}</p>` : ''}
            ${row.notes ? `<p class="small"><b>Customer note:</b> ${A.esc(row.notes)}</p>` : ''}
            ${['standard', 'white-glove', 'delivery'].includes(row.delivery_method) ? `<div class="a-booked">${row.delivery_date
              ? `<b>Booked:</b> ${A.esc(new Date(row.delivery_date + 'T12:00').toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' }))}${row.delivery_slot ? `, ${A.esc(row.delivery_slot)}` : ''}${row.driver ? `<br>Crew: ${A.esc(row.driver)}` : ''}${row.delivery_notes ? `<br><span class="muted small">${A.esc(row.delivery_notes)}</span>` : ''}`
              : '<span class="muted">Not booked yet.</span>'}
              ${closed || row.status === 'completed' ? '' : `<button class="btn btn-ghost btn-sm" id="o-book">${row.delivery_date ? 'Change booking' : 'Book delivery'}</button>`}</div>` : ''}
          </section>
          <section class="a-card"><h3>Staff notes</h3>
            <textarea id="staff-notes" rows="3" placeholder="Only staff can see this">${A.esc(row.staff_notes || '')}</textarea>
            <button class="btn btn-ghost btn-sm" id="notes-save" style="margin-top:.5rem">Save notes</button>
          </section>
        </div>
      </div>`;

    const reload = () => A.go(location.hash);
    view.querySelector('#o-print').addEventListener('click', () => A.printReceipt(o));
    const book = view.querySelector('#o-book'); if (book) book.addEventListener('click', () => A.scheduleDialog(row, reload));
    view.querySelector('#st').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = A.formData(e.target);
      if (f.status === row.status && !f.note) return;
      if (['cancelled', 'refunded'].includes(f.status) && !closed
        && !(await A.confirm(`${A.label(f.status)} ${row.number}?`, 'The items go back into stock. Record any money returned with the Refund button.', { okLabel: A.label(f.status), danger: true }))) return;
      const ok = await A.run(() => A.rpc('update_order_status', { p_order: id, p_status: f.status, p_note: f.note }), 'Order updated');
      if (ok) reload();
    });
    const payDialog = (refund) => {
      const m = A.modal(refund ? 'Refund' : 'Record payment', `<form class="a-form" id="pf">
        ${A.field('amount', 'Amount', refund ? row.amount_paid : Math.max(0, balance).toFixed(2), { type: 'number', attrs: 'min="0.01" step="0.01" required' })}
        ${A.field('method', 'Method', 'debit', { options: PAY_METHODS.map((p) => [p, A.label(p)]) })}
        ${A.field('reference', 'Reference', '', { span: 2, hint: 'Optional: last 4 digits, transaction id or cheque number' })}
        <div class="a-actions span-2"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-dark">${refund ? 'Record refund' : 'Record payment'}</button></div></form>`);
      m.el.querySelector('#pf').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = A.formData(e.target);
        const ok = await A.run(() => A.rpc('record_payment', { p_order: id, p_method: f.method, p_amount: refund ? -Math.abs(f.amount) : Math.abs(f.amount), p_reference: f.reference }), refund ? 'Refund recorded' : 'Payment recorded');
        if (ok) { m.close(); reload(); }
      });
    };
    view.querySelector('#pay-add').addEventListener('click', () => payDialog(false));
    view.querySelector('#pay-refund').addEventListener('click', () => payDialog(true));
    view.querySelector('#notes-save').addEventListener('click', () => A.run(() => A.q(A.sb.from('orders').update({ staff_notes: view.querySelector('#staff-notes').value }).eq('id', id)), 'Notes saved'));
  }
})(window.CAM);
