// Stars up close: when a star is big enough on screen it is drawn as a sphere at its real size (measured
// diameter where one exists, else from luminosity and temperature), at its colour temperature, darker towards
// the edge (limb darkening), with the same Doppler shift and aberration as everything else. The Sun shows
// NASA SDO's white-light image of the day, turning with the Sun.
import * as THREE from 'three';
import * as A from 'astronomy-engine';
import { ABERRATE_GLSL, WORLD } from './stars.js';
import { LOG_T0, LOG_T1, TABLE_N } from './light.js';
import { SUN_MAG, SUN_SR } from './cmb.js';

const VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${ABERRATE_GLSL}
varying vec3 vRel, vNormal;
varying float vLat;
uniform mat3 uRot;            // the star's axes (local y = rotation pole)
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);          // camera-relative, galaxy frame
  vRel = w.xyz;
  vNormal = normalize(uRot * normalize(position));     // surface normal in the galaxy frame
  vLat = normalize(position).y;                        // sine of the latitude
  float D;
  vec3 seen = aberrate(w.xyz, D);
  gl_Position = projectionMatrix * viewMatrix * vec4(seen, 1.0);
  #include <logdepthbuf_vertex>
}`;

const FS = /* glsl */`
#include <logdepthbuf_pars_fragment>
uniform vec3 uVdir;
uniform float uPhi, uTeff, uMlim, uPixSr, uLogYSun, uSun, uTpole;
uniform sampler2D uTab, uSunTex;
uniform mat3 uSunImg;        // surface normal now -> where that point was when SDO took the image
uniform vec3 uImgE, uImgUp, uImgRight;   // Earth direction and image axes at the image time
varying vec3 vRel, vNormal;
varying float vLat;
const float LT0 = ${LOG_T0.toFixed(1)}, LT1 = ${LOG_T1.toFixed(1)};
vec4 tab(float T) {
  float lt = log(T) / log(10.0);
  float u = clamp((lt - LT0) / (LT1 - LT0), 0.0, 1.0);
  vec4 v = texture2D(uTab, vec2((u * ${TABLE_N - 1}.0 + 0.5) / ${TABLE_N}.0, 0.5));
  if (lt > LT1) v.a += lt - LT1;
  if (lt < LT0) v.a = -300.0;
  return v;
}
void main() {
  #include <logdepthbuf_fragment>
  vec3 view = normalize(vRel);
  float mu = max(dot(vNormal, -view), 0.0);
  float c = dot(view, uVdir);
  float D = uPhi > 0.0 ? 1.0 / (exp(-uPhi) * (1.0 + c) * 0.5 + exp(uPhi) * (1.0 - c) * 0.5) : 1.0;
  float ld, contrast = 1.0;
  // fast rotators: hotter at the poles than at the equator (gravity darkening; measured pole and equator temperatures)
  float teff = uTpole > 0.0 ? mix(uTeff, uTpole, vLat * vLat) : uTeff;
  if (uSun > 0.5) {
    // the Sun in visible light (Allen's Astrophysical Quantities, 550 nm): I(mu)/I(1) = 0.30 + 0.93 mu - 0.23 mu^2
    ld = 0.30 + 0.93 * mu - 0.23 * mu * mu;
    vec3 n = uSunImg * vNormal;
    float mue = dot(n, uImgE);
    if (mue > 0.0) {
      vec2 uv = vec2(dot(n, uImgRight), dot(n, uImgUp)) * 0.5 + 0.5;
      float k = texture2D(uSunTex, vec2(uv.x, 1.0 - uv.y)).r * 255.0 / 200.0;
      contrast = mix(1.0, k, smoothstep(0.15, 0.4, mue));    // the image is unreliable near its limb
    }
  } else {
    // linear limb darkening, coefficient from standard stellar-atmosphere values: cool stars darken more
    float lt = log(teff) / log(10.0);
    float u = clamp(mix(0.80, 0.30, (lt - 3.55) / (4.48 - 3.55)), 0.25, 0.85);
    ld = 1.0 - u * (1.0 - mu);
  }
  vec4 t = tab(teff * D);
  // surface brightness: a blackbody at the Doppler-shifted temperature, calibrated on the Sun
  float m = ${SUN_MAG.toFixed(2)} - 2.5 * (t.a - uLogYSun) - 2.5 * log(uPixSr / ${SUN_SR}) / log(10.0) - 2.5 * log(max(ld * contrast, 1e-4)) / log(10.0);
  float I = pow(10.0, -0.4 * (m - uMlim)) / 3.0;
  gl_FragColor = vec4(t.rgb * (1.0 - exp(-1.6 * I)) * 1.15, 1.0);
  #include <colorspace_fragment>
}`;

export function makeStarDiscs(scene, { tableTex, logYSun, sunTex, sunInfo, count = 24 }) {
  const geo = new THREE.SphereGeometry(1, 96, 48);
  const shared = { uVdir: { value: new THREE.Vector3(0, 0, 1) }, uPhi: { value: 0 }, uMlim: { value: 6.5 }, uPixSr: { value: 1e-6 } };
  const sunU = {
    uSunTex: { value: sunTex }, uSunImg: { value: new THREE.Matrix3() },
    uImgE: { value: new THREE.Vector3(1, 0, 0) }, uImgUp: { value: new THREE.Vector3(0, 0, 1) }, uImgRight: { value: new THREE.Vector3(0, 1, 0) },
  };
  const pool = [];
  for (let i = 0; i < count; i++) {
    const uniforms = { ...shared, ...sunU, uTeff: { value: 5772 }, uSun: { value: 0 }, uTab: { value: tableTex }, uLogYSun: { value: logYSun },
      uTpole: { value: 0 }, uRot: { value: new THREE.Matrix3() } };
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms }));
    mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.visible = false;
    scene.add(mesh);
    pool.push({ mesh, uniforms, star: -1 });
  }

  // the Sun's orientation when SDO took the image (IAU rotation model), and the image axes as seen from Earth
  const rot = time => {
    const ax = A.RotationAxis(A.Body.Sun, time), d = Math.PI / 180;
    const m = new THREE.Matrix4().makeRotationZ((ax.ra * 15 + 90) * d)
      .multiply(new THREE.Matrix4().makeRotationX((90 - ax.dec) * d)).multiply(new THREE.Matrix4().makeRotationZ(ax.spin * d));
    return { m: new THREE.Matrix3().setFromMatrix4(m), north: new THREE.Vector3(ax.north.x, ax.north.y, ax.north.z) };
  };
  let imgRot = null;
  if (sunInfo && sunInfo.image_time) {
    const tImg = A.MakeTime(new Date(sunInfo.image_time));
    imgRot = rot(tImg);
    const e = A.HelioVector(A.Body.Earth, tImg), E = new THREE.Vector3(e.x, e.y, e.z).normalize();
    const up = imgRot.north.clone().addScaledVector(E, -imgRot.north.dot(E)).normalize();
    const right = E.clone().negate().cross(up).normalize();
    sunU.uImgE.value.copy(E); sunU.uImgUp.value.copy(up); sunU.uImgRight.value.copy(right);
  }

  /**
   * Show the given stars (array of {i, pos:[x,y,z] ly, rel, r ly, teff, sun}) relative to the ship.
   * ut: Earth time (days since J2000) for the Sun's rotation.
   */
  function update(list, ut) {
    for (let k = 0; k < pool.length; k++) {
      const p = pool[k], s = list[k];
      if (!s) { p.mesh.visible = false; continue; }
      p.mesh.visible = true;
      p.uniforms.uSun.value = s.sun && imgRot ? 1 : 0;
      let m;
      if (s.rot) {
        // measured shape: flattened along the pole, which points as interferometry found it on Earth's sky
        const R = s.rot, sd = new THREE.Vector3(...s.pos).normalize();
        const z = new THREE.Vector3(0, 0, 1), N = z.clone().addScaledVector(sd, -z.dot(sd)).normalize(), E = z.clone().cross(sd).normalize();
        const pa = R.pa * Math.PI / 180, inc = R.inc * Math.PI / 180;
        const sky = N.clone().multiplyScalar(Math.cos(pa)).addScaledVector(E, Math.sin(pa));
        const pole = sd.clone().multiplyScalar(-Math.cos(inc)).addScaledVector(sky, Math.sin(inc)).normalize();
        const x = new THREE.Vector3().crossVectors(pole, sd).normalize(), zz = new THREE.Vector3().crossVectors(x, pole);
        const basis = new THREE.Matrix4().makeBasis(x, pole, zz);
        p.uniforms.uRot.value.setFromMatrix4(basis);
        m = basis.clone().scale(new THREE.Vector3(s.r * WORLD, s.r * WORLD * R.rpole / R.req, s.r * WORLD));
        p.uniforms.uTeff.value = R.teq; p.uniforms.uTpole.value = R.tpole;
      } else {
        m = new THREE.Matrix4().makeScale(s.r * WORLD, s.r * WORLD, s.r * WORLD);
        p.uniforms.uRot.value.identity(); p.uniforms.uTeff.value = s.teff; p.uniforms.uTpole.value = 0;
      }
      m.setPosition(s.rel[0] * WORLD, s.rel[1] * WORLD, s.rel[2] * WORLD);
      p.mesh.matrix.copy(m); p.mesh.matrixWorldNeedsUpdate = true;
      if (s.sun && imgRot) {
        // a body-fixed point at normal n (now) was at imgRot·nowRotᵀ·n when the image was taken
        const now = rot(A.MakeTime(ut));
        sunU.uSunImg.value.copy(imgRot.m).multiply(now.m.clone().transpose());
      }
    }
  }
  return { update, shared, pool };
}
