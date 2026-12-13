(async function (CAM) {
  const products = await CAM.api.getProducts();
  const byId = (id) => products.find((p) => p.id === id);

  document.getElementById('hero-svg').innerHTML = CAM.productArt(byId('haven-upholstered'));
  document.getElementById('cat-mattress-art').innerHTML = CAM.productArt(byId('cloud-nine-hybrid'));
  document.getElementById('cat-bed-art').innerHTML = CAM.productArt(byId('oakridge-platform'));

  const featured = ['cloud-nine-hybrid', 'maple-latex-natural', 'oakridge-platform', 'stowaway-storage'].map(byId);
  document.getElementById('featured').innerHTML = featured.map(CAM.productCard).join('');

  // Review stars
  document.querySelectorAll('.reviews .card').forEach((c) => { c.innerHTML = c.innerHTML.replace('${stars}', CAM.stars(5)); });

  // Size visual, scaled to real dimensions
  const meta = await CAM.api.getCatalogMeta();
  document.getElementById('size-visual').innerHTML = meta.sizes.map((s) => {
    const k = 1.25;
    return `<a class="size-box" href="shop.html?size=${s.id}" style="text-decoration:none;color:inherit">
      <div class="shape" style="width:${s.inches[0] * k}px;height:${s.inches[1] * k}px"></div>
      <b>${s.label}</b><span class="muted">${s.inches[0]} × ${s.inches[1]} in</span></a>`;
  }).join('');

  CAM.reveal();

  // Firmness finder
  const result = document.getElementById('finder-result');
  document.querySelectorAll('.finder-opt').forEach((btn) => btn.addEventListener('click', () => {
    document.querySelectorAll('.finder-opt').forEach((b) => b.setAttribute('aria-pressed', b === btn));
    const target = +btn.dataset.firm;
    const pick = products.filter((p) => p.type === 'mattress')
      .sort((a, b) => Math.abs(a.firmness - target) - Math.abs(b.firmness - target) || b.rating - a.rating)[0];
    result.innerHTML = `<div class="small muted">We recommend a <b>${pick.firmnessLabel.toLowerCase()}</b> feel, around ${target}/10</div>
      <div class="firm-scale">${Array.from({ length: 10 }, (_, i) => `<i class="${i < target ? 'on' : ''}" style="--i:${i}"></i>`).join('')}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap">
        <div><b style="color:var(--navy)">${CAM.esc(pick.name)}</b><div class="small muted">${CAM.esc(pick.tagline)} · from ${CAM.money(CAM.fromPrice(pick))}</div></div>
        <div style="display:flex;gap:.5rem"><a class="btn btn-primary" href="product.html?id=${pick.id}">View</a><a class="btn btn-ghost" href="shop.html?type=mattress&firmness=${btn.dataset.group}">See all</a></div>
      </div>`;
    result.classList.remove('show'); void result.offsetWidth; result.classList.add('show');
  }));
})(window.CAM);
