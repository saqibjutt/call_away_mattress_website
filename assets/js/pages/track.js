(function (CAM) {
  const form = document.getElementById('track-form');
  const out = document.getElementById('track-result');
  const num = document.getElementById('t-number');
  const email = document.getElementById('t-email');
  if (CAM.qs('order')) num.value = CAM.qs('order');
  if (CAM.qs('email')) email.value = CAM.qs('email');

  const STEPS = ['pending', 'processing', 'out_for_delivery', 'completed'];
  const LABEL = { pending: 'Order received', confirmed: 'Confirmed', processing: 'Preparing', ready: 'Ready for pickup', out_for_delivery: 'Out for delivery', completed: 'Completed', cancelled: 'Cancelled', refunded: 'Refunded' };
  const step = (s) => ({ pending: 0, confirmed: 0, processing: 1, ready: 2, out_for_delivery: 2, completed: 3 }[s] ?? 0);
  const day = (d) => new Date(d + (String(d).length === 10 ? 'T12:00' : '')).toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' });

  function render(o) {
    const pickup = o.delivery.method === 'pickup';
    const closed = ['cancelled', 'refunded'].includes(o.status);
    const labels = ['Order received', 'Preparing', pickup ? 'Ready for pickup' : 'Out for delivery', pickup ? 'Picked up' : 'Delivered'];
    const when = o.delivery.date
      ? `<p><b>${pickup ? 'Pickup' : 'Delivery'} booked:</b> ${day(o.delivery.date)}${o.delivery.slot ? `, ${CAM.esc(o.delivery.slot)}` : ''}</p>`
      : (!closed && o.status !== 'completed' ? `<p class="muted">${pickup ? 'We will let you know when it is ready for pickup.' : 'We will call you to book a delivery date.'}</p>` : '');
    out.innerHTML = `<div class="card confirm" style="padding:2rem;text-align:left">
      <span class="eyebrow">${CAM.esc(o.number)} · placed ${new Date(o.createdAt).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric' })}</span>
      <h2 style="margin:.2rem 0 1rem">${CAM.esc(LABEL[o.status] || o.status)}${o.firstName ? `, ${CAM.esc(o.firstName)}` : ''}</h2>
      ${closed ? '<p class="muted">This order was cancelled. Please call us if you have questions.</p>'
        : `<div class="timeline">${labels.map((l, i) => `<div class="${i <= step(o.status) ? 'on' : ''}">${l}</div>`).join('')}</div>`}
      ${when}
      <div style="margin-top:1.2rem">${o.items.map((i) => `<div class="sum-row"><span>${i.qty} × ${CAM.esc(i.name)} (${CAM.esc(i.sizeLabel || '')})${(i.optionsText || []).length ? `<br><small class="muted">${i.optionsText.map(CAM.esc).join(' · ')}</small>` : ''}</span><span>${CAM.money(i.total)}</span></div>`).join('')}
        <div class="sum-row total"><span>Order total</span><span>${CAM.money(o.totals.total)}</span></div>
        ${o.totals.balance > 0.004 && o.totals.paid > 0 ? `<div class="sum-row"><span>Balance to pay</span><span>${CAM.money(o.totals.balance)}</span></div>` : ''}</div>
      <p class="small muted" style="margin-top:1.2rem">Questions? Call <a href="${CAM.telHref(CAM.setting('store.phone', '1-800-555-0199'))}">${CAM.esc(CAM.setting('store.phone', '1-800-555-0199'))}</a> and quote ${CAM.esc(o.number)}.</p>
    </div>`;
    CAM.reveal(out);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button'); btn.disabled = true; btn.textContent = 'Checking…';
    try { render(await CAM.api.trackOrder(num.value, email.value)); }
    catch (err) { out.innerHTML = `<div class="card empty" style="padding:2rem;text-align:center"><h3>Order not found</h3><p class="muted">${CAM.esc(err.message)}</p></div>`; }
    btn.disabled = false; btn.textContent = 'Track';
  });
  if (num.value && email.value) form.requestSubmit();
})(window.CAM);
