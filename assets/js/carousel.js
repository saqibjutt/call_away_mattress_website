/* Scrolling product rows, card image sliders, size chips, hero slideshow and countdowns.
 * Uses native horizontal scrolling with scroll-snap, so swiping on phones feels natural.
 * Arrows, dots and progress bars are layered on top. Autoplay stops when the visitor
 * interacts, hovers, or asks for reduced motion.
 */
(function (CAM) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const smooth = reduce ? 'auto' : 'smooth';

  /* ---------- Card image slider ---------- */
  const slideIndex = (track) => Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
  function goSlide(track, i) {
    const n = track.children.length;
    const idx = (i + n) % n;
    track.scrollTo({ left: idx * track.clientWidth, behavior: smooth });
  }
  function syncDots(track) {
    const dots = track.parentElement.querySelectorAll('.cm-dots i');
    const i = slideIndex(track);
    dots.forEach((d, k) => d.classList.toggle('on', k === i));
  }
  document.addEventListener('scroll', (e) => {
    const t = e.target;
    if (t && t.classList && t.classList.contains('cm-track')) {
      cancelAnimationFrame(t._raf); t._raf = requestAnimationFrame(() => syncDots(t));
    }
  }, true);

  /* ---------- Size chips: tapping a size updates the card's price ---------- */
  function pickSize(card, chip) {
    let deals = {};
    try { deals = JSON.parse(card.dataset.deals || '{}'); } catch { /* ignore */ }
    const d = deals[chip.dataset.size];
    if (!d) return;
    const [price, was] = d;
    card.querySelectorAll('.size-chip').forEach((c) => c.setAttribute('aria-pressed', c === chip));
    const box = card.querySelector('.price');
    box.classList.toggle('on-sale', !!was);
    box.querySelector('.price-label').textContent = chip.textContent;
    const now = box.querySelector('.price-now');
    now.textContent = CAM.money(price);
    if (!reduce) { now.classList.remove('flash'); void now.offsetWidth; now.classList.add('flash'); }
    const s = box.querySelector('s');
    s.hidden = !was; s.textContent = was ? CAM.money(was) : '';
    const tag = card.querySelector('.save-tag');
    if (tag) { tag.hidden = !was; if (was) tag.querySelector('b').textContent = CAM.money0(was - price); }
    const id = encodeURIComponent(card.dataset.id);
    card.querySelectorAll('a[href^="product.html"]').forEach((a) => { a.href = `product.html?id=${id}&size=${chip.dataset.size}`; });
  }

  document.addEventListener('click', (e) => {
    const nav = e.target.closest('.cm-nav');
    if (nav) {
      e.preventDefault();
      const track = nav.parentElement.querySelector('.cm-track');
      goSlide(track, slideIndex(track) + (nav.classList.contains('cm-next') ? 1 : -1));
      return;
    }
    const dot = e.target.closest('.product-card .dot[data-go]');
    if (dot) {
      const track = dot.closest('.product-card').querySelector('.cm-track');
      if (track && track.children[+dot.dataset.go]) goSlide(track, +dot.dataset.go);
      return;
    }
    const chip = e.target.closest('.size-chip');
    if (chip) { pickSize(chip.closest('.product-card'), chip); }
  });

  /* ---------- Product rows (horizontal carousels) ---------- */
  /**
   * Turn a .rail element into a carousel. Expects:
   *   .rail > .rail-track (the scroller with cards inside)
   * Optional buttons anywhere with [data-rail-prev="<id>"] / [data-rail-next="<id>"].
   */
  CAM.rail = (rail, { autoplay = 0 } = {}) => {
    if (!rail || rail._rail) return;
    rail._rail = true;
    const track = rail.querySelector('.rail-track');
    const id = rail.id;
    const prev = document.querySelectorAll(`[data-rail-prev="${id}"]`);
    const next = document.querySelectorAll(`[data-rail-next="${id}"]`);
    let bar = rail.querySelector('.rail-progress i');
    if (!bar) {
      const p = document.createElement('div'); p.className = 'rail-progress'; p.innerHTML = '<i></i>';
      rail.append(p); bar = p.firstChild;
    }
    const step = () => {
      const card = track.firstElementChild;
      const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      const w = card ? card.getBoundingClientRect().width + gap : track.clientWidth;
      return Math.max(w, Math.floor(track.clientWidth / w) * w);
    };
    const max = () => track.scrollWidth - track.clientWidth;
    const update = () => {
      const m = max();
      const atStart = track.scrollLeft <= 2;
      const atEnd = track.scrollLeft >= m - 2;
      prev.forEach((b) => (b.disabled = atStart));
      next.forEach((b) => (b.disabled = atEnd));
      const visible = track.clientWidth / Math.max(1, track.scrollWidth);
      bar.style.width = `${Math.min(100, visible * 100)}%`;
      bar.style.transform = `translateX(${m > 0 ? (track.scrollLeft / m) * ((1 / visible) - 1) * 100 : 0}%)`;
      rail.classList.toggle('no-scroll', m <= 2);
      rail.classList.toggle('at-start', atStart); rail.classList.toggle('at-end', atEnd);
    };
    const move = (dir) => {
      const m = max();
      let to = track.scrollLeft + dir * step();
      if (dir > 0 && track.scrollLeft >= m - 2) to = 0; // wrap to the start
      track.scrollTo({ left: Math.max(0, Math.min(m, to)), behavior: smooth });
    };
    prev.forEach((b) => b.addEventListener('click', () => { stop(); move(-1); }));
    next.forEach((b) => b.addEventListener('click', () => { stop(); move(1); }));
    track.addEventListener('scroll', () => { cancelAnimationFrame(track._raf); track._raf = requestAnimationFrame(update); }, { passive: true });
    window.addEventListener('resize', update);
    new ResizeObserver(update).observe(track);

    // Drag to scroll with a mouse (touch already scrolls natively).
    let drag = null;
    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('button')) return;
      drag = { x: e.clientX, left: track.scrollLeft, moved: false };
    });
    window.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) > 6) { drag.moved = true; track.classList.add('dragging'); stop(); }
      if (drag.moved) track.scrollLeft = drag.left - dx;
    });
    window.addEventListener('pointerup', () => {
      if (!drag) return;
      const moved = drag.moved; drag = null;
      track.classList.remove('dragging');
      if (moved) {
        // Swallow the click that ends a drag so links don't open.
        const swallow = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
        track.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => track.removeEventListener('click', swallow, { capture: true }), 50);
      }
    });

    // Gentle autoplay for deal rows.
    let timer = null; let stopped = false;
    function stop() { stopped = true; clearInterval(timer); timer = null; }
    const play = () => {
      if (!autoplay || reduce || stopped || timer) return;
      timer = setInterval(() => { if (!document.hidden && inView) move(1); }, autoplay);
    };
    let inView = false;
    if (autoplay && !reduce) {
      new IntersectionObserver(([e]) => { inView = e.isIntersecting; }, { threshold: 0.3 }).observe(rail);
      rail.addEventListener('mouseenter', () => { clearInterval(timer); timer = null; });
      rail.addEventListener('mouseleave', play);
      track.addEventListener('touchstart', stop, { passive: true });
      rail.addEventListener('focusin', stop);
      play();
    }
    update();
  };

  /** Build the markup for a titled product row. */
  CAM.railHTML = ({ id, eyebrow, title, link, linkLabel = 'View all', extra = '', cards }) => `
    <div class="section-head rail-head">
      <div><span class="eyebrow">${eyebrow}</span><h2>${title}</h2>${extra}</div>
      <div class="rail-actions">
        ${link ? `<a href="${link}" class="btn btn-ghost btn-sm">${linkLabel}</a>` : ''}
        <button type="button" class="rail-btn" data-rail-prev="${id}" aria-label="Scroll back"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 18l-6-6 6-6"/></svg></button>
        <button type="button" class="rail-btn" data-rail-next="${id}" aria-label="Scroll forward"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 18l6-6-6-6"/></svg></button>
      </div>
    </div>
    <div class="rail" id="${id}"><div class="rail-track">${cards}</div></div>`;

  /* ---------- Hero slideshow ---------- */
  CAM.heroSlider = (el, { interval = 4800 } = {}) => {
    const slides = [...el.querySelectorAll('.hs-slide')];
    const dots = [...el.querySelectorAll('.hs-dots button')];
    if (slides.length < 2) { slides[0] && slides[0].classList.add('on'); return; }
    let i = 0; let timer = null;
    const show = (n) => {
      i = (n + slides.length) % slides.length;
      slides.forEach((s, k) => { s.classList.toggle('on', k === i); s.setAttribute('aria-hidden', k !== i); s.querySelectorAll('a').forEach((a) => (a.tabIndex = k === i ? 0 : -1)); });
      dots.forEach((d, k) => d.setAttribute('aria-pressed', k === i));
    };
    const play = () => { if (reduce) return; clearInterval(timer); timer = setInterval(() => { if (!document.hidden) show(i + 1); }, interval); };
    dots.forEach((d, k) => d.addEventListener('click', () => { show(k); play(); }));
    el.querySelectorAll('[data-hs]').forEach((b) => b.addEventListener('click', () => { show(i + +b.dataset.hs); play(); }));
    // Swipe on touch screens.
    let x0 = null;
    el.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    el.addEventListener('touchend', (e) => {
      if (x0 == null) return;
      const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) { show(i + (dx < 0 ? 1 : -1)); play(); }
    });
    el.addEventListener('mouseenter', () => clearInterval(timer));
    el.addEventListener('mouseleave', play);
    show(0); play();
  };

  /* ---------- Countdown to a sale's end date ---------- */
  CAM.countdown = (el, endsAt) => {
    const end = new Date(endsAt).getTime();
    if (!el || !end) return;
    const pad = (n) => String(n).padStart(2, '0');
    const tick = () => {
      const ms = end - Date.now();
      if (ms <= 0) { el.hidden = true; clearInterval(t); return; }
      const d = Math.floor(ms / 864e5); const h = Math.floor(ms / 36e5) % 24; const m = Math.floor(ms / 6e4) % 60; const s = Math.floor(ms / 1e3) % 60;
      el.querySelector('.cd-time').innerHTML = `${d ? `<b>${d}</b>d ` : ''}<b>${pad(h)}</b>h <b>${pad(m)}</b>m <b>${pad(s)}</b>s`;
      el.hidden = false;
    };
    const t = setInterval(tick, 1000); tick();
  };
})(window.CAM);
