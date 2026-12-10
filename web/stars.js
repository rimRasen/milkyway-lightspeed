// Real stars as points. Positions are stored as float32 high + low parts so they stay precise relative to
// the ship anywhere in the galaxy; the shader subtracts the ship's position in the same split form.
// The shader also applies what the moving ship sees: aberration, Doppler colour, and brightness change.
import * as THREE from 'three';
import { table, TABLE_N, LOG_T0, LOG_T1 } from './light.js';

// The GPU works in units of a billionth of a light-year (~9,461 km). In light-years, nearby surfaces are so
// close to zero that the logarithmic depth buffer can't tell front from back.
export const WORLD = 1e9;

// GLSL shared with the planets: aberrate a camera-relative direction and give the Doppler factor.
export const ABERRATE_GLSL = /* glsl */`
uniform vec3 uVdir;      // unit velocity, galaxy frame
uniform float uPhi;      // rapidity used for the view (0 = no effects)
vec3 aberrate(vec3 rel, out float D) {
  float d = length(rel);
  if (uPhi <= 0.0 || d <= 0.0) { D = 1.0; return rel; }
  vec3 n = rel / d;
  float c = dot(n, uVdir);
  float e2 = exp(-2.0 * uPhi);
  float cp = ((1.0 + c) - e2 * (1.0 - c)) / ((1.0 + c) + e2 * (1.0 - c));
  D = 1.0 / (exp(-uPhi) * (1.0 + c) * 0.5 + exp(uPhi) * (1.0 - c) * 0.5);
  vec3 perp = n - c * uVdir;
  float pl = length(perp);
  vec3 np = pl > 1e-9 ? cp * uVdir + sqrt(max(0.0, 1.0 - cp * cp)) * perp / pl : (c > 0.0 ? uVdir : -uVdir);
  return np * d;
}`;

const VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 hi;
attribute vec3 lo;
attribute float absmag;
attribute float teff;
attribute float radius;                 // light-years
uniform vec3 uCamHi, uCamLo;
uniform float uMlim, uPx, uPixAng, uFade, uMap;
uniform sampler2D uTab;
${ABERRATE_GLSL}
varying vec3 vCol;
varying float vI, vGlow, vSize, vHalo;
const float LT0 = ${LOG_T0.toFixed(1)}, LT1 = ${LOG_T1.toFixed(1)};
vec4 tab(float T) {
  float lt = log(T) / log(10.0);
  float u = clamp((lt - LT0) / (LT1 - LT0), 0.0, 1.0);
  vec4 v = texture2D(uTab, vec2((u * ${TABLE_N - 1}.0 + 0.5) / ${TABLE_N}.0, 0.5));
  if (lt > LT1) v.a += lt - LT1;          // Rayleigh-Jeans tail: brightness ∝ T
  if (lt < LT0) v.a = -300.0;
  return v;
}
void main() {
  vec3 rel = (hi - uCamHi) + (lo - uCamLo);          // light-years, from the ship
  float D;
  vec3 seen = aberrate(rel, D);
  float dpc = max(length(rel) / 3.261563777, 1e-12);
  float m = absmag + 5.0 * log(dpc) / log(10.0) - 5.0;
  vec4 t0 = tab(teff), t1 = tab(teff * D);
  m += -2.5 * (t1.a - t0.a - 2.0 * log(D) / log(10.0));
  if (uMap > 0.5) m = absmag;                             // galaxy map: show stars by how luminous they are
  float I = pow(10.0, -0.4 * (m - uMlim));             // 1 = just at the visibility limit
  vCol = t1.rgb;
  // once the star is big enough to be drawn as a sphere (stardisc.js), drop the point and keep only a soft glow
  float disc = smoothstep(0.25, 1.5, radius / length(rel) / uPixAng);
  vI = pow(min(I, 1.0), 2.2) * (1.0 - disc) * uFade;                        // faint stars fade out gently (output is sRGB-encoded)
  vHalo = uFade;                         // the glare around a bright disc stays (the disc hides the part behind it)
  vGlow = clamp(log(max(I, 1.0)) / log(10.0) / 7.0, 0.0, 1.0);     // 0 at the limit, 1 for the Sun from a few AU
  gl_Position = projectionMatrix * viewMatrix * vec4(seen * ${WORLD.toExponential()}, 1.0);
  // stars well below the visibility limit aren't drawn at all (a clean dark sky, not a field of specks)
  vSize = I < 0.25 ? 0.0 : 5.0 + 40.0 * vGlow + 60.0 * vGlow * vGlow + 140.0 * disc * vGlow; // px
  if (uMap > 0.5) {                                     // galaxy map: small, even dots, so millions of stars read as a map
    vSize = I < 0.25 ? 0.0 : 1.6 + 1.2 * clamp(log(I) / log(10.0), 0.0, 2.0);
    vI = 0.7 * min(I, 1.0) * uFade; vGlow = 0.0; vHalo = 0.0;      // drawn with max blending in the map (see main.js)
  }
  gl_PointSize = vSize * uPx;
  #include <logdepthbuf_vertex>
}`;

const FS = /* glsl */`
#include <logdepthbuf_pars_fragment>
varying vec3 vCol;
varying float vI, vGlow, vSize, vHalo;
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  if (dot(p, p) > 1.0) discard;
  float r = length(p) * vSize * 0.5;                        // px from the centre
  float sig = 0.7 + 1.6 * vGlow;
  float core = exp(-r * r / (2.0 * sig * sig)) * (1.0 + 2.0 * vGlow);
  float halo = vGlow * exp(-r / (1.0 + 7.0 * vGlow)) * 1.2 * (1.0 - length(p)) * vHalo;
  gl_FragColor = vec4(vCol * (vI * core + halo), 1.0);
  #include <colorspace_fragment>
}`;

export function makeTableTexture() {
  const t = new THREE.DataTexture(table(), TABLE_N, 1, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Load stars from data/hyg.bin and return {points, uniforms, raw}. */
export async function loadStars(url, tableTex, radius) {
  const buf = new Float32Array(await (await fetch(url)).arrayBuffer());
  const n = buf.length / 8;
  const hi = new Float32Array(n * 3), lo = new Float32Array(n * 3), absmag = new Float32Array(n), teff = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 8;
    hi[i * 3] = buf[o]; hi[i * 3 + 1] = buf[o + 1]; hi[i * 3 + 2] = buf[o + 2];
    lo[i * 3] = buf[o + 3]; lo[i * 3 + 1] = buf[o + 4]; lo[i * 3 + 2] = buf[o + 5];
    absmag[i] = buf[o + 6]; teff[i] = buf[o + 7];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(hi, 3));   // only used for bounds; the shader uses hi/lo
  g.setAttribute('hi', new THREE.BufferAttribute(hi, 3));
  g.setAttribute('lo', new THREE.BufferAttribute(lo, 3));
  g.setAttribute('absmag', new THREE.BufferAttribute(absmag, 1));
  g.setAttribute('teff', new THREE.BufferAttribute(teff, 1));
  g.setAttribute('radius', new THREE.BufferAttribute(radius, 1));
  const uniforms = {
    uCamHi: { value: new THREE.Vector3() }, uCamLo: { value: new THREE.Vector3() },
    uVdir: { value: new THREE.Vector3(0, 0, 1) }, uPhi: { value: 0 },
    uMlim: { value: 7 }, uPx: { value: window.devicePixelRatio || 1 }, uTab: { value: tableTex }, uPixAng: { value: 1e-3 }, uFade: { value: 1 }, uMap: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  return { points, uniforms, n, hi, lo, absmag, teff };
}

/** Exact star position in light-years (double). */
export const starPos = (S, i) => [S.hi[i * 3] + S.lo[i * 3], S.hi[i * 3 + 1] + S.lo[i * 3 + 1], S.hi[i * 3 + 2] + S.lo[i * 3 + 2]];

/**
 * Points for any batch of stars sharing the star shader. `hi`/`lo` are positions (light-years) split into
 * float32 parts; the batch gets its own camera uniforms (so positions can be stored relative to a node centre),
 * and shares everything else with `shared` (the main star uniforms).
 */
export function makeStarPoints({ hi, lo, absmag, teff, radius }, shared) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(hi, 3));
  g.setAttribute('hi', new THREE.BufferAttribute(hi, 3));
  g.setAttribute('lo', new THREE.BufferAttribute(lo, 3));
  g.setAttribute('absmag', new THREE.BufferAttribute(absmag, 1));
  g.setAttribute('teff', new THREE.BufferAttribute(teff, 1));
  g.setAttribute('radius', new THREE.BufferAttribute(radius, 1));
  const uniforms = { ...shared, uCamHi: { value: new THREE.Vector3() }, uCamLo: { value: new THREE.Vector3() }, uFade: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  return { points, uniforms };
}
