// Gaia DR3 stars, streamed: an octree in which each node holds the most luminous stars of its volume. From far
// away only the top nodes are loaded; as the ship comes closer to a region, its children load and fainter
// stars appear. Built by tools/build_gaia.py.
import { makeStarPoints } from './stars.js';

const NEAR = 50;            // ly: always load regions this close (for close-ups, the nearest-star readout)
const MARGIN = 1.5;         // load a region if its brightest star could be within this many magnitudes of visible
const MAX_LOADED = 220;     // nodes kept in memory (about 3.6 million stars at most)
const split = v => { const h = Math.fround(v); return [h, Math.fround(v - h)]; };

export async function makeGaia(scene, shared) {
  const index = await fetch('data/gaia/index.json').then(r => (r.ok ? r.json() : null)).catch(() => null);
  if (!index) return null;
  const nodes = new Map(index.nodes.map(n => [n.id, n]));
  const loaded = new Map(), loading = new Set(), ids = new Map();
  let lastUse = 0;

  async function load(n) {
    loading.add(n.id);
    try {
      const buf = await fetch(`data/gaia/n${n.id}.bin`).then(r => r.arrayBuffer());
      const N = n.n;
      const ox = new Float32Array(buf, 0, N), oy = new Float32Array(buf, 4 * N, N), oz = new Float32Array(buf, 8 * N, N);
      const am = new Int16Array(buf, 12 * N, N), te = new Uint16Array(buf, 14 * N, N), rad = new Float32Array(buf, 16 * N, N);
      const hi = new Float32Array(N * 3), lo = new Float32Array(N * 3), absmag = new Float32Array(N), teff = new Float32Array(N);
      for (let k = 0; k < N; k++) { hi[k * 3] = ox[k]; hi[k * 3 + 1] = oy[k]; hi[k * 3 + 2] = oz[k]; absmag[k] = am[k] / 500; teff[k] = te[k] * 2; }
      const radius = new Float32Array(rad);
      const sp = makeStarPoints({ hi, lo, absmag, teff, radius }, shared);
      scene.add(sp.points);
      sp.points.visible = false;
      loaded.set(n.id, { n, ...sp, off: hi, absmag, teff, radius, used: lastUse, fade: 0, want: true });
    } catch (e) { console.warn('gaia node', n.id, e); }
    loading.delete(n.id);
  }

  const boxDist = (n, x) => {
    let s = 0;
    for (let i = 0; i < 3; i++) { const d = Math.max(0, Math.abs(x[i] - n.c[i]) - n.h); s += d * d; }
    return Math.sqrt(s);
  };

  /**
   * Decide which nodes are needed from ship position x (ly) and the current star limit, load / drop them, and
   * set their camera uniforms. A region is needed only if its brightest star could be seen from here.
   */
  function update(x, mlim = 6, map = false) {
    lastUse++;
    const want = [];
    const visible = n => {
      if (map) return n.h >= 5000;                          // the galaxy map: the most luminous stars everywhere
      const d = boxDist(n, x);
      if (d < NEAR) return true;
      return n.mbright + 5 * Math.log10(d / 3.261563777) - 5 < mlim + MARGIN;
    };
    const visit = n => {
      want.push(n);
      for (const k of n.kids) { const c = nodes.get(k); if (visible(c)) visit(c); }
    };
    visit(nodes.get('r'));
    // other trees (the Magellanic Clouds) only when their brightest stars could be seen from here
    for (const id of index.roots || []) { if (id === 'r') continue; const n = nodes.get(id); if (n && visible(n)) visit(n); }
    want.sort((a, b) => boxDist(a, x) - boxDist(b, x));        // nearest regions first
    let started = 0;
    for (const n of want) {
      const l = loaded.get(n.id);
      if (l) l.used = lastUse;
      else if (!loading.has(n.id) && loading.size < 4 && started++ < 4) load(n);
    }
    if (loaded.size > MAX_LOADED) {         // drop the longest unused
      const old = [...loaded.values()].filter(l => l.used < lastUse).sort((a, b) => a.used - b.used);
      for (const l of old.slice(0, loaded.size - MAX_LOADED)) {
        scene.remove(l.points); l.points.geometry.dispose(); l.points.material.dispose(); loaded.delete(l.n.id);
      }
    }
    for (const l of loaded.values()) {
      l.want = l.used === lastUse;
      if (!l.points.visible && !l.want) continue;
      const [hx, lx] = split(x[0] - l.n.c[0]), [hy, ly] = split(x[1] - l.n.c[1]), [hz, lz] = split(x[2] - l.n.c[2]);
      l.uniforms.uCamHi.value.set(hx, hy, hz); l.uniforms.uCamLo.value.set(lx, ly, lz);
    }
  }

  const keyOf = (id, k) => `g:${id}:${k}`;
  const parse = key => { const [, id, k] = key.split(':'); return [loaded.get(id), +k, id]; };
  /** Position and properties of a star by key. */
  function star(key) {
    const [l, k] = parse(key);
    if (!l) return null;
    return { pos: [l.n.c[0] + l.off[k * 3], l.n.c[1] + l.off[k * 3 + 1], l.n.c[2] + l.off[k * 3 + 2]], r: l.radius[k], teff: l.teff[k], absmag: l.absmag[k] };
  }
  /** Gaia DR3 source_id as a name (loads the node's ids on first use). */
  function name(key) {
    const [, k, id] = parse(key);
    const a = ids.get(id);
    if (a && a !== 'loading') return `Gaia DR3 ${a[k]}`;
    if (!a) { ids.set(id, 'loading'); fetch(`data/gaia/n${id}.ids.bin`).then(r => r.arrayBuffer()).then(b => ids.set(id, new BigInt64Array(b))); }
    return 'Gaia DR3 star';
  }
  /** Call fn(key, x, y, z, radius, teff, absmag) for loaded stars in nodes within `range` ly of x. */
  function forEachNear(x, range, fn) {
    for (const l of loaded.values()) {
      if (!l.points.visible || boxDist(l.n, x) > range) continue;
      const c = l.n.c, o = l.off;
      for (let k = 0; k < l.n.n; k++) fn(keyOf(l.n.id, k), c[0] + o[k * 3], c[1] + o[k * 3 + 1], c[2] + o[k * 3 + 2], l.radius[k], l.teff[k], l.absmag[k]);
    }
  }
  /** Fade regions in as they arrive and out as they're left behind, instead of popping. */
  function tick(dt) {
    for (const l of loaded.values()) {
      l.fade = Math.max(0, Math.min(1, l.fade + (l.want ? dt / 1.2 : -dt / 0.6)));
      l.uniforms.uFade.value = l.fade * l.fade * (3 - 2 * l.fade);
      l.points.visible = l.fade > 0;
    }
  }
  const count = () => [...loaded.values()].filter(l => l.points.visible).reduce((s, l) => s + l.n.n, 0);
  return { index, update, tick, star, name, forEachNear, count, loaded };
}
