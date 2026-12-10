"""Download the catalogues for the galaxy-wide layer (phase 5) into <out dir>.

  python -I tools/fetch_galaxy.py <out dir>

VizieR tables come from the Harvard mirror (vizier.cfa.harvard.edu), which has stayed up when the CDS
main site did not. Each file is skipped if it already exists.
"""
import os, sys, urllib.parse, urllib.request

VIZ = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv'
TABLES = {
    'clusters.tsv': ('J/A+A/673/A114/clusters', 'Name,ID,Type,N,RA_ICRS,DE_ICRS,r50,Plx,dist50,X,Y,Z'),     # Hunt & Reffert 2023
    'cepheids.tsv': ('J/other/Sci/365.478/tables1', 'Name,GLON,GLAT,Dist,e_Dist,Age,Per,Mode'),              # Skowron et al. 2019
    'masers.tsv': ('J/ApJ/885/131/table1', 'Name,RAJ2000,DEJ2000,plx,e_plx,Arm'),                         # Reid et al. 2019
    'hii.tsv': ('J/ApJS/212/1/wisecat', 'WISE,Cl,GLON,GLAT,Rad,HIIName,Dist,e_Dist,Meth'),                 # Anderson et al. 2014
}


def get(url, path, min_bytes=500):
    if os.path.exists(path):
        print('have', os.path.basename(path)); return
    data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'milkyway-lightspeed data build'}), timeout=300).read()
    if len(data) < min_bytes:
        raise SystemExit(f'{os.path.basename(path)}: only {len(data)} bytes from {url}')
    open(path, 'wb').write(data)
    print('got', os.path.basename(path), len(data), 'bytes')


def main(out):
    os.makedirs(out, exist_ok=True)
    for name, (src, cols) in TABLES.items():
        q = {'-source': src, '-out.max': 'unlimited'}
        if cols:
            q['-out'] = cols
        else:
            q['-out.all'] = ''
        get(VIZ + '?' + urllib.parse.urlencode(q, safe='/,+'), os.path.join(out, name))   # the mirror wants the slashes as-is
    # ATNF Pulsar Catalogue (Manchester et al. 2005), the full database file
    get('https://www.atnf.csiro.au/research/pulsar/psrcat/downloads/psrcat_pkg.tar.gz', os.path.join(out, 'psrcat_pkg.tar.gz'), 100000)


if __name__ == '__main__':
    main(sys.argv[1])
