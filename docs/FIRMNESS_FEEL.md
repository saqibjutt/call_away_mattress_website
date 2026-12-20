# Press to feel: mattress firmness test

Shoppers can "feel" a mattress on the product page before they buy it.

## What the shopper sees

On every mattress page there is a **Feel the firmness** button on the product pictures, and a
**Press to feel it** button in the Firmness box. Both open the test over the pictures (× closes it).
A link with `&feel` on the end (for example `product.html?id=cloud-nine-hybrid&feel`) opens it straight away.

Three views:

1. **Photo** (when the product has an uploaded photo): press and hold the real photo and it dents
   where the finger is. Softer mattresses dent deeper and wider.
2. **Inside**: a cut-away of the layers. The top sinks, coils squash. Holding longer presses harder.
3. **Lie down**: a person lies down on the mattress, on their side or back, and sinks in. A dotted
   spine line shows green (straight), amber (okay) or red (not ideal), and red patches show pressure
   on shoulders and hips when it is too firm for that position.

How it moves depends on the materials: memory or gel foam sinks in and comes back slowly, latex springs
back fast, coils and hybrids bounce.

**Sound** is made in the browser (no audio files): a deep, long, muffled "whumpf" for soft, a short tight
"thock" for firm, a small spring "boing" for coils, a soft exhale for foam. A speaker button turns it off
(remembered). **Vibration** on Android phones: a longer buzz for soft, a short tap for firm.

Under the picture: label, x/10, roughly how far a hand sinks, the feel, who it suits, and **Compare**
buttons (Soft 3/10, This one, Firm 9/10).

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
