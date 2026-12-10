"""Run one ADQL query in TAP async mode (queued, no 30-second limit) and save the CSV result.

  python -I tools/tap_async.py <query file> <out.csv> [service url]

Default service: GAVO Data Center (dc.g-vo.org), which hosts Gaia DR3 (gaia.dr3lite) and the Bailer-Jones
distances (gedr3dist.main).
"""
import gzip, re, sys, time, urllib.parse, urllib.request

UA = {'User-Agent': 'milkyway-lightspeed data build'}


def run(sql, out, tap='https://dc.g-vo.org/tap', poll=10, timeout_s=7200):
    data = urllib.parse.urlencode({'REQUEST': 'doQuery', 'LANG': 'ADQL', 'FORMAT': 'csv', 'MAXREC': '20000000', 'QUERY': sql}).encode()
    r = urllib.request.urlopen(urllib.request.Request(tap + '/async', data=data, headers=UA), timeout=120)
    job = r.geturl()
    urllib.request.urlopen(urllib.request.Request(job + '/phase', data=b'PHASE=RUN', headers=UA), timeout=120).read()
    t0 = time.time()
    while True:
        phase = urllib.request.urlopen(urllib.request.Request(job + '/phase', headers=UA), timeout=120).read().decode().strip()
        if phase == 'COMPLETED':
            break
        if phase in ('ERROR', 'ABORTED'):
            err = urllib.request.urlopen(urllib.request.Request(job + '/error', headers=UA), timeout=120).read().decode('utf-8', 'replace')
            raise SystemExit(f'query {phase}: ' + ' '.join(re.sub(r'<[^>]+>', ' ', err).split())[:600])
        if time.time() - t0 > timeout_s:
            raise SystemExit('query still running after %d s' % timeout_s)
        print(f'  {phase} {time.time() - t0:.0f} s', flush=True)
        time.sleep(poll)
    req = urllib.request.Request(job + '/results/result', headers={**UA, 'Accept-Encoding': 'gzip'})
    with urllib.request.urlopen(req, timeout=1800) as r:
        raw = r.read()
        if r.headers.get('Content-Encoding') == 'gzip':
            raw = gzip.decompress(raw)
    open(out, 'wb').write(raw)
    print(f'done in {time.time() - t0:.0f} s: {raw.count(b"\n") - 1} rows -> {out}', flush=True)


if __name__ == '__main__':
    run(open(sys.argv[1], encoding='utf-8').read(), sys.argv[2], *(sys.argv[3:4] or []))
