// The Solar System at its real positions for the current Earth time (astronomy-engine), with real sizes
// and rotation (IAU pole and prime-meridian models). Earth and Moon wear real imagery; the other planets
// are shown in plain colours until their maps are added.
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

export function makeSolar(scene, loader) {
  const sun = new THREE.PointLight(0xffffff, 4.5, 0, 0);
  scene.add(sun);
  scene.add(new THREE.AmbientLight(0xffffff, 0.015));
  const bodies = BODIES.map(([name, body, rkm, col]) => {
    let mat;
    if (name === 'Sun') mat = aberratedMaterial({ color: 0xfff4e8 }, true);
    else if (name === 'Earth') mat = aberratedMaterial({ map: loader.load('tex/earth.jpg', t => { t.colorSpace = THREE.SRGBColorSpace; }) });
    else if (name === 'Moon') mat = aberratedMaterial({ map: loader.load('tex/moon.jpg', t => { t.colorSpace = THREE.SRGBColorSpace; }) });
    else mat = aberratedMaterial({ color: col });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 64), mat);
    mesh.matrixAutoUpdate = false; mesh.frustumCulled = false;
    scene.add(mesh);
    return { name, body: A.Body[body], r: rkm * KM_LY, mesh, pos: [0, 0, 0] };
  });

  /** Place everything for Earth time `years` after J2000-based start `ut0` (days), relative to ship position `cam`. */
  function update(ut, cam) {
    const yrs = ut / 365.25;
    const clamped = Math.max(-VALID_YEARS, Math.min(VALID_YEARS, yrs)) * 365.25;
    const time = A.MakeTime(clamped);
    const earth = A.HelioVector(A.Body.Earth, time);
    for (const b of bodies) {
      let v;
      if (b.name === 'Sun') v = { x: 0, y: 0, z: 0 };
      else if (b.name === 'Moon') { const g = A.GeoVector(A.Body.Moon, time, false); v = { x: earth.x + g.x, y: earth.y + g.y, z: earth.z + g.z }; }
      else v = A.HelioVector(b.body, time);
      b.pos = [v.x * AU_LY, v.y * AU_LY, v.z * AU_LY];
      const ax = A.RotationAxis(b.body, time);
      const m = rotz((ax.ra * 15 + 90) * D2R).multiply(rotx((90 - ax.dec) * D2R)).multiply(rotz(ax.spin * D2R)).multiply(LOCAL_TO_BODY);
      m.scale(new THREE.Vector3(b.r * WORLD, b.r * WORLD, b.r * WORLD));
      m.setPosition((b.pos[0] - cam[0]) * WORLD, (b.pos[1] - cam[1]) * WORLD, (b.pos[2] - cam[2]) * WORLD);
      b.mesh.matrix.copy(m); b.mesh.matrixWorldNeedsUpdate = true;
    }
    sun.position.set(-cam[0] * WORLD, -cam[1] * WORLD, -cam[2] * WORLD);
    return { frozen: Math.abs(yrs) > VALID_YEARS };
  }
  /** Heliocentric position (ly) of a body at Earth time ut (days since J2000). */
  function posAt(name, ut) {
    const time = A.MakeTime(Math.max(-VALID_YEARS, Math.min(VALID_YEARS, ut / 365.25)) * 365.25);
    if (name === 'Sun') return [0, 0, 0];
    let v;
    if (name === 'Moon') { const e = A.HelioVector(A.Body.Earth, time), g = A.GeoVector(A.Body.Moon, time, false); v = { x: e.x + g.x, y: e.y + g.y, z: e.z + g.z }; }
    else v = A.HelioVector(A.Body[name], time);
    return [v.x * AU_LY, v.y * AU_LY, v.z * AU_LY];
  }
  /** Velocity (ly per Earth year, i.e. fraction of c) of a body at Earth time ut. */
  function velAt(name, ut) {
    const h = 0.01, a = posAt(name, ut - h), b = posAt(name, ut + h);
    return a.map((v, i) => (b[i] - v) / (2 * h / 365.25));
  }
  return { bodies, update, sun, posAt, velAt };
}
