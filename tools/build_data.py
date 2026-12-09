"""Build the app's data files from the raw downloads (see tools/setup.ps1).

  python -I tools/build_data.py <raw dir> <web dir>

Inputs (raw dir):
  hyg.csv            HYG star catalogue v4.1 (astronexus, CC BY-SA 4.0)
  bmng_dec_5400.jpg  NASA Blue Marble Next Generation, December, 5400x2700
  moon_1024.jpg      USGS / NASA LRO WAC global Moon mosaic

Outputs (web dir):
  data/hyg.bin   Float32 x 8 per star: x,y,z split into float32 high + low parts (light-years,
                 J2000 equatorial, Sun at the origin), absolute V magnitude, temperature (K)
  data/hyg.json  {count, names: [[index, name, designation], ...]}  for labels and search
  data/hyg-ids.bin  Int32 x 2 per star: Hipparcos number, HD number (0 = none)
  tex/earth.jpg, tex/moon.jpg

Only stars with a measured distance are kept: HYG marks the others with a placeholder
distance of 100,000 pc, and placing them anywhere would be a guess.
"""
import csv, json, math, os, shutil, struct, sys
from array import array
from PIL import Image

PC_LY = 3.261563777                 # light-years per parsec
GREEK = dict(Alp='α', Bet='β', Gam='γ', Del='δ', Eps='ε', Zet='ζ', Eta='η', The='θ', Iot='ι', Kap='κ', Lam='λ', Mu='μ',
             Nu='ν', Xi='ξ', Omi='ο', Pi='π', Rho='ρ', Sig='σ', Tau='τ', Ups='υ', Phi='φ', Chi='χ', Psi='ψ', Ome='ω')
# main-sequence temperatures by spectral class, used only when a star has no measured B-V colour
SPECT_T = dict(O=(41000, 31000), B=(31000, 10000), A=(10000, 7300), F=(7300, 6000), G=(6000, 5300), K=(5300, 3900), M=(3900, 2300))


def teff_from_bv(bv):
    """Ballesteros (2012): blackbody temperature from B-V colour."""
    return 4600.0 * (1.0 / (0.92 * bv + 1.7) + 1.0 / (0.92 * bv + 0.62))


def teff_from_spect(sp):
    sp = (sp or '').strip()
    if not sp or sp[0] not in SPECT_T:
        return None
    hot, cool = SPECT_T[sp[0]]
    sub = int(sp[1]) if len(sp) > 1 and sp[1].isdigit() else 5
    return hot + (cool - hot) * sub / 10.0


def split(v):
    hi = struct.unpack('f', struct.pack('f', v))[0]
    return hi, v - hi


def main(raw, web):
    os.makedirs(os.path.join(web, 'data'), exist_ok=True)
    os.makedirs(os.path.join(web, 'tex'), exist_ok=True)
    pos, ids, names = array('f'), array('i'), []
    skipped_dist = skipped_colour = n = 0
    with open(os.path.join(raw, 'hyg.csv'), newline='', encoding='utf-8') as f:
        for r in csv.DictReader(f):
            sol = r['proper'] == 'Sol'
            d = float(r['dist'])
            if not sol and (d <= 0 or d >= 100000):
                skipped_dist += 1
                continue
            t = teff_from_bv(float(r['ci'])) if r['ci'] else teff_from_spect(r['spect'])
            if t is None:
                skipped_colour += 1
                continue
            x, y, z = (float(r[k]) * PC_LY for k in 'xyz')
            if sol:
                x = y = z = 0.0
            xs, ys, zs = split(x), split(y), split(z)
            pos.extend([xs[0], ys[0], zs[0], xs[1], ys[1], zs[1], float(r['absmag']), t])
            ids.extend([int(r['hip'] or 0), int(r['hd'] or 0)])
            desig = ''
            if r['bayer']:
                desig = GREEK.get(r['bayer'].split('-')[0], r['bayer']) + (r['bayer'].split('-')[1] if '-' in r['bayer'] else '') + ' ' + r['con']
            elif r['flam']:
                desig = f"{r['flam']} {r['con']}"
            if r['proper'] or desig:
                names.append([n, 'Sun' if sol else r['proper'], desig])
            n += 1
    with open(os.path.join(web, 'data', 'hyg.bin'), 'wb') as f:
        pos.tofile(f)
    with open(os.path.join(web, 'data', 'hyg-ids.bin'), 'wb') as f:
        ids.tofile(f)
    with open(os.path.join(web, 'data', 'hyg.json'), 'w', encoding='utf-8') as f:
        json.dump({'count': n, 'names': names}, f, ensure_ascii=False, separators=(',', ':'))
    print(f'stars kept {n}, no distance {skipped_dist}, no colour or spectral type {skipped_colour}, named {len(names)}')

    Image.open(os.path.join(raw, 'bmng_dec_5400.jpg')).convert('RGB').resize((4096, 2048), Image.LANCZOS).save(
        os.path.join(web, 'tex', 'earth.jpg'), quality=90)
    shutil.copy2(os.path.join(raw, 'moon_1024.jpg'), os.path.join(web, 'tex', 'moon.jpg'))
    print('textures: earth.jpg, moon.jpg')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
