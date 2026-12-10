"""Build the galaxy-wide layer: star clusters, Cepheids, masers, pulsars, black holes, the galactic centre.

  python -I tools/build_galaxy.py <raw galaxy dir> <web dir>

Positions are in light-years in the app's frame (ICRS equatorial, Sun at the origin), each from that object's
own published distance. Output: web/data/galaxy.json.
"""
import csv, json, math, os, sys

PC_LY = 3.261563777
# ICRS -> galactic rotation (rows: galactic x, y, z axes in ICRS); galactic -> ICRS is its transpose
A = [[-0.0548755604162154, -0.8734370902348850, -0.4838350155487132],
     [0.4941094278755837, -0.4448296299600112, 0.7469822444972189],
     [-0.8676661490190047, -0.1980763734312015, 0.4559837761750669]]


# everyday names of well-known clusters, by their designation in Hunt & Reffert (2023)
COMMON = {
    'Melotte_22': 'Pleiades (M45)', 'Melotte_25': 'Hyades', 'NGC_2632': 'Beehive Cluster (Praesepe, M44)', 'NGC_869': 'Double Cluster h Persei',
    'NGC_884': 'Double Cluster χ Persei', 'NGC_5139': 'Omega Centauri', 'NGC_6205': 'Hercules Cluster (M13)', 'NGC_4755': 'Jewel Box',
    'NGC_6405': 'Butterfly Cluster (M6)', 'NGC_6475': "Ptolemy's Cluster (M7)", 'IC_2391': 'Omicron Velorum Cluster', 'IC_2602': 'Southern Pleiades',
    'Melotte_111': 'Coma Star Cluster', 'NGC_3532': 'Wishing Well Cluster', 'NGC_2516': 'Southern Beehive', 'NGC_7654': 'M52', 'NGC_1039': 'M34',
    'NGC_2287': 'M41', 'NGC_6121': 'M4', 'NGC_7078': 'M15', 'NGC_6656': 'M22', 'NGC_5272': 'M3', 'NGC_6341': 'M92', 'Melotte_20': 'Alpha Persei Cluster',
    'NGC_2244': 'Rosette Nebula cluster', 'NGC_6611': 'Eagle Nebula cluster (M16)', 'Trumpler_14': 'Trumpler 14 (Carina Nebula)', 'Westerlund_2': 'Westerlund 2',
    'NGC_2168': 'M35', 'NGC_1912': 'M38', 'NGC_1960': 'M36', 'NGC_2099': 'M37', 'NGC_6705': 'Wild Duck Cluster (M11)', 'NGC_6231': 'NGC 6231 (Scorpius)',
}


def eq(ra_deg, dec_deg, d_pc):
    ra, de = math.radians(ra_deg), math.radians(dec_deg)
    d = d_pc * PC_LY
    return [round(d * math.cos(de) * math.cos(ra), 4), round(d * math.cos(de) * math.sin(ra), 4), round(d * math.sin(de), 4)]


def gal(l_deg, b_deg, d_pc):
    l, b = math.radians(l_deg), math.radians(b_deg)
    g = [math.cos(b) * math.cos(l), math.cos(b) * math.sin(l), math.sin(b)]
    v = [sum(A[k][i] * g[k] for k in range(3)) for i in range(3)]
    d = d_pc * PC_LY
    return [round(d * c, 4) for c in v]


def hms(s, hours=True):
    p = [float(x) for x in s.replace(':', ' ').split()]
    sign = -1 if s.strip().startswith('-') else 1
    v = abs(p[0]) + (p[1] if len(p) > 1 else 0) / 60 + (p[2] if len(p) > 2 else 0) / 3600
    return sign * v * (15 if hours else 1)


def tsv(path):
    rows = []
    with open(path, encoding='utf-8', errors='replace') as f:
        lines = [l.rstrip('\n') for l in f if not l.startswith('#') and l.strip()]
    head = lines[0].split('\t')
    for l in lines[3:]:                       # skip units and dashes lines
        rows.append({h: v.strip() for h, v in zip(head, l.split('\t'))})
    return rows


def pulsars(path):
    out, cur = [], {}
    def flush():
        if not cur.get('PSRJ') or 'RAJ' not in cur:
            return
        d, src = None, None
        px = cur.get('PX')
        if px and px[1] and float(px[0]) > 0 and float(px[0]) > 3 * px[1]:
            d, src = 1000 / float(px[0]), 'parallax'
        elif cur.get('DIST_A'):
            d, src = float(cur['DIST_A'][0]) * 1000, 'independent'
        elif cur.get('DIST_DM'):
            d, src = float(cur['DIST_DM'][0]) * 1000, 'dispersion measure (YMW16 model)'
        if not d or d <= 0:
            return
        p0 = float(cur['P0'][0]) if cur.get('P0') else (1 / float(cur['F0'][0]) if cur.get('F0') else None)
        out.append([cur['PSRJ'][0], *eq(hms(cur['RAJ'][0]), hms(cur['DECJ'][0], False), d), round(p0, 6) if p0 else None, src])
    def err(val, e):
        # psrcat gives the uncertainty in units of the last quoted digit
        try:
            dec = len(val.split('.')[1].split('E')[0]) if '.' in val else 0
            return float(e) * 10 ** -dec
        except ValueError:
            return None
    for line in open(path, encoding='utf-8', errors='replace'):
        if line.startswith('@'):
            flush(); cur = {}; continue
        if line.startswith('#') or not line.strip():
            continue
        f = line.split()
        key, val = f[0], f[1] if len(f) > 1 else ''
        e = err(val, f[2]) if len(f) > 3 and f[2].replace('.', '').isdigit() else None
        cur[key] = (val, e)
    flush()
    return out


def main(raw, web):
    G = {'source': {}}
    # star clusters: Hunt & Reffert 2023 (open clusters, moving groups, globulars), distance dist50
    cl = []
    for r in tsv(os.path.join(raw, 'clusters.tsv')):
        try:
            d = float(r['dist50']); ra, de = float(r['RA_ICRS']), float(r['DE_ICRS']); r50 = float(r['r50'])
        except (ValueError, KeyError):
            continue
        rad = d * math.tan(math.radians(r50)) * PC_LY
        cl.append([r['Name'], *eq(ra, de, d), round(rad, 3), int(r['N'] or 0), r['Type'], COMMON.get(r['Name'].strip(), '')])
    G['clusters'] = cl
    G['source']['clusters'] = 'Hunt & Reffert 2023, A&A 673, A114 (Gaia DR3 star clusters)'
    # classical Cepheids: Skowron et al. 2019 (galactic l, b and distance)
    ce = []
    for r in tsv(os.path.join(raw, 'cepheids.tsv')):
        try:
            ce.append([r['Name'], *gal(float(r['GLON']), float(r['GLAT']), float(r['Dist'])), round(float(r['Per']), 4), int(r['Age'] or 0), int(r['e_Dist'] or 0)])
        except (ValueError, KeyError):
            continue
    G['cepheids'] = ce
    G['source']['cepheids'] = 'Skowron et al. 2019, Science 365, 478 (classical Cepheids mapping the Milky Way disc)'
    # masers in high-mass star-forming regions: Reid et al. 2019, VLBI parallaxes
    ms = []
    for r in tsv(os.path.join(raw, 'masers.tsv')):
        try:
            plx = float(r['plx'])
            ms.append([r['Name'], *eq(hms(r['RAJ2000']), hms(r['DEJ2000'], False), 1000 / plx), r['Arm'], round(float(r['e_plx']) / plx, 3)])
        except (ValueError, KeyError, ZeroDivisionError):
            continue
    G['masers'] = ms
    G['source']['masers'] = 'Reid et al. 2019, ApJ 885, 131 (VLBI maser parallaxes of high-mass star-forming regions)'
    # H II regions (where massive stars are being born): the WISE catalogue, Anderson et al. 2014. Only the
    # ones with a distance (kinematic or parallax); the radius is the measured angular radius of the infrared
    # bubble at that distance. The same region can be listed once per velocity component, so keep the first.
    hi, seen = [], set()
    p = os.path.join(raw, 'hii.tsv')
    if os.path.exists(p):
        for r in tsv(p):
            try:
                d = float(r['Dist']) * 1000; rad_as = float(r['Rad'])
            except (ValueError, KeyError):
                continue
            if r['WISE'] in seen:
                continue
            seen.add(r['WISE'])
            nm = r['HIIName'].strip() or ('WISE ' + r['WISE'].strip())
            rad = d * math.tan(math.radians(rad_as / 3600)) * PC_LY
            e = float(r['e_Dist']) / float(r['Dist']) if r.get('e_Dist') else None
            hi.append([nm, *gal(float(r['GLON']), float(r['GLAT']), d), round(rad, 2), round(e, 2) if e else None, r['Meth'].strip()])
        # several WISE regions can share one H II name (big complexes like W49): add the WISE designation
        from collections import Counter
        cnt = Counter(h[0] for h in hi)
        wid = {}
        for r in tsv(p):
            wid.setdefault(r['HIIName'].strip() or ('WISE ' + r['WISE'].strip()), []).append(r['WISE'].strip())
        k = Counter()
        for h in hi:
            if cnt[h[0]] > 1:
                ids = list(dict.fromkeys(wid[h[0]])); h[0] = f"{h[0]} ({ids[k[h[0]]] if k[h[0]] < len(ids) else k[h[0]] + 1})"; k[h[0].split(' (')[0]] += 1
        G['hii'] = hi
        G['source']['hii'] = 'Anderson et al. 2014, ApJS 212, 1 (the WISE catalogue of Galactic H II regions; distances kinematic or from parallaxes)'
    # the Magellanic Clouds, as destinations: centre, measured distance, rough radius of the visible disc
    G['galaxies'] = [
        ['Large Magellanic Cloud', *eq(80.894, -69.756, 49590), 16000, 'distance 49.59 kpc from eclipsing binaries (Pietrzyński et al. 2019)'],
        ['Small Magellanic Cloud', *eq(12.80, -73.15, 62440), 9000, 'distance 62.44 kpc from eclipsing binaries (Graczyk et al. 2020)'],
    ]
    G['source']['galaxies'] = 'Pietrzyński et al. 2019, Nature 567, 200; Graczyk et al. 2020, ApJ 904, 13'
    # pulsars: ATNF Pulsar Catalogue
    G['pulsars'] = pulsars(os.path.join(raw, 'psrcat_tar', 'psrcat.db'))
    G['source']['pulsars'] = 'ATNF Pulsar Catalogue (Manchester et al. 2005), v2.9'
    # black holes with measured masses and distances
    G['blackholes'] = [
        ['Sagittarius A*', *eq(hms('17 45 40.0409'), hms('-29 00 28.118', False), 8277), 4.297e6, 'GRAVITY Collaboration 2022 (distance), 2021 (mass); position Reid & Brunthaler 2004'],
        ['Gaia BH1', *eq(262.17120727595824, -0.5810919626714084, 480), 9.62, 'El-Badry et al. 2023'],
        ['Gaia BH2', *eq(207.56971494177265, -59.23900523844159, 1160), 8.94, 'El-Badry et al. 2023'],
        ['Gaia BH3', *eq(294.82786250815144, 14.930979608612361, 590), 32.7, 'Gaia Collaboration, Panuzzo et al. 2024'],
        ['Cygnus X-1', *eq(hms('19 58 21.6758'), hms('+35 12 05.775', False), 2220), 21.2, 'Miller-Jones et al. 2021'],
    ]
    G['source']['blackholes'] = 'see each entry'
    # the S-stars orbiting Sagittarius A* (orbital elements from Gillessen et al. 2017)
    sp = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'sstars.json')   # extracted from the paper's table
    if os.path.exists(sp):
        ss = json.load(open(sp))
        G['sstars'] = ss['stars']; G['source']['sstars'] = ss['source']
    G['galactic'] = {'centre_pc': 8277, 'to_galactic': A, 'sun_height_pc': 20.8,
                     'note': 'Sun-centre distance GRAVITY 2022; height of the Sun above the plane Bennett & Bovy 2019'}
    out = os.path.join(web, 'data', 'galaxy.json')
    json.dump(G, open(out, 'w'), separators=(',', ':'))
    print({k: len(v) for k, v in G.items() if isinstance(v, list)}, f'{os.path.getsize(out) / 1e6:.1f} MB')


if __name__ == '__main__':
    main(*sys.argv[1:3])
