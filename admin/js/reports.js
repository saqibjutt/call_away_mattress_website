(function (CAM) {
  const A = CAM.admin;
  const iso = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
  const PRESETS = {
    today: () => [iso(new Date()), iso(new Date())],
    '7': () => { const d = new Date(); d.setDate(d.getDate() - 6); return [iso(d), iso(new Date())]; },
    '30': () => { const d = new Date(); d.setDate(d.getDate() - 29); return [iso(d), iso(new Date())]; },
    month: () => { const d = new Date(); return [iso(new Date(d.getFullYear(), d.getMonth(), 1)), iso(d)]; },
    lastmonth: () => { const d = new Date(); return [iso(new Date(d.getFullYear(), d.getMonth() - 1, 1)), iso(new Date(d.getFullYear(), d.getMonth(), 0))]; },
    year: () => { const d = new Date(); return [iso(new Date(d.getFullYear(), 0, 1)), iso(d)]; },
  };

  function csv(name, rows, cols) {
    const esc = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const text = [cols.map((c) => c[1]).join(','), ...rows.map((r) => cols.map((c) => esc(r[c[0]])).join(','))].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = `${name}.csv`; a.click();
  }

  A.route('reports', async (view) => {
    let [from, to] = PRESETS['30']();
    async function draw() {
      const r = await A.rpc('sales_report', { p_from: from, p_to: to });
      const s = r.summary;
      const table = (key, title, cols) => {
        const rows = r[key] || [];
        return `<section class="a-card"><div class="a-card-head"><h3>${title}</h3>${rows.length ? `<button class="link-btn small" data-csv="${key}">CSV</button>` : ''}</div>
          ${rows.length ? `<table class="a-table compact"><thead><tr>${cols.map((c) => `<th class="${c[2] ? 'num' : ''}">${c[1]}</th>`).join('')}</tr></thead><tbody>
          ${rows.map((row) => `<tr>${cols.map((c) => `<td class="${c[2] ? 'num' : ''}">${c[2] === '$' ? A.money(row[c[0]]) : A.esc(c[0] === 'method' || c[0] === 'channel' ? A.label(row[c[0]] === 'pos' ? 'in store' : row[c[0]] === 'web' ? 'website' : row[c[0]]) : row[c[0]])}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p class="muted">No sales in this period.</p>'}</section>`;
      };
      const T = {
        byProduct: [['name', 'Product'], ['units', 'Units', 1], ['revenue', 'Sales', '$']],
        byCategory: [['category', 'Category'], ['units', 'Units', 1], ['revenue', 'Sales', '$']],
        bySize: [['size', 'Size'], ['units', 'Units', 1], ['revenue', 'Sales', '$']],
        byChannel: [['channel', 'Channel'], ['orders', 'Orders', 1], ['total', 'Total', '$']],
        byPayment: [['method', 'Method'], ['count', 'Payments', 1], ['amount', 'Amount', '$']],
        byStaff: [['staff', 'Sold by'], ['orders', 'Orders', 1], ['total', 'Total', '$']],
        taxByProvince: [['province', 'Province'], ['tax', 'Tax'], ['orders', 'Orders', 1], ['amount', 'Collected', '$']],
        byDay: [['day', 'Day'], ['orders', 'Orders', 1], ['sales', 'Sales', '$']],
      };
      view.innerHTML = `
        <div class="a-toolbar">
          <div class="a-tabs" style="margin:0">${[['today', 'Today'], ['7', '7 days'], ['30', '30 days'], ['month', 'This month'], ['lastmonth', 'Last month'], ['year', 'This year']].map(([k, l]) => `<button data-p="${k}" class="${PRESETS[k]().join() === [from, to].join() ? 'on' : ''}">${l}</button>`).join('')}</div>
          <span class="spacer"></span>
          <input type="date" id="r-from" value="${from}"> to <input type="date" id="r-to" value="${to}"><button class="btn btn-ghost btn-sm" id="r-go">Show</button>
        </div>
        <div class="a-kpis">
          ${[['Sales (incl. tax)', A.money(s.total), `${s.orders} orders · average ${A.money(s.average)}`], ['Before tax', A.money(s.subtotal - s.discounts + s.delivery), `Products ${A.money(s.subtotal)} · delivery ${A.money(s.delivery)}`],
             ['Discounts given', A.money(s.discounts), ''], ['Sales tax collected', A.money(s.tax), 'See tax by province below'], ['Paid', A.money(s.paid), `Owing ${A.money(s.owing)}`]]
            .map(([l, v, sub]) => `<div class="a-card a-kpi"><span>${l}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`).join('')}
        </div>
        <section class="a-card"><div class="a-card-head"><h3>Sales by day</h3><button class="link-btn small" data-csv="byDay">CSV</button></div>${r.byDay.length <= 62 ? A.salesChart(r.byDay) : '<p class="muted small">Chart shows up to 62 days. Download the CSV for the full list.</p>'}</section>
        <div class="a-grid-2">${table('byProduct', 'By product', T.byProduct)}${table('byCategory', 'By category', T.byCategory)}</div>
        <div class="a-grid-2">${table('byPayment', 'By payment method', T.byPayment)}${table('taxByProvince', 'Sales tax by province', T.taxByProvince)}</div>
        <div class="a-grid-2">${table('byStaff', 'By staff member', T.byStaff)}${table('bySize', 'By size', T.bySize)}</div>
        <div class="a-grid-2">${table('byChannel', 'Website vs in store', T.byChannel)}<div></div></div>
        <p class="muted small">Cancelled and refunded orders are left out. Payments are counted on the day they were taken.</p>`;
      A.bindTips(view);
      view.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => { [from, to] = PRESETS[b.dataset.p](); draw(); }));
      view.querySelector('#r-go').addEventListener('click', () => {
        const f = view.querySelector('#r-from').value, t = view.querySelector('#r-to').value;
        if (!f || !t || f > t) { A.toast('Pick a start date before the end date.', 'error'); return; }
        from = f; to = t; draw();
      });
      view.querySelectorAll('[data-csv]').forEach((b) => b.addEventListener('click', () => csv(`${b.dataset.csv}-${from}-to-${to}`, r[b.dataset.csv], T[b.dataset.csv])));
    }
    await draw();
  });
})(window.CAM);
