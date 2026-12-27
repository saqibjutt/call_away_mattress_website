(function (CAM) {
  const A = CAM.admin;
  const iso = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
  const today = () => iso(new Date());
  const addDays = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return iso(d); };
  const dayLabel = (s) => new Date(s + 'T12:00').toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' });
  const addr = (sh) => [sh.address, sh.apt].filter(Boolean).join(', ') + (sh.city ? `, ${sh.city} ${sh.province || ''} ${sh.postal || ''}` : '');

  /** Booking dialog, used here and on the order page. */
  A.scheduleDialog = async (order, onDone) => {
    const ref = await A.ref();
    const cfg = ref.settings.delivery || { slots: [], maxPerSlot: 4, drivers: [] };
    const m = A.modal(`Book delivery · ${order.number}`, `<form class="a-form" id="sch">
      ${A.field('date', 'Date', order.delivery_date || addDays(today(), 2), { type: 'date', attrs: `min="${today()}" required` })}
      ${A.field('slot', 'Time slot', order.delivery_slot || '', { options: [['', 'Any time'], ...(cfg.slots || []).map((s) => [s, s])] })}
      ${A.field('driver', 'Driver / crew', order.driver || '', { attrs: 'list="drivers"' })}
      <datalist id="drivers">${(cfg.drivers || []).map((d) => `<option value="${A.esc(d)}">`).join('')}</datalist>
      <div class="a-field" id="slot-load"><label>Booked that day</label><span class="muted small">…</span></div>
      ${A.field('note', 'Note for the crew', order.delivery_notes || '', { span: 2, attrs: 'placeholder="e.g. 3rd floor, no elevator"' })}
      ${order.delivery_window && order.delivery_window !== 'any' ? `<p class="span-2 small muted">Customer prefers: <b>${A.esc(A.label(order.delivery_window))}</b></p>` : ''}
      <div class="a-actions span-2">${order.delivery_date ? '<button type="button" class="btn btn-ghost danger" id="unbook">Remove booking</button>' : ''}<button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-dark">Save booking</button></div></form>`);
    const form = m.el.querySelector('#sch');
    const load = async () => {
      const rows = await A.q(A.sb.from('orders').select('id,delivery_slot').eq('delivery_date', form.date.value).neq('id', order.id).not('status', 'in', '(cancelled,refunded)'));
      const per = {}; rows.forEach((r) => { per[r.delivery_slot || 'Any time'] = (per[r.delivery_slot || 'Any time'] || 0) + 1; });
      m.el.querySelector('#slot-load span').innerHTML = rows.length ? Object.entries(per).map(([k, v]) => `${A.esc(k)}: <b>${v}</b>${cfg.maxPerSlot && v >= cfg.maxPerSlot ? ' (full)' : ''}`).join(' · ') : 'Nothing yet';
    };
    form.date.addEventListener('change', load); load();
    const save = async (date) => {
      const f = A.formData(form);
      const r = await A.run(() => A.rpc('schedule_delivery', { p_order: order.id, p_date: date, p_slot: date ? f.slot : null, p_driver: date ? f.driver : null, p_note: f.note }), date ? 'Delivery booked' : 'Booking removed');
      if (r) { m.close(); onDone && onDone(r); }
    };
    form.addEventListener('submit', (e) => { e.preventDefault(); save(form.date.value); });
    const un = m.el.querySelector('#unbook'); if (un) un.addEventListener('click', () => save(null));
  };

  function printRoute(date, list) {
    let area = document.getElementById('print-area');
    if (!area) { area = document.createElement('div'); area.id = 'print-area'; document.body.append(area); }
    area.innerHTML = `<div class="route"><h2>Deliveries · ${A.esc(dayLabel(date))}</h2>
      ${list.map((o, i) => `<div class="stop"><h3>${i + 1}. ${A.esc(o.delivery_slot || 'Any time')} · ${A.esc(o.number)}${o.driver ? ` · ${A.esc(o.driver)}` : ''}</h3>
        <p><b>${A.esc(A.custName(o.customer) || 'Customer')}</b> ${A.esc(o.customer.phone || '')}<br>${A.esc(addr(o.shipping))}</p>
        <ul>${o.items.map((it) => `<li>${it.qty} × ${A.esc(it.name)} (${A.esc(it.size || '')})${(it.options || []).length ? ` · ${it.options.map(A.esc).join(', ')}` : ''}</li>`).join('')}</ul>
        <p>${o.delivery_method === 'white-glove' ? 'White glove: carry in and set up. ' : ''}${o.removal ? '<b>Take away old mattress.</b> ' : ''}${o.balance > 0.004 ? `<b>Collect ${A.money(o.balance)}</b>` : 'Paid'}</p>
        ${o.delivery_notes || o.notes ? `<p>Note: ${A.esc([o.delivery_notes, o.notes].filter(Boolean).join(' / '))}</p>` : ''}
        <p class="sign">Received by: ______________________ Signature: ______________________</p></div>`).join('') || '<p>No deliveries.</p>'}</div>`;
    window.print();
  }

  function card(o) {
    return `<div class="dl-card" data-id="${o.id}">
      <div class="dl-top"><a href="#/orders/${o.id}"><b>${A.esc(o.number)}</b></a>${A.pill(o.status)}${o.delivery_slot ? `<span class="a-pill a-pill-info">${A.esc(o.delivery_slot)}</span>` : ''}</div>
      <div><b>${A.esc(A.custName(o.customer) || 'Customer')}</b> <span class="muted small">${A.esc(o.customer.phone || '')}</span></div>
      <div class="small muted">${A.esc(addr(o.shipping) || 'No address')}</div>
      <div class="small">${o.items.map((it) => `${it.qty} × ${A.esc(it.name)} ${A.esc(it.size || '')}`).join('<br>')}</div>
      <div class="dl-tags small">${o.delivery_method === 'white-glove' ? '<span>White glove</span>' : ''}${o.removal ? '<span>Removal</span>' : ''}${o.driver ? `<span>${A.esc(o.driver)}</span>` : ''}${o.balance > 0.004 ? `<span class="owe">Collect ${A.money(o.balance)}</span>` : ''}</div>
      <div class="dl-actions"><button class="btn btn-ghost btn-sm" data-act="book">${o.delivery_date ? 'Change' : 'Book'}</button>
        ${o.delivery_date && o.status !== 'out_for_delivery' ? '<button class="btn btn-ghost btn-sm" data-act="out">Out for delivery</button>' : ''}
        ${o.delivery_date ? '<button class="btn btn-dark btn-sm" data-act="done">Delivered</button>' : ''}</div></div>`;
  }

  A.route('deliveries', async (view) => {
    let start = A.hq().get('date') || today();
    async function draw() {
      const end = addDays(start, 6);
      const [unbooked, booked] = await Promise.all([
        A.q(A.sb.from('deliveries_view').select('*').is('delivery_date', null).neq('status', 'completed').order('created_at')),
        A.q(A.sb.from('deliveries_view').select('*').gte('delivery_date', start).lte('delivery_date', end).order('delivery_date').order('delivery_slot')),
      ]);
      const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
      view.innerHTML = `
        <div class="a-toolbar"><button class="btn btn-ghost btn-sm" id="d-prev">← Previous week</button><button class="btn btn-ghost btn-sm" id="d-today">This week</button><button class="btn btn-ghost btn-sm" id="d-next">Next week →</button>
          <span class="spacer"></span><span class="muted small">${A.esc(dayLabel(start))} to ${A.esc(dayLabel(end))}</span></div>
        <section class="a-card"><div class="a-card-head"><h3>Waiting to be booked (${unbooked.length})</h3></div>
          ${unbooked.length ? `<div class="dl-row">${unbooked.map(card).join('')}</div>` : '<p class="muted">Every delivery order has a date.</p>'}</section>
        <div class="dl-week">${days.map((d) => { const list = booked.filter((o) => o.delivery_date === d); return `<section class="a-card dl-day ${d === today() ? 'is-today' : ''}">
          <div class="a-card-head"><h3>${A.esc(dayLabel(d))} <span class="muted small">(${list.length})</span></h3>${list.length ? `<button class="link-btn small" data-print="${d}">Route sheet</button>` : ''}</div>
          ${list.map(card).join('') || '<p class="muted small">No deliveries.</p>'}</section>`; }).join('')}</div>`;
      const all = [...unbooked, ...booked];
      view.querySelector('#d-prev').addEventListener('click', () => { start = addDays(start, -7); draw(); });
      view.querySelector('#d-next').addEventListener('click', () => { start = addDays(start, 7); draw(); });
      view.querySelector('#d-today').addEventListener('click', () => { start = today(); draw(); });
      view.querySelectorAll('[data-print]').forEach((b) => b.addEventListener('click', () => printRoute(b.dataset.print, booked.filter((o) => o.delivery_date === b.dataset.print))));
      view.querySelectorAll('.dl-card [data-act]').forEach((b) => b.addEventListener('click', async () => {
        const o = all.find((x) => x.id === b.closest('.dl-card').dataset.id);
        if (b.dataset.act === 'book') return A.scheduleDialog(o, draw);
        if (b.dataset.act === 'done' && o.balance > 0.004 && !(await A.confirm('Mark as delivered?', `This order still has ${A.money(o.balance)} owing. Record the payment on the order page.`, { okLabel: 'Mark delivered' }))) return;
        const r = await A.run(() => A.rpc('update_order_status', { p_order: o.id, p_status: b.dataset.act === 'done' ? 'completed' : 'out_for_delivery', p_note: null }), b.dataset.act === 'done' ? 'Marked as delivered' : 'Marked out for delivery');
        if (r) draw();
      }));
    }
    await draw();
  });
})(window.CAM);
