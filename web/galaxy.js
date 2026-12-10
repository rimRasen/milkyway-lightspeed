// The galaxy-wide layer: star clusters, Cepheids, masers in star-forming regions, pulsars and black holes,
// each at its own published distance (tools/build_galaxy.py). Drawn as markers that can be switched on and off,
// and shown together in the galaxy map.
import * as THREE from 'three';
import { ABERRATE_GLSL, WORLD } from './stars.js';

const VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 hi;
attribute vec3 lo;
attribute float rad;          // physical radius (ly), 0 for point-like objects
uniform vec3 uCamHi, uCamLo;
uniform float uPx, uMinPx, uPixAng, uMap;
${ABERRATE_GLSL}
varying float vA;
void main() {
  vec3 rel = (hi - uCamHi) + (lo - uCamLo);
  float D; vec3 seen = aberrate(rel, D);
  float d = length(rel);
  float px = rad > 0.0 ? 2.0 * rad / d / uPixAng : 0.0;      // apparent diameter in pixels
  gl_PointSize = clamp(max(px, uMinPx), 0.0, 220.0) * uPx;
  vA = rad > 0.0 ? clamp(0.9 / max(px / 12.0, 1.0), 0.0, 0.9) : 0.9;   // a nearby, sky-filling cluster fades away; distant ones are a dot
  if (rad > 0.0 && px > 60.0) gl_PointSize = 0.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(seen * ${WORLD.toExponential()}, 1.0);
  #include <logdepthbuf_vertex>
}`;
const FS = /* glsl */`
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor; uniform float uRing;
varying float vA;
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p);
  if (r > 1.0) discard;
  float a = uRing > 0.5 ? smoothstep(0.55, 0.75, r) * (1.0 - smoothstep(0.85, 1.0, r)) : exp(-r * r * 3.0) * vA;
  gl_FragColor = vec4(uColor * a, 1.0);
  #include <colorspace_fragment>
}`;

export const LAYERS = {
  clusters: { label: 'Star clusters', color: [0.55, 0.75, 1.0], minPx: 3, on: false },
  cepheids: { label: 'Cepheids (spiral-arm tracers)', color: [1.0, 0.85, 0.4], minPx: 2.5, on: false },
  masers: { label: 'Star-forming regions (masers)', color: [1.0, 0.45, 0.8], minPx: 4, on: false },
  hii: { label: 'Star-forming regions (H II, WISE)', color: [1.0, 0.35, 0.35], minPx: 3, on: false },
  pulsars: { label: 'Pulsars', color: [0.4, 1.0, 0.95], minPx: 2.5, on: false },
  galaxies: { label: 'Magellanic Clouds', color: [0.85, 0.85, 1.0], minPx: 8, on: true, ring: true },
  blackholes: { label: 'Black holes', color: [1.0, 1.0, 1.0], minPx: 14, on: true, ring: true },
};
const split = v => { const h = Math.fround(v); return [h, Math.fround(v - h)]; };

export async function makeGalaxy(scene, shared) {
  const G = await fetch('data/galaxy.json').then(r => (r.ok ? r.json() : null)).catch(() => null);
  if (!G) return null;
  const layers = {};
  const uCamHi = { value: new THREE.Vector3() }, uCamLo = { value: new THREE.Vector3() }, uMap = { value: 0 };
  for (const [key, L] of Object.entries(LAYERS)) {
    const items = G[key] || [];
    const n = items.length, hi = new Float32Array(n * 3), lo = new Float32Array(n * 3), rad = new Float32Array(n);
    items.forEach((it, i) => {
      for (let j = 0; j < 3; j++) { const [h, l] = split(it[1 + j]); hi[i * 3 + j] = h; lo[i * 3 + j] = l; }
      rad[i] = key === 'clusters' || key === 'hii' || key === 'galaxies' ? it[4] : 0;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(hi, 3));
    g.setAttribute('hi', new THREE.BufferAttribute(hi, 3));
    g.setAttribute('lo', new THREE.BufferAttribute(lo, 3));
    g.setAttribute('rad', new THREE.BufferAttribute(rad, 1));
    const u = { uCamHi, uCamLo, uMap, uVdir: shared.uVdir, uPhi: shared.uPhi, uPx: shared.uPx, uPixAng: shared.uPixAng,
      uMinPx: { value: L.minPx }, uColor: { value: new THREE.Color(...L.color) }, uRing: { value: L.ring ? 1 : 0 } };
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: u,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    pts.frustumCulled = false; pts.visible = L.on;
    scene.add(pts);
    layers[key] = { ...L, items, points: pts };
  }
  function update(camX) {
    const [hx, lx] = split(camX[0]), [hy, ly] = split(camX[1]), [hz, lz] = split(camX[2]);
    uCamHi.value.set(hx, hy, hz); uCamLo.value.set(lx, ly, lz);
  }
  function setLayer(key, on) { layers[key].on = on; layers[key].points.visible = on; }
  return { G, layers, update, setLayer };
}
