"""Add the stars of the Large and Small Magellanic Clouds to the Gaia star tree (run after build_gaia.py).

  python -I tools/build_mc.py <dir with lmc.csv, smc.csv> <web dir>

Stars: Gaia DR3 sources brighter than G = 17 within 10° of the LMC / 6° of the SMC whose parallax is
consistent with zero and whose proper motion matches the cloud's (so foreground Milky Way stars are left out).
Downloaded with tools/tap_async.py and the queries in tools/data/lmc.adql, smc.adql.

Distances: Gaia cannot measure parallaxes this far away, so each star is put at its cloud's measured distance:
  LMC 49.59 kpc (Pietrzyński et al. 2019, eclipsing binaries), with the disc tilted as measured by
      van der Marel & Cioni 2001 (inclination 34.7°, line of nodes at position angle 122.5°), so the near
      north-east side is a few thousand light-years closer than the far south-west side;
  SMC 62.44 kpc (Graczyk et al. 2020), all at that distance (its depth along our line of sight is irregular).
Brightness and colour use the same calibration as the rest of the Gaia stars (in data/gaia/index.json);
dust is not yet taken off, as for the others.

The stars go into data/gaia/ as nodes with ids starting with 'm' under a second root, listed in index.json.
"""
import csv, glob, json, math, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_gaia   # noqa: E402
from build_gaia import PC_LY, R_SUN_LY, teff_from_bv, bc_v, build_tree   # noqa: E402

LMC = dict(ra=80.894, dec=-69.756, d_pc=49590.0, inc=34.7, theta=122.5)
SMC = dict(ra=12.80, dec=-73.15, d_pc=62440.0, inc=0.0, theta=0.0)


def read(path):
    with open(path, newline='', encoding='utf-8') as f:
        rows = list(csv.DictReader(f))
    num = lambda k: np.array([float(r[k]) if r[k] not in ('', None) else np.nan for r in rows])
    return np.array([int(r['source_id']) for r in rows], np.int64), num('ra'), num('dec'), num('phot_g_mean_mag'), num('phot_bp_mean_mag'), num('phot_rp_mean_mag')


def disc_distance(ra, dec, c):
    """Distance (pc) of a point on the cloud's tilted disc in the direction (ra, dec), degrees."""
    a0, d0, a, d = map(np.radians, (c['ra'], c['dec'], ra, dec))
    cosr = np.sin(d) * np.sin(d0) + np.cos(d) * np.cos(d0) * np.cos(a - a0)
    rho = np.arccos(np.clip(cosr, -1, 1))
    # position angle east of north
    phi = np.arctan2(np.cos(d) * np.sin(a - a0), np.sin(d) * np.cos(d0) - np.cos(d) * np.sin(d0) * np.cos(a - a0))
    i, th = math.radians(c['inc']), math.radians(c['theta'])
    return c['d_pc'] * math.cos(i) / (math.cos(i) * np.cos(rho) - math.sin(i) * np.sin(rho) * np.sin(phi - th))


def main(src, web):
    out = os.path.join(web, 'data', 'gaia')
    index = json.load(open(os.path.join(out, 'index.json')))
    index['nodes'] = [n for n in index['nodes'] if not n['id'].startswith('m')]
    for f in glob.glob(os.path.join(out, 'nm*.bin')):
        os.remove(f)
    cal = index['calibration']
    ids, pos, absmag, teff, rad, which = [], [], [], [], [], []
    for name, c in (('lmc', LMC), ('smc', SMC)):
        sid, ra, dec, g, bp, rp = read(os.path.join(src, name + '.csv'))
        ok = np.isfinite(g) & np.isfinite(bp) & np.isfinite(rp)
        sid, ra, dec, g, bprp = sid[ok], ra[ok], dec[ok], g[ok], (bp - rp)[ok]
        dpc = disc_distance(ra, dec, c)
        x = np.clip(bprp, -0.5, 5)
        v = g + np.polyval(cal['v_minus_g'], x)
        bv = np.clip(np.polyval(cal['bv'], x), -0.4, 2.5)
        am = v + 5 - 5 * np.log10(dpc)
        te = teff_from_bv(bv)
        lum = 10 ** (-0.4 * (am + bc_v(np.maximum(te, 2900)) - 4.74))
        r = np.sqrt(lum) * (5772 / te) ** 2
        r = np.where((te < 2900) | (r > 2000), 0, r) * R_SUN_LY
        dly = dpc * PC_LY
        rr, dd = np.radians(ra), np.radians(dec)
        pos.append(np.stack([dly * np.cos(dd) * np.cos(rr), dly * np.cos(dd) * np.sin(rr), dly * np.sin(dd)], 1))
        ids.append(sid); absmag.append(am); teff.append(te); rad.append(r); which.append(np.full(len(sid), name))
        print(f'{name.upper()}: {len(sid):,} stars, {dly.min():,.0f}-{dly.max():,.0f} ly')
    ids, pos, absmag, teff, rad = map(np.concatenate, (ids, pos, absmag, teff, rad))
    centre = (pos.min(0) + pos.max(0)) / 2
    half = float(np.max(pos.max(0) - pos.min(0)) / 2 * 1.001)
    build_gaia.HALF = half   # build_tree sizes its root cube from this
    nodes = build_tree(pos - centre, absmag, np.arange(len(ids)))
    for n in nodes:
        n['id'] = 'm' + n['id'][1:]
        n['kids'] = ['m' + k[1:] for k in n['kids']]
        n['c'] = [float(v + centre[i]) for i, v in enumerate(n['c'])]
        m = n.pop('members')
        off = (pos[m] - np.array(n['c'])).astype(np.float32)
        with open(os.path.join(out, f"n{n['id']}.bin"), 'wb') as f:
            f.write(off[:, 0].tobytes()); f.write(off[:, 1].tobytes()); f.write(off[:, 2].tobytes())
            f.write(np.clip(np.round(absmag[m] * 500), -32768, 32767).astype(np.int16).tobytes())
            f.write(np.clip(np.round(teff[m] / 2), 0, 65535).astype(np.uint16).tobytes())
            f.write(rad[m].astype(np.float32).tobytes())
        with open(os.path.join(out, f"n{n['id']}.ids.bin"), 'wb') as f:
            f.write(ids[m].astype(np.int64).tobytes())
        index['nodes'].append({**n, 'n': int(len(m)), 'mbright': round(float(absmag[m].min()), 2), 'mfaint': round(float(absmag[m].max()), 2)})
    index['roots'] = ['r', 'm']
    index['mc'] = {'count': int(len(ids)), 'half': half,
                   'source': 'Gaia DR3 members of the Magellanic Clouds (G < 17, parallax ~ 0, cloud proper motion); LMC at 49.59 kpc '
                             '(Pietrzyński et al. 2019) on its tilted disc (van der Marel & Cioni 2001); SMC at 62.44 kpc (Graczyk et al. 2020)'}
    json.dump(index, open(os.path.join(out, 'index.json'), 'w'), separators=(',', ':'))
    size = sum(os.path.getsize(p) for p in glob.glob(os.path.join(out, 'nm*.bin')))
    print(f'{len(nodes)} nodes, {size / 1e6:.1f} MB; {len(ids):,} stars')


if __name__ == '__main__':
    main(*sys.argv[1:3])
