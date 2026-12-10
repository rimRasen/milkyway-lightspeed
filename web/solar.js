// The Solar System at its real positions for the current Earth time (astronomy-engine), with real sizes
// and rotation (IAU pole and prime-meridian models), real maps from spacecraft where they exist (true colours
// where a planet shows no surface), Saturn's rings, Earth's clouds and city lights, and 20 major moons:
// Jupiter's four from astronomy-engine, the rest from NASA JPL Horizons state vectors as Kepler orbits.
import * as THREE from 'three';
import * as A from 'astronomy-engine';
import { AU_LY } from './physics.js';
import { ABERRATE_GLSL, WORLD } from './stars.js';

const KM_LY = 1000 / 9460730472580800;
export const BODIES = [
  // name, astronomy-engine body, mean radius (km), colour when no map
  ['Sun', 'Sun', 695700, 0xffffff],
  ['Mercury', 'Mercury', 2439.7, 0x9a948c],
  ['Venus', 'Venus', 6051.8, 0xe8d9b0],
  ['Earth', 'Earth', 6371.0, null],
  ['Moon', 'Moon', 1737.4, null],
  ['Mars', 'Mars', 3389.5, 0xc1663f],
  ['Jupiter', 'Jupiter', 69911, 0xd2b48c],
  ['Saturn', 'Saturn', 58232, 0xe3cf9a],
  ['Uranus', 'Uranus', 25362, 0xb3e0e6],
  ['Neptune', 'Neptune', 24622, 0x5b7fde],
  ['Pluto', 'Pluto', 1188.3, 0xc9b49a],
];
// measured polar flattening (1 − polar / equatorial radius)
const FLAT = { Earth: 0.00335, Mars: 0.00589, Jupiter: 0.06487, Saturn: 0.09796, Uranus: 0.0229, Neptune: 0.0171 };
// astronomy-engine is accurate for a few thousand years either side of 2000; past that the planets stay put
export const VALID_YEARS = 4000;

function aberratedMaterial(params, emissive = false) {
  const m = emissive ? new THREE.MeshBasicMaterial(params) : new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...params });
  m.userData.uniforms = null;
  m.onBeforeCompile = sh => {
    sh.uniforms.uVdir = SHARED.uVdir; sh.uniforms.uPhi = SHARED.uPhi;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + ABERRATE_GLSL)
      .replace('#include <project_vertex>', `
        vec4 wpos = modelMatrix * vec4(transformed, 1.0);   // camera-relative world position
        float Dd; wpos.xyz = aberrate(wpos.xyz, Dd);
        vec4 mvPosition = viewMatrix * wpos;
        gl_Position = projectionMatrix * mvPosition;`);
  };
  return m;
}
export const SHARED = { uVdir: { value: new THREE.Vector3(0, 0, 1) }, uPhi: { value: 0 } };

const rotz = a => new THREE.Matrix4().makeRotationZ(a), rotx = a => new THREE.Matrix4().makeRotationX(a);
const D2R = Math.PI / 180;
// three.js sphere: +X = longitude 0, -Z = longitude +90°, +Y = north. Body-fixed: x lon 0, y lon 90°, z north.
const LOCAL_TO_BODY = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);

// Saturn's rings: radial colour and opacity from Cassini's scan, lit by the Sun, with Saturn's shadow on them.
const RING_VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${ABERRATE_GLSL}
varying vec3 vW; varying float vR;
void main() {
  vR = length(position.xy);
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  float D; vec3 s = aberrate(w.xyz, D);
  gl_Position = projectionMatrix * viewMatrix * vec4(s, 1.0);
  #include <logdepthbuf_vertex>
}`;
const RING_FS = /* glsl */`
#include <logdepthbuf_pars_fragment>
uniform sampler2D uTex; uniform float uIn, uOut, uPlanetR, uSolid; uniform vec3 uPlanet, uSun, uNormal;
varying vec3 vW; varying float vR;
void main() {
  #include <logdepthbuf_fragment>
  vec4 c = texture2D(uTex, vec2((vR - uIn) / (uOut - uIn), 0.5));
  if (c.a < 0.01) discard;
  // drawn in two passes: the dense parts as solid (they hide the stars behind), the thin parts see-through
  if (uSolid > 0.5 ? c.a < 0.6 : c.a >= 0.6) discard;
  vec3 L = normalize(uSun - vW);
  // Saturn's shadow: does the ray towards the Sun pass through the planet?
  vec3 oc = vW - uPlanet; float b = dot(oc, L), cc = dot(oc, oc) - uPlanetR * uPlanetR;
  float shadow = (b < 0.0 && b * b - cc > 0.0) ? 0.04 : 1.0;
  // lit side bright; the unlit side glows faintly with light passing through
  float facing = sign(dot(uNormal, L)) * sign(dot(uNormal, -vW));
  float lit = facing > 0.0 ? 1.0 : 0.35 * (1.0 - c.a) + 0.08;
  gl_FragColor = vec4(c.rgb * lit * shadow, uSolid > 0.5 ? 1.0 : c.a);
  #include <colorspace_fragment>
}`;

// Atmospheres: a glow at the sunlit limb. The colour is what is there (Rayleigh blue on Earth, dust on Mars,
// haze on Titan and Venus); the brightness profile is a simple approximation, not a scattering calculation.
const ATMO = {   // name: [thickness as a fraction of the radius, colour, strength]
  Earth: [0.016, [0.35, 0.6, 1.0], 1.0], Venus: [0.012, [1.0, 0.95, 0.8], 0.9], Mars: [0.012, [0.95, 0.7, 0.55], 0.35],
  Titan: [0.12, [0.95, 0.65, 0.3], 1.0], Jupiter: [0.006, [0.9, 0.85, 0.75], 0.4], Saturn: [0.008, [0.95, 0.88, 0.7], 0.4],
  Uranus: [0.012, [0.7, 0.9, 1.0], 0.5], Neptune: [0.012, [0.55, 0.75, 1.0], 0.5],
};
const ATMO_VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${ABERRATE_GLSL}
varying vec3 vW, vN;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  vN = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
  float D; vec3 s = aberrate(w.xyz, D);
  gl_Position = projectionMatrix * viewMatrix * vec4(s, 1.0);
  #include <logdepthbuf_vertex>
}`;
const ATMO_FS = /* glsl */`
#include <logdepthbuf_pars_fragment>
uniform vec3 uSun, uCol, uCenter; uniform float uK, uRp, uRs;
varying vec3 vW, vN;
void main() {
  #include <logdepthbuf_fragment>
  vec3 V = normalize(-vW), L = normalize(uSun - vW), N = normalize(vN);
  // how much atmosphere this line of sight crosses: none at the top, most just above the planet's edge
  vec3 ray = normalize(vW);
  float t = dot(uCenter, ray), p2 = max(dot(uCenter, uCenter) - t * t, 0.0);
  float rs2 = uRs * uRs, rp2 = uRp * uRp;
  float path = p2 < rp2 ? sqrt(max(rs2 - p2, 0.0)) - sqrt(rp2 - p2) : 2.0 * sqrt(max(rs2 - p2, 0.0));
  float g0 = path / (2.0 * sqrt(rs2 - rp2));
  float day = smoothstep(-0.25, 0.35, dot(N, L));
  float fwd = 1.0 + 1.5 * pow(max(dot(-V, L), 0.0), 8.0);       // brighter looking towards the Sun (forward scattering)
  float g = pow(g0, 1.5) * day * fwd * uK;
  gl_FragColor = vec4(uCol * g, 1.0);
  #include <colorspace_fragment>
}`;

export function makeSolar(scene, loader, worlds = {}) {
  const sun = new THREE.PointLight(0xffffff, 4.5, 0, 0);
  scene.add(sun);
  scene.add(new THREE.AmbientLight(0xffffff, 0.015));
  const texture = f => loader.load('tex/' + f, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; });
  const P = worlds.planets || {};
  const matFor = (name, def) => {
    const w = P[name];
    if (w && w.tex) return aberratedMaterial({ map: texture(w.tex) });
    if (w && w.color) return aberratedMaterial({ color: new THREE.Color().setRGB(...w.color, THREE.SRGBColorSpace) });
    return aberratedMaterial({ color: def });
  };
  const sphere = new THREE.SphereGeometry(1, 128, 64);
  const bodies = BODIES.map(([name, body, rkm, col]) => {
    let mat;
    if (name === 'Sun') mat = aberratedMaterial({ color: 0xfff4e8 }, true);
    else if (name === 'Earth') mat = earthMaterial(texture('earth.jpg'), worlds.earth && texture(worlds.earth.night));
    else if (name === 'Moon') mat = aberratedMaterial({ map: texture('moon.jpg') });
    else mat = matFor(name, col);
    const mesh = new THREE.Mesh(sphere, mat);
    mesh.matrixAutoUpdate = false; mesh.frustumCulled = false;
    scene.add(mesh);
    return { name, body: A.Body[body], r: rkm * KM_LY, mesh, pos: [0, 0, 0], kind: name === 'Moon' ? 'moon' : name === 'Sun' ? 'star' : 'planet', parent: name === 'Moon' ? 'Earth' : null };
  });
  const byName = Object.fromEntries(bodies.map(b => [b.name, b]));
  // atmospheres
  const atmos = [];
  for (const [name, [h, col, k]] of Object.entries(ATMO)) atmos.push({ name, h, u: { uSun: { value: new THREE.Vector3() }, uCol: { value: new THREE.Vector3(...col) }, uK: { value: k },
    uCenter: { value: new THREE.Vector3() }, uRp: { value: 1 }, uRs: { value: 1 }, uVdir: SHARED.uVdir, uPhi: SHARED.uPhi } });
  // Earth's clouds: a thin shell just above the surface (NASA GIBS, one day's clouds)
  let clouds = null;
  if (worlds.earth) {
    const cm = aberratedMaterial({ color: 0xffffff, alphaMap: loader.load('tex/' + worlds.earth.clouds), transparent: true, depthWrite: false });
    clouds = new THREE.Mesh(sphere, cm); clouds.matrixAutoUpdate = false; clouds.frustumCulled = false; scene.add(clouds);
  }
  // moons
  const moonDefs = [...(worlds.galilean || []).map(g => ({ ...g, parent: 'Jupiter', galilean: true })), ...(worlds.moons || [])];
  for (const m of moonDefs) {
    const mat = m.tex ? aberratedMaterial({ map: texture(m.tex) }) : aberratedMaterial({ color: new THREE.Color().setRGB(...m.color, THREE.SRGBColorSpace) });
    const mesh = new THREE.Mesh(sphere, mat); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; scene.add(mesh);
    const b = { name: m.name, r: m.r_km * KM_LY, mesh, pos: [0, 0, 0], kind: 'moon', parent: m.parent, def: m };
    if (!m.galilean && m.r) b.orbit = keplerFromState(m.r, m.v, m.gm, A.MakeTime(new Date(m.epoch + 'T00:00:00Z')).ut);
    bodies.push(b); byName[m.name] = b;
  }
  for (const a of atmos) {
    a.mesh = new THREE.Mesh(sphere, new THREE.ShaderMaterial({ vertexShader: ATMO_VS, fragmentShader: ATMO_FS, uniforms: a.u,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    a.mesh.matrixAutoUpdate = false; a.mesh.frustumCulled = false; scene.add(a.mesh);
  }
  // Saturn's rings
  let ring = null;
  if (worlds.rings) {
    const R = worlds.rings, k = KM_LY * WORLD;
    const t = loader.load('tex/' + R.tex, x => { x.colorSpace = THREE.SRGBColorSpace; x.minFilter = THREE.LinearFilter; x.generateMipmaps = false; });
    const u = { uTex: { value: t }, uIn: { value: R.inner_km * k }, uOut: { value: R.outer_km * k }, uPlanetR: { value: 58232 * k },
      uPlanet: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3() }, uNormal: { value: new THREE.Vector3(0, 0, 1) },
      uVdir: SHARED.uVdir, uPhi: SHARED.uPhi };
    const geo = new THREE.RingGeometry(R.inner_km * k, R.outer_km * k, 360, 1);
    ring = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: RING_VS, fragmentShader: RING_FS, uniforms: { ...u, uSolid: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    const solid = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: RING_VS, fragmentShader: RING_FS, uniforms: { ...u, uSolid: { value: 1 } }, side: THREE.DoubleSide }));
    for (const r of [ring, solid]) { r.matrixAutoUpdate = false; r.frustumCulled = false; scene.add(r); }
    ring.userData.u = u; ring.userData.solid = solid;
  }

  const timeOf = ut => A.MakeTime(Math.max(-VALID_YEARS, Math.min(VALID_YEARS, ut / 365.25)) * 365.25);
  /** Heliocentric position (ly) of any body at Earth time ut (days since J2000). */
  function posAt(name, ut) {
    const time = timeOf(ut);
    if (name === 'Sun') return [0, 0, 0];
    const b = byName[name];
    if (b && b.kind === 'moon' && name !== 'Moon') {
      const p = posAt(b.parent, ut);
      if (b.def.galilean) {
        const s = A.JupiterMoons(time)[name.toLowerCase()];
        return [p[0] + s.x * AU_LY, p[1] + s.y * AU_LY, p[2] + s.z * AU_LY];
      }
      if (!b.orbit) return p;
      const r = keplerAt(b.orbit, time.ut);
      return [p[0] + r[0] * KM_LY, p[1] + r[1] * KM_LY, p[2] + r[2] * KM_LY];
    }
    let v;
    if (name === 'Moon') { const e = A.HelioVector(A.Body.Earth, time), g = A.GeoVector(A.Body.Moon, time, false); v = { x: e.x + g.x, y: e.y + g.y, z: e.z + g.z }; }
    else v = A.HelioVector(A.Body[name], time);
    return [v.x * AU_LY, v.y * AU_LY, v.z * AU_LY];
  }
  /** Velocity (ly per Earth year, i.e. fraction of c) of a body at Earth time ut. */
  function velAt(name, ut) {
    const h = 0.002, a = posAt(name, ut - h), b = posAt(name, ut + h);
    return a.map((v, i) => (b[i] - v) / (2 * h / 365.25));
  }

  const place = (b, rot, cam, scale = 1) => {
    const m = rot.clone(), k = b.r * WORLD * scale, f = 1 - (FLAT[b.name] || 0);
    m.scale(new THREE.Vector3(k, k * f, k));                  // the sphere's local Y is the pole
    m.setPosition((b.pos[0] - cam[0]) * WORLD, (b.pos[1] - cam[1]) * WORLD, (b.pos[2] - cam[2]) * WORLD);
    return m;
  };
  /** Place everything for Earth time ut (days since J2000), relative to ship position `cam` (ly). */
  // Positions and orientations are worth recomputing only when the date has moved on enough to show: every
  // frame near the Sun, once per simulated day further out, and never again once past the 4,000-year limit
  // (Pluto's position comes from a numerical integration, which is slow).
  let cacheKey = null;
  function update(ut, cam) {
    const yrs = ut / 365.25, time = timeOf(ut);
    const cut = Math.max(-VALID_YEARS, Math.min(VALID_YEARS, yrs)) * 365.25;
    const key = Math.hypot(...cam) > 0.05 ? Math.round(cut) : cut;
    if (key !== cacheKey) { cacheKey = key; orient(ut, time); }
    place_all(cam);
    sun.position.set(-cam[0] * WORLD, -cam[1] * WORLD, -cam[2] * WORLD);
    return { frozen: Math.abs(yrs) > VALID_YEARS };
  }
  function orient(ut, time) {
    for (const b of bodies) b.pos = posAt(b.name, ut);
    for (const b of bodies) {
      let rot;
      if (b.kind === 'moon' && b.name !== 'Moon') {
        // tidally locked: longitude 0 faces the planet, the pole along the orbit's axis
        const p = byName[b.parent].pos, toP = new THREE.Vector3(p[0] - b.pos[0], p[1] - b.pos[1], p[2] - b.pos[2]).normalize();
        const v = velAt(b.name, ut), pv = velAt(b.parent, ut);
        const rel = new THREE.Vector3(v[0] - pv[0], v[1] - pv[1], v[2] - pv[2]);
        const n = toP.clone().negate().cross(rel).normalize();
        const y = n.clone().cross(toP).normalize();
        rot = new THREE.Matrix4().makeBasis(toP, y, n).multiply(LOCAL_TO_BODY);
      } else {
        let ax; try { ax = A.RotationAxis(b.body, time); } catch { ax = { ra: 0, dec: 90, spin: 0 }; }
        rot = rotz((ax.ra * 15 + 90) * D2R).multiply(rotx((90 - ax.dec) * D2R)).multiply(rotz(ax.spin * D2R)).multiply(LOCAL_TO_BODY);
        b.pole = new THREE.Vector3(0, 0, 1).applyMatrix4(rotz((ax.ra * 15 + 90) * D2R).multiply(rotx((90 - ax.dec) * D2R)));
      }
      b.rot = rot;
    }
  }
  function place_all(cam) {
    for (const b of bodies) {
      const rot = b.rot;
      b.mesh.matrix.copy(place(b, rot, cam)); b.mesh.matrixWorldNeedsUpdate = true;
      if (b.name === 'Earth' && clouds) { clouds.matrix.copy(place(b, rot, cam, 1.006)); clouds.matrixWorldNeedsUpdate = true; }
      const at = atmos.find(a => a.name === b.name);
      if (at) {
        at.mesh.matrix.copy(place(b, rot, cam, 1 + at.h)); at.mesh.matrixWorldNeedsUpdate = true;
        at.u.uSun.value.set(-cam[0] * WORLD, -cam[1] * WORLD, -cam[2] * WORLD);
        at.u.uCenter.value.set((b.pos[0] - cam[0]) * WORLD, (b.pos[1] - cam[1]) * WORLD, (b.pos[2] - cam[2]) * WORLD);
        at.u.uRp.value = b.r * WORLD; at.u.uRs.value = b.r * WORLD * (1 + at.h);
      }
    }
    if (ring) {
      const s = byName.Saturn, z = s.pole, x = new THREE.Vector3(1, 0, 0).cross(z).normalize(), y = z.clone().cross(x);
      const m = new THREE.Matrix4().makeBasis(x, y, z);
      m.setPosition((s.pos[0] - cam[0]) * WORLD, (s.pos[1] - cam[1]) * WORLD, (s.pos[2] - cam[2]) * WORLD);
      ring.matrix.copy(m); ring.matrixWorldNeedsUpdate = true;
      ring.userData.solid.matrix.copy(m); ring.userData.solid.matrixWorldNeedsUpdate = true;
      const u = ring.userData.u;
      u.uPlanet.value.set((s.pos[0] - cam[0]) * WORLD, (s.pos[1] - cam[1]) * WORLD, (s.pos[2] - cam[2]) * WORLD);
      u.uSun.value.set(-cam[0] * WORLD, -cam[1] * WORLD, -cam[2] * WORLD); u.uNormal.value.copy(z);
    }
  }
  /** Earth's night side needs the Sun's direction in view space each frame. */
  function setView(camera) {
    const e = byName.Earth.mesh.material.userData.night;
    if (e) e.value.copy(sun.position).applyMatrix4(camera.matrixWorldInverse);
  }
  return { bodies, byName, update, sun, posAt, velAt, setView };
}

// Earth by day, and its city lights (NASA Black Marble) where the Sun has set
function earthMaterial(day, night) {
  const m = aberratedMaterial({ map: day });
  if (!night) return m;
  const uSunView = { value: new THREE.Vector3() };
  m.userData.night = uSunView;
  const base = m.onBeforeCompile;
  m.onBeforeCompile = sh => {
    base(sh);
    sh.uniforms.uNight = { value: night }; sh.uniforms.uSunView = uSunView;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uNight; uniform vec3 uSunView;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float nl = dot(normal, normalize(uSunView + vViewPosition));
        totalEmissiveRadiance += texture2D(uNight, vMapUv).rgb * smoothstep(0.05, -0.2, nl) * 0.9;`);
  };
  return m;
}

// two-body orbit from a state vector (km, km/s, GM km^3/s^2) at Earth time ut0 (days)
function keplerFromState(r, v, mu, ut0) {
  const R = new THREE.Vector3(...r), V = new THREE.Vector3(...v);
  const rl = R.length(), v2 = V.lengthSq(), h = R.clone().cross(V);
  const eVec = V.clone().cross(h).divideScalar(mu).sub(R.clone().divideScalar(rl));
  const e = eVec.length(), a = 1 / (2 / rl - v2 / mu);
  const P = e > 1e-8 ? eVec.clone().normalize() : R.clone().normalize();
  const Q = h.clone().normalize().cross(P);
  const nu = Math.atan2(R.dot(Q), R.dot(P));
  const E0 = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2));
  return { a, e, P, Q, M0: E0 - e * Math.sin(E0), n: Math.sqrt(mu / (a * a * a)), ut0 };
}
function keplerAt(o, ut) {
  let M = o.M0 + o.n * (ut - o.ut0) * 86400, E = M;
  M = ((M % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); E = M;
  for (let i = 0; i < 12; i++) E -= (E - o.e * Math.sin(E) - M) / (1 - o.e * Math.cos(E));
  const x = o.a * (Math.cos(E) - o.e), y = o.a * Math.sqrt(1 - o.e * o.e) * Math.sin(E);
  return [o.P.x * x + o.Q.x * y, o.P.y * x + o.Q.y * y, o.P.z * x + o.Q.z * y];
}
