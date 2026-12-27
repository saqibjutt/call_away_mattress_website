(function (CAM) {
  const A = CAM.admin;
  const REASONS = { initial: 'Opening stock', restock: 'Delivery received', sale: 'Website sale', pos_sale: 'In-store sale', adjustment: 'Adjustment', damage: 'Damaged / written off', return: 'Customer return', cancel: 'Order cancelled', count: 'Stock count', transfer: 'Transfer' };
  A.REASONS = REASONS;

  /** Modal to change stock for one variant. mode: receive | adjust | count */
  A.stockDialog = (row, mode, onDone) => {
    const title = { receive: 'Receive stock', adjust: 'Adjust stock', count: 'Record a stock count' }[mode];
    const m = A.modal(title, `
      <p><b>${A.esc(row.product_name)}</b> · ${A.esc(row.size_label)} <span class="muted">(${A.esc(row.sku)})</span><br>On hand now: <b>${row.stock_qty}</b></p>
      <form class="a-form" id="sd">
        ${mode === 'count' ? A.field('qty', 'Counted quantity', row.stock_qty, { type: 'number', attrs: 'min="0" required' })
          : A.field('qty', mode === 'receive' ? 'Units received' : 'Change (+ adds, − removes)', mode === 'receive' ? 1 : '', { type: 'number', attrs: `${mode === 'receive' ? 'min="1"' : ''} required` })}
        ${mode === 'adjust' ? A.field('reason', 'Reason', 'adjustment', { options: [['adjustment', 'Adjustment'], ['damage', 'Damaged / written off'], ['return', 'Customer return'], ['transfer', 'Transfer']] }) : ''}
        ${A.field('note', 'Note', '', { span: 2, hint: mode === 'receive' ? 'e.g. supplier invoice or PO number' : '' })}
        <div class="a-actions span-2"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-dark">Save</button></div>
      </form>`);
    m.el.querySelector('#sd').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = A.formData(e.target);
      const btn = e.target.querySelector('.btn-dark'); A.busy(btn, true);
      const r = await A.run(() => (mode === 'count'
        ? A.rpc('set_stock_count', { p_variant: row.variant_id, p_qty: f.qty, p_note: f.note })
        : A.rpc('adjust_stock', { p_variant: row.variant_id, p_change: f.qty, p_reason: mode === 'receive' ? 'restock' : f.reason, p_note: f.note })), 'Stock updated');
      A.busy(btn, false);
      if (r !== undefined) { m.close(); onDone && onDone(r); }
    });
  };

  A.historyDialog = async (row) => {
    const m = A.modal(`Stock history · ${row.product_name} ${row.size_label}`, '<div class="a-loading"><span></span><span></span><span></span></div>', { wide: true });
    const list = await A.q(A.sb.from('stock_movements').select('*, orders(number)').eq('variant_id', row.variant_id).order('created_at', { ascending: false }).limit(100));
    m.el.querySelector('.a-modal-body').innerHTML = list.length ? `<table class="a-table compact"><thead><tr><th>When</th><th>What</th><th class="num">Change</th><th class="num">After</th><th>Note</th></tr></thead><tbody>
      ${list.map((s) => `<tr><td>${A.date(s.created_at)}</td><td>${A.esc(REASONS[s.reason] || s.reason)}</td><td class="num ${s.change < 0 ? 'neg' : 'plus'}">${s.change > 0 ? '+' : ''}${s.change}</td><td class="num">${s.qty_after}</td><td>${s.orders ? `<a href="#/orders/${s.order_id}">${A.esc(s.orders.number)}</a> ` : ''}${A.esc(s.note || '')}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No movements yet.</p>';
    m.el.querySelectorAll('a[href^="#/orders"]').forEach((a) => a.addEventListener('click', () => m.close()));
  };

  A.route('inventory', async (view) => {
    const hq = A.hq();
    const state = { q: '', type: '', low: hq.get('low') === '1', tab: 'stock' };
    let rows = [];
    view.innerHTML = `
      <div class="a-tabs"><button data-tab="stock" class="on">Stock on hand</button><button data-tab="log">Movement log</button></div>
      <div id="inv-body"></div>`;
    const body = view.querySelector('#inv-body');

    async function loadStock() {
      rows = await A.q(A.sb.from('inventory_view').select('*').order('product_name').order('size_sort'));
    }
    function drawStock() {
      const list = rows.filter((r) => r.variant_active && (!state.type || r.product_type === state.type) && (!state.low || r.is_low)
        && (!state.q || `${r.product_name} ${r.sku} ${r.size_label} ${r.barcode || ''}`.toLowerCase().includes(state.q.toLowerCase())));
      const units = list.reduce((n, r) => n + Math.max(0, r.stock_qty), 0);
      const value = list.reduce((n, r) => n + Math.max(0, r.stock_qty) * +r.price, 0);
      const cost = list.reduce((n, r) => n + Math.max(0, r.stock_qty) * (+r.cost || 0), 0);
      body.querySelector('#inv-sum').innerHTML = `<b>${list.length}</b> items · <b>${units}</b> units · ${A.money(value)} at retail${cost ? ` · ${A.money(cost)} at cost` : ''}`;
      body.querySelector('#inv-rows').innerHTML = list.map((r) => `<tr data-v="${r.variant_id}">
        <td><b>${A.esc(r.product_name)}</b>${r.product_active ? '' : ' <span class="a-pill a-pill-muted">Hidden</span>'}<div class="muted small">${A.esc(r.sku)}${r.barcode ? ` · ${A.esc(r.barcode)}` : ''}</div></td>
        <td>${A.esc(r.size_label)}</td><td class="num">${A.money(r.price)}</td>
        <td class="num"><span class="stock ${r.stock_qty <= 0 ? 'out' : r.is_low ? 'low' : ''}">${r.stock_qty}</span><div class="muted small">low at ${r.low_stock_threshold}</div></td>
        <td class="actions"><button class="btn btn-ghost btn-sm" data-act="receive">Receive</button><button class="btn btn-ghost btn-sm" data-act="adjust">Adjust</button><button class="btn btn-ghost btn-sm" data-act="count">Count</button><button class="link-btn small" data-act="history">History</button></td></tr>`).join('')
        || '<tr><td colspan="5" class="muted center">Nothing matches.</td></tr>';
      body.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
        const row = rows.find((r) => r.variant_id === b.closest('tr').dataset.v);
        if (b.dataset.act === 'history') A.historyDialog(row);
        else A.stockDialog(row, b.dataset.act, async () => { await loadStock(); drawStock(); });
      }));
    }
    async function showStock() {
      body.innerHTML = `<div class="a-toolbar">
          <input type="search" placeholder="Search product, size, SKU or barcode" id="i-q" value="${A.esc(state.q)}">
          <select id="i-type"><option value="">All types</option><option value="mattress">Mattresses</option><option value="bed">Beds</option><option value="bedding">Bedding</option></select>
          <label class="a-check"><input type="checkbox" id="i-low" ${state.low ? 'checked' : ''}> Low stock only</label>
          <span class="spacer"></span><span class="muted small" id="inv-sum"></span>
        </div>
        <div class="a-card flush"><table class="a-table"><thead><tr><th>Product</th><th>Size</th><th class="num">Price</th><th class="num">On hand</th><th></th></tr></thead><tbody id="inv-rows"><tr><td colspan="5"><div class="a-loading"><span></span><span></span><span></span></div></td></tr></tbody></table></div>`;
      body.querySelector('#i-q').addEventListener('input', A.debounce((e) => { state.q = e.target.value; drawStock(); }, 150));
      body.querySelector('#i-type').addEventListener('change', (e) => { state.type = e.target.value; drawStock(); });
      body.querySelector('#i-low').addEventListener('change', (e) => { state.low = e.target.checked; drawStock(); });
      await loadStock(); drawStock();
    }
    async function showLog() {
      body.innerHTML = '<div class="a-loading"><span></span><span></span><span></span></div>';
      const log = await A.q(A.sb.from('stock_movements').select('*, orders(number), product_variants(sku, product_id, products(name), sizes(label))').order('created_at', { ascending: false }).limit(200));
      body.innerHTML = `<div class="a-card flush"><table class="a-table compact"><thead><tr><th>When</th><th>Item</th><th>What</th><th class="num">Change</th><th class="num">After</th><th>Note</th></tr></thead><tbody>
        ${log.map((s) => { const v = s.product_variants || {}; return `<tr><td class="nowrap">${A.date(s.created_at)}</td><td>${A.esc(v.products ? v.products.name : '')} <span class="muted">${A.esc(v.sizes ? v.sizes.label : '')}</span></td>
          <td>${A.esc(REASONS[s.reason] || s.reason)}</td><td class="num ${s.change < 0 ? 'neg' : 'plus'}">${s.change > 0 ? '+' : ''}${s.change}</td><td class="num">${s.qty_after}</td>
          <td>${s.orders ? `<a href="#/orders/${s.order_id}">${A.esc(s.orders.number)}</a> ` : ''}${A.esc(s.note || '')}</td></tr>`; }).join('') || '<tr><td colspan="6" class="muted center">No stock movements yet.</td></tr>'}
        </tbody></table></div><p class="muted small">Latest 200 movements. Every sale, cancellation, delivery, adjustment and count is recorded.</p>`;
    }
    view.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
      view.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('on', x === b));
      state.tab = b.dataset.tab; if (state.tab === 'log') showLog(); else showStock();
    }));
    await showStock();
  });
})(window.CAM);
