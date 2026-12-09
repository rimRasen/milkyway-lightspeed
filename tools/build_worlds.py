"""Build the planets' and moons' look and the moons' orbits.

  python -I tools/build_worlds.py <raw dir> <web dir> [--earth-tex <Earth project web/tex>] [--no-horizons]

Inputs (raw dir / maps):
  nasa3d/*.jpg      NASA 3D Resources texture maps (github.com/nasa/NASA-3D-Resources, public domain): Mars, the
                    Galilean moons, Phobos, Deimos, Saturn's and Uranus's major moons, Triton, Pluto, Charon
  pj/PIA07782.jpg   Cassini's map of Jupiter (natural colour, Dec 2000)
  pj/PIA12397.jpg   MESSENGER/USGS global mosaic of Mercury (monochrome, 2009; polar gaps not yet imaged then)
  pj/PIA11142.jpg   Cassini natural-colour radial scan of Saturn's rings, C ring to F ring (2008)
From the Earth project (optional): night.jpg (NASA Black Marble 2016), clouds.jpg + clouds.json (NASA GIBS, daily)
Moon orbits: state vectors from NASA JPL Horizons for the build date (unless --no-horizons).

Outputs: web/tex/*.jpg|png and web/data/worlds.json
"""
import datetime, json, math, os, shutil, sys, urllib.parse, urllib.request
from PIL import Image
import numpy as np

Image.MAX_IMAGE_PIXELS = None

# true colours where a planet shows no surface to the eye (sRGB, approximate)
COLOURS = {
    'Venus': [0.93, 0.89, 0.77],     # unbroken sulphuric-acid cloud deck
    'Saturn': [0.89, 0.80, 0.62],    # pale butterscotch cloud tops (Cassini natural colour)
    'Uranus': [0.74, 0.87, 0.89],    # Irwin et al. 2024, reprocessed Voyager / Hubble true colour
    'Neptune': [0.63, 0.79, 0.88],   # same study: only slightly bluer than Uranus
    'Titan': [0.80, 0.60, 0.33],     # orange haze hides the surface in visible light
}
MERCURY_TINT = [1.00, 0.94, 0.86]    # Mercury's average colour (slightly brownish grey) applied to the brightness map

# moons: name, parent, Horizons id, mean radius km, texture (from nasa3d) or colour
MOONS = [
    ('Phobos', 'Mars', 401, 11.1, 'Mars - Phobos'), ('Deimos', 'Mars', 402, 6.2, 'Mars - Deimos'),
    ('Mimas', 'Saturn', 601, 198.2, 'Saturn - Mimas'), ('Enceladus', 'Saturn', 602, 252.1, 'Saturn - Enceladus'),
    ('Tethys', 'Saturn', 603, 531.1, 'Saturn - Tethys'), ('Dione', 'Saturn', 604, 561.4, 'Saturn - Dione'),
    ('Rhea', 'Saturn', 605, 763.8, 'Saturn - Rhea'), ('Titan', 'Saturn', 606, 2574.7, None),
    ('Iapetus', 'Saturn', 608, 734.5, 'Saturn - Iapetus'),
    ('Miranda', 'Uranus', 705, 235.8, 'Uranus - Miranda'), ('Ariel', 'Uranus', 701, 578.9, 'Uranus - Ariel'),
    ('Umbriel', 'Uranus', 702, 584.7, 'Uranus - Umbriel'), ('Titania', 'Uranus', 703, 788.9, 'Uranus - Titania'),
    ('Oberon', 'Uranus', 704, 761.4, 'Uranus - Oberon'),
    ('Triton', 'Neptune', 801, 1353.4, 'Neptune - Triton'), ('Charon', 'Pluto', 901, 606.0, 'Pluto - Charon'),
]
GALILEAN = [('Io', 1821.6, 'Jupiter - Io (A)'), ('Europa', 1560.8, 'Jupiter - Europa'),
            ('Ganymede', 2634.1, 'Jupiter - Ganymede'), ('Callisto', 2410.3, 'Jupiter - Callisto')]
# Horizons centre codes and GM (km^3/s^2) of what each moon orbits; Charon orbits the Pluto-Charon pair
PARENT = {'Mars': ('499', 42828.37), 'Saturn': ('699', 37931206.2), 'Uranus': ('799', 5793951.3),
          'Neptune': ('899', 6835099.5), 'Pluto': ('999', 869.3 + 106.1)}

# Saturn's ring edges (km) used to calibrate the radial scan, and the scan's pixel positions of them
RING_ANCHORS = [(1132, 74658), (3787, 92000), (8100, 117580), (8477, 122170), (10575, 133589), (11064, 136775)]
RING_IN, RING_OUT = 74000, 141000


def slug(name):
    return name.lower().replace(' ', '_')


def tex(src, dst, size=(2048, 1024), quality=90, tint=None):
    im = Image.open(src).convert('RGB')
    if tint:
        a = np.asarray(im.convert('L'), np.float32)[..., None] * np.array(tint, np.float32)[None, None]
        im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    im.resize(size, Image.LANCZOS).save(dst, quality=quality)


def rings(src, dst):
    a = np.asarray(Image.open(src).convert('RGB'), np.float32)
    h = a.shape[0]
    band = np.median(a[h // 2 - 40:h // 2 + 40], axis=0)          # rows near the middle of the scan
    xs, rs = zip(*RING_ANCHORS)
    out = np.zeros((1, 2048, 4), np.float32)
    peak = np.percentile(band.max(axis=1), 99.5)               # brightest part of the B ring -> full brightness
    for k in range(2048):
        r = RING_IN + (RING_OUT - RING_IN) * (k + 0.5) / 2048
        if r < rs[0]:
            continue
        # piecewise-linear radius -> pixel, extended beyond the last anchor with the last segment's scale
        if r <= rs[-1]:
            x = np.interp(r, rs, xs)
        else:
            x = xs[-1] + (r - rs[-1]) * (xs[-1] - xs[-2]) / (rs[-1] - rs[-2])
        x = int(round(x))
        if not 0 <= x < band.shape[0]:
            continue
        c = band[max(0, x - 1):x + 2].mean(axis=0)
        b = c.mean()
        alpha = max(0.0, min(1.0, (b - 20) / 170)) ** 1.3          # opacity estimated from brightness
        out[0, k, :3] = np.clip(c / peak, 0, 1) * 255 if b > 2 else 0     # real brightness differences kept
        out[0, k, 3] = alpha * 255
    Image.fromarray(out.astype(np.uint8), 'RGBA').save(dst)


def horizons(hid, centre, epoch):
    q = {'format': 'json', 'COMMAND': f"'{hid}'", 'EPHEM_TYPE': "'VECTORS'", 'CENTER': f"'500@{centre}'",
         'START_TIME': f"'{epoch}'", 'STOP_TIME': f"'{epoch} 00:01'", 'STEP_SIZE': "'1 m'", 'REF_SYSTEM': "'ICRF'",
         'REF_PLANE': "'FRAME'", 'OUT_UNITS': "'KM-S'", 'VEC_TABLE': "'2'", 'OBJ_DATA': "'NO'"}
    url = 'https://ssd.jpl.nasa.gov/api/horizons.api?' + urllib.parse.urlencode(q)
    r = json.load(urllib.request.urlopen(url, timeout=60))['result']
    blk = r[r.index('$$SOE'):r.index('$$EOE')].split('\n')
    nums = lambda line: [float(t.split('=')[1]) for t in line.replace('= ', '=').split() if '=' in t and t.split('=')[1]]
    xyz = [l for l in blk if l.strip().startswith('X')][0]
    vel = [l for l in blk if l.strip().startswith('VX')][0]
    import re
    f = lambda s: [float(v) for v in re.findall(r'[-+]?\d\.\d+E[-+]\d+', s)]
    return f(xyz)[:3], f(vel)[:3]


def main(raw, web, earth_tex=None, use_horizons=True):
    maps = os.path.join(raw, 'maps')
    T = os.path.join(web, 'tex')
    os.makedirs(T, exist_ok=True)
    worlds = {'planets': {}, 'moons': [], 'galilean': [], 'rings': None, 'sources': {}}
    # planets
    tex(os.path.join(maps, 'pj', 'PIA07782.jpg'), os.path.join(T, 'jupiter.jpg'), (4096, 2048))
    tex(os.path.join(maps, 'pj', 'PIA12397.jpg'), os.path.join(T, 'mercury.jpg'), (2048, 1024), tint=MERCURY_TINT)
    tex(os.path.join(maps, 'nasa3d', 'Mars.jpg'), os.path.join(T, 'mars.jpg'))
    tex(os.path.join(maps, 'nasa3d', 'Pluto.jpg'), os.path.join(T, 'pluto.jpg'), (1024, 512))
    worlds['planets'] = {'Mercury': {'tex': 'mercury.jpg'}, 'Mars': {'tex': 'mars.jpg'}, 'Jupiter': {'tex': 'jupiter.jpg'},
                         'Pluto': {'tex': 'pluto.jpg'}, 'Venus': {'color': COLOURS['Venus']}, 'Saturn': {'color': COLOURS['Saturn']},
                         'Uranus': {'color': COLOURS['Uranus']}, 'Neptune': {'color': COLOURS['Neptune']}}
    rings(os.path.join(maps, 'pj', 'PIA11142.jpg'), os.path.join(T, 'saturn_rings.png'))
    worlds['rings'] = {'inner_km': RING_IN, 'outer_km': RING_OUT, 'tex': 'saturn_rings.png'}
    # Earth's night lights and clouds from the Earth project
    if earth_tex and os.path.exists(os.path.join(earth_tex, 'night.jpg')):
        tex(os.path.join(earth_tex, 'night.jpg'), os.path.join(T, 'earth_night.jpg'), (4096, 2048), 85)
        Image.open(os.path.join(earth_tex, 'clouds.jpg')).convert('L').resize((4096, 2048), Image.LANCZOS).save(os.path.join(T, 'earth_clouds.jpg'), quality=85)
        cj = os.path.join(earth_tex, 'clouds.json')
        worlds['earth'] = {'night': 'earth_night.jpg', 'clouds': 'earth_clouds.jpg',
                           'clouds_date': json.load(open(cj))['date'] if os.path.exists(cj) else None}
    # moons
    for name, rkm, src in GALILEAN:
        tex(os.path.join(maps, 'nasa3d', src + '.jpg'), os.path.join(T, slug(name) + '.jpg'))
        worlds['galilean'].append({'name': name, 'r_km': rkm, 'tex': slug(name) + '.jpg'})
    epoch = datetime.date.today().isoformat()
    old = {}
    wpath = os.path.join(web, 'data', 'worlds.json')
    if os.path.exists(wpath):
        old = {m['name']: m for m in json.load(open(wpath)).get('moons', [])}
    for name, parent, hid, rkm, src in MOONS:
        m = {'name': name, 'parent': parent, 'r_km': rkm, 'gm': PARENT[parent][1]}
        if src:
            tex(os.path.join(maps, 'nasa3d', src + '.jpg'), os.path.join(T, slug(name) + '.jpg'), (1024, 512) if 'Charon' in src else (2048, 1024))
            m['tex'] = slug(name) + '.jpg'
        else:
            m['color'] = COLOURS[name]
        if use_horizons:
            try:
                r, v = horizons(hid, PARENT[parent][0], epoch)
                m.update({'epoch': epoch, 'r': r, 'v': v})
            except Exception as e:
                print('horizons failed for', name, e)
        if 'r' not in m and name in old:
            m.update({k: old[name][k] for k in ('epoch', 'r', 'v') if k in old[name]})
        worlds['moons'].append(m)
        print(f"{name:10s} {('%.0f km from ' % math.hypot(*m['r']) + parent) if 'r' in m else 'no orbit'}")
    worlds['sources'] = {
        'Jupiter': 'Cassini ISS map PIA07782 (NASA/JPL/SSI), natural colour, December 2000',
        'Mercury': 'MESSENGER/USGS global mosaic PIA12397 (2009; poles not yet imaged), brightness tinted with Mercury\'s average colour',
        'Saturn rings': 'Cassini natural-colour radial scan PIA11142 (NASA/JPL/SSI), calibrated on ring edges; opacity estimated from brightness',
        'Mars, moons, Pluto': 'NASA 3D Resources texture maps from Viking, Voyager, Galileo, Cassini and New Horizons imagery',
        'Moon orbits': f'NASA JPL Horizons state vectors for {epoch}, propagated as Kepler orbits',
        'Venus, Saturn, Uranus, Neptune, Titan': 'true colours; Uranus and Neptune after Irwin et al. 2024',
    }
    json.dump(worlds, open(wpath, 'w'), indent=1)
    print('worlds.json written')


if __name__ == '__main__':
    a = sys.argv[1:]
    et = a[a.index('--earth-tex') + 1] if '--earth-tex' in a else None
    main(a[0], a[1], et, '--no-horizons' not in a)
