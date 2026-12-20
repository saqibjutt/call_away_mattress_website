# Press to feel: mattress firmness test

Shoppers can "feel" a mattress on the product page before they buy it.

## What the shopper sees

On every mattress page, inside the Firmness box:

1. **Press and hold** the cut-away picture of the mattress (mouse, finger or Space/Enter key).
2. The top sinks where they press. Softer mattresses sink deeper and wider (hug), firmer ones barely move.
   Holding longer presses harder. A bar shows the pressure.
3. **How it moves** depends on the materials:
   - Memory or gel foam: sinks in slowly, rises back slowly.
   - Latex: gives quickly, springs back fast with a small bounce.
   - Coils, innerspring, hybrid: springy, bounces back when released (coils are drawn and squash).
4. **Sound** (made in the browser, no audio files): a deep, long, muffled "whumpf" for soft, a short tight "thock" for firm,
   a small spring "boing" for coils on release, a soft exhale for foam. A speaker button turns sound off (remembered).
5. **Vibration** on Android phones: a longer buzz for soft, a short tap for firm.
6. Words under it: label, x/10, roughly how far a hand sinks in inches, the feel, and which sleepers it suits.
7. **Compare** buttons (Soft 3/10, This one, Firm 9/10) let the shopper feel the difference.

## What the admin enters

Admin > Products > (mattress) > Details. No new database fields: it uses what is already there.

| Field | Used for |
| --- | --- |
| Firmness (1 soft to 10 firm) | Sink depth, width, sound, words. Changing it fills in the label and filter group automatically (unless you typed your own label). |
| Firmness label | The words shown (for example "Luxury plush"). |
| Materials | How it moves and which layers are drawn: memory, gel, latex, coil, innerspring, hybrid, pillow top. |

A live **Press to feel preview** sits under these fields so you can try it before saving.
No SQL needs to be run.

## Files

- `assets/js/feel.js`: the widget (drawing, physics, sound, vibration). Attaches itself to the product page.
- `assets/css/feel.css`: its styles.
- `product.html`, `admin/index.html`: load the two files.
- `admin/js/products.js`: preview and auto-fill in the product editor.

## Possible next steps

- A per-product on/off switch and a custom sound, if wanted (needs one new column and SQL).
- Show the test in the home page firmness finder and in shop cards on hover.
