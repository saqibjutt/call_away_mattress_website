/* Call Away Mattress: "Press to feel" firmness test.
 *
 * Shows a cut-away of the mattress. The shopper presses and holds on it and the
 * surface sinks by an amount that matches the mattress firmness (1 plush to 10 firm),
 * with a matching sound and, on phones that support it, a short vibration.
 *
 * Everything comes from data the admin already enters for a mattress:
 *   firmness (1-10)  -> how deep it sinks, how wide it hugs, how deep the sound is
 *   firmness label   -> the words shown
 *   materials        -> how it moves: memory foam sinks slowly and comes back slowly,
 *                       coils and innerspring bounce back, latex springs back quickly
 *
 * Use: CAM.feel.mount(element, { name, firmness, firmnessLabel, materials, compare })
 *      returns { update(product), destroy() }.
 * On the product page it attaches itself to the firmness box automatically.
 */
(function (CAM) {
  const NS = 'http://www.w3.org/2000/svg';
  const W = 600; const H = 214; const X0 = 24; const X1 = W - 24; const TOP = 80; const BOTTOM = 184;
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
  const sinkInches = (f) => Math.round((0.3 + (10 - f) * 0.32) * 4) / 4;
  const depthPx = (f) => 4 + ((10 - f) / 9) * 48;
  const widthPx = (f) => 34 + (10 - f) * 6;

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

  /* ---------- drawing ---------- */
  const el = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v)); return n; };
  const icon = (on) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/>${on ? '<path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/>' : '<path d="m22 9-6 6"/><path d="m16 9 6 6"/>'}</svg>`;

  function mount(host, product) {
    let p = null; let f = 6; let profile = profileFor([]); let layers = []; let tryF = null;
    const box = document.createElement('div');
    box.className = 'feel-test';
    box.innerHTML = `
      <div class="feel-head"><b>Press to feel it</b><span class="feel-sub">Press and hold the mattress</span>
        <button type="button" class="feel-sound" aria-pressed="${soundOn()}" title="Sound on or off">${icon(soundOn())}<span class="sr-only">Sound</span></button></div>
      <div class="feel-stage" role="button" tabindex="0"></div>
      <div class="feel-read" aria-live="polite"><b class="feel-depth"></b><span class="feel-word"></span></div>
      <div class="feel-compare"><span>Compare</span></div>`;
    const stage = box.querySelector('.feel-stage');
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true', focusable: 'false' });
    stage.appendChild(svg);
    const gLayers = el('g'); const gCoils = el('g', { class: 'feel-coils' }); const gOutline = el('path', { class: 'feel-outline' });
    const shadow = el('ellipse', { class: 'feel-shadow', cx: W / 2, cy: BOTTOM + 14, rx: (X1 - X0) / 2, ry: 6 });
    const hand = el('g', { class: 'feel-hand' });
    hand.innerHTML = '<g transform="scale(.7)"><rect x="-27" y="-96" width="54" height="42" rx="17"/><rect x="-9" y="-66" width="18" height="66" rx="9"/><path d="M-4 -12h8" class="feel-nail"/></g>';
    const ring = el('circle', { class: 'feel-ring', r: 10, cx: 0, cy: 0 });
    svg.append(shadow, gLayers, gCoils, gOutline, ring, hand);
    const hint = document.createElement('span'); hint.className = 'feel-hint'; hint.textContent = 'Press and hold';
    stage.appendChild(hint);
    const meter = document.createElement('span'); meter.className = 'feel-meter'; meter.innerHTML = '<i></i>';
    stage.appendChild(meter);

    /* physics state */
    let depth = 0; let vel = 0; let target = 0; let pressing = false; let pressT = 0; let x = W / 2; let raf = 0; let last = 0; let peak = 0;

    const curF = () => (tryF == null ? f : tryF);
    function surface(px, d, atten) {
      const s = widthPx(curF());
      return d * atten * Math.exp(-((px - x) ** 2) / (2 * s * s));
    }
    function draw() {
      const F = curF(); const max = depthPx(F); const d = depth * max;
      const N = 64; const xs = Array.from({ length: N + 1 }, (_, i) => X0 + ((X1 - X0) * i) / N);
      const yAt = (y0, px) => {
        const atten = Math.pow(clamp((BOTTOM - y0) / (BOTTOM - TOP), 0, 1), profile.id === 'memory' ? 2.2 : 1.4);
        return y0 + surface(px, d, atten);
      };
      const edge = (y0) => xs.map((px) => [px, yAt(y0, px)]);
      gLayers.textContent = '';
      layers.forEach((r) => {
        const top = edge(r.top); const bot = edge(r.bottom).reverse();
        const pts = top.concat(bot).map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ');
        gLayers.appendChild(el('polygon', { points: pts, fill: r.c }));
      });
      gCoils.textContent = '';
      const coil = layers.find((r) => r.coil);
      if (coil) {
        for (let cx = X0 + 18; cx < X1 - 8; cx += 22) {
          const t = yAt(coil.top, cx) + 2; const b = coil.bottom - 2; const turns = 5; const hgt = b - t;
          let dAttr = `M${cx} ${t}`;
          for (let k = 1; k <= turns * 2; k++) dAttr += ` L${cx + (k % 2 ? 6 : -6)} ${t + (hgt * k) / (turns * 2)}`;
          gCoils.appendChild(el('path', { d: dAttr }));
        }
      }
      const top = edge(TOP); const r = 10;
      let o = `M${X0} ${BOTTOM - r} L${X0} ${TOP + r} Q${X0} ${TOP} ${X0 + r} ${TOP}`;
      top.forEach(([a, b]) => { if (a > X0 + r && a < X1 - r) o += ` L${a.toFixed(1)} ${b.toFixed(1)}`; });
      o += ` L${X1 - r} ${TOP} Q${X1} ${TOP} ${X1} ${TOP + r} L${X1} ${BOTTOM - r} Q${X1} ${BOTTOM} ${X1 - r} ${BOTTOM} L${X0 + r} ${BOTTOM} Q${X0} ${BOTTOM} ${X0} ${BOTTOM - r} Z`;
      gOutline.setAttribute('d', o);
      const sy = TOP + d;
      hand.setAttribute('transform', `translate(${x} ${sy - 2})`);
      hand.style.opacity = pressing || depth > 0.04 ? 1 : 0.55;
      ring.setAttribute('cx', x); ring.setAttribute('cy', sy);
      ring.setAttribute('r', 6 + widthPx(F) * 0.7 * clamp(depth, 0, 1));
      ring.style.opacity = clamp(depth * 1.4, 0, 0.5);
      meter.firstChild.style.width = `${clamp(depth, 0, 1) * 100}%`;
    }
    function step(now) {
      const dt = Math.min(0.033, (now - (last || now)) / 1000); last = now;
      if (pressing) target = clamp(0.35 + (now - pressT) / 900, 0, 1); // hold longer to press harder
      const k = pressing ? profile.kIn : profile.kOut; const c = pressing ? profile.cIn : profile.cOut;
      if (reduce) { depth += (target - depth) * Math.min(1, dt * 12); vel = 0; } else {
        vel += (k * (target - depth) - c * vel) * dt; depth += vel * dt;
      }
      if (!profile.bounce && !pressing) depth = Math.max(0, depth); // foam never pops above flat
      depth = clamp(depth, -0.12, 1.08);
      peak = Math.max(peak, depth);
      draw();
      if (pressing || Math.abs(depth) > 0.002 || Math.abs(vel) > 0.002) raf = requestAnimationFrame(step);
      else { depth = 0; vel = 0; draw(); raf = 0; last = 0; }
    }
    const kick = () => { if (!raf) { last = 0; raf = requestAnimationFrame(step); } };
    function words() {
      const F = curF();
      box.querySelector('.feel-depth').textContent = tryF == null
        ? `${(p && p.firmnessLabel) || labelFor(F)} · ${F}/10 · sinks about ${sinkInches(F)} in`
        : `${labelFor(F)} · ${F}/10 for comparison · sinks about ${sinkInches(F)} in`;
      box.querySelector('.feel-word').textContent = `${profile.word.charAt(0).toUpperCase()}${profile.word.slice(1)}. ${sleeperFor(F)}.`;
      stage.setAttribute('aria-label', `Press and hold to feel how firm ${p && p.name ? p.name : 'this mattress'} is: ${labelFor(F)}, ${F} out of 10`);
    }
    function press(clientX) {
      const rect = svg.getBoundingClientRect();
      x = clientX == null ? W / 2 : clamp(((clientX - rect.left) / rect.width) * W, X0 + 30, X1 - 30);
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
    stage.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault();
      try { stage.setPointerCapture(e.pointerId); } catch { /* old browsers */ }
      press(e.clientX);
    });
    stage.addEventListener('pointermove', (e) => {
      if (!pressing) return;
      const rect = svg.getBoundingClientRect();
      x = clamp(((e.clientX - rect.left) / rect.width) * W, X0 + 30, X1 - 30);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => stage.addEventListener(ev, release));
    stage.addEventListener('contextmenu', (e) => e.preventDefault());
    stage.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press(null); } });
    stage.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); release(); } });
    stage.addEventListener('blur', release);
    box.querySelector('.feel-sound').addEventListener('click', (e) => {
      const on = !soundOn();
      try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); } catch { /* private mode */ }
      e.currentTarget.setAttribute('aria-pressed', on); e.currentTarget.innerHTML = `${icon(on)}<span class="sr-only">Sound</span>`;
      if (on) soundPress(curF(), profile, 0.4);
    });

    function drawCompare() {
      const cmp = box.querySelector('.feel-compare');
      const refs = [[3, 'Soft'], [f, 'This one'], [9, 'Firm']].filter(([v, , ], i, a) => i === 1 || Math.abs(v - f) >= 2);
      cmp.innerHTML = `<span>Compare</span>${refs.map(([v, l]) => `<button type="button" data-f="${v === f && l === 'This one' ? '' : v}" aria-pressed="${(l === 'This one' && tryF == null) || tryF === v}">${l} <small>${v}/10</small></button>`).join('')}`;
      cmp.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
        tryF = b.dataset.f === '' ? null : +b.dataset.f;
        drawCompare(); words(); draw();
        press(null); setTimeout(release, 650);
      }));
    }
    function update(next) {
      p = next || {};
      f = clamp(Math.round(+p.firmness || 6), 1, 10);
      profile = profileFor(p.materials);
      layers = layersFor(p.materials, profile);
      tryF = null;
      words(); drawCompare(); draw();
    }
    update(product);
    host.appendChild(box);
    return { el: box, update, destroy() { cancelAnimationFrame(raf); box.remove(); } };
  }

  CAM.feel = { mount, labelFor, groupFor, sleeperFor, profileFor };

  /* ---------- product page: attach to the firmness box ---------- */
  const pdp = document.getElementById('pdp');
  if (pdp && document.body.dataset.page !== undefined && CAM.api) {
    let widget = null; let product = null;
    const attach = () => {
      const meter = pdp.querySelector('.firm-meter');
      if (!meter || !product || product.type !== 'mattress' || !product.firmness) return;
      if (!widget) widget = mount(meter, product);
      else if (!meter.contains(widget.el)) meter.appendChild(widget.el);
    };
    CAM.api.getProduct(CAM.qs('id') || '').then((p) => { product = p; attach(); }).catch(() => {});
    new MutationObserver(attach).observe(pdp, { childList: true });
  }
})(window.CAM = window.CAM || {});
