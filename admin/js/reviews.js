(function (CAM) {
  const A = CAM.admin;
  A.route('reviews', async (view) => {
    let status = A.hq().get('status') || 'pending';
    async function draw() {
      const [rows, products] = await Promise.all([
        A.q(A.sb.from('product_reviews').select('*').eq('status', status).order('created_at', { ascending: false }).limit(200)),
        A.q(A.sb.from('products').select('id,name')),
      ]);
      const pname = (id) => (products.find((p) => p.id === id) || {}).name || id;
      view.innerHTML = `<div class="a-toolbar"><div class="a-tabs" style="margin:0">${['pending', 'approved', 'rejected'].map((s) => `<button data-s="${s}" class="${s === status ? 'on' : ''}">${A.label(s)}</button>`).join('')}</div>
        <span class="spacer"></span><span class="muted small">Approved reviews show on the product page and set its star rating.</span></div>
        ${rows.map((r) => `<section class="a-card rv-admin" data-id="${r.id}">
          <div class="a-card-head"><div><b>${'★'.repeat(r.rating)}<span class="muted">${'★'.repeat(5 - r.rating)}</span></b> · <a href="../product.html?id=${encodeURIComponent(r.product_id)}#reviews" target="_blank" rel="noopener">${A.esc(pname(r.product_id))}</a>
            ${r.verified ? '<span class="a-pill a-pill-ok">Verified buyer</span>' : ''}</div><span class="muted small">${A.date(r.created_at)}</span></div>
          ${r.title ? `<h4 style="text-transform:none;letter-spacing:0;color:var(--ink);font-size:1rem;margin:.2rem 0">${A.esc(r.title)}</h4>` : ''}
          <p style="white-space:pre-line">${A.esc(r.body)}</p>
          <p class="muted small">${A.esc(r.name)}${r.location ? ` · ${A.esc(r.location)}` : ''}${r.email ? ` · ${A.esc(r.email)}` : ''}${r.order_number ? ` · order ${A.esc(r.order_number)}` : ''}</p>
          <div class="a-field"><label>Public reply (optional)</label><textarea rows="2" data-reply>${A.esc(r.reply || '')}</textarea></div>
          <div class="a-actions"><button class="btn btn-ghost btn-sm danger" data-do="delete">Delete</button>
            ${status !== 'rejected' ? '<button class="btn btn-ghost btn-sm" data-do="rejected">Reject</button>' : ''}
            ${status === 'approved' ? '<button class="btn btn-ghost btn-sm" data-do="approved">Save reply</button>' : '<button class="btn btn-dark btn-sm" data-do="approved">Approve</button>'}</div>
        </section>`).join('') || `<div class="a-card a-empty"><p class="muted">No ${status} reviews.</p></div>`}`;
      view.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => { status = b.dataset.s; draw(); }));
      view.querySelectorAll('[data-do]').forEach((b) => b.addEventListener('click', async () => {
        const card = b.closest('[data-id]'); const id = card.dataset.id;
        if (b.dataset.do === 'delete') {
          if (!(await A.confirm('Delete this review?', 'It is removed for good.', { okLabel: 'Delete', danger: true }))) return;
          if (await A.run(() => A.q(A.sb.from('product_reviews').delete().eq('id', id)), 'Review deleted') !== undefined) draw();
          return;
        }
        const ok = await A.run(() => A.q(A.sb.from('product_reviews').update({ status: b.dataset.do, reply: card.querySelector('[data-reply]').value.trim() || null }).eq('id', id)),
          b.dataset.do === 'approved' ? 'Review published' : 'Review rejected');
        if (ok !== undefined) draw();
      }));
    }
    await draw();
  });
})(window.CAM);
