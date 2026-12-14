/* Original SVG product illustrations drawn from each product's colours.
 * No photos are used, so there are no image rights to worry about.
 * When real photos exist, put URLs in product.images and CAM.productImage uses them first.
 */
(function (CAM) {
  let uid = 0;
  const shade = (hex, amt) => {
    const n = parseInt(hex.slice(1), 16);
    const f = (c) => Math.max(0, Math.min(255, Math.round(c + amt * 255)));
    return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map((v) => v.toString(16).padStart(2, '0')).join('');
  };

  function mattressLayers(p) {
    const m = p.materials.join(' ').toLowerCase();
    const layers = [];
    if (m.includes('pillow top')) layers.push({ h: 12, c: '#ffffff', label: 'Pillow top' });
    if (m.includes('latex')) layers.push({ h: 14, c: '#efe3b8', label: 'Latex', dots: true });
    if (m.includes('gel')) layers.push({ h: 14, c: '#cfe6f0', label: 'Gel foam', dots: true });
    if (m.includes('memory')) layers.push({ h: 16, c: '#e9e4f2', label: 'Memory foam' });
    if (m.includes('coil') || m.includes('hybrid') || m.includes('innerspring')) layers.push({ h: 30, c: '#dfe3ea', label: 'Coils', coils: true });
    layers.push({ h: 16, c: '#d6d2ca', label: 'Base foam' });
    return layers;
  }

  /** Mattress with a cut-away corner showing its layers. */
  function mattressSVG(p, { cutaway = true } = {}) {
    const id = 'm' + ++uid;
    const { base, accent, trim } = p.colors;
    const layers = mattressLayers(p);
    const total = layers.reduce((s, l) => s + l.h, 0);
    const top = 150 - total / 2;
    let y = top + 6;
    let cut = '';
    if (cutaway) {
      layers.forEach((l) => {
        cut += `<rect x="250" y="${y}" width="110" height="${l.h}" fill="${l.c}" stroke="${shade(l.c, -0.12)}" stroke-width="1"/>`;
        if (l.coils) for (let x = 258; x < 356; x += 14) cut += `<path d="M${x} ${y + 3} q5 ${l.h / 4} 0 ${l.h / 2} t0 ${l.h / 2 - 6}" stroke="#8b93a3" stroke-width="2" fill="none"/>`;
        if (l.dots) for (let x = 256; x < 356; x += 9) cut += `<circle cx="${x}" cy="${y + l.h / 2}" r="1.6" fill="${shade(l.c, -0.25)}"/>`;
        y += l.h;
      });
    }
    return `<svg viewBox="0 0 400 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${CAM.esc(p.name)} illustration">
  <defs>
    <linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(base, 0.03)}"/><stop offset="1" stop-color="${shade(base, -0.06)}"/></linearGradient>
    <pattern id="${id}q" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M0 11h22M11 0v22" stroke="${shade(base, -0.08)}" stroke-width="1"/><circle cx="11" cy="11" r="1.6" fill="${shade(base, -0.15)}"/></pattern>
  </defs>
  <ellipse cx="200" cy="${top + total + 34}" rx="170" ry="12" fill="#000" opacity=".08"/>
  <path d="M40 ${top} L110 ${top - 46} L370 ${top - 46} L360 ${top} Z" fill="url(#${id}g)" stroke="${shade(base, -0.15)}"/>
  <path d="M40 ${top} L110 ${top - 46} L370 ${top - 46} L360 ${top} Z" fill="url(#${id}q)" opacity=".7"/>
  <rect x="40" y="${top}" width="320" height="${total + 12}" rx="8" fill="url(#${id}g)" stroke="${shade(base, -0.15)}"/>
  <path d="M360 ${top} L370 ${top - 46} L370 ${top + total - 34} L360 ${top + total + 12} Z" fill="${shade(base, -0.1)}"/>
  <rect x="40" y="${top + total - 6}" width="320" height="18" rx="6" fill="${accent}"/>
  <rect x="40" y="${top + 2}" width="320" height="5" fill="${trim}"/>
  ${cut}
  <text x="58" y="${top + total + 6}" font-family="Inter,system-ui,sans-serif" font-size="10" font-weight="600" fill="#fff" letter-spacing="2">CALL AWAY</text>
</svg>`;
  }

  /** Bed frame drawing. finish overrides the frame colour (e.g. selected swatch). */
  function bedSVG(p, finish) {
    const frame = finish || p.colors.base;
    const dark = shade(frame, -0.12);
    const style = p.style;
    let head = '';
    if (style === 'Upholstered') {
      const wing = p.id.includes('wing');
      head = `<path d="M70 ${wing ? 40 : 60} q0 -12 12 -12 h236 q12 0 12 12 V170 H70Z" fill="${frame}" stroke="${dark}"/>` +
        (wing ? `<path d="M58 70 q0 -18 16 -22 V175 H58Z M342 70 q0 -18 -16 -22 V175 h16Z" fill="${dark}"/>` : '') +
        Array.from({ length: 9 }, (_, i) => `<line x1="${96 + i * 26}" y1="${wing ? 38 : 56}" x2="${96 + i * 26}" y2="165" stroke="${dark}" stroke-width="2" opacity=".55"/>`).join('');
    } else if (style === 'Metal') {
      head = `<rect x="70" y="60" width="260" height="8" rx="4" fill="${frame}"/><rect x="70" y="60" width="8" height="140" fill="${frame}"/><rect x="322" y="60" width="8" height="140" fill="${frame}"/>` +
        Array.from({ length: 11 }, (_, i) => `<rect x="${92 + i * 22}" y="68" width="4" height="100" fill="${frame}"/>`).join('');
    } else if (style === 'Bunk') {
      head = `<rect x="60" y="20" width="12" height="200" fill="${frame}" stroke="${dark}"/><rect x="328" y="20" width="12" height="200" fill="${frame}" stroke="${dark}"/>
      <rect x="72" y="84" width="256" height="14" fill="${frame}" stroke="${dark}"/><rect x="80" y="62" width="240" height="22" rx="5" fill="#f4efe6" stroke="#d8d2c6"/>
      <rect x="72" y="40" width="256" height="8" fill="${frame}"/><g stroke="${frame}" stroke-width="5">${[110, 140, 170].map((y) => `<line x1="300" y1="${y}" x2="328" y2="${y}"/>`).join('')}</g>`;
    } else if (style === 'Adjustable') {
      return `<svg viewBox="0 0 400 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${CAM.esc(p.name)} illustration">
      <ellipse cx="200" cy="222" rx="170" ry="10" fill="#000" opacity=".08"/>
      <path d="M60 180 L150 180 L170 190 L300 190 L340 160 L350 166 L306 202 L60 202Z" fill="${frame}" stroke="${dark}"/>
      <path d="M62 178 L60 110 Q60 100 70 104 L150 150 L172 168 L300 168 L338 140 L346 150 L302 186 L168 186 L148 176Z" fill="#f4efe6" stroke="#d8d2c6"/>
      <rect x="80" y="202" width="10" height="16" fill="${dark}"/><rect x="310" y="202" width="10" height="16" fill="${dark}"/>
      <rect x="250" y="70" width="34" height="58" rx="8" fill="#2b2d31"/><circle cx="267" cy="88" r="6" fill="#d9694f"/><rect x="258" y="102" width="18" height="4" rx="2" fill="#8fa89b"/><rect x="258" y="110" width="18" height="4" rx="2" fill="#8fa89b"/>
      </svg>`;
    } else {
      const tall = style === 'Storage' ? 70 : style === 'Platform' && p.id.includes('low') ? 110 : 80;
      head = `<rect x="70" y="${tall}" width="260" height="${190 - tall}" rx="6" fill="${frame}" stroke="${dark}"/>` +
        (style === 'Storage' ? `<rect x="84" y="${tall + 10}" width="232" height="26" rx="3" fill="${dark}" opacity=".35"/>` : `<rect x="84" y="${tall + 12}" width="232" height="3" fill="${dark}" opacity=".3"/>`);
    }
    const base = style === 'Platform' && p.id.includes('low') ? 186 : 176;
    const drawers = style === 'Storage' ? `<rect x="80" y="${base + 10}" width="110" height="20" rx="3" fill="${dark}" opacity=".35"/><rect x="210" y="${base + 10}" width="110" height="20" rx="3" fill="${dark}" opacity=".35"/><rect x="128" y="${base + 18}" width="14" height="4" rx="2" fill="#fff"/><rect x="258" y="${base + 18}" width="14" height="4" rx="2" fill="#fff"/>` : '';
    return `<svg viewBox="0 0 400 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${CAM.esc(p.name)} illustration">
  <ellipse cx="200" cy="232" rx="175" ry="10" fill="#000" opacity=".08"/>
  ${head}
  <rect x="50" y="${base - 22}" width="300" height="26" rx="6" fill="#f4efe6" stroke="#d8d2c6"/>
  <rect x="92" y="${base - 38}" width="88" height="22" rx="10" fill="#fff" stroke="#e3ddd2"/><rect x="220" y="${base - 38}" width="88" height="22" rx="10" fill="#fff" stroke="#e3ddd2"/>
  <path d="M190 ${base - 22} h160 v26 h-160z" fill="${p.colors.trim}" opacity=".8"/>
  <rect x="44" y="${base + 4}" width="312" height="${style === 'Storage' ? 34 : 22}" rx="4" fill="${frame}" stroke="${dark}"/>
  ${drawers}
  ${style === 'Metal' || style === 'Bunk' ? '' : `<rect x="54" y="${base + (style === 'Storage' ? 38 : 26)}" width="10" height="14" fill="${dark}"/><rect x="336" y="${base + (style === 'Storage' ? 38 : 26)}" width="10" height="14" fill="${dark}"/>`}
</svg>`;
  }

  /** Bedding and accessories: folded sheet set, pillow or protector, coloured from the product (or chosen swatch). */
  function beddingSVG(p, finish) {
    const id = 'b' + ++uid;
    const base = finish || (p.colors && p.colors.base) || '#eef1f6';
    const accent = (p.colors && p.colors.accent) || '#3b5b8c';
    const hay = [p.style, p.category, p.name, ...(p.materials || [])].join(' ').toLowerCase();
    const shadow = '<ellipse cx="200" cy="222" rx="150" ry="11" fill="#000" opacity=".08"/>';
    let body;
    if (/pillow/.test(hay)) {
      const pillow = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">
        <path d="M-95 -38 Q-100 -52 -84 -50 Q0 -62 84 -50 Q100 -52 95 -38 Q104 0 95 38 Q100 52 84 50 Q0 62 -84 50 Q-100 52 -95 38 Q-104 0 -95 -38Z" fill="url(#${id}g)" stroke="${shade(base, -0.15)}"/>
        <path d="M-80 -30 Q0 -40 80 -30" stroke="#fff" stroke-width="3" opacity=".6" fill="none"/>
        <path d="M-92 0 H92" stroke="${shade(base, -0.08)}" stroke-dasharray="4 4"/></g>`;
      body = shadow + pillow(165, 165, 0.95) + pillow(235, 125, 0.95);
    } else if (/protector|topper|pad/.test(hay)) {
      body = `${shadow}<path d="M50 150 L110 104 L350 104 L340 150 Z" fill="url(#${id}g)" stroke="${shade(base, -0.15)}"/>
        <path d="M50 150 L110 104 L350 104 L340 150 Z" fill="url(#${id}q)"/>
        <rect x="50" y="150" width="290" height="26" rx="8" fill="url(#${id}g)" stroke="${shade(base, -0.15)}"/>
        <rect x="50" y="170" width="290" height="10" rx="5" fill="${accent}"/>
        <path d="M340 150 L350 104 L350 132 L340 180 Z" fill="${shade(base, -0.1)}"/>`;
    } else {
      // Folded sheet set: three stacked folds tied with a band.
      const fold = (y, w, c) => `<rect x="${200 - w / 2}" y="${y}" width="${w}" height="34" rx="10" fill="${c}" stroke="${shade(c, -0.15)}"/><path d="M${210 - w / 2} ${y + 9} H${190 + w / 2}" stroke="#fff" opacity=".55" stroke-width="2"/>`;
      body = `${shadow}${fold(176, 250, shade(base, -0.06))}${fold(142, 240, base)}${fold(108, 230, shade(base, 0.03))}
        <rect x="180" y="104" width="40" height="110" rx="3" fill="${accent}"/>`;
    }
    return `<svg viewBox="0 0 400 260" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${CAM.esc(p.name)} illustration">
  <defs>
    <linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(base, 0.04)}"/><stop offset="1" stop-color="${shade(base, -0.07)}"/></linearGradient>
    <pattern id="${id}q" width="18" height="18" patternUnits="userSpaceOnUse"><path d="M0 9h18M9 0v18" stroke="${shade(base, -0.1)}" stroke-width="1"/></pattern>
  </defs>${body}</svg>`;
  }

  CAM.productArt = (p, opts = {}) => {
    if (p.images && p.images.length) return `<img src="${CAM.esc(p.images[0])}" alt="${CAM.esc(p.name)}" loading="lazy">`;
    if (p.type === 'bedding') return beddingSVG(p, opts.finish);
    return p.type === 'bed' ? bedSVG(p, opts.finish) : mattressSVG(p, opts);
  };
  CAM.swatchFor = (p, options = {}) => {
    const fin = p.options.find((o) => o.type === 'swatch');
    if (!fin) return undefined;
    const c = fin.choices.find((x) => x.id === options[fin.id]) || fin.choices[0];
    return c.swatch;
  };

  CAM.logoSVG = `<svg viewBox="0 0 40 40" aria-hidden="true" width="36" height="36"><rect width="40" height="40" rx="10" fill="#0b2a55"/><path d="M25 9a11 11 0 1 0 6 18A9 9 0 0 1 25 9z" fill="#f7f3ec"/><circle cx="29" cy="12" r="1.6" fill="#d9694f"/><circle cx="33" cy="18" r="1" fill="#d9694f"/><rect x="8" y="29" width="24" height="4" rx="2" fill="#d9694f"/></svg>`;
})(window.CAM);
