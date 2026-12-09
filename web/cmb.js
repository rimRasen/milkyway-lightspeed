// The cosmic microwave background: a 2.72548 K blackbody filling the sky (Fixsen 2009), with the measured
// dipole from the Sun's motion (Planck 2018: 369.82 km/s towards RA 167.94°, Dec −6.94°). At rest it is
// invisible; near light speed the Doppler shift brings it into visible light ahead of the ship.
import * as THREE from 'three';
import { LOG_T0, LOG_T1, TABLE_N } from './light.js';

export const T_CMB = 2.72548;
export const SUN_BETA = 369.82 / 299792.458;
const ra = 167.94 * Math.PI / 180, dec = -6.94 * Math.PI / 180;
export const DIPOLE_DIR = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];

// Visual surface brightness of a blackbody, calibrated on the Sun: 5772 K, magnitude −26.74 over 6.807e-5 sr.
export const SUN_T = 5772, SUN_MAG = -26.74, SUN_SR = 6.807e-5;

const VS = /* glsl */`
varying vec2 vNdc;
void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FS = /* glsl */`
uniform mat4 uCamWorld;
uniform vec2 uTan;      // tan of half the field of view, x and y
uniform vec3 uVdir, uDipole;
uniform float uPhi, uSunBeta, uMlim, uPixSr, uLogYSun;
uniform sampler2D uTab;
varying vec2 vNdc;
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
  vec3 n1 = normalize(mat3(uCamWorld) * vec3(vNdc * uTan, -1.0));   // direction seen from the ship
  float phi = min(uPhi, 40.0);
  float c1 = dot(n1, uVdir);
  float D = exp(phi) * (1.0 + c1) * 0.5 + exp(-phi) * (1.0 - c1) * 0.5;   // Doppler factor for that direction
  // the same light's direction in the Sun's frame, for the dipole
  float e2 = exp(2.0 * phi);
  float c0 = ((1.0 + c1) - e2 * (1.0 - c1)) / ((1.0 + c1) + e2 * (1.0 - c1));
  vec3 perp = n1 - c1 * uVdir; float pl = length(perp);
  vec3 n0 = pl > 1e-9 ? c0 * uVdir + sqrt(max(0.0, 1.0 - c0 * c0)) * perp / pl : n1;
  float T = ${T_CMB} * (1.0 + uSunBeta * dot(n0, uDipole)) * D;
  vec4 t = tab(T);
  // magnitude of this pixel's patch of sky, from the Sun's surface brightness
  float m = ${SUN_MAG.toFixed(2)} - 2.5 * (t.a - uLogYSun) - 2.5 * log(uPixSr / ${SUN_SR}) / log(10.0);
  float I = pow(10.0, -0.4 * (m - uMlim)) / 3.0;      // a star at the limit spreads over ~3 pixels
  if (I < 1e-3) discard;
  gl_FragColor = vec4(t.rgb * min(I, 1.5), 1.0);
  #include <colorspace_fragment>
}`;

export function makeCMB(tableTex, logYSun) {
  const uniforms = {
    uTan: { value: new THREE.Vector2(1, 1) }, uCamWorld: { value: new THREE.Matrix4() },
    uVdir: { value: new THREE.Vector3(0, 0, 1) }, uDipole: { value: new THREE.Vector3(...DIPOLE_DIR) },
    uPhi: { value: 0 }, uSunBeta: { value: SUN_BETA }, uMlim: { value: 6.5 }, uPixSr: { value: 1e-6 },
    uLogYSun: { value: logYSun }, uTab: { value: tableTex },
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms, depthTest: false, depthWrite: false }));
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  return { mesh, uniforms };
}

/** Peak temperature of the background as seen from the ship (dead ahead), for exposure and the HUD. */
export const peakT = phi => T_CMB * (1 + SUN_BETA) * Math.exp(Math.min(phi, 40));
