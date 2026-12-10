// The S-stars: about 40 stars orbiting Sagittarius A*, the black hole at the galactic centre, each on its
// measured orbit (Gillessen et al. 2017). S2 comes within ~120 AU of the black hole every 16 years.
// Brightness from the measured K-band magnitude (distance modulus to the centre and A_K ≈ 2.4 of dust taken
// off, then V − K of a hot B star or a cool giant by spectral class); temperature from the spectral class.
import * as THREE from 'three';
import { makeStarPoints, WORLD } from './stars.js';

const AU_LY = 149597870700 / 9460730472580800;
const R0_FIT = 8320;          // pc: the distance the orbital fit assumed (a in arcseconds -> AU)
const split = v => { const h = Math.fround(v); return [h, Math.fround(v - h)]; };

export function makeSStars(scene, shared, data, gc) {
  if (!data || !data.length) return null;
  const s = new THREE.Vector3(...gc).normalize();
  const z = new THREE.Vector3(0, 0, 1);
  const N = z.clone().addScaledVector(s, -z.dot(s)).normalize(), E = z.clone().cross(s).normalize();
  const dm = 5 * Math.log10(8277) - 5, AK = 2.4;
  const stars = data.map(d => {
    const early = d.sp === 'e';
    const MK = (d.mK ?? 16) - dm - AK;
    return { ...d, aAU: d.a_arcsec * R0_FIT, absV: MK + (early ? -0.9 : 3.5), teff: early ? 22000 : 3800,
      rad: (early ? 7 : 25) * 695700e3 / 9460730472580800, inc: d.i * Math.PI / 180, Om: d.Omega * Math.PI / 180, om: d.omega * Math.PI / 180 };
  });
  const n = stars.length;
  const hi = new Float32Array(n * 3), lo = new Float32Array(n * 3), absmag = new Float32Array(stars.map(x => x.absV)),
    teff = new Float32Array(stars.map(x => x.teff)), radius = new Float32Array(stars.map(x => x.rad));
  const sp = makeStarPoints({ hi, lo, absmag, teff, radius }, shared);
  sp.uniforms.uFade.value = 1;
  scene.add(sp.points);
  // where a star is (ly, relative to Sgr A*) at a given year
  const posOf = (x, year) => {
    let M = 2 * Math.PI * (year - x.tP) / x.T;
    M = ((M % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    let Ea = M; for (let k = 0; k < 20; k++) Ea -= (Ea - x.e * Math.sin(Ea) - M) / (1 - x.e * Math.cos(Ea));
    const nu = 2 * Math.atan2(Math.sqrt(1 + x.e) * Math.sin(Ea / 2), Math.sqrt(1 - x.e) * Math.cos(Ea / 2));
    const r = x.aAU * (1 - x.e * Math.cos(Ea)) * AU_LY, w = x.om + nu;
    const xn = r * (Math.cos(w) * Math.cos(x.Om) - Math.sin(w) * Math.sin(x.Om) * Math.cos(x.inc));
    const ye = r * (Math.cos(w) * Math.sin(x.Om) + Math.sin(w) * Math.cos(x.Om) * Math.cos(x.inc));
    const zz = r * Math.sin(w) * Math.sin(x.inc);                  // along the line of sight, away from us
    return [0, 1, 2].map(i => N.getComponent(i) * xn + E.getComponent(i) * ye + s.getComponent(i) * zz);
  };
  // the orbits as faint ellipses
  const lines = stars.map(x => {
    const pts = [];
    for (let k = 0; k <= 180; k++) pts.push(posOf(x, x.tP + x.T * k / 180));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(181 * 3), 3));
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: x.sp === 'e' ? 0x6f9cff : 0xffa060, transparent: true, opacity: 0.18, depthWrite: false }));
    l.frustumCulled = false; scene.add(l);
    return { l, pts };
  });
  let current = [];
  const api = { stars, near: false, count: n, posOf: k => current[k] && current[k].map((v, i) => v + gc[i]) };
  function update(year, camX) {
    const near = Math.hypot(...gc.map((v, i) => v - camX[i])) < 2;     // within 2 ly of the centre
    api.near = near;
    sp.points.visible = near;
    current = stars.map(x => posOf(x, year));
    current.forEach((p, k) => { hi[k * 3] = p[0]; hi[k * 3 + 1] = p[1]; hi[k * 3 + 2] = p[2]; });
    sp.points.geometry.attributes.hi.needsUpdate = true;
    const [hx, lx] = split(camX[0] - gc[0]), [hy, ly] = split(camX[1] - gc[1]), [hz, lz] = split(camX[2] - gc[2]);
    sp.uniforms.uCamHi.value.set(hx, hy, hz); sp.uniforms.uCamLo.value.set(lx, ly, lz);
    for (const o of lines) {
      o.l.visible = near;
      if (!near) continue;
      const a = o.l.geometry.attributes.position;
      o.pts.forEach((p, k) => a.setXYZ(k, (gc[0] + p[0] - camX[0]) * WORLD, (gc[1] + p[1] - camX[1]) * WORLD, (gc[2] + p[2] - camX[2]) * WORLD));
      a.needsUpdate = true;
    }
  }
  api.update = update;
  return api;
}
