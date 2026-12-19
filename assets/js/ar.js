/* "View in your room": 3D viewer and augmented reality (AR) on the product page.
 *
 * Uses Google's <model-viewer> (assets/vendor, loaded only when a visitor opens it):
 *   - Android (Chrome + Google Play Services for AR): WebXR in the browser, or Scene Viewer
 *   - iPhone / iPad (Safari): AR Quick Look
 *   - Desktop and other phones: a 3D model they can spin and zoom
 *
 * Where the model comes from:
 *   1. A 3D model uploaded in Admin > Products > 3D & AR (p.arModel.glb, optional .usdz for iPhone).
 *   2. Otherwise, for mattresses and beds, a simple true-size model is built right here in the
 *      browser from the selected Canadian size, so every mattress and bed works in AR on day one.
 * Models are placed at real size ("fixed" scale) so customers see how much floor the size takes.
 */
window.CAM = window.CAM || {};
(function (CAM) {
  const MV_SRC = 'assets/vendor/model-viewer-4.4.0.min.js';
  const IN = 0.0254; // metres per inch

  /* ---------- tiny GLB (binary glTF) writer for box-shaped parts ---------- */
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  function rgba(hex) {
    const h = String(hex || '#cccccc').replace('#', '');
    const f = h.length === 3 ? h.split('').map((x) => x + x).join('') : h.padEnd(6, 'c').slice(0, 6);
    return [0, 2, 4].map((i) => lin(parseInt(f.slice(i, i + 2), 16) / 255)).concat(1);
  }
  function mix(a, b, t) {
    const p = (h) => { const s = String(h || '#cccccc').replace('#', ''); const f = s.length === 3 ? s.split('').map((x) => x + x).join('') : s; return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16) || 0); };
    const x = p(a); const y = p(b);
    return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
  }

  /** Box centred on the origin: 24 vertices (flat normals), 36 indices. */
  function boxGeometry(w, h, d) {
    const x = w / 2; const y = h / 2; const z = d / 2;
    const faces = [ // normal, 4 corners (counter-clockwise seen from outside)
      [[1, 0, 0], [[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]]],
      [[-1, 0, 0], [[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]]],
      [[0, 1, 0], [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]]],
      [[0, -1, 0], [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]]],
      [[0, 0, 1], [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]]],
      [[0, 0, -1], [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]]],
    ];
    const pos = []; const nor = []; const idx = [];
    faces.forEach(([n, quad], f) => {
      quad.forEach((v) => { pos.push(...v); nor.push(...n); });
      const o = f * 4; idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    });
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint16Array(idx), min: [-x, -y, -z], max: [x, y, z] };
  }

  /** parts: [{ size:[w,h,d], at:[x,y,z], color:'#hex', rough? }] in metres. Returns a GLB ArrayBuffer. */
  function buildGLB(parts, name) {
    const gltf = { asset: { version: '2.0', generator: 'Call Away Mattress size preview' }, scene: 0, scenes: [{ name, nodes: [] }],
      nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
    const chunks = []; let offset = 0;
    const addView = (arr, target) => {
      gltf.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: arr.byteLength, target });
      chunks.push(arr); offset += arr.byteLength;
      const pad = (4 - (offset % 4)) % 4; if (pad) { chunks.push(new Uint8Array(pad)); offset += pad; }
      return gltf.bufferViews.length - 1;
    };
    parts.forEach((pt, i) => {
      const g = boxGeometry(...pt.size);
      const a = gltf.accessors.length;
      gltf.accessors.push(
        { bufferView: addView(g.pos, 34962), componentType: 5126, count: 24, type: 'VEC3', min: g.min, max: g.max },
        { bufferView: addView(g.nor, 34962), componentType: 5126, count: 24, type: 'VEC3' },
        { bufferView: addView(g.idx, 34963), componentType: 5123, count: 36, type: 'SCALAR' },
      );
      gltf.materials.push({ name: `m${i}`, pbrMetallicRoughness: { baseColorFactor: rgba(pt.color), metallicFactor: pt.metal || 0, roughnessFactor: pt.rough ?? 0.85 } });
      gltf.meshes.push({ name: pt.name || `part${i}`, primitives: [{ attributes: { POSITION: a, NORMAL: a + 1 }, indices: a + 2, material: i }] });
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

  /* ---------- true-size models for mattresses and beds ---------- */
  const BED_STYLES = { // all in inches: deck = top of the frame the mattress sits on
    platform: { deck: 9, rail: 4, solid: false, head: 36, headT: 2 },
    upholstered: { deck: 12, rail: 12, solid: true, head: 52, headT: 5 },
    storage: { deck: 15, rail: 15, solid: true, head: 44, headT: 3 },
    metal: { deck: 13, rail: 2, solid: false, head: 42, headT: 1, metal: true },
    adjustable: { deck: 14, rail: 6, solid: false, head: 0, headT: 0 },
  };

  function mattressParts(p, size, finish) {
    const W = size.inches[0] * IN; const L = size.inches[1] * IN; const H = (+p.height || 12) * IN;
    const c = p.colors || {};
    const base = c.base || '#f4efe6'; const accent = finish || c.accent || '#3b5b8c';
    const topH = H * 0.22; const coreH = H - topH;
    return [
      { name: 'Mattress', size: [W - 0.012, coreH, L - 0.012], at: [0, coreH / 2, 0], color: base, rough: 0.95 },
      { name: 'Border', size: [W - 0.004, 0.022, L - 0.004], at: [0, coreH * 0.18, 0], color: accent, rough: 0.8 },
      { name: 'Comfort top', size: [W, topH, L], at: [0, coreH + topH / 2, 0], color: mix(base, '#ffffff', 0.55), rough: 0.98 },
    ];
  }

  function bedParts(p, size, finish) {
    const s = BED_STYLES[String(p.style || '').toLowerCase()] || BED_STYLES.platform;
    const W = size.inches[0] * IN; const L = size.inches[1] * IN;
    const fw = W + 4 * IN; const fl = L + 3 * IN; // frame is a little larger than the mattress
    const col = finish || (p.colors && p.colors.base) || '#c9a26b';
    const dark = mix(col, '#000000', 0.35);
    const deck = s.deck * IN; const rail = s.rail * IN; const rough = s.metal ? 0.45 : 0.8; const metal = s.metal ? 0.6 : 0;
    const parts = [{ name: 'Frame', size: [fw, rail, fl], at: [0, deck - rail / 2, 0], color: col, rough, metal }];
    if (!s.solid) {
      const legH = deck - rail; const lw = (s.metal ? 1.5 : 2.5) * IN;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => parts.push({ name: 'Leg', size: [lw, legH, lw], at: [sx * (fw / 2 - lw / 2), legH / 2, sz * (fl / 2 - lw / 2)], color: dark, rough, metal }));
    }
    if (s.head) parts.push({ name: 'Headboard', size: [fw, s.head * IN, s.headT * IN], at: [0, (s.head * IN) / 2, -fl / 2 - (s.headT * IN) / 2], color: col, rough, metal });
    // A plain mattress and pillows for scale.
    const mh = 10 * IN;
    parts.push({ name: 'Mattress (for scale)', size: [W, mh, L], at: [0, deck + mh / 2, 0.5 * IN], color: '#f3f0e9', rough: 0.95 });
    const pw = W > 1.2 ? W / 2 - 0.08 : W - 0.16; const pz = -L / 2 + 0.25;
    (W > 1.2 ? [-1, 1] : [0]).forEach((sx) => parts.push({ name: 'Pillow', size: [pw, 0.12, 0.38], at: [sx * (W / 4), deck + mh + 0.06, pz], color: '#ffffff', rough: 1 }));
    return parts;
  }

  /** Can this product be shown in 3D / AR? */
  CAM.arAvailable = (p) => {
    const m = p.arModel || {};
    if (m.off) return false;
    if (m.glb) return true;
    if (p.type === 'mattress') return true;
    return p.type === 'bed' && String(p.style || '').toLowerCase() !== 'bunk';
  };

  /* ---------- the viewer dialog ---------- */
  let mvLoading = null;
  function loadModelViewer() {
    if (customElements.get('model-viewer')) return Promise.resolve();
    if (!mvLoading) {
      mvLoading = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.type = 'module'; s.src = MV_SRC;
        s.onerror = () => { mvLoading = null; reject(new Error('3D viewer failed to load')); };
        document.head.appendChild(s);
        customElements.whenDefined('model-viewer').then(resolve);
      });
    }
    return mvLoading;
  }

  const isPhone = () => window.matchMedia('(pointer: coarse)').matches && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent + (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform) ? ' iPad' : ''));
  CAM.arButtonLabel = () => (isPhone() ? 'View in your room' : 'View in 3D');

  const ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2l8.5 4.9v10.2L12 22l-8.5-4.9V6.9z"/><path d="M12 22V12M20.5 6.9L12 12 3.5 6.9"/></svg>';
  CAM.arIcon = ICON;

  /**
   * Open the viewer. opts: { sizeId, finish, sizes: [sizeId...], onSize(sizeId) }
   */
  CAM.openAR = async (p, opts = {}) => {
    const uploaded = p.arModel && p.arModel.glb ? p.arModel : null;
    let sizeId = opts.sizeId || (p.sizes.includes('queen') ? 'queen' : p.sizes[0]);
    let blobUrl = '';

    const dlg = document.createElement('dialog');
    dlg.className = 'ar-dialog';
    dlg.setAttribute('aria-label', `${p.name} in 3D`);
    dlg.innerHTML = `
      <div class="ar-head"><div><b>${CAM.esc(p.name)}</b><span class="ar-dims"></span></div>
        <button type="button" class="ar-close" aria-label="Close">×</button></div>
      <div class="ar-stage"><p class="ar-loading">Loading 3D view…</p></div>
      ${uploaded ? '' : `<div class="ar-sizes" role="group" aria-label="Size">${p.sizes.map((s) => `<button type="button" class="opt-card" data-ar-size="${s}" aria-pressed="${s === sizeId}"><b>${CAM.esc(CAM.sizeById(s).label)}</b></button>`).join('')}</div>`}
      <p class="ar-note small muted"></p>`;
    document.body.appendChild(dlg);
    const close = () => dlg.close();
    dlg.querySelector('.ar-close').addEventListener('click', close);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); }); // click on the backdrop
    dlg.addEventListener('close', () => { if (blobUrl) URL.revokeObjectURL(blobUrl); dlg.remove(); document.documentElement.classList.remove('ar-lock'); });
    document.documentElement.classList.add('ar-lock');
    dlg.showModal();

    const note = dlg.querySelector('.ar-note');
    const dims = dlg.querySelector('.ar-dims');
    const setDims = () => {
      const z = CAM.sizeById(uploaded ? (uploaded.sizeId || sizeId) : sizeId);
      const extra = uploaded ? '' : p.type === 'mattress' ? ` × ${+p.height || 12} in tall` : ' mattress area';
      dims.textContent = `${z.label} · ${z.inches[0]} × ${z.inches[1]} in${extra}`;
    };
    setDims();

    try { await loadModelViewer(); } catch {
      dlg.querySelector('.ar-stage').innerHTML = '<p class="ar-loading">The 3D viewer could not load. Check your connection and try again.</p>';
      return;
    }

    const srcFor = () => {
      if (uploaded) return uploaded.glb;
      const size = CAM.sizeById(sizeId);
      const parts = p.type === 'bed' ? bedParts(p, size, opts.finish) : mattressParts(p, size, opts.finish);
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      blobUrl = URL.createObjectURL(new Blob([buildGLB(parts, `${p.name} ${size.label}`)], { type: 'model/gltf-binary' }));
      return blobUrl;
    };

    const mv = document.createElement('model-viewer');
    mv.setAttribute('alt', `3D model of the ${p.name}`);
    mv.setAttribute('camera-controls', '');
    mv.setAttribute('touch-action', 'pan-y');
    mv.setAttribute('shadow-intensity', '1');
    mv.setAttribute('environment-image', 'neutral');
    mv.setAttribute('camera-orbit', '30deg 70deg auto');
    mv.setAttribute('ar', '');
    mv.setAttribute('ar-scale', 'fixed'); // real size, customers can't shrink a King to fit
    mv.setAttribute('ar-placement', 'floor');
    // Scene Viewer (Android app) needs a public web address, so it's only used for uploaded models.
    mv.setAttribute('ar-modes', uploaded ? 'webxr scene-viewer quick-look' : 'webxr quick-look');
    if (uploaded && uploaded.usdz) mv.setAttribute('ios-src', uploaded.usdz);
    mv.innerHTML = `<button slot="ar-button" type="button" class="btn btn-primary ar-go">${ICON} View in your room</button>
      <div slot="progress-bar"></div>`;
    mv.src = srcFor();
    const stage = dlg.querySelector('.ar-stage');
    stage.innerHTML = ''; stage.appendChild(mv);

    const explain = () => {
      const tip = 'In AR, point your phone at the floor, move it slowly until the model appears, then drag to place it and twist with two fingers to turn it.';
      const sizeTip = uploaded ? (uploaded.sizeId ? `This model shows the ${CAM.sizeById(uploaded.sizeId).label} size.` : '') : p.type === 'bed'
        ? 'Simple true-size model of the bed footprint with a mattress for scale. Shape and details of the real frame differ.'
        : 'Simple true-size model so you can see how much space this size takes.';
      if (mv.canActivateAR) note.textContent = `${sizeTip} ${tip}`;
      else if (isPhone()) note.textContent = `${sizeTip} Drag to turn it. AR isn't available in this browser: on iPhone use Safari, on Android use Chrome with Google Play Services for AR.`;
      else note.textContent = `${sizeTip} Drag to turn it, scroll to zoom. Open this page on your phone to place it in your room.`;
    };
    mv.addEventListener('load', explain);
    explain();
    mv.addEventListener('error', () => { note.textContent = 'This 3D model could not be loaded.'; });
    mv.addEventListener('ar-status', (e) => {
      if (e.detail.status === 'failed') note.textContent = "AR couldn't start on this phone. You can still turn the model here.";
    });

    dlg.querySelectorAll('[data-ar-size]').forEach((b) => b.addEventListener('click', () => {
      sizeId = b.dataset.arSize;
      dlg.querySelectorAll('[data-ar-size]').forEach((x) => x.setAttribute('aria-pressed', x === b));
      setDims();
      mv.src = srcFor();
      if (opts.onSize) opts.onSize(sizeId);
    }));
  };

  // Exposed for tests and the admin preview.
  CAM.arBuildGLB = (p, sizeId, finish) => {
    const size = CAM.sizeById(sizeId);
    return buildGLB(p.type === 'bed' ? bedParts(p, size, finish) : mattressParts(p, size, finish), p.name);
  };
})(window.CAM);
