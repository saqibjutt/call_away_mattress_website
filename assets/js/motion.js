/* Lightweight motion: scroll reveals, header shadow, cart badge bump.
 * Only transform and opacity are animated, so it stays smooth on phones.
 * Everything is skipped when the visitor asks for reduced motion.
 */
(function (CAM) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;
  if (!reduce) root.classList.add('motion');

  const SELECTOR = [
    '.section-head', '.trust-item', '.cat-card', '.product-card', '.finder', '.size-box',
    '.reviews .card', '.visit > *', '.faq details', '.newsletter', '.tabs', '.empty',
    '.size-visual', 'table.spec', '.grid-3 > .card', '.confirm', '.cat-tile', '.deals-band > .container',
  ].join(',');

  const io = !reduce && 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          io.unobserve(e.target);
          // A scrolling row reveals all its cards together, so cards peeking at the edge never stay blank.
          if (e.target.classList.contains('rail-track')) e.target.querySelectorAll(':scope > .reveal').forEach((c) => c.classList.add('in'));
          else e.target.classList.add('in');
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 })
    : null;

  /** Tag new elements under `scope` for reveal, staggering siblings. */
  CAM.reveal = (scope = document) => {
    if (!io) return;
    const els = [...scope.querySelectorAll(SELECTOR)].filter((el) => !el.classList.contains('reveal'));
    const groups = new Map();
    els.forEach((el) => {
      const i = groups.get(el.parentElement) || 0;
      groups.set(el.parentElement, i + 1);
      el.style.setProperty('--d', `${Math.min(i, 6) * 70}ms`);
      el.classList.add('reveal');
      const track = el.parentElement && el.parentElement.classList.contains('rail-track') ? el.parentElement : null;
      io.observe(track || el);
    });
  };

  // Header gets a soft shadow once the page scrolls.
  const header = document.querySelector('.site-header');
  if (header) {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => { header.classList.toggle('scrolled', window.scrollY > 8); ticking = false; });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // Cart badge bumps when something is added.
  let last = CAM.cart ? CAM.cart.count() : 0;
  document.addEventListener('cart:change', () => {
    const n = CAM.cart.count();
    if (!reduce && n > last) document.querySelectorAll('.cart-count').forEach((b) => {
      b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
    });
    last = n;
  });


  /* ---------- Premium touches (all cheap: transform/opacity only, no layout work per frame) ---------- */

  // Thin reading-progress line under the header.
  const bar = document.createElement('div');
  bar.className = 'scroll-progress'; bar.setAttribute('aria-hidden', 'true');
  document.body.append(bar);
  if (!reduce) {
    let busy = false;
    const setBar = () => {
      busy = false;
      const max = document.documentElement.scrollHeight - innerHeight;
      bar.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
    };
    window.addEventListener('scroll', () => { if (!busy) { busy = true; requestAnimationFrame(setBar); } }, { passive: true });
    setBar();
  }

  // Count numbers up when they scroll into view: <x data-count>$570</x>
  CAM.countUp = (scope = document) => {
    const els = scope.querySelectorAll('[data-count]:not(.counted)');
    if (reduce || !('IntersectionObserver' in window)) return;
    const obs = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      obs.unobserve(e.target);
      const el = e.target; el.classList.add('counted');
      const text = el.textContent;
      const m = text.match(/[\d,]+(\.\d+)?/);
      if (!m) return;
      const target = parseFloat(m[0].replace(/,/g, ''));
      const dec = m[1] ? m[1].length - 1 : 0;
      const t0 = performance.now(); const dur = 1100;
      const frame = (t) => {
        const k = Math.min(1, (t - t0) / dur); const ease = 1 - Math.pow(1 - k, 3);
        const v = (target * ease).toLocaleString('en-CA', { minimumFractionDigits: dec, maximumFractionDigits: dec });
        el.textContent = text.replace(m[0], v);
        if (k < 1) requestAnimationFrame(frame); else el.textContent = text;
      };
      requestAnimationFrame(frame);
    }), { threshold: 0.6 });
    els.forEach((el) => obs.observe(el));
  };

  // Soft ripple where a button is pressed.
  if (!reduce) document.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('.btn');
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const dot = document.createElement('span');
    dot.className = 'ripple';
    const size = Math.max(r.width, r.height) * 2;
    dot.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
    btn.append(dot);
    setTimeout(() => dot.remove(), 650);
  });

  // Hero art drifts a little with the mouse (desktop only).
  const art = document.querySelector('.hero-art');
  if (art && !reduce && window.matchMedia('(hover: hover) and (min-width: 900px)').matches) {
    let tx = 0; let ty = 0; let raf = 0;
    const hero = document.querySelector('.hero');
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * 2; ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; art.style.setProperty('--px', tx.toFixed(3)); art.style.setProperty('--py', ty.toFixed(3)); });
    });
    hero.addEventListener('pointerleave', () => { art.style.setProperty('--px', 0); art.style.setProperty('--py', 0); });
  }

  // Product picture flies into the cart icon.
  CAM.flyToCart = (src) => {
    const cart = [...document.querySelectorAll('.cart-link')].find((c) => c.offsetParent);
    if (reduce || !src || !cart) return;
    const a = src.getBoundingClientRect(); const b = cart.getBoundingClientRect();
    const ghost = src.cloneNode(true);
    ghost.classList.add('fly-ghost');
    ghost.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px`;
    document.body.append(ghost);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2); const dy = b.top + b.height / 2 - (a.top + a.height / 2);
    ghost.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 60}px) scale(.45)`, opacity: .9, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(.06)`, opacity: 0.2 },
    ], { duration: 750, easing: 'cubic-bezier(.5,0,.3,1)' }).onfinish = () => ghost.remove();
  };

  // Fade the page in once fonts are ready, so text never jumps.
  root.classList.add('page-ready');

  CAM.countUp();
  CAM.reveal();
})(window.CAM);
