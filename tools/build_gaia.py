"""Turn the downloaded Gaia DR3 stars into the app's streamed star tree.

  python -I tools/build_gaia.py <slices dir> <hyg.csv> <web dir>

1. Distances: Bailer-Jones et al. (2021) photogeometric (else geometric) distance where its 16-84% range is
   within ±25% of the median; else 1/parallax where parallax_over_error > 5 and RUWE < 1.4; else the star is
   left out (its distance is not known well enough to place it).
2. Stars already in the HYG catalogue (mostly Hipparcos) are matched by position (HYG moved to Gaia's epoch
   2016.0 with its proper motions) and left out here, so no star appears twice.
3. Calibration from those matched stars: V from G and BP-RP, and B-V from BP-RP, fitted to the real pairs, so
   brightness and colour mean the same thing in both catalogues.
4. An octree: each node keeps the most luminous stars in its volume (up to CAP) and passes the rest to its
   eight children. Seen from afar the app loads only the top nodes; closer up, the children.

Outputs: web/data/gaia/index.json, web/data/gaia/n<id>.bin (columns: offset x,y,z float32 ly from the node
centre; absolute V ×500 int16; temperature /2 uint16; radius float32 ly), n<id>.ids.bin (Gaia DR3 source_id).
Colours and brightness are not corrected for interstellar dust yet (stars behind dust look redder and fainter).
"""
import csv, glob, gzip, json, math, os, sys
import numpy as np

PC_LY = 3.261563777
R_SUN_LY = 695700 / 9460730472580.8
CAP = 16384
HALF = 40000.0          # ly: half the size of the root cube


NUM = ['ra', 'dec', 'parallax', 'parallax_error', 'phot_g_mean_mag', 'phot_bp_mean_mag', 'phot_rp_mean_mag',
       'ruwe', 'r_med_photogeo', 'r_lo_photogeo', 'r_hi_photogeo', 'r_med_geo', 'r_lo_geo', 'r_hi_geo']


def read_slices(d):
    """Read every slice into compact column arrays (one slice at a time, to keep memory low)."""
    cols = {k: [] for k in NUM + ['source_id']}
    for p in sorted(glob.glob(os.path.join(d, '*.csv.gz'))):
        with gzip.open(p, 'rt', encoding='utf-8') as f:
            r = csv.reader(f); h = next(r); ix = {c: i for i, c in enumerate(h)}
            rows = list(r)
        for k in NUM:
            i = ix[k]
            cols[k].append(np.array([float(x[i]) if x[i] else np.nan for x in rows], np.float64))
        cols['source_id'].append(np.array([int(x[ix['source_id']]) for x in rows], np.int64))
    data = {k: np.concatenate(v) for k, v in cols.items()}
    print(f"{len(data['ra']):,} Gaia rows read")
    return data


def distances(d):
    """Distance in parsecs, or NaN where it isn't known well enough."""
    out = np.full(len(d['ra']), np.nan)
    for kind in ('photogeo', 'geo'):
        med, lo, hi = d[f'r_med_{kind}'], d[f'r_lo_{kind}'], d[f'r_hi_{kind}']
        ok = np.isnan(out) & (med > 0) & ((hi - lo) < 0.5 * med)
        out[ok] = med[ok]
    plx, err, ruwe = d['parallax'], d['parallax_error'], d['ruwe']
    ok = np.isnan(out) & (plx > 0) & (plx > 5 * err) & ((ruwe < 1.4) | np.isnan(ruwe))
    out[ok] = 1000 / plx[ok]
    return out


def read_hyg(path):
    ra, dec, pmra, pmdec, v, bv = [], [], [], [], [], []
    with open(path, newline='', encoding='utf-8') as f:
        for r in csv.DictReader(f):
            if not r['ra'] or r['proper'] == 'Sol':
                continue
            ra.append(float(r['ra']) * 15); dec.append(float(r['dec']))
            pmra.append(float(r['pmra'] or 0)); pmdec.append(float(r['pmdec'] or 0))
            v.append(float(r['mag'])); bv.append(float(r['ci']) if r['ci'] else np.nan)
    a = lambda x: np.array(x)
    return a(ra), a(dec), a(pmra), a(pmdec), a(v), a(bv)


def crossmatch(g_ra, g_dec, g_mag, h_ra, h_dec, h_pmra, h_pmdec, h_v, tol_arcsec=3.0):
    """Pairs (gaia index, hyg index): each HYG star, moved from epoch 2000 to Gaia's 2016 by its proper motion,
    takes the closest Gaia star within tol with a similar magnitude."""
    dt = 16.0
    ra16 = h_ra + h_pmra / 3.6e6 * dt / np.maximum(np.cos(np.radians(h_dec)), 1e-6)
    dec16 = h_dec + h_pmdec / 3.6e6 * dt
    cell = 0.01
    nra = int(round(360 / cell))
    key = lambda a, b: np.floor(np.mod(a, 360) / cell).astype(np.int64) * 100000 + np.floor((b + 90) / cell).astype(np.int64)
    gk = key(g_ra, g_dec); order = np.argsort(gk); gks = gk[order]
    tol = tol_arcsec / 3600
    gi, hi = [], []
    ca = np.floor(np.mod(ra16, 360) / cell).astype(np.int64); cb = np.floor((dec16 + 90) / cell).astype(np.int64)
    for j in range(len(h_ra)):
        best, bd = -1, tol
        cosb = math.cos(math.radians(dec16[j]))
        span = 1 if abs(dec16[j]) < 80 else 3
        for da in range(-span, span + 1):
            for db in (-1, 0, 1):
                k = ((ca[j] + da) % nra) * 100000 + cb[j] + db
                lo, hi_ = np.searchsorted(gks, k), np.searchsorted(gks, k, 'right')
                for t in order[lo:hi_]:
                    dd = math.hypot(((g_ra[t] - ra16[j] + 180) % 360 - 180) * cosb, g_dec[t] - dec16[j])
                    if dd < bd and abs(h_v[j] - g_mag[t]) < 1.5:
                        best, bd = t, dd
        if best >= 0:
            gi.append(best); hi.append(j)
    gi, hi = np.array(gi, int), np.array(hi, int)
    _, first = np.unique(gi, return_index=True)          # one HYG star per Gaia star
    return gi[first], hi[first]


def fit(x, y, deg=3):
    ok = np.isfinite(x) & np.isfinite(y)
    x, y = x[ok], y[ok]
    c = np.polyfit(x, y, deg)
    for _ in range(3):                                   # clip outliers and refit
        res = y - np.polyval(c, x); s = 1.4826 * np.median(np.abs(res - np.median(res)))
        keep = np.abs(res) < 3 * s
        c = np.polyfit(x[keep], y[keep], deg)
    res = y - np.polyval(c, x)
    return c, float(1.4826 * np.median(np.abs(res))), int(keep.sum())


def teff_from_bv(bv):
    return 4600.0 * (1.0 / (0.92 * bv + 1.7) + 1.0 / (0.92 * bv + 0.62))


def bc_v(t):
    x = np.log10(t)
    c1 = [-0.190537291496456e5, 0.155144866764412e5, -0.421278819301717e4, 0.381476328422343e3]
    c2 = [-0.370510203809015e5, 0.385672629965804e5, -0.150651486316025e5, 0.261724637119416e4, -0.170623810323864e3]
    c3 = [-0.118115450538963e6, 0.137145973583929e6, -0.636233812100225e5, 0.147412923562646e5, -0.170587278406872e4, 0.788731721804990e2]
    p = lambda c: sum(ci * x ** i for i, ci in enumerate(c))
    return np.where(x < 3.70, p(c1), np.where(x < 3.90, p(c2), p(c3)))


def build_tree(pos, absmag, order_ids):
    """Recursive octree; returns list of nodes with member index arrays."""
    nodes = []
    def rec(ids, c, h, nid):
        node = {'id': nid, 'c': [float(v) for v in c], 'h': h, 'kids': []}
        nodes.append(node)
        if len(ids) <= CAP:
            node['members'] = ids; return
        brightest = ids[np.argsort(absmag[ids])]
        node['members'] = brightest[:CAP]
        rest = brightest[CAP:]
        p = pos[rest]
        octs = (p[:, 0] > c[0]).astype(int) + 2 * (p[:, 1] > c[1]) + 4 * (p[:, 2] > c[2])
        for o in range(8):
            sub = rest[octs == o]
            if len(sub) == 0:
                continue
            cc = np.array([c[0] + (h / 2 if o & 1 else -h / 2), c[1] + (h / 2 if o & 2 else -h / 2), c[2] + (h / 2 if o & 4 else -h / 2)])
            kid = f'{nid}{o}'
            node['kids'].append(kid)
            rec(sub, cc, h / 2, kid)
    rec(order_ids, np.zeros(3), HALF, 'r')
    return nodes


def main(slices, hyg_csv, web):
    d = read_slices(slices)
    dist = distances(d)
    g, bp, rp = d['phot_g_mean_mag'], d['phot_bp_mean_mag'], d['phot_rp_mean_mag']
    bprp = bp - rp
    keep = np.isfinite(dist) & np.isfinite(bprp) & np.isfinite(g)
    print(f'with a usable distance and colour: {keep.sum():,} of {len(dist):,}')

    # cross-match with HYG; fit V(G, BP-RP) and B-V(BP-RP) on the matched pairs
    h_ra, h_dec, h_pmra, h_pmdec, h_v, h_bv = read_hyg(hyg_csv)
    gi, hi = crossmatch(d['ra'], d['dec'], g, h_ra, h_dec, h_pmra, h_pmdec, h_v)
    print(f'matched to HYG: {len(gi):,} (left out here, HYG keeps them)')
    cv, sv, nv = fit(bprp[gi], h_v[hi] - g[gi])
    cb, sb, nb = fit(bprp[gi], h_bv[hi])
    print(f'V - G = poly(BP-RP): scatter {sv:.3f} mag from {nv:,} stars; B-V = poly(BP-RP): scatter {sb:.3f} from {nb:,}')
    keep[gi] = False

    idx = np.nonzero(keep)[0]
    dpc = dist[idx]
    ra, dec = np.radians(d['ra'][idx]), np.radians(d['dec'][idx])
    dly = dpc * PC_LY
    pos = np.stack([dly * np.cos(dec) * np.cos(ra), dly * np.cos(dec) * np.sin(ra), dly * np.sin(dec)], 1)
    x = np.clip(bprp[idx], -0.5, 5)
    v = g[idx] + np.polyval(cv, x)
    bv = np.clip(np.polyval(cb, x), -0.4, 2.5)
    absmag = v + 5 - 5 * np.log10(dpc)
    teff = teff_from_bv(bv)
    lum = 10 ** (-0.4 * (absmag + bc_v(np.maximum(teff, 2900)) - 4.74))
    rad = np.sqrt(lum) * (5772 / teff) ** 2
    rad = np.where((teff < 2900) | (rad > 2000), 0, rad) * R_SUN_LY
    inside = np.all(np.abs(pos) < HALF, axis=1)
    idx2 = np.nonzero(inside)[0]
    print(f'placed: {len(idx2):,} stars; farthest {np.max(dly[idx2]):,.0f} ly; median {np.median(dly[idx2]):,.0f} ly')

    nodes = build_tree(pos, absmag, idx2)
    out = os.path.join(web, 'data', 'gaia')
    os.makedirs(out, exist_ok=True)
    for f in glob.glob(os.path.join(out, 'n*.bin')):
        os.remove(f)
    sid = d['source_id'][idx]
    index = []
    for n in nodes:
        m = n.pop('members')
        off = (pos[m] - np.array(n['c'])).astype(np.float32)
        with open(os.path.join(out, f"n{n['id']}.bin"), 'wb') as f:
            f.write(off[:, 0].tobytes()); f.write(off[:, 1].tobytes()); f.write(off[:, 2].tobytes())
            am = np.clip(np.round(absmag[m] * 500), -32768, 32767).astype(np.int16)
            te = np.clip(np.round(teff[m] / 2), 0, 65535).astype(np.uint16)
            f.write(am.tobytes()); f.write(te.tobytes())
            f.write(rad[m].astype(np.float32).tobytes())
        with open(os.path.join(out, f"n{n['id']}.ids.bin"), 'wb') as f:
            f.write(sid[m].astype(np.int64).tobytes())
        index.append({**n, 'n': int(len(m)), 'mbright': round(float(absmag[m].min()), 2), 'mfaint': round(float(absmag[m].max()), 2)})
    json.dump({'nodes': index, 'cap': CAP, 'half': HALF, 'count': int(len(idx2)),
               'calibration': {'v_minus_g': list(map(float, cv)), 'bv': list(map(float, cb)), 'scatter_v': sv, 'scatter_bv': sb, 'pairs': int(len(gi))},
               'source': 'Gaia DR3 (ESA/Gaia/DPAC), G < 12, via GAVO; distances Bailer-Jones et al. 2021'},
              open(os.path.join(out, 'index.json'), 'w'), separators=(',', ':'))
    total = sum(os.path.getsize(p) for p in glob.glob(os.path.join(out, 'n*.bin')))
    print(f'{len(index)} nodes, {total / 1e6:.0f} MB; root holds the {index[0]["n"]:,} most luminous')


if __name__ == '__main__':
    main(*sys.argv[1:4])
