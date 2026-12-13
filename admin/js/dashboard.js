(function (CAM) {
  const A = CAM.admin;

  function salesChart(days) {
    const W = 640, H = 200, padL = 52, padB = 26, padT = 12;
    const max = Math.max(100, ...days.map((d) => +d.sales));
    const nice = Math.pow(10, Math.floor(Math.log10(max)));
    const top = Math.ceil(max / nice) * nice;
    const bw = (W - padL) / days.length;
    const y = (v) => padT + (H - padT - padB) * (1 - v / top);
    const grid = [0, 0.5, 1].map((f) => `<line x1="${padL}" x2="${W}" y1="${y(top * f)}" y2="${y(top * f)}" class="grid"/><text x="${padL - 8}" y="${y(top * f) + 4}" text-anchor="end" class="axis">${A.money(top * f).replace('.00', '')}</text>`).join('');
    const bars = days.map((d, i) => {
      const x = padL + i * bw + 3, w = Math.max(4, bw - 6), h = Math.max(0, y(0) - y(+d.sales));
      const label = new Date(String(d.day).slice(0, 10) + 'T12:00').toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
      const r = Math.min(4, w / 2, h);
      const path = h > 0 ? `M${x},${y(0)} V${y(0) - h + r} Q${x},${y(0) - h} ${x + r},${y(0) - h} H${x + w - r} Q${x + w},${y(0) - h} ${x + w},${y(0) - h + r} V${y(0)} Z` : '';
      return `<g class="bar" data-tip="${A.esc(label)}: ${A.money(d.sales)} · ${d.orders} order${d.orders === 1 ? '' : 's'}">
        <rect x="${padL + i * bw}" y="${padT}" width="${bw}" height="${H - padT - padB}" fill="transparent"/>
        ${path ? `<path d="${path}"/>` : ''}
        ${(days.length - 1 - i) % Math.max(1, Math.ceil(days.length / 7)) ? '' : `<text x="${x + w / 2}" y="${H - 8}" text-anchor="middle" class="axis">${A.esc(label)}</text>`}</g>`;
    }).join('');
    return `<div class="a-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Sales for the last 14 days">${grid}${bars}</svg><div class="a-tip" hidden></div></div>`;
  }

  function bindTips(root) {
    root.querySelectorAll('.a-chart').forEach((c) => {
      const tip = c.querySelector('.a-tip');
      c.querySelectorAll('.bar').forEach((b) => {
        b.addEventListener('mouseenter', () => { tip.textContent = b.dataset.tip; tip.hidden = false; b.classList.add('on'); });
        b.addEventListener('mousemove', (e) => { const r = c.getBoundingClientRect(); tip.style.left = `${e.clientX - r.left}px`; tip.style.top = `${e.clientY - r.top - 12}px`; });
        b.addEventListener('mouseleave', () => { tip.hidden = true; b.classList.remove('on'); });
      });
    });
  }

  A.salesChart = salesChart;
  A.bindTips = bindTips;

  A.route('dashboard', async (view) => {
    const d = await A.rpc('admin_dashboard');
    const k = d.kpis;
    const tile = (label, value, sub) => `<div class="a-card a-kpi"><span>${label}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
    view.innerHTML = `
      <div class="a-kpis">
        ${tile('Sales today', A.money(k.salesToday), `${k.ordersToday} order${k.ordersToday === 1 ? '' : 's'}`)}
        ${tile('Last 7 days', A.money(k.sales7), `${k.orders7} orders`)}
        ${tile('Last 30 days', A.money(k.sales30), `Website ${A.money(k.webSales30)} · In store ${A.money(k.posSales30)}`)}
        ${tile('Open orders', k.openOrders, `${k.newOrders} new from the website`)}
        ${tile('Balance owing', A.money(k.balanceDue), 'Deposits still to collect')}
        ${tile('Stock on hand', `${d.inventory.units} units`, `${A.money(d.inventory.retailValue)} at retail · ${d.inventory.outOfStock} sizes out`)}
      </div>
      <div class="a-grid-2">
        <section class="a-card"><div class="a-card-head"><h3>Sales, last 14 days</h3><a href="#/orders" class="small">All orders →</a></div>${salesChart(d.byDay)}</section>
        <section class="a-card"><div class="a-card-head"><h3>Low stock</h3><a href="#/inventory?low=1" class="small">Inventory →</a></div>
          ${d.lowStock.length ? `<table class="a-table compact"><tbody>${d.lowStock.map((l) => `<tr><td>${A.esc(l.product)}<div class="muted small">${A.esc(l.size)} · ${A.esc(l.sku)}</div></td><td class="num"><span class="stock ${l.stock <= 0 ? 'out' : 'low'}">${l.stock}</span></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Everything is above its low-stock level.</p>'}
        </section>
      </div>
      <div class="a-grid-2">
        <section class="a-card"><div class="a-card-head"><h3>Recent orders</h3><a href="#/pos" class="btn btn-primary btn-sm">New sale</a></div>
          ${d.recentOrders.length ? `<table class="a-table compact"><tbody>${d.recentOrders.map((o) => `<tr class="click" data-href="#/orders/${o.id}"><td><b>${A.esc(o.number)}</b><div class="muted small">${A.esc(o.customer_name || 'Walk-in')} · ${A.date(o.created_at)}</div></td><td>${A.pill(o.status)}</td><td class="num">${A.money(o.total)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No orders yet. Website orders and in-store sales show up here.</p>'}
        </section>
        <section class="a-card"><div class="a-card-head"><h3>Top products, 30 days</h3></div>
          ${d.topProducts.length ? `<table class="a-table compact"><tbody>${d.topProducts.map((t) => `<tr><td>${A.esc(t.name)}</td><td class="num muted">${t.units} sold</td><td class="num">${A.money(t.revenue)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No sales in the last 30 days.</p>'}
        </section>
      </div>`;
    view.querySelectorAll('tr[data-href]').forEach((tr) => tr.addEventListener('click', () => { location.hash = tr.dataset.href; }));
    bindTips(view);
  });
})(window.CAM);
