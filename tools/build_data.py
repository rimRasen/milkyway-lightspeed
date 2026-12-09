"""Build the app's data files from the raw downloads (see tools/setup.ps1).

  python -I tools/build_data.py <raw dir> <web dir>

Inputs (raw dir):
  hyg.csv            HYG star catalogue v4.1 (astronexus, CC BY-SA 4.0)
  bmng_dec_5400.jpg  NASA Blue Marble Next Generation, December, 5400x2700
  moon_1024.jpg      USGS / NASA LRO WAC global Moon mosaic
  jmdc/jmdc.html     JMMC Measured stellar Diameters Catalogue (jmdc.jmmc.fr), the catalogue page
  sdo/latest_4096_HMII.jpg  NASA SDO/HMI white-light image of the Sun (the day's image)

Outputs (web dir):
  data/hyg.bin   Float32 x 8 per star: x,y,z split into float32 high + low parts (light-years,
                 J2000 equatorial, Sun at the origin), absolute V magnitude, temperature (K)
  data/hyg.json  {count, names: [[index, name, designation], ...]}  for labels and search
  data/hyg-ids.bin  Int32 x 2 per star: Hipparcos number, HD number (0 = none)
  data/hyg-radius.bin  Float32 per star: radius in light-years (measured where JMDC has it, else from
                 luminosity and temperature)
  data/radii.json  {measured: [[index, diameter mas, error mas, n], ...]}
  tex/sun.png, data/sun.json  the Sun: SDO white-light image with the Earth-view limb darkening divided out
  tex/earth.jpg, tex/moon.jpg

Only stars with a measured distance are kept: HYG marks the others with a placeholder
distance of 100,000 pc, and placing them anywhere would be a guess.
"""
import collections, csv, html as htmllib, json, math, os, re, shutil, struct, sys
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


R_SUN_LY = 695700 / 9460730472580.8      # solar radius in light-years
MAS = math.pi / 180 / 3600 / 1000


def bc_v(t):
    """Bolometric correction in V against temperature: Flower (1996) as corrected by Torres (2010)."""
    x = math.log10(t)
    if x < 3.70:
        c = [-0.190537291496456e5, 0.155144866764412e5, -0.421278819301717e4, 0.381476328422343e3]
    elif x < 3.90:
        c = [-0.370510203809015e5, 0.385672629965804e5, -0.150651486316025e5, 0.261724637119416e4, -0.170623810323864e3]
    else:
        c = [-0.118115450538963e6, 0.137145973583929e6, -0.636233812100225e5, 0.147412923562646e5, -0.170587278406872e4,
             0.788731721804990e2]
    return sum(ci * x ** i for i, ci in enumerate(c))


BC_T_MIN = 2900       # the bolometric corrections are calibrated from about 2,900 K up
R_MAX = 2000          # the largest known stars are about 2,000 solar radii; above that the inputs are wrong


def radius_from_lt(absmag, t):
    """Stellar radius (solar radii) from absolute V magnitude and temperature, by Stefan-Boltzmann.
    Returns 0 (unknown) outside the calibrated range or for impossible results, e.g. stars reddened by dust."""
    if t < BC_T_MIN:
        return 0.0
    lum = 10 ** (-0.4 * (absmag + bc_v(t) - 4.74))
    r = math.sqrt(lum) * (5772 / t) ** 2
    return r if r <= R_MAX else 0.0


def jmdc_diameters(path):
    """HD number -> (weighted mean limb-darkened diameter, error, count) in milliarcseconds."""
    if not os.path.exists(path):
        return {}
    t = open(path, encoding='utf-8', errors='replace').read()
    body = t[t.find('<tbody'):t.find('</tbody>')]
    per = collections.defaultdict(list)
    for r in re.findall(r'<tr>(.*?)</tr>', body, re.S):
        c = [htmllib.unescape(re.sub(r'<[^>]+>', '', x)).strip() for x in re.findall(r'<td[^>]*>(.*?)</td>', r, re.S)] + [''] * 12
        m = re.match(r'HD\s*0*(\d+)', c[0].replace('_', ' '), re.I)
        if not m or 'limit' in c[9].lower():
            continue
        try:
            ld, e = float(c[3]), float(c[4])
        except ValueError:
            continue
        if ld > 0 and e > 0:
            per[int(m.group(1))].append((ld, e))
    out = {}
    for hd, ms in per.items():
        w = [1 / e ** 2 for _, e in ms]
        out[hd] = (sum(l * wi for (l, _), wi in zip(ms, w)) / sum(w), 1 / math.sqrt(sum(w)), len(ms))
    return out


def build_sun(raw, web):
    """SDO white-light image -> intrinsic contrast map (spots, faculae) and the measured limb-darkening profile."""
    import numpy as np
    path = os.path.join(raw, 'sdo', 'latest_4096_HMII.jpg')
    if not os.path.exists(path):
        return
    im = Image.open(path).convert('L')
    a = np.asarray(im, np.float64)
    m = a > 20
    ys, xs = np.nonzero(m)
    cx, cy, r = xs.mean(), ys.mean(), math.sqrt(m.sum() / math.pi)
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    rho = np.hypot(xx - cx, yy - cy) / r
    mu = np.sqrt(np.clip(1 - rho ** 2, 0, 1))
    # limb-darkening profile I(mu)/I(1): median brightness in rings, measured from this image
    edges = np.linspace(0, 0.995, 60)
    prof_r, prof_i = [], []
    for lo, hi in zip(edges[:-1], edges[1:]):
        sel = (rho >= lo) & (rho < hi)
        if sel.sum() > 50:
            prof_r.append((lo + hi) / 2); prof_i.append(float(np.median(a[sel])))
    prof_r, prof_i = np.array(prof_r), np.array(prof_i) / prof_i[0]
    prof_mu = np.sqrt(1 - prof_r ** 2)
    ld = np.interp(mu, prof_mu[::-1], prof_i[::-1])
    contrast = np.where(rho < 0.995, a / (prof_i[0] * 1.0) / np.maximum(ld, 0.05) * 1.0, 1.0)
    contrast = contrast / np.median(contrast[rho < 0.5])
    # crop the disc, store contrast 0..1.275 as 0..255 (1.0 -> 200)
    x0, y0, rr = int(cx - r), int(cy - r), int(2 * r)
    c8 = np.clip(contrast[y0:y0 + rr, x0:x0 + rr] * 200, 0, 255).astype(np.uint8)
    Image.fromarray(c8).resize((2048, 2048), Image.LANCZOS).save(os.path.join(web, 'tex', 'sun.png'), optimize=True)
    mus = np.linspace(0, 1, 21)
    prof = np.interp(mus, prof_mu[::-1], prof_i[::-1])
    stamp = re.search(rb'(\d{4})\.(\d\d)\.(\d\d)_(\d\d):(\d\d):(\d\d)', open(path, 'rb').read())
    when = None
    hdr = os.path.join(raw, 'sdo', 'h_latest_4096_HMII.jpg.txt')
    if os.path.exists(hdr):
        lm = re.search(r'Last-Modified: (.+)', open(hdr).read(), re.I)
        when = lm.group(1).strip() if lm else None
    json.dump({'image_time': when, 'ld_mu': [round(v, 3) for v in mus], 'ld_i': [round(float(v), 4) for v in prof],
               'source': 'NASA SDO/HMI quick-look continuum (white light)'}, open(os.path.join(web, 'data', 'sun.json'), 'w'), indent=1)
    print(f'sun: disc r={r:.0f}px, limb at mu=0.1 is {np.interp(0.1, mus, prof):.2f} of centre, image {when}')


# Fast rotators imaged by interferometry: van Belle (2012, A&ARv 20, 51), Table 1 (most complete solution per star).
# hip: (name, inclination deg, position angle of the pole deg, T pole K, T equator K, R pole Rsun, R equator Rsun, source)
ROTATORS = {
    97649: ('Altair', 57.2, -61.8, 8450, 6860, 1.634, 2.029, 'Monnier et al. 2007'),
    91262: ('Vega', 4.54, 8.6, 9988, 7557, 2.306, 2.873, 'Peterson et al. 2006'),
    49669: ('Regulus', 86.3, 258, 14520, 11010, 3.22, 4.21, 'Che et al. 2011'),
    86032: ('Rasalhague', 87.70, -53.88, 9300, 7460, 2.390, 2.871, 'Zhao et al. 2009'),
    105199: ('Alderamin', 55.70, -178.84, 8588, 6574, 2.162, 2.74, 'Zhao et al. 2009'),
    746: ('Caph', 19.9, -7.09, 7208, 6167, 3.06, 3.79, 'Che et al. 2011'),
}


def split(v):
    hi = struct.unpack('f', struct.pack('f', v))[0]
    return hi, v - hi


def main(raw, web):
    os.makedirs(os.path.join(web, 'data'), exist_ok=True)
    os.makedirs(os.path.join(web, 'tex'), exist_ok=True)
    pos, ids, names, radius = array('f'), array('i'), [], array('f')
    jmdc = jmdc_diameters(os.path.join(raw, 'jmdc', 'jmdc.html'))
    measured, check, unknown, rotators = [], [], 0, []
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
            r_calc = radius_from_lt(float(r['absmag']), t) * R_SUN_LY
            hd = int(r['hd'] or 0)
            hip = int(r['hip'] or 0)
            if sol:
                rad = R_SUN_LY
            elif hip in ROTATORS:
                nm, inc, pa, tp, te, rp, re_, src = ROTATORS[hip]
                rad = re_ * R_SUN_LY
                rotators.append({'i': n, 'name': nm, 'inc': inc, 'pa': pa, 'tpole': tp, 'teq': te, 'rpole': rp, 'req': re_, 'source': src})
            elif hd in jmdc:
                diam, err, cnt = jmdc[hd]
                rad = diam / 2 * MAS * d * PC_LY
                measured.append([n, round(diam, 4), round(err, 4), cnt])
                if r_calc > 0:
                    check.append(r_calc / rad)
            else:
                rad = r_calc
                unknown += rad == 0
            radius.append(rad)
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
    with open(os.path.join(web, 'data', 'hyg-radius.bin'), 'wb') as f:
        radius.tofile(f)
    with open(os.path.join(web, 'data', 'radii.json'), 'w') as f:
        json.dump({'measured': measured, 'source': 'JMMC Measured stellar Diameters Catalogue (JMDC)', 'rotators': rotators,
                   'rotators_source': 'van Belle 2012, A&ARv 20, 51, Table 1'}, f, separators=(',', ':'))
    print(f'rotators: {len(rotators)} fast-spinning stars with measured shapes')
    print(f'radii: {unknown} stars with no reliable radius (shown as points only)')
    if check:
        cs = sorted(check)
        print(f'radii: {len(measured)} measured (JMDC); computed/measured for those: median {cs[len(cs) // 2]:.2f}, '
              f'middle 68% {cs[int(len(cs) * .16)]:.2f}-{cs[int(len(cs) * .84)]:.2f}')
    with open(os.path.join(web, 'data', 'hyg.json'), 'w', encoding='utf-8') as f:
        json.dump({'count': n, 'names': names}, f, ensure_ascii=False, separators=(',', ':'))
    print(f'stars kept {n}, no distance {skipped_dist}, no colour or spectral type {skipped_colour}, named {len(names)}')

    Image.open(os.path.join(raw, 'bmng_dec_5400.jpg')).convert('RGB').resize((4096, 2048), Image.LANCZOS).save(
        os.path.join(web, 'tex', 'earth.jpg'), quality=90)
    shutil.copy2(os.path.join(raw, 'moon_1024.jpg'), os.path.join(web, 'tex', 'moon.jpg'))
    build_sun(raw, web)
    print('textures: earth.jpg, moon.jpg')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
