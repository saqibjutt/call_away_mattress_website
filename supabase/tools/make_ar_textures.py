"""Makes the seamless material photos used by the automatic 3D/AR models.

Usage (from the repo root):  python3 supabase/tools/make_ar_textures.py
Writes assets/img/ar/*.jpg (512 x 512, tile in both directions). They are stand-ins until
real close-up photos are uploaded in Admin > Products > View in your room.
"""
import pathlib
import numpy as np
from PIL import Image, ImageFilter

OUT = pathlib.Path(__file__).resolve().parents[2] / 'assets/img/ar'
OUT.mkdir(parents=True, exist_ok=True)
N = 512
rng = np.random.default_rng(7)
y, x = np.mgrid[0:N, 0:N] / N  # 0..1, periodic


def pnoise(octaves=5, base=2, seed=0):
    """Periodic (tileable) noise from random integer-frequency sinusoids."""
    r = np.random.default_rng(seed)
    out = np.zeros((N, N))
    for o in range(octaves):
        f = base * 2 ** o
        for _ in range(6):
            fx, fy = r.integers(-f, f + 1, 2)
            out += np.sin(2 * np.pi * (fx * x + fy * y) + r.uniform(0, 2 * np.pi)) / (2 ** o)
    out -= out.min(); return out / out.max()


def rgb(hexs):
    h = hexs.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float)


def save(name, arr, blur=0):
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    im.save(OUT / f'{name}.jpg', quality=84, optimize=True, progressive=True)


def shade(base, t, amt):
    """t 0..1 -> base colour darkened/lightened by amt."""
    return base[None, None, :] * (1 + amt * (t[..., None] - 0.5))


def wood(name, base, dark, rings=14, seed=1, painted=False):
    warp = pnoise(4, 1, seed) * 0.9 + 0.08 * pnoise(3, 8, seed + 3)
    t = 0.5 + 0.5 * np.sin(2 * np.pi * (rings * y + warp))
    fine = pnoise(3, 32, seed + 1)
    b = rgb(base); d = rgb(dark)
    mix = (t ** 2.5)[..., None]
    img = b * (1 - mix) + d * mix
    img *= (0.94 + 0.12 * fine)[..., None]
    if painted:  # grain barely shows through paint
        img = b * 0.86 + img * 0.14
        img *= (0.97 + 0.06 * fine)[..., None]
    save(name, img)


def weave(name, base, threads=128, seed=3, slub=0.10, contrast=0.16):
    r = np.random.default_rng(seed)
    wx = r.normal(0, 1, threads)[np.floor(x * threads).astype(int)]
    wy = r.normal(0, 1, threads)[np.floor(y * threads).astype(int)]
    cell = (np.sin(np.pi * threads * x) * np.sin(np.pi * threads * y))
    t = 0.5 + 0.5 * cell * np.sign(np.sin(np.pi * threads * (x + y)))
    img = shade(rgb(base), t, contrast)
    img *= (1 + slub * 0.25 * (wx + wy))[..., None]
    img *= (0.95 + 0.1 * pnoise(3, 2, seed))[..., None]
    save(name, img)


def velvet(name, base, seed=5):
    t = pnoise(5, 1, seed)
    fine = pnoise(2, 64, seed + 2)
    img = shade(rgb(base), t, 0.25) * (0.96 + 0.08 * fine)[..., None]
    save(name, img, blur=0.6)


def metal(name, base, seed=9, gloss=0.18):
    r = np.random.default_rng(seed)
    rows = r.normal(0, 1, N)[(y * N).astype(int)]
    streak = np.convolve(np.tile(r.normal(0, 1, N), 3), np.ones(9) / 9, 'same')[N:2 * N][(y * N).astype(int)]
    t = 0.5 + 0.12 * rows + 0.25 * streak + 0.15 * (pnoise(3, 1, seed) - 0.5)
    save(name, shade(rgb(base), t, gloss))


def quilt(name, base, kind, seed=11):
    b = rgb(base)
    knit = pnoise(2, 96, seed)
    if kind == 'diamond':
        u = (x + y) * 4 % 1; v = (x - y) * 4 % 1
    elif kind == 'wave':
        u = (y * 6 + 0.08 * np.sin(2 * np.pi * 4 * x)) % 1; v = (x * 4) % 1 * 0 + 0.5
    else:  # square
        u = (x * 4) % 1; v = (y * 4) % 1
    du = np.minimum(u, 1 - u); dv = np.minimum(v, 1 - v)
    d = np.minimum(du, dv) if kind != 'wave' else du
    puff = np.clip(d * 6, 0, 1) ** 0.6           # 0 at stitch lines, 1 in the middle of a pocket
    stitch = (d < 0.012).astype(float)
    t = 0.55 * puff + 0.15 * knit
    img = b * (0.80 + 0.26 * t)[..., None]
    img = img * (1 - 0.18 * stitch)[..., None]
    save(name, img, blur=0.5)


# Bed finishes (names match the finish choice ids)
wood('oak', '#cfa46b', '#a57a48', rings=22, seed=1)
wood('walnut', '#6e4b33', '#46301f', rings=18, seed=2)
wood('white-wood', '#f1eee8', '#d9d3c8', rings=12, seed=3, painted=True)
wood('charcoal-wood', '#45484d', '#2e3034', rings=12, seed=4, painted=True)
weave('oatmeal-linen', '#d8ccb6', seed=3)
weave('slate-grey-linen', '#6f7782', seed=4)
weave('charcoal-fabric', '#3d4046', seed=6, contrast=0.22)
velvet('navy-velvet', '#2a3a64', seed=5)
velvet('sage-velvet', '#8fa89b', seed=6)
metal('matte-black-metal', '#262628', seed=9, gloss=0.25)
metal('brushed-brass', '#b8965a', seed=10, gloss=0.3)
metal('white-metal', '#efede8', seed=11, gloss=0.06)
# Mattress covers
weave('knit-white', '#f3f1ec', threads=170, seed=12, contrast=0.08)
weave('knit-grey', '#e4e6ea', threads=170, seed=13, contrast=0.1)
weave('organic-cotton', '#efe8d8', threads=110, seed=14, contrast=0.12)
quilt('quilt-diamond', '#f8f6f1', 'diamond')
quilt('quilt-wave', '#f4f7f9', 'wave', seed=12)
quilt('quilt-square', '#f7f3ea', 'square', seed=13)
quilt('quilt-pillow', '#fbf8f2', 'diamond', seed=14)
print('wrote', len(list(OUT.glob('*.jpg'))), 'textures to', OUT)
