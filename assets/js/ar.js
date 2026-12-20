/* "View in your room": 3D viewer and augmented reality (AR) on the product page.
 *
 * Uses Google's <model-viewer> (assets/vendor, loaded only when a visitor opens it):
 *   - Android (Chrome + Google Play Services for AR): WebXR in the browser, or Scene Viewer
 *   - iPhone / iPad (Safari): AR Quick Look
 *   - Computers and other phones: a 3D model to spin and zoom, plus a QR code to open it on a phone
 *
 * Settings live in products.ar_model (Admin > Products > View in your room):
 *   on        true / false. Missing = automatic (mattresses and beds on, others off)
 *   source    'auto' (true-size model built here from the measurements) or 'upload'
 *   glb, usdz, sizeId          uploaded model files and the size they show
 *   mattress  { topStyle: 'tight'|'pillow'|'euro', topIn }
 *   frame     { addW, addL, deck, rail, solid, head, headT, foot, upper }   all in inches (upper = top bunk)
 *   tex       { main, top, finishes: { <finish choice id>: url } }  close-up material photos
 *             (full https:// links, or "assets/img/ar/…" for the stand-in photos that ship with the site)
 *   tileCm    how many centimetres of material one photo covers
 * Models are placed at real size ("fixed" scale) so customers see how much floor the size takes.
 */
window.CAM = window.CAM || {};
(function (CAM) {
  const ASSETS = (() => { // folder of assets/, worked out from this script's own address
    const s = document.currentScript && document.currentScript.src;
    return s ? new URL('../', s).href : 'assets/';
  })();
  const MV_SRC = `${ASSETS}vendor/model-viewer-4.4.0.min.js`;
  const QR_SRC = `${ASSETS}vendor/qrcode-generator-2.0.4.js`;
  const IN = 0.0254; // metres per inch

  /* ---------- settings ---------- */
  CAM.AR_FRAME_PRESETS = { // inches. deck = top of the frame the mattress sits on
    platform: { label: 'Platform (low, on legs)', addW: 4, addL: 3, deck: 9, rail: 4, solid: false, head: 36, headT: 2, foot: 0 },
    upholstered: { label: 'Upholstered (padded, sides to floor)', addW: 6, addL: 4, deck: 12, rail: 12, solid: true, head: 52, headT: 5, foot: 0 },
    storage: { label: 'Storage (drawers, sides to floor)', addW: 4, addL: 3, deck: 15, rail: 15, solid: true, head: 44, headT: 3, foot: 0 },
    metal: { label: 'Metal (slim rails and legs)', addW: 2, addL: 2, deck: 13, rail: 2, solid: false, head: 42, headT: 1, foot: 20 },
    adjustable: { label: 'Adjustable base (no headboard)', addW: 0, addL: 0, deck: 14, rail: 6, solid: false, head: 0, headT: 0, foot: 0 },
    bunk: { label: 'Bunk bed (two levels)', addW: 3, addL: 3, deck: 8, rail: 5, solid: false, head: 0, headT: 0, foot: 0, upper: 58 },
  };
  CAM.AR_FRAME_PRESETS.platform.upper = 0; CAM.AR_FRAME_PRESETS.upholstered.upper = 0; CAM.AR_FRAME_PRESETS.storage.upper = 0;
  CAM.AR_FRAME_PRESETS.metal.upper = 0; CAM.AR_FRAME_PRESETS.adjustable.upper = 0;
  /** Stand-in photos are stored as "assets/…" so they work on any copy of the site, including the admin. */
  CAM.arUrl = (u) => (u && /^assets\//.test(u) ? ASSETS + u.slice(7) : u);
  CAM.arPresetFor = (style) => CAM.AR_FRAME_PRESETS[String(style || '').toLowerCase()] || CAM.AR_FRAME_PRESETS.platform;

  function num(v, d) { const n = parseFloat(v); return Number.isFinite(n) ? n : d; }

  /** The product's AR settings with every default filled in. */
  CAM.arSettings = (p) => {
    const m = p.arModel || p.ar_model || {};
    const legacyOn = !m.off && (!!m.glb || p.type === 'mattress' || p.type === 'bed');
    const preset = CAM.arPresetFor(p.style);
    const frame = {}; ['addW', 'addL', 'deck', 'rail', 'head', 'headT', 'foot', 'upper'].forEach((k) => { frame[k] = num((m.frame || {})[k], preset[k] || 0); });
    frame.solid = m.frame && typeof m.frame.solid === 'boolean' ? m.frame.solid : preset.solid;
    return {
      on: typeof m.on === 'boolean' ? m.on : legacyOn,
      source: m.source || (m.glb ? 'upload' : 'auto'),
      glb: m.glb || '', usdz: m.usdz || '', sizeId: m.sizeId || '',
      mattress: { topStyle: (m.mattress && m.mattress.topStyle) || (/pillow top/i.test((p.materials || []).join(' ')) ? 'pillow' : 'tight'), topIn: num(m.mattress && m.mattress.topIn, 0) },
      frame,
      tex: { main: (m.tex && m.tex.main) || '', top: (m.tex && m.tex.top) || '', finishes: { ...((m.tex && m.tex.finishes) || {}) } },
      tileCm: num(m.tileCm, 30),
    };
  };

  /** Can this product be shown in 3D / AR? */
  CAM.arAvailable = (p) => {
    const s = CAM.arSettings(p);
    if (!s.on) return false;
    if (s.source === 'upload') return !!s.glb;
    return p.type === 'mattress' || p.type === 'bed';
  };

  /* ---------- tiny GLB (binary glTF) writer for box-shaped parts ---------- */
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const hex6 = (h) => { const s = String(h || '#cccccc').replace('#', ''); return s.length === 3 ? s.split('').map((x) => x + x).join('') : s.padEnd(6, 'c').slice(0, 6); };
  const rgba = (hex) => { const f = hex6(hex); return [0, 2, 4].map((i) => lin(parseInt(f.slice(i, i + 2), 16) / 255)).concat(1); };
  function mix(a, b, t) {
    const x = hex6(a); const y = hex6(b);
    return '#' + [0, 2, 4].map((i) => { const u = parseInt(x.slice(i, i + 2), 16); const v = parseInt(y.slice(i, i + 2), 16); return Math.round(u + (v - u) * t).toString(16).padStart(2, '0'); }).join('');
  }

  /** Box centred on the origin: 24 vertices (flat normals, UVs in metres / tile), 36 indices. */
  function boxGeometry(w, h, d, tile) {
    const x = w / 2; const y = h / 2; const z = d / 2;
    const faces = [ // normal, 4 corners counter-clockwise from outside, which two axes the photo runs along
      [[1, 0, 0], [[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]], [2, 1]],
      [[-1, 0, 0], [[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]], [2, 1]],
      [[0, 1, 0], [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]], [0, 2]],
      [[0, -1, 0], [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]], [0, 2]],
      [[0, 0, 1], [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]], [0, 1]],
      [[0, 0, -1], [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]], [0, 1]],
    ];
    const pos = []; const nor = []; const uv = []; const idx = [];
    faces.forEach(([n, quad, [a, b]], f) => {
      quad.forEach((v) => { pos.push(...v); nor.push(...n); uv.push(v[a] / tile, -v[b] / tile); });
      const o = f * 4; idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    });
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), idx: new Uint16Array(idx), min: [-x, -y, -z], max: [x, y, z] };
  }

  /**
   * parts: [{ size:[w,h,d], at:[x,y,z], color:'#hex', tex?:key, rough?, metal? }] in metres.
   * textures: { key: Uint8Array (JPEG) }. Returns a GLB ArrayBuffer.
   */
  function buildGLB(parts, name, textures = {}, tileM = 0.3) {
    const gltf = { asset: { version: '2.0', generator: 'Call Away Mattress size preview' }, scene: 0, scenes: [{ name, nodes: [] }],
      nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
    const chunks = []; let offset = 0;
    const addView = (arr, target) => {
      gltf.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: arr.byteLength, ...(target ? { target } : {}) });
      chunks.push(arr); offset += arr.byteLength;
      const pad = (4 - (offset % 4)) % 4; if (pad) { chunks.push(new Uint8Array(pad)); offset += pad; }
      return gltf.bufferViews.length - 1;
    };
    const used = new Set(parts.map((pt) => pt.tex).filter(Boolean));
    const texIndex = {};
    Object.entries(textures).forEach(([k, bytes]) => {
      if (!bytes || !used.has(k)) return;
      if (!gltf.images) { gltf.images = []; gltf.textures = []; gltf.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }]; }
      gltf.images.push({ bufferView: addView(bytes), mimeType: 'image/jpeg' });
      gltf.textures.push({ sampler: 0, source: gltf.images.length - 1 });
      texIndex[k] = gltf.textures.length - 1;
    });
    parts.forEach((pt, i) => {
      const g = boxGeometry(...pt.size, tileM);
      const t = pt.tex != null ? texIndex[pt.tex] : undefined;
      const a = gltf.accessors.length;
      gltf.accessors.push(
        { bufferView: addView(g.pos, 34962), componentType: 5126, count: 24, type: 'VEC3', min: g.min, max: g.max },
        { bufferView: addView(g.nor, 34962), componentType: 5126, count: 24, type: 'VEC3' },
        { bufferView: addView(g.idx, 34963), componentType: 5123, count: 36, type: 'SCALAR' },
      );
      const attributes = { POSITION: a, NORMAL: a + 1 };
      if (t !== undefined) {
        gltf.accessors.push({ bufferView: addView(g.uv, 34962), componentType: 5126, count: 24, type: 'VEC2' });
        attributes.TEXCOORD_0 = a + 3;
      }
      const pbr = { baseColorFactor: t !== undefined ? [1, 1, 1, 1] : rgba(pt.color), metallicFactor: pt.metal || 0, roughnessFactor: pt.rough ?? 0.85 };
      if (t !== undefined) pbr.baseColorTexture = { index: t };
      gltf.materials.push({ name: `m${i}`, pbrMetallicRoughness: pbr });
      gltf.meshes.push({ name: pt.name || `part${i}`, primitives: [{ attributes, indices: a + 2, material: i }] });
      gltf.nodes.push({ name: pt.name || `part${i}`, mesh: i, translation: pt.at });
      gltf.scenes[0].nodes.push(i);
    });
    gltf.buffers.push({ byteLength: offset });
    let json = new TextEncoder().encode(JSON.stringify(gltf));
    const jpad = (4 - (json.length % 4)) % 4;
    if (jpad) { const t = new Uint8Array(json.length + jpad); t.set(json); t.fill(0x20, json.length); json = t; }
    const total = 12 + 8 + json.length + 8 + offset;
    const out = new ArrayBuffer(total); const dv = new DataView(out); const u8 = new Uint8Array(out);
    dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
    dv.setUint32(12, json.length, true); dv.setUint32(16, 0x4e4f534a, true); u8.set(json, 20);
    let o = 20 + json.length;
    dv.setUint32(o, offset, true); dv.setUint32(o + 4, 0x004e4942, true); o += 8;
    chunks.forEach((c) => { u8.set(new Uint8Array(c.buffer, c.byteOffset, c.byteLength), o); o += c.byteLength; });
    return out;
  }

  /* ---------- true-size parts for mattresses and beds ---------- */
  function mattressParts(p, size, s, finish) {
    const W = size.inches[0] * IN; const L = size.inches[1] * IN; const H = (+p.height || 12) * IN;
    const c = p.colors || {};
    const base = c.base || '#f4efe6'; const accent = finish || c.accent || '#3b5b8c';
    const style = s.mattress.topStyle;
    const topH = Math.min(H * 0.6, s.mattress.topIn > 0 ? s.mattress.topIn * IN : H * (style === 'tight' ? 0.18 : 0.26));
    const coreH = H - topH;
    // A pillow top sits inside the border; a Euro top and a tight top go edge to edge.
    const inset = style === 'pillow' ? 0.035 : 0;
    const parts = [
      { name: 'Mattress', size: [W - 0.012, coreH, L - 0.012], at: [0, coreH / 2, 0], color: base, rough: 0.95, tex: 'side' },
      { name: 'Border', size: [W - 0.004, 0.022, L - 0.004], at: [0, coreH * 0.18, 0], color: accent, rough: 0.8 },
      { name: 'Comfort top', size: [W - inset * 2, topH, L - inset * 2], at: [0, coreH + topH / 2, 0], color: mix(base, '#ffffff', 0.55), rough: 0.98, tex: 'top' },
    ];
    if (style !== 'tight') parts.push({ name: 'Top seam', size: [W - inset * 2 + 0.004, 0.012, L - inset * 2 + 0.004], at: [0, coreH + 0.006, 0], color: mix(base, '#000000', 0.12), rough: 0.9 });
    return parts;
  }

  function bedParts(p, size, s, finish) {
    const f = s.frame;
    const W = size.inches[0] * IN; const L = size.inches[1] * IN;
    const fw = W + f.addW * IN; const fl = L + f.addL * IN;
    const col = finish || (p.colors && p.colors.base) || '#c9a26b';
    const dark = mix(col, '#000000', 0.35);
    const isMetal = String(p.style || '').toLowerCase() === 'metal';
    const rough = isMetal ? 0.45 : 0.8; const metal = isMetal ? 0.6 : 0;
    const deck = Math.max(1, f.deck) * IN; const rail = Math.min(deck, Math.max(0.5, f.solid ? f.deck : f.rail) * IN);
    const parts = [{ name: 'Frame', size: [fw, rail, fl], at: [0, deck - rail / 2, 0], color: col, rough, metal, tex: 'main' }];
    const upper = f.upper > 0 ? Math.max(f.upper * IN, deck + 0.6) : 0;
    if (upper) { // bunk bed: corner posts, a second frame, guard rails and a ladder
      const pw = 3.5 * IN; const top = upper + 14 * IN; const urail = Math.max(rail, 4 * IN);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => parts.push({ name: 'Post', size: [pw, top, pw], at: [sx * (fw / 2 - pw / 2), top / 2, sz * (fl / 2 - pw / 2)], color: col, rough, metal, tex: 'main' }));
      parts.push({ name: 'Top bunk frame', size: [fw, urail, fl], at: [0, upper - urail / 2, 0], color: col, rough, metal, tex: 'main' });
      const gh = 4 * IN; const gy = top - gh / 2 - 1 * IN; const gl = fl - 22 * IN;
      parts.push({ name: 'Guard rail', size: [1.5 * IN, gh, gl], at: [fw / 2 - 0.75 * IN, gy, -fl / 2 + gl / 2], color: col, rough, metal, tex: 'main' });
      parts.push({ name: 'Guard rail', size: [1.5 * IN, gh, fl], at: [-fw / 2 + 0.75 * IN, gy, 0], color: col, rough, metal, tex: 'main' });
      [-1, 1].forEach((sz) => parts.push({ name: 'End rail', size: [fw, gh, 1.5 * IN], at: [0, gy, sz * (fl / 2 - 0.75 * IN)], color: col, rough, metal, tex: 'main' }));
      const lx = fw / 2 + 0.9 * IN; const z1 = fl / 2 - 3 * IN; const z2 = z1 - 15 * IN;
      [z1, z2].forEach((z) => parts.push({ name: 'Ladder', size: [1.5 * IN, top - 2 * IN, 2 * IN], at: [lx, (top - 2 * IN) / 2, z], color: col, rough, metal, tex: 'main' }));
      for (let h = 12 * IN; h < upper; h += 11 * IN) parts.push({ name: 'Rung', size: [1.2 * IN, 1.2 * IN, 15 * IN], at: [lx, h, (z1 + z2) / 2], color: col, rough, metal, tex: 'main' });
    } else if (!f.solid && deck - rail > 0.01) {
      const legH = deck - rail; const lw = (isMetal ? 1.5 : 2.5) * IN;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => parts.push({ name: 'Leg', size: [lw, legH, lw], at: [sx * (fw / 2 - lw / 2), legH / 2, sz * (fl / 2 - lw / 2)], color: dark, rough, metal }));
    }
    const ht = Math.max(0.5, f.headT) * IN;
    if (f.head > 0) parts.push({ name: 'Headboard', size: [fw, f.head * IN, ht], at: [0, (f.head * IN) / 2, -fl / 2 - ht / 2], color: col, rough, metal, tex: 'main' });
    if (f.foot > 0) parts.push({ name: 'Footboard', size: [fw, f.foot * IN, ht], at: [0, (f.foot * IN) / 2, fl / 2 + ht / 2], color: col, rough, metal, tex: 'main' });
    // A plain mattress and pillows for scale (on both levels of a bunk bed).
    const mh = (upper ? 7 : 10) * IN;
    const two = W > 1.2; const pw = two ? W / 2 - 0.08 : W - 0.16; const pz = -L / 2 + 0.25;
    (upper ? [deck, upper] : [deck]).forEach((d) => {
      parts.push({ name: 'Mattress (for scale)', size: [W, mh, L], at: [0, d + mh / 2, 0], color: '#f3f0e9', rough: 0.95 });
      (two ? [-1, 1] : [0]).forEach((sx) => parts.push({ name: 'Pillow', size: [pw, 0.12, 0.38], at: [sx * (W / 4), d + mh + 0.06, pz], color: '#ffffff', rough: 1 }));
    });
    return parts;
  }

  /* ---------- material photos -> small JPEGs for the model ---------- */
  const texCache = new Map();
  function loadTexture(url) {
    if (!url) return Promise.resolve(null);
    if (!texCache.has(url)) {
      texCache.set(url, (async () => {
        const res = await fetch(CAM.arUrl(url), { mode: 'cors' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const bmp = await createImageBitmap(await res.blob());
        const k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(bmp.width * k)); cv.height = Math.max(1, Math.round(bmp.height * k));
        cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
        const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.85));
        return new Uint8Array(await blob.arrayBuffer());
      })().catch((e) => { console.warn('[CAM] AR material photo could not be used:', url, e.message); return null; }));
    }
    return texCache.get(url);
  }

  /** Build the automatic model. opts: { finish, finishId }. Resolves to a GLB ArrayBuffer. */
  CAM.arBuildGLB = async (p, size, opts = {}) => {
    const s = CAM.arSettings(p);
    const parts = p.type === 'bed' ? bedParts(p, size, s, opts.finish) : mattressParts(p, size, s, opts.finish);
    const want = p.type === 'bed'
      ? { main: s.tex.finishes[opts.finishId] || s.tex.main }
      : { side: s.tex.main, top: s.tex.top || s.tex.main };
    const textures = {};
    await Promise.all(Object.entries(want).map(async ([k, url]) => { textures[k] = await loadTexture(url); }));
    return buildGLB(parts, `${p.name} ${size.label}`, textures, Math.max(5, s.tileCm) / 100);
  };

  /* ---------- loaders ---------- */
  let mvLoading = null;
  function loadModelViewer() {
    if (customElements.get('model-viewer')) return Promise.resolve();
    if (!mvLoading) {
      mvLoading = new Promise((resolve, reject) => {
        const el = document.createElement('script');
        el.type = 'module'; el.src = MV_SRC;
        el.onerror = () => { mvLoading = null; reject(new Error('3D viewer failed to load')); };
        document.head.appendChild(el);
        customElements.whenDefined('model-viewer').then(resolve);
      });
    }
    return mvLoading;
  }
  let qrLoading = null;
  function loadQR() {
    if (window.qrcode) return Promise.resolve();
    if (!qrLoading) {
      qrLoading = new Promise((resolve, reject) => {
        const el = document.createElement('script'); el.src = QR_SRC;
        el.onload = resolve; el.onerror = () => { qrLoading = null; reject(new Error('QR failed')); };
        document.head.appendChild(el);
      });
    }
    return qrLoading;
  }

  const isPhone = () => window.matchMedia('(pointer: coarse)').matches && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent + (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform) ? ' iPad' : ''));
  CAM.arButtonLabel = () => (isPhone() ? 'View in your room' : 'View in 3D');
  const ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2l8.5 4.9v10.2L12 22l-8.5-4.9V6.9z"/><path d="M12 22V12M20.5 6.9L12 12 3.5 6.9"/></svg>';
  CAM.arIcon = ICON;
  const fmt = (m) => `${Math.round(m / IN)} in (${Math.round(m * 100)} cm)`;

  /**
   * Open the viewer.
   * opts: { sizeId, finish, finishId, onSize(sizeId), sizeById(id), qrUrl: false to hide the QR code }
   */
  CAM.openAR = async (p, opts = {}) => {
    const s = CAM.arSettings(p);
    const uploaded = s.source === 'upload' && s.glb ? s : null;
    const sizeOf = opts.sizeById || CAM.sizeById;
    let sizeId = opts.sizeId && p.sizes.includes(opts.sizeId) ? opts.sizeId : (p.sizes.includes('queen') ? 'queen' : p.sizes[0]);
    let blobUrl = ''; let building = 0;

    const dlg = document.createElement('dialog');
    dlg.className = 'ar-dialog';
    dlg.setAttribute('aria-label', `${p.name} in 3D`);
    dlg.innerHTML = `
      <div class="ar-head"><div><b>${CAM.esc(p.name)}</b><span class="ar-dims"></span></div>
        <button type="button" class="ar-close" aria-label="Close">×</button></div>
      <div class="ar-stage"><p class="ar-loading">Loading 3D view…</p></div>
      <div class="ar-bar">
        ${uploaded ? '' : `<div class="ar-sizes" role="group" aria-label="Size">${p.sizes.map((z) => `<button type="button" class="opt-card" data-ar-size="${z}" aria-pressed="${z === sizeId}"><b>${CAM.esc(sizeOf(z).label)}</b></button>`).join('')}</div>`}
        <label class="ar-measure"><input type="checkbox" checked> Measurements</label>
      </div>
      <div class="ar-foot"><p class="ar-note small muted"></p><div class="ar-qr" hidden></div></div>`;
    document.body.appendChild(dlg);
    const close = () => dlg.close();
    dlg.querySelector('.ar-close').addEventListener('click', close);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); }); // click on the backdrop
    dlg.addEventListener('close', () => { building++; if (blobUrl) URL.revokeObjectURL(blobUrl); dlg.remove(); document.documentElement.classList.remove('ar-lock'); });
    document.documentElement.classList.add('ar-lock');
    dlg.showModal();

    const note = dlg.querySelector('.ar-note');
    const dims = dlg.querySelector('.ar-dims');
    const setDims = () => {
      const z = sizeOf(uploaded ? (uploaded.sizeId || sizeId) : sizeId);
      dims.textContent = `${z.label} · mattress ${z.inches[0]} × ${z.inches[1]} in`;
    };
    setDims();

    // Computers: a QR code that opens this product's 3D view on a phone.
    const qrBox = dlg.querySelector('.ar-qr');
    const drawQR = async () => {
      if (isPhone() || opts.qrUrl === false) return;
      try {
        await loadQR();
        const u = new URL(location.href); u.searchParams.set('ar', '1'); u.searchParams.set('size', sizeId); u.hash = '';
        const qr = window.qrcode(0, 'M'); qr.addData(u.href); qr.make();
        qrBox.innerHTML = `${qr.createSvgTag({ cellSize: 3, margin: 2, scalable: true })}<span>Scan with your phone camera to see it in your room</span>`;
        qrBox.hidden = false;
      } catch { qrBox.hidden = true; }
    };

    try { await loadModelViewer(); } catch {
      dlg.querySelector('.ar-stage').innerHTML = '<p class="ar-loading">The 3D viewer could not load. Check your connection and try again.</p>';
      return;
    }

    const mv = document.createElement('model-viewer');
    mv.setAttribute('alt', `3D model of the ${p.name}`);
    mv.setAttribute('camera-controls', '');
    mv.setAttribute('touch-action', 'pan-y');
    mv.setAttribute('shadow-intensity', '1');
    mv.setAttribute('environment-image', 'neutral');
    mv.setAttribute('camera-orbit', '30deg 70deg auto');
    mv.setAttribute('ar', '');
    mv.setAttribute('ar-scale', 'fixed'); // real size: customers can't shrink a King to make it fit
    mv.setAttribute('ar-placement', 'floor');
    // Scene Viewer (Android app) needs a public web address, so it's only used for uploaded models.
    mv.setAttribute('ar-modes', uploaded ? 'webxr scene-viewer quick-look' : 'webxr quick-look');
    if (uploaded && uploaded.usdz) mv.setAttribute('ios-src', uploaded.usdz);
    mv.innerHTML = `<button slot="ar-button" type="button" class="btn btn-primary ar-go">${ICON} View in your room</button>
      <div slot="progress-bar"></div>
      <span slot="hotspot-w" class="ar-tag" data-position="0m 0m 0m" data-normal="0m 1m 0m"></span>
      <span slot="hotspot-l" class="ar-tag" data-position="0m 0m 0m" data-normal="1m 0m 0m"></span>
      <span slot="hotspot-h" class="ar-tag" data-position="0m 0m 0m" data-normal="1m 0m 0m"></span>`;
    const stage = dlg.querySelector('.ar-stage');
    stage.innerHTML = ''; stage.appendChild(mv);

    const setSrc = async () => {
      const ticket = ++building;
      if (uploaded) { mv.src = uploaded.glb; return; }
      stage.classList.add('is-busy');
      const glb = await CAM.arBuildGLB(p, sizeOf(sizeId), { finish: opts.finish, finishId: opts.finishId });
      if (ticket !== building) return; // another size was picked meanwhile, or the viewer closed
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      blobUrl = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }));
      mv.src = blobUrl;
    };

    // Labels with the model's overall width, length and height.
    const measure = dlg.querySelector('.ar-measure input');
    const placeTags = () => {
      const d = mv.getDimensions(); const c = mv.getBoundingBoxCenter();
      const minY = c.y - d.y / 2;
      const set = (name, pos, text) => {
        mv.updateHotspot({ name: `hotspot-${name}`, position: pos.map((v) => `${v.toFixed(3)}m`).join(' ') });
        mv.querySelector(`[slot="hotspot-${name}"]`).textContent = text;
      };
      set('w', [c.x, minY, c.z + d.z / 2], `Width ${fmt(d.x)}`);
      set('l', [c.x + d.x / 2, minY, c.z], `Length ${fmt(d.z)}`);
      set('h', [c.x, c.y + d.y / 2, c.z - d.z / 2], `Height ${fmt(d.y)}`);
    };
    const showTags = () => mv.classList.toggle('ar-no-tags', !measure.checked);
    measure.addEventListener('change', showTags);

    const explain = () => {
      const tip = 'In AR, point your phone at the floor and move it slowly until the model appears, then drag to place it and twist with two fingers to turn it.';
      const sizeTip = uploaded ? (uploaded.sizeId ? `This model shows the ${sizeOf(uploaded.sizeId).label} size.` : '') : p.type === 'bed'
        ? 'True-size model of the bed frame with a mattress for scale. Some details of the real bed differ.'
        : 'True-size model so you can see how much space this size takes.';
      if (mv.canActivateAR) note.textContent = `${sizeTip} ${tip}`;
      else if (isPhone()) note.textContent = `${sizeTip} Drag to turn it. AR isn't available in this browser: on iPhone use Safari, on Android use Chrome with Google Play Services for AR.`;
      else note.textContent = `${sizeTip} Drag to turn it, scroll to zoom.`;
    };
    mv.addEventListener('load', () => { stage.classList.remove('is-busy'); placeTags(); showTags(); explain(); });
    mv.addEventListener('error', () => { stage.classList.remove('is-busy'); note.textContent = 'This 3D model could not be loaded.'; });
    mv.addEventListener('ar-status', (e) => {
      if (e.detail.status === 'failed') note.textContent = "AR couldn't start on this phone. You can still turn the model here.";
    });
    explain();
    setSrc();
    drawQR();

    dlg.querySelectorAll('[data-ar-size]').forEach((b) => b.addEventListener('click', () => {
      sizeId = b.dataset.arSize;
      dlg.querySelectorAll('[data-ar-size]').forEach((x) => x.setAttribute('aria-pressed', x === b));
      setDims(); setSrc(); drawQR();
      if (opts.onSize) opts.onSize(sizeId);
    }));
  };
})(window.CAM);
