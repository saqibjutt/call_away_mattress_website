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
    '.size-visual', 'table.spec', '.grid-3 > .card', '.confirm',
  ].join(',');

  const io = !reduce && 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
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
      io.observe(el);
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

  CAM.reveal();
})(window.CAM);
