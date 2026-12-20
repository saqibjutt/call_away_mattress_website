"""View in your room (3D/AR) settings for every product in the catalog.

Usage (from the repo root):  python3 supabase/tools/ar_data.py
Writes "arModel" into assets/js/data/catalog.json and catalog.js. Then run build_setup.py,
which seeds products.ar_model and writes supabase/update_ar.sql.
Measurements are in inches. Photos are the stand-ins in assets/img/ar (make_ar_textures.py).
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
T = 'assets/img/ar/'

def mattress(top_style, top_in, side, top):
    return {'on': True, 'source': 'auto', 'mattress': {'topStyle': top_style, 'topIn': top_in},
            'tex': {'main': T + side + '.jpg', 'top': T + top + '.jpg'}, 'tileCm': 40}

def bed(frame, finishes, tile):
    full = {'addW': 4, 'addL': 3, 'deck': 10, 'rail': 5, 'solid': False, 'head': 0, 'headT': 2, 'foot': 0, 'upper': 0}
    full.update(frame)
    return {'on': True, 'source': 'auto', 'frame': full,
            'tex': {'finishes': {k: T + v + '.jpg' for k, v in finishes.items()}}, 'tileCm': tile}

WOOD = {'natural-oak': 'oak', 'walnut': 'walnut', 'white': 'white-wood'}
FABRIC = {'oatmeal-linen': 'oatmeal-linen', 'slate-grey': 'slate-grey-linen', 'navy-velvet': 'navy-velvet', 'sage-velvet': 'sage-velvet'}

AR = {
    # Mattresses: top style, top layer (in), side fabric, top quilting
    'cloud-nine-hybrid':    mattress('euro', 3, 'knit-grey', 'quilt-wave'),
    'northern-rest-memory': mattress('tight', 2.5, 'knit-white', 'quilt-square'),
    'maple-latex-natural':  mattress('tight', 2, 'organic-cotton', 'quilt-square'),
    'true-north-firm':      mattress('tight', 2, 'knit-white', 'quilt-diamond'),
    'aurora-pillow-top':    mattress('pillow', 4, 'knit-white', 'quilt-pillow'),
    'frost-cool-gel':       mattress('tight', 2.5, 'knit-grey', 'quilt-wave'),
    'little-dreamer-kids':  mattress('tight', 1.5, 'knit-white', 'quilt-square'),
    'harbour-hybrid-plus':  mattress('euro', 3, 'knit-grey', 'quilt-diamond'),
    'essential-foam':       mattress('tight', 1.5, 'knit-white', 'quilt-square'),
    'lakeview-euro-top':    mattress('euro', 3.5, 'knit-white', 'quilt-pillow'),
    # Beds: frame measurements, a photo per finish, how many cm one photo covers
    'oakridge-platform': bed({'addW': 4, 'addL': 3, 'deck': 10, 'rail': 5, 'head': 40, 'headT': 2}, WOOD, 60),
    'haven-upholstered': bed({'addW': 6, 'addL': 4, 'deck': 12, 'rail': 12, 'solid': True, 'head': 52, 'headT': 5}, FABRIC, 25),
    'stowaway-storage':  bed({'addW': 4, 'addL': 3, 'deck': 16, 'rail': 16, 'solid': True, 'head': 46, 'headT': 3},
                             {'white': 'white-wood', 'walnut': 'walnut', 'charcoal': 'charcoal-wood'}, 60),
    'metro-metal':       bed({'addW': 2, 'addL': 2, 'deck': 14, 'rail': 2, 'head': 42, 'headT': 1, 'foot': 22},
                             {'matte-black': 'matte-black-metal', 'brushed-brass': 'brushed-brass', 'white': 'white-metal'}, 40),
    'glide-adjustable':  bed({'addW': 0, 'addL': 0, 'deck': 15, 'rail': 7, 'head': 0, 'headT': 0},
                             {'charcoal': 'charcoal-fabric', 'oatmeal-linen': 'oatmeal-linen'}, 25),
    'pine-bunk':         bed({'addW': 3, 'addL': 3, 'deck': 8, 'rail': 5, 'head': 0, 'headT': 0, 'upper': 58}, WOOD, 60),
    'nordic-low':        bed({'addW': 4, 'addL': 2, 'deck': 7, 'rail': 4, 'head': 30, 'headT': 1.5}, WOOD, 60),
    'regent-wingback':   bed({'addW': 8, 'addL': 5, 'deck': 13, 'rail': 13, 'solid': True, 'head': 58, 'headT': 6},
                             {'navy-velvet': 'navy-velvet', 'sage-velvet': 'sage-velvet', 'slate-grey': 'slate-grey-linen', 'oatmeal-linen': 'oatmeal-linen'}, 25),
}

if __name__ == '__main__':
    path = ROOT / 'assets/js/data/catalog.json'
    cat = json.loads(path.read_text())
    for p in cat['products']:
        if p['id'] in AR:
            m = AR[p['id']]
            fins = {c['id'] for o in p['options'] if o['type'] == 'swatch' for c in o['choices']}
            missing = fins - set(m.get('tex', {}).get('finishes', {}) or fins)
            assert not missing, (p['id'], missing)
            for u in [m['tex'].get('main'), m['tex'].get('top'), *m['tex'].get('finishes', {}).values()]:
                assert not u or (ROOT / u).exists(), u
            p['arModel'] = m
    path.write_text(json.dumps(cat, indent=2, ensure_ascii=False) + '\n')
    js = ROOT / 'assets/js/data/catalog.js'
    head = js.read_text().split('window.CAM_CATALOG = ', 1)[0]
    js.write_text(head + 'window.CAM_CATALOG = ' + json.dumps(cat, indent=2, ensure_ascii=False) + ';\n')
    print('AR settings for', sum('arModel' in p for p in cat['products']), 'of', len(cat['products']), 'products')
