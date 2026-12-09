"""Download the Gaia DR3 stars brighter than G = 12 (about 3.1 million), with Bailer-Jones distances.

  python -I tools/fetch_gaia.py <out dir> [--workers 6] [--gmax 12]

Source: GAVO Data Center TAP (dc.g-vo.org), tables gaia.dr3lite (Gaia DR3) and gedr3dist.main (Bailer-Jones
et al. 2021 distances). The sky is split into thin slices of G magnitude so each query stays small; slices
already downloaded are skipped, so the script can be stopped and restarted.
"""
import concurrent.futures as cf, gzip, io, os, sys, time, urllib.parse, urllib.request

TAP = 'https://dc.g-vo.org/tap/sync'
COLS = ('g.source_id, g.ra, g.dec, g.parallax, g.parallax_error, g.pmra, g.pmdec, g.radial_velocity, '
        'g.phot_g_mean_mag, g.phot_bp_mean_mag, g.phot_rp_mean_mag, g.ruwe, '
        'd.r_med_photogeo, d.r_lo_photogeo, d.r_hi_photogeo, d.r_med_geo, d.r_lo_geo, d.r_hi_geo')


def slices(gmax):
    """(lo, hi) magnitude slices of roughly 15-40 thousand stars each."""
    out = [(-5.0, 6.0)]
    g = 6.0
    while g < gmax - 1e-9:
        step = 0.5 if g < 7.5 else 0.2 if g < 9 else 0.05 if g < 10.5 else 0.025
        out.append((round(g, 3), round(min(g + step, gmax), 3)))
        g += step
    return out


def fetch(lo, hi, path):
    q = (f'SELECT {COLS} FROM gaia.dr3lite AS g LEFT JOIN gedr3dist.main AS d ON g.source_id = d.source_id '
         f'WHERE g.phot_g_mean_mag >= {lo} AND g.phot_g_mean_mag < {hi}')
    data = urllib.parse.urlencode({'REQUEST': 'doQuery', 'LANG': 'ADQL', 'FORMAT': 'csv', 'MAXREC': '2000000', 'QUERY': q}).encode()
    for attempt in range(5):
        try:
            req = urllib.request.Request(TAP, data=data, headers={'Accept-Encoding': 'gzip'})
            with urllib.request.urlopen(req, timeout=900) as r:
                raw = r.read()
                if r.headers.get('Content-Encoding') == 'gzip':
                    raw = gzip.decompress(raw)
            if not raw.startswith(b'source_id'):
                raise RuntimeError(raw[:300].decode('utf-8', 'replace'))
            tmp = path + '.part'
            with gzip.open(tmp, 'wb') as f:
                f.write(raw)
            os.replace(tmp, path)
            return raw.count(b'\n') - 1
        except Exception as e:
            print(f'  slice {lo}-{hi} attempt {attempt + 1} failed: {str(e)[:120]}', flush=True)
            time.sleep(10 * (attempt + 1))
    raise RuntimeError(f'slice {lo}-{hi} failed')


def main(out, workers=6, gmax=12.0):
    os.makedirs(out, exist_ok=True)
    todo = [(lo, hi, os.path.join(out, f'g_{lo:+07.3f}_{hi:+07.3f}.csv.gz')) for lo, hi in slices(gmax)]
    todo = [t for t in todo if not os.path.exists(t[2])]
    print(f'{len(todo)} slices to fetch', flush=True)
    t0, total = time.time(), 0
    with cf.ThreadPoolExecutor(workers) as ex:
        futs = {ex.submit(fetch, *t): t for t in todo}
        for k, f in enumerate(cf.as_completed(futs), 1):
            lo, hi, _ = futs[f]
            n = f.result(); total += n
            el = time.time() - t0
            print(f'{k}/{len(todo)} G {lo}-{hi}: {n} stars · {total:,} so far · {total / el:,.0f}/s', flush=True)
    print('done', flush=True)


if __name__ == '__main__':
    a = sys.argv[1:]
    main(a[0], int(a[a.index('--workers') + 1]) if '--workers' in a else 6, float(a[a.index('--gmax') + 1]) if '--gmax' in a else 12.0)
