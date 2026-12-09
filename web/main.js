// Milky Way Lightspeed — phase 1: fly a relativistic ship among the real stars.
import * as THREE from 'three';
import * as A from 'astronomy-engine';
import * as P from './physics.js';
import { loadStars, makeTableTexture } from './stars.js';
import { makeSolar, SHARED, VALID_YEARS } from './solar.js';
import { table, makeLogY } from './light.js';
import { makeCMB, peakT, SUN_T, SUN_MAG, SUN_SR } from './cmb.js';
import { makeStarDiscs } from './stardisc.js';
import { buildShip } from './ship.js';
import { rgb } from './light.js';

const q = new URLSearchParams(location.search);
const num = (k, d) => (q.has(k) ? parseFloat(q.get(k)) : d);
const vec = k => q.has(k) ? q.get(k).split(',').map(Number) : null;

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true, preserveDrawingBuffer: q.has('test') });
renderer.setPixelRatio(window.devicePixelRatio || 1);
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(num('fov', 60), innerWidth / innerHeight, 1e-4, 1e17);   // GPU units (1e-9 ly ≈ 9,461 km): near ≈ 1 km, far 1e8 ly
renderer.autoClear = false;
// the ship is drawn in its own scene, in metres, on top of space (it moves with the camera, so it is never aberrated)
const shipScene = new THREE.Scene();
const shipCam = new THREE.PerspectiveCamera(camera.fov, camera.aspect, 0.3, 20000);
const craft = buildShip();
shipScene.add(craft.group);
const starLight = new THREE.DirectionalLight(0xffffff, 0);
shipScene.add(starLight, starLight.target, new THREE.AmbientLight(0x8090b0, 0.04));
addEventListener('resize', () => {
  camera.aspect = shipCam.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); shipCam.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- data ----------
const tab = table(), logY = makeLogY(tab), tableTex = makeTableTexture();
const radius = await fetch('data/hyg-radius.bin').then(r => r.arrayBuffer()).then(b => new Float32Array(b));
const [S, meta, ids, sunInfo, radii] = await Promise.all([
  loadStars('data/hyg.bin', tableTex, radius),
  fetch('data/hyg.json').then(r => r.json()),
  fetch('data/hyg-ids.bin').then(r => r.arrayBuffer()).then(b => new Int32Array(b)),
  fetch('data/sun.json').then(r => r.json()).catch(() => null),
  fetch('data/radii.json').then(r => r.json()),
]);
const measuredDiam = new Map(radii.measured.map(([i, d, e, n]) => [i, { d, e, n }]));
scene.add(S.points);
const cmb = makeCMB(tableTex, logY(SUN_T));
scene.add(cmb.mesh);
const loader = new THREE.TextureLoader();
const solar = makeSolar(scene, loader);
solar.bodies.find(b => b.name === 'Sun').mesh.visible = false;      // the Sun is drawn as a star (stardisc.js)
const sunTex = loader.load('tex/sun.png');
const discs = makeStarDiscs(scene, { tableTex, logYSun: logY(SUN_T), sunTex, sunInfo });
const names = new Map(meta.names.map(([i, name, des]) => [i, { name, des }]));
const SUN_I = meta.names.find(([, n]) => n === 'Sun')[0];
const named = meta.names.map(([i]) => i);
document.getElementById('loading').remove();

// ---------- time and ship ----------
const ut0 = A.MakeTime(q.has('t') ? new Date(q.get('t')) : new Date()).ut;       // days since J2000 at the start
const utNow = ship => ut0 + ship.t * 365.25;
function homePosition(ut) {
  const e = A.HelioVector(A.Body.Earth, A.MakeTime(Math.max(-VALID_YEARS * 365.25, Math.min(VALID_YEARS * 365.25, ut))));
  const ex = [e.x * P.AU_LY, e.y * P.AU_LY, e.z * P.AU_LY], r = Math.hypot(...ex);
  // 60,000 km from Earth, on the sunward side and above the equator, so Earth is seen lit
  const dir = [-ex[0] / r * 0.75, -ex[1] / r * 0.75, 0.66], dl = Math.hypot(...dir), off = 60000e3 / P.LY_M;
  return { pos: ex.map((v, i) => v + dir[i] / dl * off), earth: ex };
}
const home = homePosition(ut0);
const ship = P.newShip(vec('pos') || home.pos);
if (vec('u')) ship.u = vec('u');
const shipQ = new THREE.Quaternion();           // the ship's orientation; forward is −Z
const lookAt = (dir, up = [0, 0, 1]) => {
  const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), new THREE.Vector3(...dir), new THREE.Vector3(...up));
  shipQ.setFromRotationMatrix(m);
};
lookAt(vec('look') || home.earth.map((v, i) => v - ship.x[i]));

const THRUST = [1, 10, 100, 1000];
const WARP = [1, 10, 100, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10];
const MAX_LY_PER_S = 20000;      // fast-forward eases off so one real second never covers more than this (a fifth of the galaxy)
const st = {
  thrustI: 0, warpI: num('warp', 0), paused: false, fx: q.get('fx') !== '0', brake: false,
  keys: new Set(), mlim: num('mlim', 6), lightPhi: Math.atanh(0.99999),
  cam: q.get('cam') || 'chase', orbit: { yaw: 0, pitch: 0 }, dist: num('dist', 75), turnIn: { yaw: 0, pitch: 0, roll: 0 }, firing: 0,
};
if (q.get('light') === '1') { ship.light = true; ship.ldir = forward(); }

function forward() { const v = new THREE.Vector3(0, 0, -1).applyQuaternion(shipQ); return [v.x, v.y, v.z]; }

// ---------- controls ----------
const cv = renderer.domElement;
let drag = null;
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, orbit: e.button === 2 || e.shiftKey }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointerup', () => { drag = null; });
cv.addEventListener('pointermove', e => {
  if (!drag) return;
  const k = camera.fov * Math.PI / 180 / innerHeight, dx = (e.clientX - drag.x) * k, dy = (e.clientY - drag.y) * k;
  if (drag.orbit && st.cam === 'chase') {          // look around the ship
    st.orbit.yaw -= dx * 2; st.orbit.pitch = Math.max(-1.45, Math.min(1.45, st.orbit.pitch - dy * 2));
  } else { turn(dx, dy, 0); st.turnIn.yaw += -dx * 30; st.turnIn.pitch += dy * 30; }
  drag = { ...drag, x: e.clientX, y: e.clientY };
});
function turn(yaw, pitch, roll) {
  const qq = shipQ;
  qq.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
  qq.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitch));
  qq.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
  qq.normalize();
}
cv.addEventListener('wheel', e => {
  if (st.cam === 'chase' && !e.ctrlKey) st.dist = Math.min(3000, Math.max(45, st.dist * Math.exp(e.deltaY * 0.001)));
  else { camera.fov = Math.min(120, Math.max(0.5, camera.fov * Math.exp(e.deltaY * 0.001))); camera.updateProjectionMatrix(); }
}, { passive: true });
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  st.keys.add(k);
  if (k >= '1' && k <= '4') st.thrustI = +k - 1;
  else if (k === ',') st.warpI = Math.max(0, st.warpI - 1);
  else if (k === '.') st.warpI = Math.min(WARP.length - 1, st.warpI + 1);
  else if (k === ' ') { st.paused = !st.paused; e.preventDefault(); }
  else if (k === 'v') st.fx = !st.fx;
  else if (k === 'c') { st.cam = st.cam === 'chase' ? 'cockpit' : 'chase'; st.orbit = { yaw: 0, pitch: 0 }; }
  else if (k === 'o') st.orbit = { yaw: 0, pitch: 0 };
  else if (k === 'b') st.brake = !ship.light && Math.hypot(...ship.u) > 0;
  else if (k === 'l') {
    ship.light = !ship.light;
    if (ship.light) ship.ldir = forward(); else ship.u = [0, 0, 0];      // dropping out of light speed leaves the ship at rest
  }
  else if (k === 'h') {      // start over: back near Earth, clocks reset
    Object.assign(ship, { x: [...home.pos], u: [0, 0, 0], light: false, tau: 0, t: 0 }); st.brake = false; st.warpI = 0;
    lookAt(home.earth.map((v, i) => v - ship.x[i]));
  }
  else if (k === '-') st.mlim = Math.max(2, st.mlim - 0.5);
  else if (k === '=' || k === '+') st.mlim = Math.min(14, st.mlim + 0.5);
  else if (k === '?' || k === '/') document.getElementById('help').classList.toggle('min');
});
addEventListener('keyup', e => st.keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => st.keys.clear());

// ---------- simulation step ----------
function simulate(dtReal) {
  const k = st.keys;
  // keyboard steering: arrows or A/D, Q/E roll (rad/s of real time)
  const yawIn = (k.has('arrowleft') || k.has('a') ? 1 : 0) - (k.has('arrowright') || k.has('d') ? 1 : 0);
  const pitchIn = (k.has('arrowup') ? 1 : 0) - (k.has('arrowdown') ? 1 : 0);
  const rollIn = (k.has('q') ? 1 : 0) - (k.has('e') ? 1 : 0);
  if (yawIn || pitchIn || rollIn) turn(yawIn * 0.9 * dtReal, -pitchIn * 0.9 * dtReal, rollIn * 1.2 * dtReal);
  st.turnIn.yaw += yawIn; st.turnIn.pitch += pitchIn; st.turnIn.roll += rollIn;
  // braking turns the ship tail-first, then fires the main engine
  if (st.brake && !ship.light) {
    const ul = Math.hypot(...ship.u);
    if (ul === 0) st.brake = false;
    else {
      const want = new THREE.Vector3(...ship.u.map(v => -v / ul)), f = new THREE.Vector3(...forward());
      const ang = f.angleTo(want);
      if (ang > 0.035) {
        const axis = new THREE.Vector3().crossVectors(f, want);
        if (axis.lengthSq() < 1e-12) axis.set(0, 1, 0).applyQuaternion(shipQ);
        axis.normalize();
        shipQ.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, Math.min(ang, 1.4 * dtReal))).normalize();
        const local = axis.clone().applyQuaternion(shipQ.clone().invert());
        st.turnIn.yaw += local.y * 2; st.turnIn.pitch += local.x * 2;
      }
      st.brakeAligned = ang <= 0.035;
    }
  }
  st.firing = ship.light || st.paused ? 0 : st.brake ? (st.brakeAligned ? 1 : 0) : k.has('w') ? 1 : k.has('s') ? -1 : 0;
  if (st.paused) return;
  // Earth years per ship year is γ (∞ in light-speed mode, where the fast-forward runs on Earth time instead)
  const ratio = ship.light ? 1 : P.gammaOf(ship.u);
  const warp = Math.min(WARP[st.warpI], MAX_LY_PER_S * P.YEAR_S / ratio);
  st.warpEff = warp;
  const dt = dtReal * warp / P.YEAR_S;
  if (ship.light) { ship.ldir = forward(); P.stepLight(ship, ship.ldir, Math.min(dt, MAX_LY_PER_S * dtReal)); return; }
  const a = THRUST[st.thrustI] * P.G, f = forward();
  // advance in chunks, so speed gained during this frame also counts against the Earth-time limit
  const tEnd = ship.t + MAX_LY_PER_S * dtReal;
  let rem = dt;
  for (let i = 0; i < 64 && rem > 0 && ship.t < tEnd; i++) {
    const g = P.gammaOf(ship.u);
    const h = Math.min(rem, (tEnd - ship.t) / g, 1 / a);       // rapidity changes by at most 1 per chunk
    rem -= h;
    if (st.brake) {
      const ul = Math.hypot(...ship.u);
      if (ul === 0) { st.brake = false; P.step(ship, 0, f, h); continue; }
      if (!st.brakeAligned) { P.step(ship, 0, f, h); continue; }     // still turning around
      st.firing = 1;
      if (P.step(ship, a, ship.u.map(v => -v / ul), h, true)) st.brake = false;
    } else if (k.has('w')) P.step(ship, a, f, h);
    else if (k.has('s')) P.step(ship, a, f.map(v => -v), h);
    else P.step(ship, 0, f, h);
  }
}

// ---------- view: what the ship sees ----------
function viewState() {
  const ul = Math.hypot(...ship.u);
  if (ship.light) return { phi: st.fx ? st.lightPhi : 0, dir: ship.ldir };
  return { phi: st.fx && ul > 0 ? P.rapidityOf(ship.u) : 0, dir: ul > 0 ? ship.u.map(v => v / ul) : [0, 0, 1] };
}
const split = v => { const h = Math.fround(v); return [h, Math.fround(v - h)]; };

// ---------- labels ----------
const lbRoot = document.getElementById('labels');
const pool = [];
const placed = [];
function label(i, text, x, y, cls) {
  if (placed.some(([px, py]) => Math.abs(px - x) < 70 && Math.abs(py - y) < 14)) return i;   // skip overlapping labels
  placed.push([x, y]);
  let el = pool[i];
  if (!el) { el = pool[i] = document.createElement('div'); lbRoot.appendChild(el); }
  el.className = 'lb ' + cls; el.textContent = text; el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.display = '';
  return i + 1;
}
const tmp = new THREE.Vector3();
function screenOf(rel, view) {
  const d = Math.hypot(...rel); if (!(d > 0)) return null;
  let n = rel.map(v => v / d);
  if (view.phi > 0) {
    const c = n[0] * view.dir[0] + n[1] * view.dir[1] + n[2] * view.dir[2], ab = P.aberrate(c, view.phi);
    const perp = n.map((v, i) => v - c * view.dir[i]), pl = Math.hypot(...perp);
    const s = Math.sqrt(Math.max(0, 1 - ab.c * ab.c));
    n = pl > 1e-12 ? view.dir.map((v, i) => ab.c * v + s * perp[i] / pl) : view.dir.map(v => (c > 0 ? v : -v));
  }
  tmp.set(n[0], n[1], n[2]).applyMatrix4(camera.matrixWorldInverse);
  if (tmp.z > 0) return null;
  tmp.applyMatrix4(camera.projectionMatrix);
  if (Math.abs(tmp.x) > 1.05 || Math.abs(tmp.y) > 1.05) return null;
  return [(tmp.x + 1) / 2 * innerWidth, (1 - tmp.y) / 2 * innerHeight];
}
function apparentMag(i, view) {
  const p = [S.hi[i * 3] + S.lo[i * 3] - ship.x[0], S.hi[i * 3 + 1] + S.lo[i * 3 + 1] - ship.x[1], S.hi[i * 3 + 2] + S.lo[i * 3 + 2] - ship.x[2]];
  const d = Math.hypot(...p);
  let m = S.absmag[i] + 5 * Math.log10(Math.max(d / P.PC_LY, 1e-12)) - 5;
  if (view.phi > 0) {
    const D = P.aberrate((p[0] * view.dir[0] + p[1] * view.dir[1] + p[2] * view.dir[2]) / d, view.phi).D;
    m += -2.5 * (logY(S.teff[i] * D) - logY(S.teff[i]) - 2 * Math.log10(D));
  }
  return { m, p, d };
}
function drawLabels(view) {
  let n = 0; placed.length = 0;
  const sunDist = Math.hypot(...ship.x);
  if (sunDist < 0.05) {
    for (const b of solar.bodies) {
      if (b.name === 'Sun' && sunDist < 1e-4) continue;
      const s = screenOf(b.pos.map((v, i) => v - ship.x[i]), view);
      if (s) n = label(n, b.name, s[0], s[1], 'pl');
    }
  }
  const lim = Math.min((st.mlimEff ?? st.mlim) - 4.5, 2.2);
  const cand = [];
  for (const i of named) { const a = apparentMag(i, view); if (a.m < lim && a.d > 1e-6) cand.push([a.m, i, a.p]); }
  cand.sort((x, y) => x[0] - y[0]);
  for (const [, i, p] of cand.slice(0, 40)) {
    const s = screenOf(p, view);
    if (!s) continue;
    const nm = names.get(i);
    n = label(n, nm.name || nm.des, s[0], s[1], 'st');
  }
  for (let i = n; i < pool.length; i++) pool[i].style.display = 'none';
}

// ---------- HUD ----------
const fmtN = (v, d = 0) => v.toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d });
function fmtDur(yrs) {
  const s = yrs * P.YEAR_S;
  if (s < 120) return `${fmtN(s, 1)} s`;
  if (s < 7200) return `${fmtN(s / 60, 1)} min`;
  if (s < 2 * 86400) return `${fmtN(s / 3600, 1)} h`;
  if (yrs < 2) return `${fmtN(s / 86400, 1)} days`;
  if (yrs < 1e6) return `${fmtN(yrs, yrs < 100 ? 2 : 0)} years`;
  if (yrs < 1e9) return `${fmtN(yrs / 1e6, 2)} million years`;
  return `${fmtN(yrs / 1e9, 2)} billion years`;
}
function fmtDist(ly) {
  const km = ly * P.LY_M / 1000;
  if (km < 1e6) return `${fmtN(km)} km`;
  if (ly < 0.05) return `${fmtN(ly / P.AU_LY, ly / P.AU_LY < 10 ? 3 : 1)} AU`;
  if (ly < 1e6) return `${fmtN(ly, ly < 100 ? 3 : 1)} light-years`;
  if (ly < 1e9) return `${fmtN(ly / 1e6, 2)} million light-years`;
  return `${fmtN(ly / 1e9, 2)} billion light-years`;
}
function fmtSpeed() {
  if (ship.light) return '<span class="imp">exactly the speed of light</span>';
  const b = P.betaOf(ship.u), omb = P.oneMinusBeta(ship.u);
  if (b < 1e-3) return `${fmtN(b * 299792.458, 2)} km/s`;
  if (omb > 1e-3) return `${fmtN(b * 100, 2)}% of light speed`;
  if (omb > 1e-9) { const dgt = Math.ceil(-Math.log10(omb)) + 1; return `${(b * 100).toFixed(dgt)}% of light speed`; }
  const top = P.gammaOf(ship.u) >= P.GAMMA_MAX * 0.999 ? ' (top speed)' : '';
  return `light speed − ${omb.toExponential(2)} c${top}`;
}
function fmtFactor(g) { return g < 1e6 ? fmtN(g, g < 10 ? 3 : g < 1000 ? 1 : 0) : g.toExponential(2).replace('e+', ' × 10^'); }
function fmtDate(ut) {
  const yr = 2000 + ut / 365.25;
  if (yr > 1 && yr < 9999) return new Date(Date.UTC(2000, 0, 1, 12) + ut * 86400000).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  if (yr >= 1e6) return `year ${fmtDur(yr).replace(' years', '')}`;
  return yr >= 1 ? `year ${fmtN(Math.floor(yr))}` : `${fmtN(Math.ceil(1 - yr))} BC`;
}
let nearest = { t: 0, text: '' };
function nearestStar() {
  let best = Infinity, bi = -1;
  const x = ship.x;
  for (let i = 0; i < S.n; i++) {
    const dx = S.hi[i * 3] + S.lo[i * 3] - x[0], dy = S.hi[i * 3 + 1] + S.lo[i * 3 + 1] - x[1], dz = S.hi[i * 3 + 2] + S.lo[i * 3 + 2] - x[2];
    const d = dx * dx + dy * dy + dz * dz;
    if (d < best) { best = d; bi = i; }
  }
  const nm = names.get(bi), hip = ids[bi * 2], hd = ids[bi * 2 + 1];
  const id = nm ? (nm.name ? `${nm.name}${nm.des ? ' (' + nm.des + ')' : ''}` : nm.des) : hip ? `HIP ${hip}` : hd ? `HD ${hd}` : `star ${bi}`;
  const rs = radius[bi] / 7.3535e-8, md = measuredDiam.get(bi);
  const size = bi === SUN_I ? '' : rs > 0 ? ` · ${fmtN(rs, rs < 10 ? 2 : 0)}× the Sun's radius (${md ? 'measured' : 'from brightness and temperature'})` : ' · size not reliably known';
  return `${id}, ${fmtDist(Math.sqrt(best))}${size}`;
}
const hud = document.getElementById('hud'), modeEl = document.getElementById('mode');
function drawHud(now, frozen) {
  if (now - nearest.t > 500) nearest = { t: now, text: nearestStar() };
  const g = ship.light ? Infinity : P.gammaOf(ship.u);
  const thrusting = !ship.light && (st.brake || st.keys.has('w') || st.keys.has('s'));
  const w = st.warpEff ?? WARP[st.warpI], limited = w < WARP[st.warpI] * 0.999;
  hud.innerHTML = `
    <div class="big">${fmtSpeed()}</div>
    <div class="row"><span class="k">Time on board runs</span><span>${ship.light ? '<span class="imp">stopped</span>' : g < 1.0000001 ? 'normally' : fmtFactor(g) + '× slower'}</span></div>
    <div class="row"><span class="k">Ship clock</span><span>${fmtDur(ship.tau)}</span></div>
    <div class="row"><span class="k">Earth clock</span><span>${fmtDur(ship.t)} · ${fmtDate(utNow(ship))}</span></div>
    <div class="row"><span class="k">From the Sun</span><span>${fmtDist(Math.hypot(...ship.x))}</span></div>
    <div class="row"><span class="k">Nearest star</span><span>${nearest.text}</span></div>
    <div class="row"><span class="k">Engine</span><span>${ship.light ? '—' : `${THRUST[st.thrustI]} g${thrusting ? (st.brake ? ' · braking' : ' · firing') : ''}`}</span></div>
    <div class="row"><span class="k">Fast-forward</span><span>${w === 1 ? 'real time' : '×' + fmtFactor(w) + ` (1 s = ${fmtDur(w / P.YEAR_S)} ${ship.light ? 'Earth' : 'ship'} time)`}${limited ? ' <span class="k">· eased off</span>' : ''}</span></div>
    ${sunInfo && radius[SUN_I] / Math.hypot(...ship.x) > 4 * camera.fov * Math.PI / 180 / innerHeight && screenOf(ship.x.map(v => -v), viewState()) ? `<div class="row"><span class="k">Sun's surface</span><span>NASA SDO image, ${new Date(sunInfo.image_time).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</span></div>` : ''}
    ${st.tPeak > 700 ? `<div class="row"><span class="k">Sky ahead</span><span>Big Bang afterglow shifted to ${fmtN(Math.round(st.tPeak / 10) * 10)} K</span></div>` : ''}
    ${st.adapted ? '<div class="k">Eyes adapted to the glow: faint stars are washed out</div>' : ''}
    ${Math.hypot(...ship.x) > 150000 ? '<div class="warn">Outside the Milky Way: nothing out here is in the data yet. H to go home.</div>' : ''}
    ${frozen ? '<div class="warn">Planet positions are only computed within 4,000 years of 2000.</div>' : ''}`;
  modeEl.innerHTML = (ship.light ? '<div class="imp">LIGHT-SPEED MODE · physically impossible</div>' : '<div>Realistic physics</div>')
    + `<div class="k">View effects ${st.fx ? 'on' : 'off'}${ship.light && st.fx ? ' (as at 99.999% c)' : ''}</div>`
    + (st.paused ? '<div class="warn">Paused</div>' : '');
}

// ---------- stars as discs ----------
let frameNo = 0, discList = [];
function pickDiscs(pixAng) {
  const best = [];
  const x = ship.x;
  let bm = 99, bi = -1;
  for (let i = 0; i < S.n; i++) {
    const dx = S.hi[i * 3] + S.lo[i * 3] - x[0], dy = S.hi[i * 3 + 1] + S.lo[i * 3 + 1] - x[1], dz = S.hi[i * 3 + 2] + S.lo[i * 3 + 2] - x[2];
    const d2 = dx * dx + dy * dy + dz * dz, ang = radius[i] / Math.sqrt(d2);
    if (ang > 0.25 * pixAng) best.push([ang, i]);
    const m = S.absmag[i] + 2.5 * Math.log10(Math.max(d2, 1e-30) / (P.PC_LY * P.PC_LY)) - 5;
    if (m < bm) { bm = m; bi = i; }
  }
  best.sort((a, b) => b[0] - a[0]);
  discList = best.slice(0, discs.pool.length).map(b => b[1]);
  brightest = { i: bi, m: bm };
}

// ---------- camera rig: chase camera behind the ship, or the cockpit ----------
const clamp1 = v => Math.max(-1, Math.min(1, v));
function placeCamera() {
  craft.group.quaternion.copy(shipQ);
  if (st.cam === 'cockpit') { camera.quaternion.copy(shipQ); return; }
  const orbitQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(st.orbit.pitch, st.orbit.yaw, 0, 'YXZ'));
  const camQ = shipQ.clone().multiply(orbitQ);
  const pos = new THREE.Vector3(0, st.dist * 0.17, st.dist).applyQuaternion(camQ);
  const target = new THREE.Vector3(0, 0, -st.dist * 0.35).applyQuaternion(camQ);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camQ);
  const m = new THREE.Matrix4().lookAt(pos, target, up);
  camera.quaternion.setFromRotationMatrix(m);
  shipCam.position.copy(pos); shipCam.quaternion.copy(camera.quaternion);
  if (shipCam.fov !== camera.fov) { shipCam.fov = camera.fov; shipCam.updateProjectionMatrix(); }
}
// the ship is lit by the brightest star in its sky (the Sun near home; out between the stars, almost nothing)
let brightest = { i: -1, m: 99 };
function lightShip() {
  if (brightest.i < 0) return;
  const i = brightest.i;
  const rel = [S.hi[i * 3] + S.lo[i * 3] - ship.x[0], S.hi[i * 3 + 1] + S.lo[i * 3 + 1] - ship.x[1], S.hi[i * 3 + 2] + S.lo[i * 3 + 2] - ship.x[2]];
  const d = Math.hypot(...rel), m = S.absmag[i] + 5 * Math.log10(Math.max(d / P.PC_LY, 1e-12)) - 5;
  starLight.position.set(rel[0] / d * 1000, rel[1] / d * 1000, rel[2] / d * 1000);
  starLight.intensity = Math.min(6, 3 * Math.pow(10, -0.4 * (m + 26.74)));
  starLight.color.setRGB(...rgb(S.teff[i]));
}

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  const dtReal = Math.min(0.1, (now - last) / 1000); last = now;
  simulate(dtReal);
  const view = viewState();
  const [hx, lx] = split(ship.x[0]), [hy, ly] = split(ship.x[1]), [hz, lz] = split(ship.x[2]);
  S.uniforms.uCamHi.value.set(hx, hy, hz); S.uniforms.uCamLo.value.set(lx, ly, lz);
  // the eye adapts: when the shifted background glows, faint stars drop below what can be seen
  const pixSr = (camera.fov * Math.PI / 180 / (innerHeight * renderer.getPixelRatio())) ** 2;
  const tPeak = peakT(view.phi), mPeak = SUN_MAG - 2.5 * (logY(tPeak) - logY(SUN_T)) - 2.5 * Math.log10(pixSr / SUN_SR);
  let mlim = Math.min(st.mlim, mPeak + 1.19);
  // stars close enough to show as discs; the eye adapts to the brightest disc in view
  const pixAng = camera.fov * Math.PI / 180 / innerHeight;
  if (frameNo++ % 10 === 0) pickDiscs(pixAng);
  const shown = discList.map(i => {
    const rel = [S.hi[i * 3] + S.lo[i * 3] - ship.x[0], S.hi[i * 3 + 1] + S.lo[i * 3 + 1] - ship.x[1], S.hi[i * 3 + 2] + S.lo[i * 3 + 2] - ship.x[2]];
    return { i, rel, r: radius[i], teff: S.teff[i], sun: i === SUN_I };
  });
  for (const d of shown) {
    const dist = Math.hypot(...d.rel);
    if (radius[d.i] / dist < 1.5 * pixAng || !screenOf(d.rel, view)) continue;
    const D = view.phi > 0 ? P.aberrate((d.rel[0] * view.dir[0] + d.rel[1] * view.dir[1] + d.rel[2] * view.dir[2]) / dist, view.phi).D : 1;
    const mDisc = SUN_MAG - 2.5 * (logY(d.teff * D) - logY(SUN_T)) - 2.5 * Math.log10(pixSr / SUN_SR);
    mlim = Math.min(mlim, mDisc + 0.85);     // disc centre a little below full white, so the darker limb shows
  }
  discs.update(shown, utNow(ship));
  S.uniforms.uPixAng.value = pixAng;
  discs.shared.uVdir.value.set(...view.dir); discs.shared.uPhi.value = view.phi; discs.shared.uMlim.value = mlim; discs.shared.uPixSr.value = pixSr;
  st.tPeak = tPeak; st.mlimEff = mlim; st.adapted = mlim < st.mlim - 0.05;
  S.uniforms.uVdir.value.set(...view.dir); S.uniforms.uPhi.value = view.phi; S.uniforms.uMlim.value = mlim;
  Object.assign(cmb.uniforms.uPhi, { value: view.phi }); cmb.uniforms.uVdir.value.set(...view.dir);
  cmb.uniforms.uMlim.value = mlim; cmb.uniforms.uPixSr.value = pixSr;
  SHARED.uVdir.value.set(...view.dir); SHARED.uPhi.value = view.phi;
  const { frozen } = solar.update(utNow(ship), ship.x);
  placeCamera();
  camera.updateMatrixWorld();
  { const ty = Math.tan(camera.fov * Math.PI / 360); cmb.uniforms.uTan.value.set(ty * camera.aspect, ty); } cmb.uniforms.uCamWorld.value.copy(camera.matrixWorld);
  renderer.clear();
  renderer.render(scene, camera);
  if (st.cam === 'chase') {
    craft.update(dtReal, { power: st.firing > 0 ? 0.35 + 0.65 * st.thrustI / 3 : 0, reverse: st.firing < 0,
      turn: { yaw: clamp1(st.turnIn.yaw), pitch: clamp1(st.turnIn.pitch), roll: clamp1(st.turnIn.roll) } });
    lightShip();
    renderer.clearDepth();
    renderer.render(shipScene, shipCam);
  }
  st.turnIn = { yaw: 0, pitch: 0, roll: 0 };
  drawLabels(view);
  drawHud(now, frozen);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// for tests and the console
window.ls = { ship, st, camera, shipQ, craft, S, solar, cmb, discs, radius, ids, P, lookAt, forward, view: viewState, ready: true };
if (q.has('test')) document.getElementById('help').classList.add('min');
