/* Product options and add-ons, shared by the website, the cart and the admin/POS.
 *
 * An option is one of:
 *   choice | swatch | toggle  { id, label, type, choices: [{ id, label, price, swatch? }] }
 *       the shopper picks one choice; the selection value is the choice id.
 *   quantity                  { id, label, type: 'quantity', price, unit, unitPlural?, addLabel?, max?, choices: [] }
 *       the shopper adds the item and picks how many (0 = none); the selection value is a whole number
 *       and the price is `price` for each one. Used for pillows ("Add pillows", then 1, 2, 3…).
 *
 * The database (_price_line) prices options the same way, so keep the two in step.
 */
(function (CAM) {
  const isQty = (o) => !!o && o.type === 'quantity';
  const maxOf = (o) => Math.max(1, Math.min(99, parseInt(o.max, 10) || 10));
  const NONE = ['no', 'none'];

  const opts = {
    isQty,
    max: maxOf,
    /** How many of a quantity add-on are chosen. Old carts stored 'yes' for the pillow pair, which is 2. */
    count(o, v) {
      if (v === 'yes') return Math.min(2, maxOf(o));
      const n = parseInt(v, 10);
      return Number.isFinite(n) ? Math.max(0, Math.min(maxOf(o), n)) : 0;
    },
    /** How many are added when the shopper taps the add button (2 for pillows: one pair). */
    start: (o) => Math.min(maxOf(o), Math.max(1, parseInt(o.startQty, 10) || 2)),
    /** "pillow" / "pillows" */
    unit(o, n) {
      const one = (o.unit || 'item').trim();
      return n === 1 ? one : (o.unitPlural || '').trim() || `${one}s`;
    },
    /** The button that adds the item, e.g. "Add pillows". */
    addLabel: (o) => (o.addLabel || '').trim() || `Add ${opts.unit(o, 2)}`,
    /** Starting selection: nothing added, or the "No thanks"/"None" choice, else the first choice. */
    initial(o, preferNone) {
      if (isQty(o)) return 0;
      const c = (preferNone && o.choices.find((x) => NONE.includes(x.id))) || o.choices[0];
      return c ? c.id : undefined;
    },
    defaults: (list, preferNone) => Object.fromEntries((list || []).map((o) => [o.id, opts.initial(o, preferNone)])),
    /** Extra price of one option for one unit of the product. */
    price(o, v) {
      if (isQty(o)) return (+o.price || 0) * opts.count(o, v);
      const c = o.choices.find((x) => x.id === v);
      return c ? +c.price || 0 : 0;
    },
    total: (list, chosen = {}) => (list || []).reduce((n, o) => n + opts.price(o, chosen[o.id]), 0),
    /** "Cooling pillows: 3 pillows", or null when nothing extra is chosen. */
    text(o, v) {
      if (isQty(o)) {
        const n = opts.count(o, v);
        return n ? `${o.label}: ${n} ${opts.unit(o, n)}` : null;
      }
      const c = o.choices.find((x) => x.id === v);
      if (!c || (+c.price === 0 && NONE.includes(c.id))) return null;
      return `${o.label}: ${c.label}`;
    },
    texts: (list, chosen = {}) => (list || []).map((o) => opts.text(o, chosen[o.id])).filter(Boolean),
  };

  CAM.opts = opts;
})(window.CAM = window.CAM || {});
