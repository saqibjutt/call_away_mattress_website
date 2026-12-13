/* Printable receipt shared by the website order confirmation, admin orders and the POS.
   CAM.receipt.print(order, { store, footer, format: 'letter' | 'thermal', cashGiven })
   `order` is the shape returned by _order_json (number, createdAt, items, totals, payments, ...). */
(function (CAM) {
  const BASE = ((document.currentScript && document.currentScript.src) || '').replace(/js\/receipt\.js.*$/, '');
  const LOGO = BASE + 'img/brand/logo.png';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => (+n || 0).toLocaleString('en-CA', { style: 'currency', currency: 'CAD' });
  const neg = (n) => `−${money(Math.abs(+n || 0))}`;
  const name = (c) => [c && c.firstName, c && c.lastName].filter(Boolean).join(' ');
  const PAY = { card: 'Card', credit: 'Credit card', debit: 'Debit', cash: 'Cash', paypal: 'PayPal', interac: 'Interac e-Transfer', 'e-transfer': 'Interac e-Transfer',
    financing: 'Financing', cheque: 'Cheque', 'gift-card': 'Gift card', pay_later: 'Pay in store / on delivery', other: 'Other' };
  const FULFIL = { standard: 'Standard delivery', 'white-glove': 'White glove delivery', pickup: 'Store pickup', 'carry-out': 'Taken today',
    'pickup-later': 'Pickup later', delivery: 'Delivery' };
  const PSTATUS = { paid: 'Paid in full', partially_paid: 'Partly paid', unpaid: 'Not paid', refunded: 'Refunded' };
  const dt = (d, withTime = true) => {
    const x = new Date(d || Date.now());
    return x.toLocaleString('en-CA', { year: 'numeric', month: 'short', day: 'numeric', ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}) });
  };

  function html(o, opts = {}) {
    const st = opts.store || {};
    const thermal = opts.format === 'thermal';
    const t = o.totals || {};
    const paid = +(t.paid ?? o.amountPaid ?? 0);
    const total = +t.total || 0;
    const balance = Math.round((total - paid) * 100) / 100;
    const c = o.customer || {};
    const sh = o.shipping || {};
    const dl = o.delivery || {};
    const isPos = o.channel === 'pos';
    const title = o.status === 'refunded' ? 'Refund receipt' : balance > 0.004 && paid <= 0 ? 'Order summary' : isPos ? 'Sales receipt' : 'Order receipt';
    const addrLine = [st.address].filter(Boolean).join('');
    const cityLine = [st.city, st.province, st.postal].filter(Boolean).join(' ');
    const shipTo = sh.address ? [`${esc(sh.address)}${sh.apt ? `, ${esc(sh.apt)}` : ''}`, esc([sh.city, sh.province, sh.postal].filter(Boolean).join(' '))] : [];
    const showShip = dl.method && !['pickup', 'carry-out', 'pickup-later'].includes(dl.method) && shipTo.length;
    const fee = +t.delivery || 0;
    const items = o.items || [];
    const payments = (o.payments || []).filter((p) => +p.amount);
    const hasDisc = items.some((i) => +i.discount);
    const logo = `<img class="rc-logo" src="${LOGO}" alt="Call Away Mattress">`;

    const itemRows = items.map((i) => {
      const unit = +i.unit || (+i.total + (+i.discount || 0)) / (+i.qty || 1);
      const meta = [i.sizeLabel, ...(i.optionsText || [])].filter(Boolean).map(esc).join(' · ');
      if (thermal) {
        return `<div class="rc-item"><div class="rc-item-name">${esc(i.name)}</div>
          ${meta ? `<div class="rc-sub">${meta}</div>` : ''}
          <div class="rc-row"><span>${i.qty} × ${money(unit)}</span><span>${money(+i.total)}</span></div>
          ${+i.discount ? `<div class="rc-row rc-sub"><span>Item discount</span><span>${neg(i.discount)}</span></div>` : ''}</div>`;
      }
      return `<tr><td><b>${esc(i.name)}</b>${meta ? `<div class="rc-sub">${meta}</div>` : ''}${i.sku ? `<div class="rc-sub">SKU ${esc(i.sku)}</div>` : ''}</td>
        <td class="n">${i.qty}</td><td class="n">${money(unit)}</td>${hasDisc ? `<td class="n">${+i.discount ? neg(i.discount) : ''}</td>` : ''}<td class="n">${money(+i.total)}</td></tr>`;
    }).join('');

    const totRows = [
      ['Subtotal', money(t.subtotal)],
      +t.discount ? [`Discount${o.promoCode ? ` (${esc(o.promoCode)})` : ''}`, neg(t.discount)] : null,
      fee ? [`Delivery${dl.removal ? ' and mattress removal' : ''}`, money(fee)] : null,
      ...(t.taxes || []).filter((x) => +x.amount).map((x) => [esc(x.label), money(x.amount)]),
      !(t.taxes || []).some((x) => +x.amount) ? ['Tax', money(0)] : null,
    ].filter(Boolean);

    const payRows = payments.length
      ? payments.map((p) => [`${+p.amount < 0 ? 'Refund' : 'Payment'}: ${esc(PAY[p.method] || p.method)}${p.reference || (!thermal && p.at) ? `<div class="rc-sub">${[p.reference, !thermal && p.at ? dt(p.at, false) : ''].filter(Boolean).map(esc).join(' · ')}</div>` : ''}`, +p.amount < 0 ? neg(p.amount) : money(p.amount)])
      : paid ? [['Paid', money(paid)]] : [];
    const change = opts.cashGiven && opts.cashGiven > 0 ? opts.cashGiven : 0;

    const status = PSTATUS[o.paymentStatus || o.payment_status] || '';
    const method = (o.payment && o.payment.method) || o.payment_method;
    const dueNote = balance > 0.004
      ? (method === 'interac' ? `Payment due by Interac e-Transfer${opts.interacEmail ? ` to ${esc(opts.interacEmail)}` : ''}. Include order ${esc(o.number)} in the message.`
        : method === 'financing' ? 'Financing to be arranged before delivery.'
          : isPos ? 'Balance due on pickup or delivery.' : 'Balance due before pickup or delivery.')
      : '';

    const row = ([l, r], cls = '') => (thermal ? `<div class="rc-row ${cls}"><span>${l}</span><span>${r}</span></div>` : `<tr class="${cls}"><td>${l}</td><td class="n">${r}</td></tr>`);
    const wrap = (rows) => (thermal ? rows : `<table class="rc-tot">${rows}</table>`);

    return `<div class="rc ${thermal ? 'rc-thermal' : 'rc-letter'}">
      ${o.isTest || o.is_test ? '<div class="rc-flag">Test order · no money was charged</div>' : ''}
      ${['cancelled'].includes(o.status) ? '<div class="rc-flag">This order was cancelled</div>' : ''}
      <header class="rc-head">
        <div class="rc-brand">${logo}<div><div class="rc-store">${esc(st.legalName || st.name || 'Call Away Mattress & Furniture Inc.')}</div>
          <div class="rc-sub">${[esc(addrLine), esc(cityLine)].filter(Boolean).join(thermal ? '<br>' : ', ')}</div>
          <div class="rc-sub">${[st.phone, st.email].filter(Boolean).map(esc).join(' · ')}</div></div></div>
        <div class="rc-doc"><div class="rc-title">${title}</div>
          <div><span class="rc-k">No.</span> <b>${esc(o.number)}</b></div>
          <div><span class="rc-k">Date</span> ${dt(o.createdAt || o.created_at)}</div>
          ${status ? `<div><span class="rc-k">Payment</span> ${status}</div>` : ''}</div>
      </header>

      <section class="rc-parties">
        <div><div class="rc-h">${isPos ? 'Customer' : 'Bill to'}</div>
          ${name(c) ? `<b>${esc(name(c))}</b><br>` : (isPos ? 'Walk-in customer<br>' : '')}${c.email ? `${esc(c.email)}<br>` : ''}${c.phone ? esc(c.phone) : ''}</div>
        <div><div class="rc-h">${showShip ? 'Deliver to' : 'Fulfilment'}</div>
          ${showShip ? `${name(c) ? `${esc(name(c))}<br>` : ''}${shipTo.join('<br>')}<br>` : ''}${esc(FULFIL[dl.method] || dl.method || '')}${dl.date ? `<br>Booked: ${dt(dl.date + 'T12:00', false)}${dl.slot ? `, ${esc(dl.slot)}` : ''}` : ''}
          ${dl.method === 'pickup' || dl.method === 'pickup-later' ? `<br>${esc(addrLine)}${cityLine ? `, ${esc(cityLine)}` : ''}` : ''}</div>
      </section>

      ${thermal ? `<div class="rc-items">${itemRows}</div>` : `<table class="rc-items"><thead><tr><th>Item</th><th class="n">Qty</th><th class="n">Unit price</th>${hasDisc ? '<th class="n">Discount</th>' : ''}<th class="n">Amount</th></tr></thead><tbody>${itemRows}</tbody></table>`}

      <section class="rc-sum">
        ${wrap(totRows.map((r) => row(r)).join('') + row(['Total (CAD)', money(total)], 'rc-grand'))}
        ${payRows.length || balance > 0.004 ? wrap(payRows.map((r) => row(r)).join('')
          + (change ? row(['Cash tendered', money(change)]) : '')
          + (opts.changeDue ? row(['Change', money(opts.changeDue)]) : '')
          + row([balance > 0.004 ? 'Balance owing' : 'Balance', money(Math.max(0, balance))], balance > 0.004 ? 'rc-grand rc-owing' : 'rc-strong')) : ''}
        ${dueNote ? `<p class="rc-note">${dueNote}</p>` : ''}
      </section>

      <footer class="rc-foot">
        ${opts.footer ? `<p>${esc(opts.footer)}</p>` : '<p>Thank you for shopping with us.</p>'}
        ${st.taxNumber ? `<p class="rc-sub">GST/HST registration no. ${esc(st.taxNumber)}</p>` : ''}
        <p class="rc-sub">${[st.website, st.hours].filter(Boolean).map(esc).join(' · ')}</p>
      </footer>
    </div>`;
  }

  function print(o, opts = {}) {
    let area = document.getElementById('rc-print');
    if (!area) { area = document.createElement('div'); area.id = 'rc-print'; document.body.append(area); }
    area.innerHTML = html(o, opts);
    let page = document.getElementById('rc-page');
    if (!page) { page = document.createElement('style'); page.id = 'rc-page'; document.head.append(page); }
    page.textContent = opts.format === 'thermal' ? '@page { size: 80mm auto; margin: 3mm; }' : '@page { size: auto; margin: 14mm; }';
    document.body.classList.add('rc-printing');
    const done = () => { document.body.classList.remove('rc-printing'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    const img = area.querySelector('img');
    const go = () => setTimeout(() => window.print(), 30);
    if (img && !img.complete) { img.addEventListener('load', go, { once: true }); img.addEventListener('error', go, { once: true }); } else go();
  }

  CAM.receipt = { html, print };
})(window.CAM = window.CAM || {});
