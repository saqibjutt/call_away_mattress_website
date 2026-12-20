/* Call Away Mattress: "Feel it" firmness test.
 *
 * Three views, opened from the Firmness box on a mattress page:
 *   Photo      press and hold the real product photo: it dents where you press
 *   Inside     cut-away of the layers: the top sinks, coils squash
 *   Lie down   a person lies on their side on the mattress and sinks in; the spine
 *              line shows whether it stays straight
 * Each press has a matching sound and, on Android phones, a short vibration.
 *
 * Everything comes from data the admin already enters for a mattress:
 *   firmness (1-10)  -> how deep and wide it sinks, how deep the sound is
 *   firmness label   -> the words shown
 *   materials        -> how it moves: memory foam sinks and returns slowly, coils and
 *                       innerspring bounce back, latex springs back quickly
 *   images           -> the Photo view (first photo)
 *
 * Use: CAM.feel.mount(element, product, { modes }) returns { el, update(product), setMode(m), destroy() }.
 * On the product page it adds itself to the picture gallery automatically.
 */
(function (CAM) {
  const NS = 'http://www.w3.org/2000/svg';
  const W = 600; const H = 230; const X0 = 20; const X1 = W - 20; const TOP = 96; const BOTTOM = 196;
  const SOUND_KEY = 'cam-feel-sound';
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

  /* ---------- what the firmness means ---------- */
  function labelFor(f) {
    f = Math.round(f);
    if (f <= 2) return 'Plush';
    if (f === 3) return 'Soft';
    if (f === 4) return 'Medium-soft';
    if (f === 5) return 'Medium';
    if (f <= 7) return 'Medium-firm';
    if (f === 8) return 'Firm';
    return 'Extra firm';
  }
  function groupFor(f) {
    f = Math.round(f);
    if (f <= 4) return 'soft';
    if (f === 5) return 'medium';
    if (f <= 7) return 'medium-firm';
    return 'firm';
  }
  function sleeperFor(f) {
    if (f <= 3) return 'Best for side sleepers and lighter bodies';
    if (f <= 5) return 'Great for side and combination sleepers';
    if (f <= 7) return 'Suits most sleepers: back, side and combination';
    return 'Best for back and stomach sleepers';
  }
  /* How well a sleeper's spine lines up: [level, words]. level: good | ok | poor */
  function postureFor(f, pose) {
    if (pose === 'side') {
      if (f <= 2) return ['ok', 'Hips sink in deep. Lovely and soft, best if you are lighter.'];
      if (f <= 6) return ['good', 'Shoulders and hips sink in just enough, so the spine stays straight.'];
      if (f === 7) return ['ok', 'Good support, a little firm on the shoulders for side sleeping.'];
      return ['poor', 'Shoulders and hips stay high, so you feel pressure there on your side.'];
    }
    if (f <= 3) return ['poor', 'Hips sink lower than the shoulders, so the lower back curves.'];
    if (f === 4) return ['ok', 'Soft hug, the hips sink a little on your back.'];
    if (f <= 8) return ['good', 'Even support from shoulders to hips. The spine stays straight.'];
    return ['ok', 'Very flat support. The lower back may feel a small gap.'];
  }
  /* How the comfort layers move. Spring constants are per second². */
  function profileFor(materials) {
    const m = (materials || []).join(' ').toLowerCase();
    const coil = /coil|innerspring|spring|hybrid/.test(m);
    const memory = /memory|gel/.test(m);
    const latex = /latex/.test(m);
    if (memory && !coil) return { id: 'memory', word: 'sinks in slowly and hugs, then rises back gently', kIn: 30, cIn: 14, kOut: 9, cOut: 7, bounce: false };
    if (latex && !coil) return { id: 'latex', word: 'gives quickly and springs right back', kIn: 160, cIn: 22, kOut: 220, cOut: 18, bounce: true };
    if (coil && memory) return { id: 'hybrid', word: 'contours a little, with a springy coil lift', kIn: 90, cIn: 18, kOut: 140, cOut: 11, bounce: true };
    if (coil) return { id: 'coil', word: 'bouncy coil support that pushes back', kIn: 160, cIn: 16, kOut: 260, cOut: 9, bounce: true };
    return { id: 'foam', word: 'even, supportive foam feel', kIn: 80, cIn: 18, kOut: 90, cOut: 16, bounce: false };
  }
  function layersFor(materials, profile) {
    const m = (materials || []).join(' ').toLowerCase();
    const rows = [{ name: 'Cover', c: '#f1ece3', h: 8 }];
    if (m.includes('pillow top') || m.includes('euro')) rows.push({ name: 'Pillow top', c: '#ffffff', h: 16 });
    if (m.includes('latex')) rows.push({ name: 'Latex', c: '#efe3b8', h: 18 });
    if (m.includes('gel')) rows.push({ name: 'Gel foam', c: '#cfe6f0', h: 14 });
    if (m.includes('memory')) rows.push({ name: 'Memory foam', c: '#e9e4f2', h: 18 });
    if (profile.id === 'coil' || profile.id === 'hybrid') rows.push({ name: 'Coils', c: '#eef0f4', h: 40, coil: true });
    else rows.push({ name: 'Support foam', c: '#e6e1d8', h: 30 });
    rows.push({ name: 'Base', c: '#d6d2ca', h: 14 });
    const total = rows.reduce((s, r) => s + r.h, 0);
    let y = TOP;
    rows.forEach((r) => { r.top = y; r.h = (r.h / total) * (BOTTOM - TOP); y += r.h; r.bottom = y; });
    return rows;
  }
  /* About how far a hand pushes in (inches), for the words under the picture. */
  const sinkInches = (f) => Math.round((0.4 + (10 - f) * 0.36) * 4) / 4;
  const depthPx = (f) => 5 + ((10 - f) / 9) * 58;
  const widthPx = (f) => 37 + (10 - f) * 7;

  /* ---------- sound (made in the browser, no files) ---------- */
  let ctx = null; let noiseBuf = null;
  function audio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function env(g, t, attack, peak, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }
  function noise(a, t, { type = 'lowpass', freq = 400, q = 0.7, attack = 0.02, peak = 0.3, decay = 0.3 }) {
    const src = a.createBufferSource(); src.buffer = noiseBuf;
    const f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = a.createGain(); env(g, t, attack, peak, decay);
    src.connect(f).connect(g).connect(a.destination);
    src.start(t); src.stop(t + attack + decay + 0.05);
  }
  function tone(a, t, { wave = 'sine', from = 120, to = 60, attack = 0.005, peak = 0.3, decay = 0.2, wobble = 0 }) {
    const o = a.createOscillator(); o.type = wave;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + attack + decay);
    const g = a.createGain(); env(g, t, attack, peak, decay);
    if (wobble) {
      const l = a.createOscillator(); l.frequency.value = 18;
      const lg = a.createGain(); lg.gain.value = wobble;
      l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + attack + decay + 0.05);
    }
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + attack + decay + 0.05);
  }
  /* Press: soft = long, low, muffled "whumpf"; firm = short, tighter "thock". */
  function soundPress(f, profile, strength = 1) {
    const a = audio(); if (!a) return;
    const t = a.currentTime + 0.01; const soft = (10 - f) / 9; const v = 0.35 + 0.65 * strength;
    noise(a, t, { freq: 180 + f * 110, attack: 0.01 + soft * 0.06, peak: 0.22 * v, decay: 0.1 + soft * 0.45 });
    tone(a, t, { from: 70 + f * 16, to: 38 + f * 5, attack: 0.004 + soft * 0.02, peak: (0.18 + f * 0.035) * v, decay: 0.07 + soft * 0.22 });
    if (profile.id === 'memory') noise(a, t + 0.05, { type: 'bandpass', freq: 900, q: 0.6, attack: 0.15, peak: 0.035 * v, decay: 0.6 });
    if (profile.id === 'coil' || profile.id === 'hybrid') tone(a, t + 0.02, { wave: 'triangle', from: 320 + f * 12, to: 250, attack: 0.01, peak: 0.025 * v, decay: 0.12, wobble: 12 });
  }
  /* Release: coils give a little spring "boing", latex a quick pat, foam a soft exhale. */
  function soundRelease(f, profile, depth) {
    const a = audio(); if (!a || depth < 0.15) return;
    const t = a.currentTime + 0.01;
    if (profile.id === 'coil' || profile.id === 'hybrid') {
      tone(a, t, { wave: 'triangle', from: 210 + f * 8, to: 150 + f * 6, attack: 0.008, peak: 0.06 * depth, decay: 0.35, wobble: 22 });
    } else if (profile.id === 'latex') {
      tone(a, t, { from: 140 + f * 10, to: 90, attack: 0.004, peak: 0.12 * depth, decay: 0.09 });
    } else {
      noise(a, t, { type: 'bandpass', freq: 700, q: 0.5, attack: 0.08, peak: 0.05 * depth, decay: profile.id === 'memory' ? 0.9 : 0.4 });
    }
  }
  function buzz(pattern) { try { if (navigator.vibrate) navigator.vibrate(pattern); } catch { /* not supported */ } }
  const soundOn = () => { try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch { return true; } };

  /* ---------- icons ---------- */
  const el = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v)); return n; };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const speaker = (on) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/>${on ? '<path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/>' : '<path d="m22 9-6 6"/><path d="m16 9 6 6"/>'}</svg>`;
  const HAND_PATHS = '<path d="M18 11V6a2 2 0 0 0-4 0v4"/><path d="M14 10V4a2 2 0 0 0-4 0v6"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-6-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>';
  const handIcon = (size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${HAND_PATHS}</svg>`;
  const bedIcon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/></svg>';

  /* Press marker: an open hand in a white disc, drawn into an SVG (used by Inside view). */
  function svgMarker() {
    const g = el('g', { class: 'feel-marker' });
    g.innerHTML = `<circle class="feel-ripple" r="22"/><circle class="feel-disc" r="20"/><g transform="translate(-11 -11) scale(.92)" class="feel-palm" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${HAND_PATHS}</g>`;
    return g;
  }

  function mount(host, product, { modes: allowed } = {}) {
    let p = {}; let f = 6; let profile = profileFor([]); let layers = []; let tryF = null; let mode = ''; let pose = 'side';
    let photo = null; let photoKey = ''; let photoData = null; let photoTainted = false;
    const box = document.createElement('div');
    box.className = 'feel-test';
    box.innerHTML = `
      <div class="feel-head">
        <div class="feel-modes" role="tablist"></div>
        <button type="button" class="feel-sound" aria-pressed="${soundOn()}" title="Sound on or off">${speaker(soundOn())}<span class="sr-only">Sound</span></button>
      </div>
      <div class="feel-stage" role="button" tabindex="0">
        <canvas class="feel-canvas" hidden></canvas>
        <span class="feel-hint"><span class="feel-hint-ico">${handIcon(20)}</span><b>Press &amp; hold</b></span>
        <span class="feel-meter"><i></i></span>
        <div class="feel-lie-bar" hidden>
          <button type="button" class="feel-lie-go"></button>
        </div>
        <span class="feel-dot" hidden><span class="feel-ripple-h"></span><span class="feel-disc-h">${handIcon(22)}</span></span>
      </div>
      <div class="feel-read" aria-live="polite"><b class="feel-depth"></b><span class="feel-word"></span></div>
      <div class="feel-compare"></div>`;
    const stage = box.querySelector('.feel-stage');
    const canvas = box.querySelector('.feel-canvas');
    const hint = box.querySelector('.feel-hint');
    const meter = box.querySelector('.feel-meter i');
    const dot = box.querySelector('.feel-dot');
    const lieBar = box.querySelector('.feel-lie-bar');
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true', focusable: 'false', class: 'feel-svg' });
    stage.prepend(svg);
    const shadow = el('ellipse', { class: 'feel-shadow', cx: W / 2, cy: BOTTOM + 14, rx: (X1 - X0) / 2, ry: 6 });
    const gLayers = el('g'); const gCoils = el('g', { class: 'feel-coils' }); const gOutline = el('path', { class: 'feel-outline' });
    const gBody = el('g', { class: 'feel-body' }); const marker = svgMarker();
    svg.append(shadow, gLayers, gCoils, gOutline, gBody, marker);

    /* physics state: depth 0..1 of the full sink for this firmness */
    let depth = 0; let vel = 0; let target = 0; let pressing = false; let pressT = 0; let x = W / 2; let y = 0.5; let raf = 0; let last = 0; let peak = 0;
    let lieCache = { key: '' };
    let lying = false; let drop = 1; // Lie down: 1 = person above the bed, 0 = on it

    const curF = () => (tryF == null ? f : tryF);

    /* ----- Inside and Lie down drawings ----- */
    function surfaceFn(bumps) {
      // bumps: [{x, d, s}] -> y offset at px. Deepest bump wins.
      return (px) => bumps.reduce((m, b) => Math.max(m, b.d * Math.exp(-((px - b.x) ** 2) / (2 * b.s * b.s))), 0);
    }
    function drawMattress(sfn) {
      const N = 80; const xs = Array.from({ length: N + 1 }, (_, i) => X0 + ((X1 - X0) * i) / N);
      const yAt = (y0, px) => {
        const atten = Math.pow(clamp((BOTTOM - y0) / (BOTTOM - TOP), 0, 1), profile.id === 'memory' ? 2.2 : 1.4);
        return y0 + sfn(px) * atten;
      };
      const edge = (y0) => xs.map((px) => [px, yAt(y0, px)]);
      gLayers.textContent = '';
      layers.forEach((r) => {
        const pts = edge(r.top).concat(edge(r.bottom).reverse()).map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ');
        gLayers.appendChild(el('polygon', { points: pts, fill: r.c }));
      });
      gCoils.textContent = '';
      const coil = layers.find((r) => r.coil);
      if (coil) {
        for (let cx = X0 + 18; cx < X1 - 8; cx += 22) {
          const t = yAt(coil.top, cx) + 2; const b = coil.bottom - 2; const turns = 5; const hgt = b - t;
          let d = `M${cx} ${t}`;
          for (let k = 1; k <= turns * 2; k++) d += ` L${cx + (k % 2 ? 6 : -6)} ${t + (hgt * k) / (turns * 2)}`;
          gCoils.appendChild(el('path', { d }));
        }
      }
      const r = 10; let o = `M${X0} ${BOTTOM - r} L${X0} ${TOP + r} Q${X0} ${TOP} ${X0 + r} ${TOP}`;
      edge(TOP).forEach(([a, b]) => { if (a > X0 + r && a < X1 - r) o += ` L${a.toFixed(1)} ${b.toFixed(1)}`; });
      o += ` L${X1 - r} ${TOP} Q${X1} ${TOP} ${X1} ${TOP + r} L${X1} ${BOTTOM - r} Q${X1} ${BOTTOM} ${X1 - r} ${BOTTOM} L${X0 + r} ${BOTTOM} Q${X0} ${BOTTOM} ${X0} ${BOTTOM - r} Z`;
      gOutline.setAttribute('d', o);
    }
    function drawInside() {
      const F = curF(); const d = depth * depthPx(F);
      drawMattress(surfaceFn([{ x, d, s: widthPx(F) }]));
      gBody.textContent = '';
      const sy = TOP + d * 0.98;
      marker.style.display = '';
      marker.setAttribute('transform', `translate(${x} ${sy - 22}) scale(${pressing ? 0.9 : 1})`);
      marker.style.setProperty('--ring', (0.6 + clamp(depth, 0, 1) * (widthPx(F) / 40)).toFixed(2));
      marker.classList.toggle('on', pressing || depth > 0.05);
    }
    /* A person lying down. Points along the body: x, how much weight presses there, how thick the body is. */
    const BODY = {
      side: { head: [92, 0.2, 21], shoulder: [168, 0.8, 20], waist: [248, 0.45, 20], hip: [322, 1, 21], knee: [430, 0.4, 12], foot: [530, 0.15, 10] },
      back: { head: [92, 0.2, 19], shoulder: [168, 0.6, 17], waist: [248, 0.55, 15], hip: [322, 0.95, 18], knee: [430, 0.35, 12], foot: [530, 0.2, 9] },
    };
    function drawLie() {
      const F = curF(); const B = BODY[pose]; const soft = (10 - F) / 9;
      const maxD = (5 + soft * 40) * (pose === 'side' ? 1.15 : 1);
      // One continuous body impression: weight along the body (deepest at the hips and shoulders),
      // softened by a blur that is wider on softer mattresses, so the edges roll off like real foam.
      // It fades out a short way past the shoulders and feet, never across the whole bed.
      const key = `${pose}|${F}`;
      if (lieCache.key !== key) {
        const prof = [[56, 0.1], [132, 0.1], [148, 0.35],
          ...['shoulder', 'waist', 'hip', 'knee', 'foot'].map((k) => [B[k][0], B[k][1]]), [B.foot[0] + 8, 0.1]];
        const raw = (px) => {
          if (px < prof[0][0] || px > prof[prof.length - 1][0]) return 0;
          for (let i = 1; i < prof.length; i++) {
            if (px <= prof[i][0]) { const [x0, w0] = prof[i - 1]; const [x1, w1] = prof[i]; return w0 + ((w1 - w0) * (px - x0)) / (x1 - x0); }
          }
          return 0;
        };
        const sig = 10 + soft * 12; const rad = Math.ceil(sig * 3); const step = 2;
        const ker = []; for (let k = -rad; k <= rad; k += step) ker.push([k, Math.exp(-(k * k) / (2 * sig * sig))]);
        const kSum = ker.reduce((t, [, v]) => t + v, 0);
        const arr = [];
        for (let px = 0; px <= W; px += step) arr.push(ker.reduce((t, [k, v]) => t + raw(px + k) * v, 0) / kSum);
        lieCache = { key, arr, step };
      }
      const { arr, step: st } = lieCache;
      const sfn = (px) => {
        const i = clamp(px / st, 0, arr.length - 1); const i0 = Math.floor(i); const i1 = Math.min(arr.length - 1, i0 + 1);
        return depth * maxD * (arr[i0] + (arr[i1] - arr[i0]) * (i - i0));
      };
      drawMattress(sfn);
      marker.style.display = 'none';
      const lift = drop * -70;
      const surf = (px) => TOP + sfn(px) * 0.98 + lift;
      // The body lies along the dented surface, so it fills its own impression.
      const along = (x0, x1, half) => {
        let d = ''; for (let px = x0; px <= x1; px += 6) d += `${d ? ' L' : 'M'}${px} ${(surf(px) - half).toFixed(1)}`;
        return d;
      };
      const P = Object.fromEntries(Object.keys(B).map((k) => [k, [B[k][0], surf(B[k][0]) - B[k][2]]]));
      const pillowY = TOP + sfn(92) * 0.9 - 14;
      const headY = Math.min(P.head[1], pillowY - 17);
      const [level] = postureFor(F, pose);
      const colours = { good: '#2f7d5b', ok: '#e0a33d', poor: '#c4573e' };
      const pressure = pose === 'side' ? clamp((F - 5) / 5, 0, 1) : clamp((F - 7) / 3, 0, 1) * 0.6;
      const settled = drop < 0.05;
      const torsoHalf = pose === 'side' ? 20 : 16; const legHalf = pose === 'side' ? 12 : 10;
      gBody.innerHTML = `
        <rect class="feel-pillow" x="52" y="${pillowY.toFixed(1)}" width="84" height="18" rx="9"/>
        <g opacity="${(1 - drop * 0.6).toFixed(2)}">
        <path class="feel-leg" d="${along(B.hip[0], B.foot[0], legHalf)}" stroke-width="${legHalf * 2}"/>
        <path class="feel-torso" d="${along(B.shoulder[0] - 6, B.hip[0], torsoHalf)}" stroke-width="${torsoHalf * 2}"/>
        ${pose === 'side' ? `<circle class="feel-hip" cx="${B.hip[0]}" cy="${(surf(B.hip[0]) - 23).toFixed(1)}" r="23"/>` : ''}
        <path class="feel-arm" d="${along(B.shoulder[0] + 6, B.waist[0] + 30, torsoHalf + (pose === 'side' ? 10 : 4))}" stroke-width="12"/>
        <circle class="feel-head-c" cx="${P.head[0]}" cy="${headY.toFixed(1)}" r="19"/>
        <path class="feel-hair" d="M${P.head[0] - 19} ${headY.toFixed(1)} a19 19 0 0 1 30 -15"/>
        ${settled ? `<path class="feel-spine" stroke="${colours[level]}" d="${along(B.shoulder[0] - 8, B.hip[0] + 4, torsoHalf)}"/>` : ''}
        ${settled && level !== 'good' && pressure > 0.05 ? ['shoulder', 'hip'].map((k) => `<ellipse class="feel-pressure" cx="${B[k][0]}" cy="${(TOP + sfn(B[k][0]) + 2).toFixed(1)}" rx="${(18 + pressure * 10).toFixed(1)}" ry="6" opacity="${(0.25 + pressure * 0.55).toFixed(2)}"/>`).join('') : ''}
        </g>`;
    }

    /* ----- Photo view: the real product photo dents where you press ----- */
    function fitCanvas() {
      const r = stage.getBoundingClientRect(); const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(r.width * dpr)); const h = Math.max(1, Math.round(r.height * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; photoData = null; }
    }
    function basePhoto() {
      fitCanvas();
      const c = canvas.getContext('2d'); const cw = canvas.width; const ch = canvas.height;
      c.clearRect(0, 0, cw, ch);
      if (!photo || !photo.complete || !photo.naturalWidth) return null;
      const sc = Math.min(cw / photo.naturalWidth, ch / photo.naturalHeight);
      const w = photo.naturalWidth * sc; const h = photo.naturalHeight * sc;
      c.drawImage(photo, (cw - w) / 2, (ch - h) / 2, w, h);
      if (!photoTainted && !photoData) {
        try { photoData = c.getImageData(0, 0, cw, ch); } catch { photoTainted = true; }
      }
      return c;
    }
    function drawPhoto() {
      marker.style.display = 'none';
      const c = basePhoto(); if (!c) return;
      const cw = canvas.width; const ch = canvas.height; const F = curF();
      const dd = clamp(depth, -0.15, 1.1);
      const R = cw * (0.11 + ((10 - F) / 9) * 0.14); const cx = (x / W) * cw; const cy = y * ch;
      const sink = dd * R * (0.1 + ((10 - F) / 9) * 0.4);
      if (Math.abs(dd) > 0.003 && photoData) {
        const x0 = Math.max(0, Math.floor(cx - R)); const y0 = Math.max(0, Math.floor(cy - R));
        const x1 = Math.min(cw, Math.ceil(cx + R)); const y1 = Math.min(ch, Math.ceil(cy + R));
        const bw = x1 - x0; const bh = y1 - y0;
        if (bw > 0 && bh > 0) {
          const out = c.createImageData(bw, bh); const src = photoData.data; const o = out.data;
          for (let j = 0; j < bh; j++) {
            for (let i = 0; i < bw; i++) {
              const px = x0 + i; const py = y0 + j; const dx = px - cx; const dy = py - cy;
              const r = Math.sqrt(dx * dx + dy * dy); let sx = px; let sy = py; let shade = 1;
              if (r < R) {
                const t = 1 - r / R; const tt = t * t * (3 - 2 * t); // smooth fall-off
                const pull = 1 + (sink / R) * tt * 1.6; // pinch toward the press point
                sx = cx + dx * pull; sy = cy + dy * pull - sink * tt * 0.9; // and pushed down
                shade = 1 - dd * 0.32 * tt * (0.4 + 0.6 * clamp((dy + R * 0.3) / R, 0, 1)) + (dy < 0 ? dd * 0.08 * tt : 0);
              }
              const qx = clamp(Math.round(sx), 0, cw - 1); const qy = clamp(Math.round(sy), 0, ch - 1);
              const si = (qy * cw + qx) * 4; const oi = (j * bw + i) * 4;
              o[oi] = src[si] * shade; o[oi + 1] = src[si + 1] * shade; o[oi + 2] = src[si + 2] * shade; o[oi + 3] = src[si + 3];
            }
          }
          c.putImageData(out, x0, y0);
        }
      } else if (Math.abs(dd) > 0.003) { // photo from a server that blocks reading pixels: shading only
        const g = c.createRadialGradient(cx, cy + sink * 0.3, 0, cx, cy, R);
        g.addColorStop(0, `rgba(30,25,20,${(0.35 * dd).toFixed(3)})`); g.addColorStop(0.7, `rgba(30,25,20,${(0.12 * dd).toFixed(3)})`); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
      }
    }
    function placeDot() {
      if (mode !== 'photo') { dot.hidden = true; return; }
      dot.hidden = false;
      dot.style.left = `${(x / W) * 100}%`; dot.style.top = `${y * 100}%`;
      dot.classList.toggle('on', pressing);
      dot.style.setProperty('--ring', (0.8 + clamp(depth, 0, 1) * (widthPx(curF()) / 35)).toFixed(2));
    }

    function draw() {
      if (mode === 'photo') { svg.style.display = 'none'; canvas.hidden = false; drawPhoto(); } else {
        svg.style.display = ''; canvas.hidden = true;
        if (mode === 'lie') drawLie(); else drawInside();
      }
      placeDot();
      meter.style.width = `${clamp(depth, 0, 1) * 100}%`;
    }
    function step(now) {
      const dt = Math.min(0.033, (now - (last || now)) / 1000); last = now;
      if (mode === 'lie') {
        const goal = lying ? 0 : 1;
        drop += (goal - drop) * Math.min(1, dt * (lying ? 7 : 5));
        if (Math.abs(goal - drop) < 0.01) drop = goal;
        target = lying && drop < 0.15 ? 1 : 0;
      } else if (pressing) target = clamp(0.35 + (now - pressT) / 900, 0, 1); // hold longer to press harder
      const active = mode === 'lie' ? lying : pressing;
      const k = active ? profile.kIn : profile.kOut; const c = active ? profile.cIn : profile.cOut;
      if (reduce) { depth += (target - depth) * Math.min(1, dt * 12); vel = 0; } else {
        vel += (k * (target - depth) - c * vel) * dt; depth += vel * dt;
      }
      if (!profile.bounce && !active) depth = Math.max(0, depth); // foam never pops above flat
      depth = clamp(depth, -0.12, 1.08);
      peak = Math.max(peak, depth);
      draw();
      const moving = Math.abs(depth - target) > 0.002 || Math.abs(vel) > 0.002 || (mode === 'lie' && drop !== (lying ? 0 : 1));
      if ((mode !== 'lie' && pressing) || moving) raf = requestAnimationFrame(step);
      else { depth = target; vel = 0; draw(); raf = 0; last = 0; }
    }
    const kick = () => { if (!raf) { last = 0; raf = requestAnimationFrame(step); } };

    function words() {
      const F = curF();
      const name = tryF == null ? `${p.firmnessLabel || labelFor(F)} · ${F}/10` : `${labelFor(F)} · ${F}/10 (for comparison)`;
      if (mode === 'lie') {
        const [level, text] = postureFor(F, pose);
        box.querySelector('.feel-depth').innerHTML = `${esc(name)} <span class="feel-level ${level}">${{ good: 'Straight spine', ok: 'Okay', poor: 'Not ideal' }[level]}</span>`;
        box.querySelector('.feel-word').textContent = `${pose === 'side' ? 'On your side' : 'On your back'}: ${text}`;
      } else {
        box.querySelector('.feel-depth').textContent = `${name} · sinks about ${sinkInches(F)} in`;
        box.querySelector('.feel-word').textContent = `${profile.word.charAt(0).toUpperCase()}${profile.word.slice(1)}. ${sleeperFor(F)}.`;
      }
      stage.setAttribute('aria-label', mode === 'lie'
        ? `Person lying on ${p.name || 'this mattress'}, ${labelFor(F)}, ${F} out of 10`
        : `Press and hold to feel how firm ${p.name || 'this mattress'} is: ${labelFor(F)}, ${F} out of 10`);
    }
    function pointAt(e) {
      const r = stage.getBoundingClientRect();
      x = clamp(((e.clientX - r.left) / r.width) * W, X0 + 30, X1 - 30);
      y = clamp((e.clientY - r.top) / r.height, 0.08, 0.92);
    }
    function press(e) {
      if (mode === 'lie') return;
      if (e) pointAt(e); else { x = W / 2; y = 0.55; }
      pressing = true; pressT = performance.now(); peak = 0;
      box.classList.add('pressed'); hint.hidden = true;
      const F = curF();
      if (soundOn()) soundPress(F, profile, 0.7);
      buzz(F >= 8 ? 12 : F >= 5 ? 22 : [30, 20, 18]);
      kick();
    }
    function release() {
      if (!pressing) return;
      pressing = false; target = 0; box.classList.remove('pressed');
      const F = curF();
      if (soundOn()) soundRelease(F, profile, clamp(peak, 0, 1));
      if (profile.bounce && peak > 0.3) buzz([6, 50, 6]);
      kick();
    }
    function setLying(on) {
      lying = on; peak = 0;
      lieBar.querySelector('.feel-lie-go').innerHTML = `${bedIcon}<span>${on ? 'Get up' : 'Lie down'}</span>`;
      if (on) setTimeout(() => { if (lying && mode === 'lie') { if (soundOn()) soundPress(curF(), profile, 1); buzz(curF() >= 7 ? 18 : [40, 20, 25]); } }, reduce ? 0 : 260);
      else if (soundOn()) soundRelease(curF(), profile, 0.6);
      kick();
    }
    stage.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || mode === 'lie' || e.target.closest('button')) return;
      e.preventDefault();
      try { stage.setPointerCapture(e.pointerId); } catch { /* old browsers */ }
      press(e);
    });
    stage.addEventListener('pointermove', (e) => { if (pressing) { pointAt(e); if (!raf) draw(); } });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => stage.addEventListener(ev, release));
    stage.addEventListener('contextmenu', (e) => e.preventDefault());
    stage.addEventListener('keydown', (e) => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && e.target === stage) { e.preventDefault(); if (mode === 'lie') setLying(!lying); else press(null); }
    });
    stage.addEventListener('keyup', (e) => { if ((e.key === ' ' || e.key === 'Enter') && e.target === stage) { e.preventDefault(); release(); } });
    stage.addEventListener('blur', release);
    box.querySelector('.feel-sound').addEventListener('click', (e) => {
      const on = !soundOn();
      try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); } catch { /* private mode */ }
      e.currentTarget.setAttribute('aria-pressed', on); e.currentTarget.innerHTML = `${speaker(on)}<span class="sr-only">Sound</span>`;
      if (on) soundPress(curF(), profile, 0.4);
    });
    lieBar.querySelector('.feel-lie-go').addEventListener('click', () => setLying(!lying));
    function drawLieBar() { lieBar.querySelectorAll('[data-pose]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.pose === pose)); }

    function modeList() {
      const list = [];
      if (p.images && p.images.length) list.push(['photo', 'Photo']);
      list.push(['inside', 'Inside'], ['lie', 'Lie down']);
      return allowed ? list.filter(([m]) => allowed.includes(m)) : list;
    }
    function drawModes() {
      const tabs = box.querySelector('.feel-modes'); const list = modeList();
      tabs.hidden = list.length < 2;
      tabs.innerHTML = list.map(([m, l]) => `<button type="button" role="tab" data-mode="${m}" aria-selected="${m === mode}">${m === 'lie' ? bedIcon : handIcon(16)}<span>${l}</span></button>`).join('');
      tabs.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
    }
    function setMode(m) {
      if (!modeList().some(([k]) => k === m)) m = modeList()[0][0];
      release(); mode = m; depth = 0; vel = 0; target = 0;
      box.dataset.mode = m;
      hint.hidden = m === 'lie'; lieBar.hidden = m !== 'lie';
      drawModes(); drawLieBar(); words();
      if (m === 'photo') loadPhoto();
      if (m === 'lie') { drop = 1; setLying(true); } else { lying = false; drop = 1; }
      draw();
    }
    function loadPhoto() {
      const src = p.images && p.images[0];
      if (!src || src === photoKey) return;
      photoKey = src; photoData = null; photoTainted = false;
      const img = new Image(); img.decoding = 'async'; img.crossOrigin = 'anonymous';
      img.onload = () => { photo = img; if (mode === 'photo') draw(); };
      img.onerror = () => { // the photo's server does not allow reading pixels: load it plainly, dent with shading only
        const plain = new Image(); plain.onload = () => { photo = plain; photoTainted = true; if (mode === 'photo') draw(); }; plain.src = src;
      };
      img.src = src;
    }
    if (window.ResizeObserver) new ResizeObserver(() => { if (mode === 'photo' && box.isConnected) draw(); }).observe(stage);

    function drawCompare() {
      const cmp = box.querySelector('.feel-compare');
      const refs = [[3, 'Soft'], [f, 'This one'], [9, 'Firm']].filter(([v], i) => i === 1 || Math.abs(v - f) >= 2);
      cmp.innerHTML = `<span>Compare</span>${refs.map(([v, l]) => `<button type="button" data-f="${l === 'This one' ? '' : v}" aria-pressed="${(l === 'This one' && tryF == null) || (l !== 'This one' && tryF === v)}">${l} <small>${v}/10</small></button>`).join('')}`;
      cmp.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
        tryF = b.dataset.f === '' ? null : +b.dataset.f;
        drawCompare(); words(); draw();
        if (mode === 'lie') { drop = 1; depth = 0; vel = 0; setLying(true); } else { press(null); setTimeout(release, 650); }
      }));
    }
    function update(next) {
      p = next || {};
      f = clamp(Math.round(+p.firmness || 6), 1, 10);
      profile = profileFor(p.materials);
      layers = layersFor(p.materials, profile);
      tryF = null;
      drawCompare();
      setMode(modeList().some(([k]) => k === mode) ? mode : modeList()[0][0]);
    }
    host.appendChild(box);
    update(product);
    return { el: box, update, setMode, refresh: draw, destroy() { cancelAnimationFrame(raf); box.remove(); } };
  }

  CAM.feel = { mount, labelFor, groupFor, sleeperFor, profileFor, postureFor, handIcon };

  /* ---------- product page: "Press to feel it" in the Firmness box opens the test right there ---------- */
  const pdp = document.getElementById('pdp');
  if (pdp && CAM.api) {
    let widget = null; let product = null; let open = false; let panel = null; let link = null;
    function attach() {
      const meter = pdp.querySelector('.firm-meter');
      if (!meter || !product || product.type !== 'mattress' || !product.firmness) return;
      if (!link) {
        link = document.createElement('button'); link.type = 'button'; link.className = 'feel-link';
        link.innerHTML = `<span class="feel-link-ico">${handIcon(20)}</span><span><b>Press to feel it</b><small>Press the mattress or watch someone lie on it</small></span>`;
        link.addEventListener('click', () => { open = true; attach(); });
        panel = document.createElement('div'); panel.className = 'feel-panel';
        panel.innerHTML = '<button type="button" class="feel-close" aria-label="Close the firmness test">×</button>';
        panel.querySelector('.feel-close').addEventListener('click', () => { open = false; attach(); link.focus(); });
        panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { open = false; attach(); link.focus(); } });
      }
      const show = open ? panel : link; const hide = open ? link : panel;
      if (hide.isConnected) hide.remove();
      if (!meter.contains(show)) {
        meter.appendChild(show);
        if (open) { if (!widget) widget = mount(panel, product); else widget.refresh(); }
      }
    }
    CAM.api.getProduct(CAM.qs('id') || '').then((p) => {
      product = p;
      if (CAM.qs('feel') != null) open = true; // product.html?id=…&feel opens it straight away
      attach();
      if (open) { const m = pdp.querySelector('.firm-meter'); if (m) m.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); }
    }).catch(() => {});
    new MutationObserver(attach).observe(pdp, { childList: true });
  }
})(window.CAM = window.CAM || {});
