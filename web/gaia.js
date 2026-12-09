// Gaia DR3 stars, streamed: an octree in which each node holds the most luminous stars of its volume. From far
// away only the top nodes are loaded; as the ship comes closer to a region, its children load and fainter
// stars appear. Built by tools/build_gaia.py.
import { makeStarPoints } from './stars.js';

const LOD = 4;              // load a node's children when the ship is within LOD × its half-size of the box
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
      loaded.set(n.id, { n, ...sp, off: hi, absmag, teff, radius, used: lastUse });
    } catch (e) { console.warn('gaia node', n.id, e); }
    loading.delete(n.id);
  }

  const boxDist = (n, x) => {
    let s = 0;
    for (let i = 0; i < 3; i++) { const d = Math.max(0, Math.abs(x[i] - n.c[i]) - n.h); s += d * d; }
    return Math.sqrt(s);
  };

  /** Decide which nodes are needed from ship position x (ly), load / drop them, and set their camera uniforms. */
  function update(x) {
    lastUse++;
    const want = [];
    const visit = n => {
      want.push(n);
      if (boxDist(n, x) < n.h * LOD) for (const k of n.kids) visit(nodes.get(k));
    };
    visit(nodes.get('r'));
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
      const vis = l.used === lastUse;
      l.points.visible = vis;
      if (!vis) continue;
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
  const count = () => [...loaded.values()].filter(l => l.points.visible).reduce((s, l) => s + l.n.n, 0);
  return { index, update, star, name, forEachNear, count, loaded };
}
