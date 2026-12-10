// Milky Way Lightspeed — phase 1: fly a relativistic ship among the real stars.
import * as THREE from 'three';
import * as A from 'astronomy-engine';
import * as P from './physics.js';
import { loadStars, makeTableTexture } from './stars.js';
import { makeGaia } from './gaia.js';
import { makeGalaxy, LAYERS } from './galaxy.js';
import { makeSStars } from './sstars.js';
import { makeSolar, SHARED, VALID_YEARS } from './solar.js';
import { table, makeLogY } from './light.js';
import { makeCMB, peakT, SUN_T, SUN_MAG, SUN_SR } from './cmb.js';
import { makeStarDiscs } from './stardisc.js';
import { buildShip } from './ship.js';
import { buildIndex, query } from './search.js';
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
const rotators = new Map((radii.rotators || []).map(r => [r.i, r]));
scene.add(S.points);
S.uniforms.uFade.value = 0;
// Gaia DR3: streamed by region (null if the data hasn't been built)
const gaia = await makeGaia(scene, S.uniforms);
// clusters, Cepheids, masers, pulsars, black holes (null if the data hasn't been built)
const galaxy = await makeGalaxy(scene, S.uniforms);
// the stars orbiting Sagittarius A*
const sstars = galaxy ? makeSStars(scene, S.uniforms, galaxy.G.sstars, galaxy.G.blackholes[0].slice(1, 4)) : null;
const cmb = makeCMB(tableTex, logY(SUN_T));
scene.add(cmb.mesh);
const loader = new THREE.TextureLoader();
const worlds = await fetch('data/worlds.json').then(r => r.json()).catch(() => ({}));
const solar = makeSolar(scene, loader, worlds);
solar.bodies.find(b => b.name === 'Sun').mesh.visible = false;      // the Sun is drawn as a star (stardisc.js)
const sunTex = loader.load('tex/sun.png');
const discs = makeStarDiscs(scene, { tableTex, logYSun: logY(SUN_T), sunTex, sunInfo });
const names = new Map(meta.names.map(([i, name, des]) => [i, { name, des }]));
const SUN_I = meta.names.find(([, n]) => n === 'Sun')[0];
const named = meta.names.map(([i]) => i);
document.getElementById('loading').remove();
// ---------- search ----------
const searchIndex = buildIndex({ names: meta.names, ids, count: S.n,
  bodies: solar.bodies.map(b => ({ name: b.name, sub: b.name === 'Sun' ? 'our star' : b.kind === 'moon' ? `moon of ${b.parent}` : b.name === 'Pluto' ? 'dwarf planet' : 'planet' })),
  extra: galaxy ? [
    ...galaxy.layers.blackholes.items.map((it, i) => ({ label: it[0], sub: 'black hole', target: { kind: 'gobj', layer: 'blackholes', i } })),
    ...galaxy.layers.clusters.items.map((it, i) => ({ label: it[7] || String(it[0]).replace(/_/g, ' '), keys: it[7] ? [String(it[0]).replace(/_/g, ' ').toLowerCase()] : [], sub: `${it[6] === 'g' ? 'globular' : it[6] === 'm' ? 'moving group' : 'open'} cluster · ${Number(it[5]).toLocaleString()} stars`, target: { kind: 'gobj', layer: 'clusters', i } })),
    ...galaxy.layers.pulsars.items.map((it, i) => ({ label: 'PSR ' + it[0], sub: 'pulsar', target: { kind: 'gobj', layer: 'pulsars', i } })),
    ...(galaxy.layers.galaxies ? galaxy.layers.galaxies.items.map((it, i) => ({ label: it[0], keys: [it[0] === 'Large Magellanic Cloud' ? 'lmc' : 'smc'], sub: 'galaxy orbiting the Milky Way', target: { kind: 'gobj', layer: 'galaxies', i } })) : []),
    ...galaxy.layers.masers.items.map((it, i) => ({ label: it[0], sub: 'star-forming region (maser)', target: { kind: 'gobj', layer: 'masers', i } })),
    ...(galaxy.layers.hii ? galaxy.layers.hii.items.map((it, i) => ({ label: it[0].split(';').pop().trim(), keys: [it[0].toLowerCase()], sub: 'star-forming region (H II)', target: { kind: 'gobj', layer: 'hii', i } })) : []),
  ] : [],
  mag: i => S.absmag[i] + 5 * Math.log10(Math.max(Math.hypot(S.hi[i * 3] + S.lo[i * 3], S.hi[i * 3 + 1] + S.lo[i * 3 + 1], S.hi[i * 3 + 2] + S.lo[i * 3 + 2]) / P.PC_LY, 1e-9)) - 5 });
const qInput = document.getElementById('q'), qList = document.getElementById('qr');
let qResults = [], qSel = 0;
function renderResults() {
  qList.innerHTML = '';
  qResults.forEach((r, n) => {
    const T = targetInfo(r.target), d = Math.hypot(...T.pos.map((v, i) => v - ship.x[i]));
    const li = document.createElement('li'); if (n === qSel) li.className = 'sel';
    li.innerHTML = `<div><div class="nm"></div><div class="sb"></div></div><div class="rt"><span class="ds"></span><button class="go" title="Autopilot there">Go</button></div>`;
    li.querySelector('.nm').textContent = r.label; li.querySelector('.sb').textContent = r.sub;
    li.querySelector('.ds').textContent = fmtDist(Math.max(0, d - T.r));
    li.addEventListener('mousedown', e => { e.preventDefault(); pickResult(n, e.target.classList.contains('go')); });
    qList.appendChild(li);
  });
  if (qResults.length) { const h = document.createElement('div'); h.className = 'hint'; h.textContent = 'Enter: target · Shift+Enter or Go: fly there · Esc: close'; qList.appendChild(h); }
}
function pickResult(n, go) {
  const r = qResults[n]; if (!r) return;
  setTarget(r.target);
  qInput.blur(); qInput.value = ''; qResults = []; renderResults();
  if (go) engageAuto(); else st.facing = true;           // turn to face it, so it's in front of you
}
qInput.addEventListener('input', () => { qResults = query(searchIndex, qInput.value); qSel = 0; renderResults(); });
qInput.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown') { qSel = Math.min(qResults.length - 1, qSel + 1); renderResults(); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { qSel = Math.max(0, qSel - 1); renderResults(); e.preventDefault(); }
  else if (e.key === 'Enter') pickResult(qSel, e.shiftKey);
  else if (e.key === 'Escape') { qInput.value = ''; qResults = []; renderResults(); qInput.blur(); }
  e.stopPropagation();
});
qInput.addEventListener('blur', () => setTimeout(() => { qResults = []; renderResults(); }, 150));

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
// start with Earth just below the nose, not dead ahead: holding W first thing then flies past it (closest
// approach about 18,000 km), instead of straight into it
function homeHeading() {
  const d = home.earth.map((v, i) => v - home.pos[i]), dl = Math.hypot(...d), n = d.map(v => v / dl);
  const up = [-n[2] * n[0], -n[2] * n[1], 1 - n[2] * n[2]], ul = Math.hypot(...up);
  const a = 18 * Math.PI / 180;
  return n.map((v, i) => Math.cos(a) * v + Math.sin(a) * up[i] / ul);
}
lookAt(vec('look') || homeHeading());

const THRUST = [1, 10, 100, 1000];
const WARP = [1, 10, 100, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10];
const MAX_LY_PER_S = 20000;      // fast-forward eases off so one real second never covers more than this (a fifth of the galaxy)
const st = {
  thrustI: 0, warpI: num('warp', 0), paused: false, fx: q.get('fx') !== '0', brake: false,
  keys: new Set(), mlim: num('mlim', 6), lightPhi: Math.atanh(0.99999),
  cam: q.get('cam') || 'chase', orbit: { yaw: 0, pitch: 0 }, dist: num('dist', 75), turnIn: { yaw: 0, pitch: 0, roll: 0 }, firing: 0,
  av: { yaw: 0, pitch: 0, roll: 0 }, throttle: 0, strafe: { x: 0, y: 0 }, uSet: 0, gameL: -Infinity,
  mode: ['game', 'assist', 'physics'].includes(q.get('mode')) ? q.get('mode') : q.get('fa') === '0' ? 'physics' : q.get('fa') === '1' ? 'assist' : 'game',
};
if (q.get('light') === '1') { ship.light = true; ship.ldir = forward(); }

function forward() { const v = new THREE.Vector3(0, 0, -1).applyQuaternion(shipQ); return [v.x, v.y, v.z]; }

// ---------- controls ----------
const cv = renderer.domElement;
let drag = null;
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (st.ap && e.button === 0) { cancelAuto(); drag = null; e.preventDefault(); return; }   // left click stops the autopilot
  drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: 0, orbit: e.button === 2 || e.shiftKey };
  cv.setPointerCapture(e.pointerId);
  closePick();
});
cv.addEventListener('pointerup', e => {
  if (drag && !drag.orbit && drag.moved < 5 && performance.now() - drag.t0 < 500) pickAt(e.clientX, e.clientY);
  drag = null;
});
cv.addEventListener('pointermove', e => {
  if (!drag) return;
  const k = camera.fov * Math.PI / 180 / innerHeight, dx = (e.clientX - drag.x) * k, dy = (e.clientY - drag.y) * k;
  drag.moved += Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
  if (st.map) {                                    // galaxy map: drag pans across the disc
    const m = mapPan(e.clientX - drag.x, e.clientY - drag.y); st.map.c = st.map.c.map((v, i) => v + m[i]);
  } else if (st.ap && !drag.orbit) {              // flying on autopilot: only looking around is allowed
  } else if (drag.orbit && st.cam === 'chase') {          // look around the ship
    st.orbit.yaw -= dx * 2; st.orbit.pitch = Math.max(-1.45, Math.min(1.45, st.orbit.pitch - dy * 2));
  } else if (drag.moved >= 5) {                   // steer: the ship turns exactly as far as the mouse moves
    turn(dx, dy, 0); st.av.yaw = st.av.pitch = 0;
    st.turnIn.yaw += -dx * 40; st.turnIn.pitch += dy * 40;
    cancelAuto(); st.facing = false; st.lock = null;
  }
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
  if (st.map) {                // zoom towards the point under the cursor, which stays put
    const cur = [e.clientX, e.clientY];
    // the point of the disc under the cursor: start from the centre and correct with the real projection
    let P = [...st.map.c];
    for (let k = 0; k < 4; k++) { const sp = project(P); if (!sp) break; const m = mapPan(cur[0] - sp[0], cur[1] - sp[1]); P = P.map((v, i) => v - m[i]); }
    st.map.H = Math.min(400000, Math.max(300, st.map.H * Math.exp(e.deltaY * 0.0015)));
    // then slide the map so that point is back under the cursor
    for (let k = 0; k < 4; k++) { const sp = project(P); if (!sp) break; const m = mapPan(cur[0] - sp[0], cur[1] - sp[1]); st.map.c = st.map.c.map((v, i) => v + m[i]); }
    return;
  }
  if (st.cam === 'chase' && !e.ctrlKey) st.dist = Math.min(3000, Math.max(45, st.dist * Math.exp(e.deltaY * 0.001)));
  else { camera.fov = Math.min(120, Math.max(0.5, camera.fov * Math.exp(e.deltaY * 0.001))); camera.updateProjectionMatrix(); }
}, { passive: true });
addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('input')) return;        // typing in the search box
  const k = e.key.toLowerCase();
  if (st.ap) {                                   // on autopilot the controls are locked; Esc stops it like a left click
    if (k === 'escape') cancelAuto();
    if (k === ' ' || k.startsWith('arrow') || k === '/') e.preventDefault();
    return;
  }
  st.keys.add(k);
  if (k >= '1' && k <= '4') st.thrustI = +k - 1;
  else if (k === ',') st.warpI = Math.max(0, st.warpI - 1);
  else if (k === '.') st.warpI = Math.min(WARP.length - 1, st.warpI + 1);
  else if (k === ' ') { st.paused = !st.paused; e.preventDefault(); }
  else if (k === 'v') st.fx = !st.fx;
  else if (k === 'c') { st.cam = st.cam === 'chase' ? 'cockpit' : 'chase'; st.orbit = { yaw: 0, pitch: 0 }; }
  else if (k === 'o') st.orbit = { yaw: 0, pitch: 0 };
  else if (k === 'b') { cancelAuto(); stopShip(); }
  else if (k === 'y') setMode({ game: 'assist', assist: 'physics', physics: 'game' }[st.mode]);
  else if (k === 't') targetNearestCentre();
  else if (k === 'g') engageAuto();
  else if (k === 'escape') { if (pickEl.style.display !== 'none') closePick(); else if (st.map) toggleMap(); else { cancelAuto(); st.target = null; } }
  else if (k === 'l') {
    cancelAuto();
    ship.light = !ship.light;
    if (ship.light) ship.ldir = forward(); else ship.u = [0, 0, 0];      // dropping out of light speed leaves the ship at rest
  }
  else if (k === 'h') {      // start over: back near Earth, clocks reset
    Object.assign(ship, { x: [...home.pos], u: [0, 0, 0], light: false, tau: 0, t: 0 }); st.brake = false; st.warpI = 0; cancelAuto();
    lookAt(homeHeading());
  }
  else if (k === '-') st.mlim = Math.max(2, st.mlim - 0.5);
  else if (k === '=' || k === '+') st.mlim = Math.min(14, st.mlim + 0.5);
  else if (k === '?') {        // basic → full → hidden → basic
    const h = document.getElementById('help'), m = h.classList;
    if (m.contains('min')) m.remove('min'); else if (m.contains('full')) { m.remove('full'); m.add('min'); } else m.add('full');
    h.querySelector('.hint').textContent = m.contains('min') ? '(? to show)' : m.contains('full') ? '(? to hide)' : '(? for more)';
  }
  else if (k === '/') { e.preventDefault(); qInput.focus(); qInput.select(); }
  else if (k === 'n') { st.facing = !!st.target; cancelAuto(); }
  else if (k === 'u') toggleMap();
  else if (k === 'i') document.getElementById('layers').classList.toggle('open');
  else if (k === 'k') { st.realGlare = !st.realGlare; st.msg = { text: st.realGlare ? 'Real glare: a bright star blacks out the sky, as it would for your eyes' : 'Sky kept visible near bright stars', until: performance.now() + 3000 }; }
  else if (k === 'x') { st.throttle = 0; st.gameL = -Infinity; }
  else if (k === 'z') st.throttle = 1;
  else if (k === 'm') engageAuto(true);
});
addEventListener('keyup', e => st.keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => st.keys.clear());

// ---------- simulation step ----------
// ---------- inputs: keyboard and gamepad ----------
const pad = { prev: [] };
st.fa = st.mode !== 'physics';          // game and assisted flight both keep the nose on the target and brake for you
const MODES = {
  game: 'Game flight: the ship goes where it points · W speeds up, let go to coast, S slows down',
  assist: 'Flight assist: real thrust at the selected g, steered for you so the ship flies where it points',
  physics: 'Pure physics: turning does not change your course · W / S fire the engines',
};
function setMode(m) {
  st.mode = m; st.fa = m !== 'physics'; st.brake = false; st.lock = null;
  if (m === 'game') st.gameL = -Infinity; else st.throttle = 0;
  st.msg = { text: MODES[m] + ' (Y: change)', until: performance.now() + 3500 };
}
const stopShip = () => { if (st.mode === 'game') st.gameL = -Infinity; else if (st.fa) st.throttle = 0; else st.brake = !ship.light && Math.hypot(...ship.u) > 0; };
function readInputs() {
  const k = st.keys;
  const inp = {
    yaw: (k.has('arrowleft') ? 1 : 0) - (k.has('arrowright') ? 1 : 0),
    pitch: (k.has('arrowup') ? 1 : 0) - (k.has('arrowdown') ? 1 : 0),
    roll: (k.has('q') ? 1 : 0) - (k.has('e') ? 1 : 0),
    main: k.has('w') ? 1 : 0, reverse: k.has('s') ? 1 : 0,
    sx: (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0), sy: (k.has('r') ? 1 : 0) - (k.has('f') ? 1 : 0),
  };
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g && g.connected) : null;
  if (gp) {
    const dz = v => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88), ax = i => dz(gp.axes[i] || 0), bt = i => gp.buttons[i] || { value: 0, pressed: false };
    inp.yaw += -ax(0); inp.pitch += -ax(1); inp.sx += ax(2); inp.sy += -ax(3);
    inp.roll += (bt(4).pressed ? 1 : 0) - (bt(5).pressed ? 1 : 0);
    inp.main = Math.max(inp.main, bt(7).value); inp.reverse = Math.max(inp.reverse, bt(6).value);
    const edge = i => bt(i).pressed && !pad.prev[i];
    if (st.ap) {                                 // locked on autopilot: only B, to stop it
      if (edge(1)) cancelAuto();
      pad.prev = gp.buttons.map(b => b.pressed);
      for (const a of ['yaw', 'pitch', 'roll', 'sx', 'sy', 'main', 'reverse']) inp[a] = 0;
      return inp;
    }
    if (edge(0)) engageAuto();                   // A: autopilot to the target
    if (edge(1)) { cancelAuto(); stopShip(); }   // B: stop
    if (edge(2)) targetNearestCentre();          // X: target what's in the middle
    if (edge(3)) st.cam = st.cam === 'chase' ? 'cockpit' : 'chase';     // Y: camera
    if (edge(12)) st.warpI = Math.min(WARP.length - 1, st.warpI + 1);   // d-pad up / down: fast-forward
    if (edge(13)) st.warpI = Math.max(0, st.warpI - 1);
    pad.prev = gp.buttons.map(b => b.pressed);
    st.gamepad = gp.id;
  } else st.gamepad = null;
  for (const a of ['yaw', 'pitch', 'roll', 'sx', 'sy']) inp[a] = Math.max(-1, Math.min(1, inp[a]));
  return inp;
}

// rotation with inertia: input accelerates the turn, and with no input the RCS damps it out ("flight assist")
const ROT = { acc: 9, max: 1.1, maxRoll: 1.6, damp: 12 };
function rotate(inp, dtReal) {
  const av = st.av;
  for (const [a, max] of [['yaw', ROT.max], ['pitch', ROT.max], ['roll', ROT.maxRoll]]) {
    const want = inp[a] * max;
    const rate = inp[a] ? ROT.acc : ROT.damp;
    const dv = want - av[a];
    av[a] += Math.sign(dv) * Math.min(Math.abs(dv), rate * dtReal);
  }
  if (av.yaw || av.pitch || av.roll) turn(av.yaw * dtReal, -av.pitch * dtReal, av.roll * dtReal);
  st.turnIn.yaw += av.yaw / ROT.max; st.turnIn.pitch += av.pitch / ROT.max; st.turnIn.roll += av.roll / ROT.maxRoll;
}

// Flight assist: the throttle sets a speed along the nose, and the engines (up to the selected g, in any
// direction) steer the velocity to it, cancelling drift. With a target ahead, the speed is capped so the ship
// can still stop in front of it; for a planet or moon, speeds are taken relative to that body.
// Arriving slowly: fast-forward eases off near a target so its approach plays out over several seconds.
// The cap limits how fast the distance to it shrinks, i.e. how fast it grows on screen: quickly while it is
// still a point of light (×20 a second), then gently once it shows a disc (about ×2 a second).
function approachK(d, T) {          // e-folds of distance per real second allowed at this distance
  const rEff = Math.max(T.r || 0, T.stop / 6);
  const px = rEff / d / (camera.fov * Math.PI / 180 / innerHeight);       // its apparent radius in pixels
  const f = THREE.MathUtils.clamp(Math.log(px / 0.3) / Math.log(10), 0, 1);
  return Math.exp(Math.log(3) * (1 - f) + Math.log(0.7) * f);
}
function approachWarp(d, T, u) {
  const ul = Math.hypot(...u);
  if (!(ul > 0) || !(d > 0)) return Infinity;
  return Math.max(1, approachK(d, T) * d * P.YEAR_S / ul);
}

// ---------- game flight (the default) ----------
// The ship goes exactly where it points, at the speed you set: no thrust, no drift. Speed is set as how far
// you travel each real second, from 300 m/s to 20,000 light-years. Up to ~70% of light speed that is the
// ship's real speed in real time; beyond it the ship's speed creeps up towards c (so the relativistic view
// stays readable) and the rest is fast-forward. Both clocks run honestly either way.
const GAME = { min: -6, max: Math.log10(MAX_LY_PER_S * P.YEAR_S), up: 1, upFast: 3, coast: 0.08, down: 2.5 };
const gameU = A => (A <= 1 ? A : 1 + 0.25 * Math.log10(A));      // proper speed (γv, in c) for a travel rate
function gameFlight(inp, dtReal, auto = false) {
  const k = st.keys;
  let L = st.gameL;
  if (!auto) {        // W ×10 a second (Shift ×1000), S slows fast, let go and it slowly coasts down
    const upIn = Math.max(inp.main || 0, k.has('shift') ? 1 : 0);
    if (upIn > 0) L = Math.max(L, GAME.min) + (k.has('shift') ? GAME.upFast : GAME.up) * upIn * dtReal;
    else if (inp.reverse || k.has('control')) L -= GAME.down * dtReal;
    else L -= GAME.coast * dtReal;
    if (L < GAME.min) L = -Infinity;
    st.gameL = L = Math.min(L, GAME.max);
  }
  let A = Number.isFinite(L) ? 10 ** L : 0;                       // light-seconds per real second
  const f = forward(), right = new THREE.Vector3(1, 0, 0).applyQuaternion(shipQ), up = new THREE.Vector3(0, 1, 0).applyQuaternion(shipQ);
  const T = targetInfo(st.target), key = st.target ? JSON.stringify(st.target) : null;
  const frame = T && st.target.kind === 'body' && st.target.name !== 'Sun' ? solar.velAt(st.target.name, utNow(ship)) : [0, 0, 0];
  st.arriving = false;
  if (T && st.arrivedAt !== key && A > 0) {                        // heading for the target: ease in and stop in front of it
    const r = T.pos.map((v, i) => v - ship.x[i]), d = Math.hypot(...r), c = (r[0] * f[0] + r[1] * f[1] + r[2] * f[2]) / d, rem = d - T.stop;
    if (rem > 0 && (c > 0.97 || auto)) {
      const cap = approachK(d, T) * (rem + 0.3 * T.stop) * P.YEAR_S;
      if (cap < A) { A = cap; st.arriving = true; }
      if (A * dtReal >= rem * P.YEAR_S) {                       // this frame reaches the parking point: stop there
        ship.x = T.pos.map((v, i) => v - r[i] / d * T.stop); ship.u = [...frame];
        st.gameL = -Infinity; st.arrivedAt = key; st.arriving = false; st.firing = 0; st.uSet = 0; st.gameA = 0; st.throttle = 0;
        st.msg = { text: `Arrived at ${T.name} · free to fly around it now`, until: performance.now() + 3000 };
        return true;
      }
    }
  }
  const u = gameU(A), side = Math.max(u * 0.3, 1e-6);
  const sx = auto ? 0 : inp.sx || 0, sy = auto ? 0 : inp.sy || 0;
  ship.u = [0, 1, 2].map(i => frame[i] + f[i] * u + (right.getComponent(i) * sx + up.getComponent(i) * sy) * side);
  const w = A > 0 ? Math.max(1, A / u) : WARP[st.warpI];          // fast-forward: whatever the ship's speed can't cover
  st.warpEff = w; st.uSet = u; st.gameA = A;
  st.throttle = Number.isFinite(st.gameL) ? (st.gameL - GAME.min) / (GAME.max - GAME.min) : 0;
  st.firing = auto ? (A > 0 ? 1 : 0) : inp.main ? 1 : inp.reverse ? -1 : 0;
  st.strafe = { x: sx, y: sy };
  P.step(ship, 0, f, dtReal * w / P.YEAR_S);
  return false;
}
function gameAutopilot(dtReal) {
  const T = targetInfo(st.ap.t);
  if (!T) { st.ap = null; return; }
  const r = T.pos.map((v, i) => v - ship.x[i]), d = Math.hypot(...r);
  if (st.ap.phase === 'turn') {
    st.warpEff = 0; st.firing = 0;
    if (slewToward(r.map(v => v / d), dtReal, 1.6) < 0.003) { st.ap.phase = 'go'; st.gameL = Math.max(st.gameL, GAME.min); }
    return;
  }
  slewToward(r.map(v => v / d), dtReal, 1);
  // cruise at a speed fixed at the start, so the trip takes about 8 seconds (speeding up ×10^5 a second);
  // the approach eases off by itself
  if (st.ap.Lc === undefined) st.ap.Lc = Math.min(GAME.max, Math.log10(Math.max(1e-6, (d - T.stop) * P.YEAR_S / 8)));
  st.gameL = Math.min(st.ap.Lc, Math.max(st.gameL, GAME.min) + 5 * dtReal);
  if (gameFlight({}, dtReal, true)) { st.ap = null; st.warpI = 0; lookAt(T.pos.map((v, i) => v - ship.x[i])); }
}
const uFromThrottle = t => (t <= 0 ? 0 : Math.pow(10, -6 + 10 * t));      // proper speed in c: 0.3 km/s … γ ≈ 10,000
function assist(inp, dtReal, aLevel) {
  const f = forward(), right = new THREE.Vector3(1, 0, 0).applyQuaternion(shipQ), up = new THREE.Vector3(0, 1, 0).applyQuaternion(shipQ);
  const uThrottle = uFromThrottle(st.throttle);
  const T = targetInfo(st.target);
  const frame = T && st.target.kind === 'body' && st.target.name !== 'Sun' ? solar.velAt(st.target.name, utNow(ship)) : [0, 0, 0];
  // the velocity wanted right now; recomputed every step, since the distance to a target shrinks as we go
  const brakeCurve = dist => Math.sinh(Math.acosh(1 + aLevel * Math.max(dist, 0) * 0.7));   // fastest speed we can still stop from
  const key = st.target ? JSON.stringify(st.target) : null;
  if (st.lock && st.lock !== key) st.lock = null;
  const wanted = () => {
    let uSet = uThrottle, arriving = false, rem = Infinity, want = null;
    if (T) {
      const r = T.pos.map((v, i) => v - ship.x[i]), d = Math.hypot(...r), c = (r[0] * f[0] + r[1] * f[1] + r[2] * f[2]) / d;
      rem = d - T.stop;
      if (st.lock === key) {
        // locked on for arrival: steer the velocity to the parking point, whichever way the nose points
        uSet = brakeCurve(Math.abs(rem));
        want = [0, 1, 2].map(i => frame[i] + r[i] / d * Math.sign(rem) * uSet);
        arriving = true;
      } else if (st.arrivedAt !== key && c > 0.9 && brakeCurve(rem) < uSet) {   // heading for it faster than we could stop: lock on
        st.lock = key; uSet = brakeCurve(rem); arriving = true;
      }
    }
    if (!want) {
      const side = Math.max(uSet * 0.3, 1e-6);
      want = [0, 1, 2].map(i => frame[i] + f[i] * uSet + (right.getComponent(i) * inp.sx + up.getComponent(i) * inp.sy) * side);
    }
    return { want, uSet, arriving, rem };
  };
  let wf = WARP[st.warpI];
  // speeding up or slowing down: time runs faster until the speed has caught up with the throttle, so the
  // change shows within a second or two (at 1 g, real time, it would take days to notice)
  st.autoFF = false;
  if (!(T && st.lock === key)) {
    const gap = Math.abs(Math.asinh(uThrottle) - P.rapidityOf(ship.u.map((v, i) => v - frame[i])));
    const auto = gap / aLevel * P.YEAR_S / 2.5;          // the speed closes on the throttle over a few seconds
    if (auto > wf * 1.5) { wf = auto; st.autoFF = true; }
  }
  wf = Math.min(wf, MAX_LY_PER_S * P.YEAR_S / P.gammaOf(ship.u));
  if (T && st.lock === key) wf = Math.min(wf, approachWarp(Math.hypot(...T.pos.map((v, i) => v - ship.x[i])), T, ship.u.map((v, i) => v - frame[i])));
  const dt = dtReal * wf / P.YEAR_S;
  const tEnd = ship.t + MAX_LY_PER_S * dtReal;
  let rem = dt, push = [0, 0, 0], used = 0, w = wanted();
  for (let i = 0; i < 200 && rem > 0 && ship.t < tEnd; i++) {
    w = wanted();
    const e = w.want.map((v, j) => v - ship.u[j]);
    // the size of the change still needed, as a rapidity (what thrust adds up): the relative speed of
    // "now" and "wanted", from γ_rel = γ γw − u·uw
    const gw = P.gammaOf(w.want), g = P.gammaOf(ship.u);
    const em = Math.hypot(...e) < 1e-15 ? 0 : Math.acosh(Math.max(1, g * gw - (ship.u[0] * w.want[0] + ship.u[1] * w.want[1] + ship.u[2] * w.want[2])));
    // short enough steps: the speed error closes gradually, and near a target we never jump past it
    let h = Math.min(rem, (tEnd - ship.t) / P.gammaOf(ship.u));
    if (em > 1e-12) h = Math.min(h, Math.max(0.25 * em / aLevel, 1e-14));
    const ul = Math.hypot(...ship.u);
    if (w.arriving && ul > 0) h = Math.min(h, Math.max(0.2 * Math.abs(w.rem) / ul, 1e-14));
    // arrived: within half a stopping distance of the parking point, nearly at rest relative to it
    if (w.arriving && T && Math.abs(w.rem) < T.stop * 0.5 && P.rapidityOf(ship.u.map((v, j) => v - frame[j])) < 1e-5) {
      ship.u = [...frame]; st.throttle = 0; w.uSet = 0; st.lock = null;
      st.arrivedAt = key;                      // arrived: no more slowing for this target, fly freely around it
      st.msg = { text: `Arrived at ${T.name} · free to fly around it now`, until: performance.now() + 3500 };
      rem = 0; break;
    }
    if (em < 1e-12) P.step(ship, 0, f, h);
    else {
      const el = Math.hypot(...e), a = Math.min(aLevel, em / h), n = e.map(v => v / el);
      P.step(ship, a, n, h);
      push = push.map((v, j) => v + n[j] * a * h);
    }
    used += h; rem -= h;
  }
  st.uSet = w.uSet; st.arriving = w.arriving;
  st.warpEff = used * P.YEAR_S / dtReal;
  // what the engines did, for the plume and thrusters
  const pm = Math.hypot(...push), avg = used > 0 ? pm / used / aLevel : 0;
  const fwd = pm > 0 ? (push[0] * f[0] + push[1] * f[1] + push[2] * f[2]) / pm : 0;
  st.firing = avg < 0.02 ? 0 : fwd > 0.3 ? Math.min(1, avg) : fwd < -0.3 ? -1 : 0;
  st.strafe = pm > 0 && Math.abs(fwd) < 0.9 ? { x: Math.sign(push[0] * right.x + push[1] * right.y + push[2] * right.z), y: Math.sign(push[0] * up.x + push[1] * up.y + push[2] * up.z) } : { x: inp.sx, y: inp.sy };
  // how long until the set speed is reached at this engine power (ship time)
  const gap = Math.abs(Math.asinh(w.uSet) - P.rapidityOf(ship.u.map((v, j) => v - frame[j])));
  st.reachIn = gap > 1e-3 ? gap / aLevel : 0;
}

function simulate(dtReal) {
  const k = st.keys, inp = readInputs();
  if (st.ap && !ship.light) {                       // autopilot: controls locked, it flies the ship
    rotate({ yaw: 0, pitch: 0, roll: 0 }, dtReal);
    if (!st.paused) { st.throttle = 0; autopilot(dtReal); }
    return;
  }
  if (st.fa && st.mode !== 'game' && !ship.light) {   // in assist, W / S set the speed
    st.throttle = Math.max(0, Math.min(1, st.throttle + (inp.main - inp.reverse) * 0.1 * dtReal));   // W / S, or the triggers: ×10 in speed per second held
    // let go of W and the ship coasts on, slowly losing speed: the set speed drifts down (×0.83 a second)
    if (!inp.main && !k.has('shift')) st.throttle = Math.max(0, st.throttle - 0.008 * dtReal);
    inp.main = 0; inp.reverse = 0;
  }
  // throttle: Shift up, Ctrl down, X cut, Z full; it stays where you leave it
  if (k.has('shift')) st.throttle = Math.min(1, st.throttle + 0.7 * dtReal);
  if (k.has('control')) st.throttle = Math.max(0, st.throttle - 0.7 * dtReal);
  const manual = inp.yaw || inp.pitch || inp.roll || inp.main || inp.reverse || inp.sx || inp.sy || (st.fa && (k.has('w') || k.has('s')));
  if (manual) { cancelAuto(); st.facing = false; st.lock = null; }
  rotate(inp, dtReal);
  if (st.ap && !ship.light && !st.paused) { st.throttle = 0; autopilot(dtReal); return; }
  if (st.facing) {
    const T = targetInfo(st.target);
    if (!T) st.facing = false;
    else { const r = T.pos.map((v, i) => v - ship.x[i]), d = Math.hypot(...r); if (slewToward(r.map(v => v / d), dtReal, 1.6) < 1e-4) st.facing = false; }
  }
  if (st.mode === 'game' && !ship.light) {
    if (st.paused) { st.firing = 0; return; }
    gameFlight(inp, dtReal);
    return;
  }
  // braking turns the ship tail-first, then fires the main engine
  if (st.brake && !ship.light) {
    const ul = Math.hypot(...ship.u);
    if (ul === 0) st.brake = false;
    else st.brakeAligned = slewToward(ship.u.map(v => -v / ul), dtReal) <= 0.035;
  }
  if (st.fa && !ship.light && !st.brake) {
    if (st.paused) { st.firing = 0; return; }
    assist(inp, dtReal, THRUST[st.thrustI] * P.G);
    return;
  }
  const mainFrac = Math.max(inp.main, st.throttle);
  st.firing = ship.light || st.paused ? 0 : st.brake ? (st.brakeAligned ? 1 : 0) : mainFrac > 0 ? mainFrac : inp.reverse > 0 ? -inp.reverse : 0;
  st.strafe = { x: inp.sx, y: inp.sy };
  if (st.paused) return;
  // Earth years per ship year is γ (∞ in light-speed mode, where the fast-forward runs on Earth time instead)
  const ratio = ship.light ? 1 : P.gammaOf(ship.u);
  const warp = Math.min(WARP[st.warpI], MAX_LY_PER_S * P.YEAR_S / ratio);
  st.warpEff = warp;
  const dt = dtReal * warp / P.YEAR_S;
  if (ship.light) { ship.ldir = forward(); P.stepLight(ship, ship.ldir, Math.min(dt, MAX_LY_PER_S * dtReal)); return; }
  const aLevel = THRUST[st.thrustI] * P.G, f = forward();
  // the engines' combined push: main engine (or nose thrusters) along the axis, RCS sideways at 0.2 g
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(shipQ), up = new THREE.Vector3(0, 1, 0).applyQuaternion(shipQ);
  const along = (mainFrac - inp.reverse) * aLevel, rcs = 0.2 * P.G;
  const A = [0, 1, 2].map(i => f[i] * along + (right.getComponent(i) * inp.sx + up.getComponent(i) * inp.sy) * rcs);
  const aMag = Math.hypot(...A), n = aMag > 0 ? A.map(v => v / aMag) : f;
  // advance in chunks, so speed gained during this frame also counts against the Earth-time limit
  const tEnd = ship.t + MAX_LY_PER_S * dtReal;
  let rem = dt;
  for (let i = 0; i < 64 && rem > 0 && ship.t < tEnd; i++) {
    const g = P.gammaOf(ship.u);
    const h = Math.min(rem, (tEnd - ship.t) / g, 1 / Math.max(aLevel, aMag));     // rapidity changes by at most 1 per chunk
    rem -= h;
    if (st.brake) {
      const ul = Math.hypot(...ship.u);
      if (ul === 0) { st.brake = false; P.step(ship, 0, f, h); continue; }
      if (!st.brakeAligned) { P.step(ship, 0, f, h); continue; }     // still turning around
      if (P.step(ship, aLevel, ship.u.map(v => -v / ul), h, true)) st.brake = false;
    } else P.step(ship, aMag, n, h);
  }
}

// Turn the ship towards a direction at the RCS rate; returns the angle still to go (radians).
function slewToward(dir, dtReal, rate = 1.4) {
  const want = new THREE.Vector3(...dir), f = new THREE.Vector3(...forward());
  const ang = f.angleTo(want);
  if (ang > 1e-4) {
    const axis = new THREE.Vector3().crossVectors(f, want);
    if (axis.lengthSq() < 1e-12) axis.set(0, 1, 0).applyQuaternion(shipQ);
    axis.normalize();
    shipQ.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, Math.min(ang, rate * dtReal))).normalize();
    const local = axis.clone().applyQuaternion(shipQ.clone().invert());
    if (ang > 0.01) { st.turnIn.yaw += local.y * 2; st.turnIn.pitch += local.x * 2; }
  }
  return Math.max(0, ang - rate * dtReal);
}

// ---------- targets, autopilot, collisions ----------
const KM = 1000 / P.LY_M;
function targetInfo(t) {
  if (!t) return null;
  if (t.kind === 'body') {
    const b = solar.bodies.find(x => x.name === t.name);
    const r = t.name === 'Sun' ? radius[SUN_I] : b.r;
    return { name: t.name, pos: b.pos, r, stop: Math.max(r * (t.name === 'Sun' ? 6 : 4), 2000 * KM), body: t.name !== 'Sun' };
  }
  if (t.kind === 'gobj') {
    const it = galaxy.layers[t.layer].items[t.i], pos = it.slice(1, 4);
    const cat = String(it[0]).replace(/_/g, ' ').trim(), nm = t.layer === 'clusters' && it[7] ? `${it[7]} · ${cat}` : cat;
    if (t.layer === 'blackholes') {
      const rs = 2953 * it[4] / P.LY_M;                                    // event horizon (Schwarzschild radius)
      return { name: nm, pos, r: rs, stop: Math.max(rs * 1000, 20 * P.AU_LY), gobj: t };
    }
    if (t.layer === 'galaxies') return { name: nm, pos, r: 0, stop: it[4] * 1.6, gobj: t };
    if (t.layer === 'hii') return { name: nm.split(';').pop().trim(), pos, r: 0, stop: Math.max(it[4] * 2.5, 1), gobj: t };
    const r = t.layer === 'clusters' ? it[4] : t.layer === 'pulsars' ? 10000 / P.LY_M : t.layer === 'masers' ? 0 : 50 * 7.3535e-8;
    const stop = t.layer === 'clusters' ? Math.max(it[4] * 2.5, 1) : t.layer === 'masers' ? 2 : t.layer === 'pulsars' ? P.AU_LY : 30 * P.AU_LY;
    return { name: nm, pos, r: t.layer === 'clusters' ? 0 : r, stop, gobj: t };
  }
  if (t.kind === 'gaia') {
    const s = gaia && gaia.star(t.key);
    if (!s) return null;
    return { name: gaia.name(t.key), pos: s.pos, r: s.r, stop: s.r > 0 ? s.r * 6 : 50 * P.AU_LY, gaia: true };
  }
  const i = t.i, nm = names.get(i), r = radius[i];
  const pos = [S.hi[i * 3] + S.lo[i * 3], S.hi[i * 3 + 1] + S.lo[i * 3 + 1], S.hi[i * 3 + 2] + S.lo[i * 3 + 2]];
  const name = nm ? (nm.name || nm.des) : ids[i * 2] ? `HIP ${ids[i * 2]}` : `HD ${ids[i * 2 + 1]}`;
  return { name, pos, r, stop: r > 0 ? r * 6 : 50 * P.AU_LY };
}
function setTarget(t) { st.target = t; cancelAuto(); st.arrivedAt = null; }
function cancelAuto() { if (st.ap) { st.ap = null; st.keys.clear(); st.msg = { text: 'Autopilot stopped: you have the controls', until: performance.now() + 2000 }; } }
function engageAuto(matchOnly = false) {
  st.arrivedAt = null;
  const T = targetInfo(st.target);
  if (!T) { st.msg = { text: 'No target: click a name, or press T to pick what is in the middle of the screen', until: performance.now() + 3500 }; return; }
  if (ship.light) { ship.light = false; ship.u = [0, 0, 0]; }
  st.brake = false;
  const d = Math.hypot(...T.pos.map((v, i) => v - ship.x[i])) - T.stop;
  if (d < T.stop * 0.2 && !matchOnly) { st.msg = { text: `Already at ${T.name}`, until: performance.now() + 2000 }; return; }
  if (st.mode === 'game') {
    if (matchOnly) { st.gameL = -Infinity; st.msg = { text: `Moving with ${T.name}`, until: performance.now() + 2000 }; return; }
    st.ap = { t: st.target, phase: 'turn', game: true };
    return;
  }
  const a = THRUST[st.thrustI] * P.G, trip = P.flipTrip(d, a);
  // pick a fast-forward so the trip takes about 12 seconds of real time
  // moving relative to the target (for a planet or moon, its own orbital velocity counts)? then first stop relative to it
  const tv = st.target.kind === 'body' && st.target.name !== 'Sun' ? solar.velAt(st.target.name, utNow(ship)) : [0, 0, 0];
  const relMoving = Math.hypot(...ship.u.map((v, i) => v - tv[i])) > 1e-9;
  if (matchOnly && !relMoving) { st.msg = { text: `Already moving with ${T.name}`, until: performance.now() + 2000 }; return; }
  // with flight assist the ship keeps its nose on the target and brakes with its forward retro-rockets;
  // without it, it flips round and brakes with the main engine, as a real spacecraft would
  st.ap = { t: st.target, phase: relMoving ? (st.fa ? 'brake' : 'flip') : 'turn', stopFirst: relMoving, matchOnly, retro: st.fa,
            warp: Math.min(1e10, Math.max(1, trip.tau * P.YEAR_S / 12)), tries: 0, trip };
}
function autopilot(dtReal) {
  if (st.ap.game) return gameAutopilot(dtReal);
  const T0 = targetInfo(st.ap.t);
  if (!T0) { st.ap = null; return; }
  // Fly in the target's own frame: a planet or moon moves (the Moon at ~30 km/s round the Sun), and the ship
  // has to match its velocity. Planet speeds are ~1e-4 c, so subtracting velocities is accurate here.
  const moving = st.ap.t.kind === 'body' && st.ap.t.name !== 'Sun';
  const ut = utNow(ship), tp = moving ? solar.posAt(st.ap.t.name, ut) : T0.pos, tv = moving ? solar.velAt(st.ap.t.name, ut) : [0, 0, 0];
  const real = ship;
  const rel = { x: real.x.map((v, i) => v - tp[i]), u: real.u.map((v, i) => v - tv[i]), tau: real.tau, t: real.t, light: false };
  const T = { ...T0, pos: [0, 0, 0] };
  autopilotIn(rel, T, dtReal);
  const tp1 = moving ? solar.posAt(st.ap?.t.name ?? T0.name, utNow(rel)) : tp;
  real.x = rel.x.map((v, i) => v + tp1[i]);
  real.u = rel.u.map((v, i) => v + tv[i]);
  real.tau = rel.tau; real.t = rel.t;
}
function autopilotIn(ship, T, dtReal) {
  const a = THRUST[st.thrustI] * P.G;
  const relOf = () => T.pos.map((v, i) => v - ship.x[i]);
  const ap = st.ap;
  st.firing = 0;
  if (ap.phase === 'turn' || ap.phase === 'flip') {            // turning happens with time held still
    const ul = Math.hypot(...ship.u);
    if (ap.phase === 'flip' && ul === 0) { ap.phase = 'turn'; return; }
    const r = relOf(), d = Math.hypot(...r);
    const want = ap.phase === 'turn' ? r.map(v => v / d) : ship.u.map(v => -v / ul);
    if (slewToward(want, dtReal, 1.6) < 0.003) ap.phase = ap.phase === 'turn' ? 'burn' : 'brake';
    st.warpEff = 0;
    return;
  }
  const g0 = P.gammaOf(ship.u), warp = Math.min(ap.warp, MAX_LY_PER_S * P.YEAR_S / g0, approachWarp(Math.hypot(...relOf()), T, ship.u));
  st.warpEff = warp;
  const tEnd = ship.t + MAX_LY_PER_S * dtReal;
  let rem = dtReal * warp / P.YEAR_S;
  st.firing = 1;
  if (ap.phase === 'burn') {
    for (let k = 0; k < 64 && rem > 0 && ship.t < tEnd; k++) {
      const r = relOf(), d = Math.hypot(...r), n = r.map(v => v / d);
      slewToward(n, 0.05, 1);
      const h = Math.min(rem, (tEnd - ship.t) / P.gammaOf(ship.u), 1 / a);
      // flip when the distance left equals the distance needed to stop: (cosh φ − 1) / a
      const left = s => Math.hypot(...T.pos.map((v, i) => v - s.x[i])) - T.stop - (Math.cosh(P.rapidityOf(s.u)) - 1) / a;
      const save = JSON.parse(JSON.stringify(ship));
      P.step(ship, a, n, h);
      if (left(ship) <= 0) {
        let lo = 0, hi = h;
        for (let it = 0; it < 40; it++) {
          const mid = (lo + hi) / 2; Object.assign(ship, JSON.parse(JSON.stringify(save))); P.step(ship, a, n, mid);
          if (left(ship) > 0) lo = mid; else hi = mid;
        }
        Object.assign(ship, JSON.parse(JSON.stringify(save))); P.step(ship, a, n, lo);
        ap.phase = ap.retro ? 'brake' : 'flip';
        return;
      }
      rem -= h;
    }
    return;
  }
  // brake: thrust against the velocity until the ship is at rest — main engine after a flip, or the
  // retro-rockets with the nose still on the target
  if (ap.retro) st.firing = -1;
  for (let k = 0; k < 64 && rem > 0 && ship.t < tEnd; k++) {
    const ul = Math.hypot(...ship.u);
    if (ul === 0) break;
    const h = Math.min(rem, (tEnd - ship.t) / P.gammaOf(ship.u), 1 / a);
    const n = ship.u.map(v => -v / ul);
    if (ap.retro) { const r = relOf(), d = Math.hypot(...r); if (d > 0) slewToward(r.map(v => v / d), 0.05, 1); }
    else slewToward(n, 0.05, 1);
    if (P.step(ship, a, n, h, true)) break;
    rem -= h;
  }
  if (Math.hypot(...ship.u) === 0) {
    const d = Math.hypot(...relOf()), err = Math.abs(d - T.stop);
    if (ap.stopFirst && ap.matchOnly) { st.ap = null; st.msg = { text: `Matched speed with ${T.name}`, until: performance.now() + 2500 }; return; }
    if (ap.stopFirst) { ap.stopFirst = false; ap.phase = 'turn'; return; }
    if (err < 0.25 * T.stop || ++ap.tries > 4) {
      st.ap = null; st.warpI = 0; st.arrivedAt = JSON.stringify(st.target);
      st.msg = { text: `Arrived at ${T.name}`, until: performance.now() + 3000 };
      lookAt(relOf());
    } else ap.phase = 'turn';
  }
}
function collide(prev) {
  const hit = (pos, r, name, vel = () => [0, 0, 0]) => {
    if (!(r > 0)) return false;
    // check the whole path flown this frame, not just where it ended: at high fast-forward a frame can be
    // longer than the body is wide
    const a = prev.map((v, i) => v - pos[i]), b = ship.x.map((v, i) => v - pos[i]), dv = b.map((v, i) => v - a[i]);
    const A = dv[0] * dv[0] + dv[1] * dv[1] + dv[2] * dv[2], B = 2 * (a[0] * dv[0] + a[1] * dv[1] + a[2] * dv[2]);
    const C = a[0] * a[0] + a[1] * a[1] + a[2] * a[2] - r * r * 1.004;
    let tHit = -1;
    if (Math.hypot(...b) < r * 1.002) tHit = 1;
    if (A > 0 && C > 0) { const disc = B * B - 4 * A * C; if (disc >= 0) { const t = (-B - Math.sqrt(disc)) / (2 * A); if (t >= 0 && t <= 1) tHit = t; } }
    if (tHit < 0) return false;
    const at = a.map((v, i) => v + dv[i] * tHit), d = Math.hypot(...at);
    const n = d > 0 ? at.map(v => v / d) : forward().map(v => -v);
    ship.x = pos.map((v, i) => v + n[i] * r * 1.03); ship.u = [...vel()]; ship.light = false;      // left resting on it, moving with it
    st.brake = false; st.ap = null; st.gameL = -Infinity;
    st.msg = { text: `Stopped at the surface of ${name}`, until: performance.now() + 3000 };
    return true;
  };
  // the Solar System only matters near the Sun; a body's velocity is worked out only if we actually hit it
  if (Math.hypot(...ship.x) < 0.1 || Math.hypot(...prev) < 0.1)
    for (const b of solar.bodies) if (hit(b.pos, b.name === 'Sun' ? radius[SUN_I] : b.r, b.name, () => (b.name === 'Sun' ? [0, 0, 0] : solar.velAt(b.name, utNow(ship))))) return;
  for (const i of discList) { if (i === SUN_I) continue; const s = starOf(i); if (s && hit(s.pos, s.r, targetInfo(starTarget(i)).name)) return; }
}
// screen position even when off-screen or behind (for the edge arrow)
function screenRaw(rel, view) {
  const d = Math.hypot(...rel); if (!(d > 0)) return null;
  let n = rel.map(v => v / d);
  if (view.phi > 0) {
    const c = n[0] * view.dir[0] + n[1] * view.dir[1] + n[2] * view.dir[2], ab = P.aberrate(c, view.phi);
    const perp = n.map((v, i) => v - c * view.dir[i]), pl = Math.hypot(...perp), s2 = Math.sqrt(Math.max(0, 1 - ab.c * ab.c));
    n = pl > 1e-12 ? view.dir.map((v, i) => ab.c * v + s2 * perp[i] / pl) : view.dir.map(v => (c > 0 ? v : -v));
  }
  const v = new THREE.Vector3(...n).applyMatrix4(camera.matrixWorldInverse);
  return { x: v.x, y: v.y, z: v.z };
}
function targetNearestCentre() {
  const view = viewState(), cx = innerWidth / 2, cy = innerHeight / 2;
  let best = null, bd = Math.min(innerWidth, innerHeight) * 0.35;
  const consider = (t, rel) => { const s = screenOf(rel, view); if (!s) return; const d = Math.hypot(s[0] - cx, s[1] - cy); if (d < bd) { bd = d; best = t; } };
  if (Math.hypot(...ship.x) < 0.05) for (const b of solar.bodies) consider({ kind: 'body', name: b.name }, b.pos.map((v, i) => v - ship.x[i]));
  for (const i of labelled.concat(discList)) { const s = starOf(i); if (s) consider(starTarget(i), s.pos.map((v, j) => v - ship.x[j])); }
  if (best) setTarget(best); else st.msg = { text: 'Nothing near the middle of the screen to target', until: performance.now() + 2000 };
}
// how long the autopilot would take at the current thrust (accelerate, flip, brake), on both clocks
function eta(T) {
  const d = Math.hypot(...T.pos.map((v, i) => v - ship.x[i])) - T.stop;
  if (d <= T.stop * 0.05) return 'you are here';
  const trip = P.flipTrip(d, THRUST[st.thrustI] * P.G);
  return Math.abs(trip.t - trip.tau) / trip.tau < 0.01 ? `${fmtDur(trip.tau)} at ${THRUST[st.thrustI]} g`
    : `${fmtDur(trip.tau)} on board, ${fmtDur(trip.t)} on Earth at ${THRUST[st.thrustI]} g`;
}
const tmark = document.getElementById('tmark');
function drawTarget(view) {
  const T = targetInfo(st.target);
  if (!T) { tmark.style.display = 'none'; return; }
  const rel = T.pos.map((v, i) => v - ship.x[i]), d = Math.hypot(...rel);
  const r = screenRaw(rel, view);
  const p = new THREE.Vector3(r.x, r.y, r.z).applyMatrix4(camera.projectionMatrix);
  let x = (p.x + 1) / 2 * innerWidth, y = (1 - p.y) / 2 * innerHeight, edge = false;
  if (r.z > 0 || x < 30 || x > innerWidth - 30 || y < 70 || y > innerHeight - 30) {
    // off screen: pin to the edge in its direction
    let dx = r.x, dy = -r.y; if (r.z > 0 && Math.hypot(dx, dy) < 1e-9) dy = 1;
    const k = Math.min((innerWidth / 2 - 40) / Math.max(Math.abs(dx), 1e-9), (innerHeight / 2 - (dy < 0 ? 80 : 40)) / Math.max(Math.abs(dy), 1e-9));
    x = innerWidth / 2 + dx * k; y = innerHeight / 2 + dy * k; edge = Math.atan2(dy, dx);
  }
  let lit = '';
  if (T.body) {
    const toSun = T.pos.map(v => -v), toShip = rel.map(v => -v);
    const c = (toSun[0] * toShip[0] + toSun[1] * toShip[1] + toSun[2] * toShip[2]) / (Math.hypot(...toSun) * Math.hypot(...toShip));
    lit = ` · ${Math.round((1 + c) / 2 * 100)}% of its face lit`;
  }
  const ap = st.ap ? { turn: 'turning towards it', go: st.arriving ? 'slowing for arrival' : 'flying there', burn: 'accelerating', flip: 'turning round to brake', brake: 'braking' }[st.ap.phase] : null;
  tmark.style.display = ''; tmark.style.left = x + 'px'; tmark.style.top = y + 'px';
  tmark.className = edge === false ? '' : 'edge';
  tmark.querySelector('.arrow').style.transform = edge === false ? '' : `rotate(${edge}rad)`;
  tmark.querySelector('.tx').innerHTML = `<b>${T.name}</b> · ${fmtDist(Math.max(0, d - T.r))}${lit}<br>` +
    (ap ? `<span class="ap">Autopilot: ${ap}</span><br><span class="k">controls locked · scroll to zoom · right-drag to look around · left-click to stop</span>` : `<span class="k">${(e => e === 'you are here' ? e : e + ' · G: go')(eta(T))} · N: face it · Esc: clear</span>`);
}

// ---------- click on something: a menu of what to do with it ----------
const pickEl = document.getElementById('pick');
function pickAt(x, y) {
  const eye = st.map ? mapEye() : ship.x, view = st.map ? { phi: 0, dir: [0, 0, 1] } : viewState();
  let best = null, bd = 16;                       // px
  const near = (t, rel, bonus = 0) => { const s = screenOf(rel, view); if (!s) return; const d = Math.hypot(s[0] - x, s[1] - y) - bonus; if (d < bd) { bd = d; best = t; } };
  if (!st.map && Math.hypot(...ship.x) < 0.05) for (const b of solar.bodies) {
    const rel = b.pos.map((v, i) => v - ship.x[i]), d = Math.hypot(...rel);
    const rPx = (b.name === 'Sun' ? radius[SUN_I] : b.r) / d / (camera.fov * Math.PI / 180 / innerHeight);   // clicking anywhere on the disc counts
    near({ kind: 'body', name: b.name }, rel, rPx + 4);
  }
  // stars bright enough to see from here
  const lim = st.mlimEff ?? st.mlim;
  if (!st.map) for (let i = 0; i < S.n; i++) {
    const a = apparentMag(i, view);
    if (a.m > lim || a.d < 1e-12) continue;
    const rPx = radius[i] / a.d / (camera.fov * Math.PI / 180 / innerHeight);
    near({ kind: 'star', i }, a.p, Math.max(0, rPx) + Math.max(0, (lim - a.m) * 0.8));   // brighter stars are easier to hit
  }
  if (galaxy) for (const [key, L] of Object.entries(galaxy.layers)) {
    if (!L.points.visible) continue;
    L.items.forEach((it, i) => near({ kind: 'gobj', layer: key, i }, [it[1] - eye[0], it[2] - eye[1], it[3] - eye[2]], key === 'blackholes' ? 6 : 2));
  }
  if (gaia && !st.map) for (const l of gaia.loaded.values()) {
    if (!l.points.visible) continue;
    const c = l.n.c, o = l.off;
    for (let k = 0; k < l.n.n; k++) {
      const p = [c[0] + o[k * 3] - ship.x[0], c[1] + o[k * 3 + 1] - ship.x[1], c[2] + o[k * 3 + 2] - ship.x[2]], dd = Math.hypot(...p);
      let m = l.absmag[k] + 5 * Math.log10(Math.max(dd / P.PC_LY, 1e-12)) - 5;
      if (view.phi > 0) { const D = P.aberrate((p[0] * view.dir[0] + p[1] * view.dir[1] + p[2] * view.dir[2]) / dd, view.phi).D; m += -2.5 * (logY(l.teff[k] * D) - logY(l.teff[k]) - 2 * Math.log10(D)); }
      if (m > lim) continue;
      near({ kind: 'gaia', key: `g:${l.n.id}:${k}` }, p, Math.max(0, l.radius[k] / dd / (camera.fov * Math.PI / 180 / innerHeight)) + Math.max(0, (lim - m) * 0.8));
    }
  }
  if (best) openPick(best, x, y);
}
function openPick(t, x, y) {
  const T = targetInfo(t); if (!T) return;
  const rel = T.pos.map((v, i) => v - ship.x[i]), d = Math.hypot(...rel);
  let about = '';
  if (t.kind === 'star') {
    const rs = radius[t.i] / 7.3535e-8, md = measuredDiam.get(t.i);
    const ro = rotators.get(t.i);
    about = ro ? `spins so fast it bulges: ${ro.req}× the Sun's radius at the equator, ${ro.rpole}× at the poles · ${fmtN(ro.tpole)} K at the poles, ${fmtN(ro.teq)} K at the equator (${ro.source})`
      : rs > 0 ? `${fmtN(rs, rs < 10 ? 2 : 0)}× the Sun's radius (${md ? 'measured' : 'from brightness and temperature'}) · ${fmtN(Math.round(S.teff[t.i] / 10) * 10)} K` : 'size not reliably known';
  } else if (t.kind === 'gobj') {
    const it = galaxy.layers[t.layer].items[t.i];
    about = {
      clusters: () => `${it[6] === 'g' ? 'globular cluster' : it[6] === 'm' ? 'moving group' : 'open cluster'} · ${fmtN(it[5])} member stars measured by Gaia · half of them within ${fmtN(it[4], 1)} ly of the centre (Hunt & Reffert 2023)`,
      cepheids: () => `Cepheid variable star: brightens and dims every ${fmtN(it[4], 2)} days · about ${fmtN(it[5])} million years old · distance ±${fmtN(it[6] * 3.26)} ly (Skowron et al. 2019)`,
      masers: () => `high-mass star-forming region with water or methanol masers · ${ARMS[it[4]] || 'arm: ' + it[4]} · distance from its VLBI parallax ±${Math.round(it[5] * 100)}% (Reid et al. 2019)`,
      hii: () => `H II region: hydrogen gas lit up by newborn massive stars · ${fmtN(it[4], 1)} ly across its glowing bubble (radius) · distance ${it[6] === 'Parallax' ? 'from a parallax' : 'from its gas velocity'}${it[5] ? ` ±${Math.round(it[5] * 100)}%` : ''} (WISE catalogue, Anderson et al. 2014)`,
      galaxies: () => `a small galaxy orbiting the Milky Way, seen by Gaia as hundreds of thousands of stars · ${it[5]}`,
      pulsars: () => `pulsar: a spinning neutron star, about 20 km across${it[4] ? ` · one turn every ${it[4] < 0.1 ? fmtN(it[4] * 1000, 2) + ' ms' : fmtN(it[4], 3) + ' s'}` : ''} · distance from ${it[5]} (ATNF catalogue)`,
      blackholes: () => `black hole · ${it[4] > 1e5 ? (it[4] / 1e6).toFixed(2) + ' million' : fmtN(it[4], 1)} times the Sun's mass · event horizon ${fmtN(2.953 * it[4], 0)} km across the radius · ${it[5]}`,
    }[t.layer]();
  } else if (t.kind === 'gaia') {
    const s = gaia.star(t.key), rs = s.r / 7.3535e-8;
    const mc = t.key.split(':')[1].startsWith('m');
    const cloud = mc && Math.hypot(...s.pos) < 180000 ? 'Large Magellanic Cloud, a galaxy orbiting the Milky Way: placed at the cloud\u2019s measured distance on its tilted disc (Pietrzyński et al. 2019; van der Marel & Cioni 2001)'
      : mc ? 'Small Magellanic Cloud, a galaxy orbiting the Milky Way: placed at the cloud\u2019s measured distance (Graczyk et al. 2020)' : '';
    about = `${rs > 0 ? `${fmtN(rs, rs < 10 ? 2 : 0)}× the Sun's radius (from brightness and temperature)` : 'size not reliably known'} · ${fmtN(Math.round(s.teff / 10) * 10)} K · ${fmtDist(Math.hypot(...s.pos))} from the Sun${cloud ? ` · in the ${cloud}` : ''} (Gaia DR3; colour not yet corrected for dust)`;
  } else if (T.body) {
    const toSun = T.pos.map(v => -v), toShip = rel.map(v => -v);
    const c = (toSun[0] * toShip[0] + toSun[1] * toShip[1] + toSun[2] * toShip[2]) / (Math.hypot(...toSun) * Math.hypot(...toShip));
    about = `${fmtN(T.r * P.LY_M / 1000, 0)} km radius · ${Math.round((1 + c) / 2 * 100)}% of its face lit from here`;
  } else about = `${fmtN(T.r * P.LY_M / 1000, 0)} km radius`;
  pickEl.querySelector('.nm').textContent = T.name;
  pickEl.querySelector('.ab').textContent = about;
  pickEl.querySelector('.ds').textContent = `${fmtDist(Math.max(0, d - T.r))} away · ${eta(T)}`;
  pickEl.querySelector('[data-a=match]').style.display = T.body ? '' : 'none';
  pickEl._t = t;
  pickEl.style.display = '';
  const w = pickEl.offsetWidth, h = pickEl.offsetHeight;
  pickEl.style.left = Math.min(innerWidth - w - 8, x + 14) + 'px';
  pickEl.style.top = Math.min(innerHeight - h - 8, Math.max(8, y - 10)) + 'px';
}
function closePick() { pickEl.style.display = 'none'; }
pickEl.addEventListener('click', e => {
  const a = e.target.dataset.a; if (!a) return;
  const t = pickEl._t; closePick();
  setTarget(t);
  if (a === 'point') st.facing = true;
  else if (a === 'go') engageAuto();
  else if (a === 'match') engageAuto(true);
});

// ---------- view: what the ship sees ----------
function viewState() {
  const ul = Math.hypot(...ship.u);
  if (ship.light) return { phi: st.fx ? st.lightPhi : 0, dir: ship.ldir };
  return { phi: st.fx && ul > 0 ? P.rapidityOf(ship.u) : 0, dir: ul > 0 ? ship.u.map(v => v / ul) : [0, 0, 1] };
}
const split = v => { const h = Math.fround(v); return [h, Math.fround(v - h)]; };

// ---------- labels ----------
const lbRoot = document.getElementById('labels');
lbRoot.addEventListener('click', e => { if (st.ap) { cancelAuto(); return; } const el = e.target.closest('.lb'); if (el && el._tgt) openPick(el._tgt, e.clientX, e.clientY); });
const pool = [];
const placed = [];
let labelled = [];
// screen boxes already taken: the ship (chase view), the target marker's text, labels placed so far
const overlaps = (b) => placed.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
function label(i, text, x, y, cls, tgt) {
  const box = [x + 4, y - 8, x + 12 + text.length * 6.6, y + 8];   // .lb: 12px text, shifted 8px right, centred on y
  if (overlaps(box)) return i;   // skip labels that would collide
  placed.push(box);
  let el = pool[i];
  if (!el) { el = pool[i] = document.createElement('div'); lbRoot.appendChild(el); }
  el.className = 'lb ' + cls; el.textContent = text; el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.display = '';
  el._tgt = tgt;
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
const shipBox = new THREE.Box3(), corner = new THREE.Vector3();
function shipScreenBox() {          // the ship's outline on screen in the chase view, so labels don't sit on it
  if (st.cam !== 'chase') return null;
  shipBox.setFromObject(craft.group);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let k = 0; k < 8; k++) {
    corner.set(k & 1 ? shipBox.max.x : shipBox.min.x, k & 2 ? shipBox.max.y : shipBox.min.y, k & 4 ? shipBox.max.z : shipBox.min.z).project(shipCam);
    if (corner.z > 1) return null;
    const x = (corner.x + 1) / 2 * innerWidth, y = (1 - corner.y) / 2 * innerHeight;
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  // the box of a 3D object is generous; shrink it a little so labels can come close
  const sx = (x1 - x0) * 0.08, sy = (y1 - y0) * 0.08;
  return [x0 + sx, y0 + sy, x1 - sx, y1 - sy];
}
function drawLabels(view) {
  let n = 0; placed.length = 0;
  if (frameNo % 6 === 0 || !st.shipBox) st.shipBox = shipScreenBox();
  if (st.shipBox) placed.push(st.shipBox);
  if (tmark.style.display !== 'none') { const r = tmark.querySelector('.tx').getBoundingClientRect(); placed.push([r.left - 40, r.top - 4, r.right + 4, r.bottom + 4]); }
  const sunDist = Math.hypot(...ship.x);
  if (sunDist < 0.05) {
    for (const b of solar.bodies) {
      if (b.name === 'Sun' && sunDist < 1e-4) continue;
      const s = screenOf(b.pos.map((v, i) => v - ship.x[i]), view);
      if (s) n = label(n, b.name, s[0], s[1], 'pl', { kind: 'body', name: b.name });
    }
  }
  const lim = Math.min((st.mlimEff ?? st.mlim) - 4.5, 2.2);
  const cand = [];
  for (const i of named) { const a = apparentMag(i, view); if (a.m < lim && a.d > 1e-6) cand.push([a.m, i, a.p]); }
  cand.sort((x, y) => x[0] - y[0]);
  labelled = cand.slice(0, 40).map(c => c[1]);
  for (const [, i, p] of cand.slice(0, 40)) {
    const s = screenOf(p, view);
    if (!s) continue;
    const nm = names.get(i);
    n = label(n, nm.name || nm.des, s[0], s[1], 'st', { kind: 'star', i });
  }
  if (sstars && sstars.near) sstars.stars.forEach((x, k) => {       // the S-stars by name, near the galactic centre
    const p = sstars.posOf(k); if (!p) return;
    const s = screenOf(p.map((v, i) => v - ship.x[i]), view); if (s) n = label(n, x.name, s[0], s[1], 'st');
  });
  if (galaxy) {
    const pixAng = camera.fov * Math.PI / 180 / innerHeight;
    const L = galaxy.layers;
    if (L.galaxies && L.galaxies.on) L.galaxies.items.forEach((it, i) => { const s = screenOf([it[1] - ship.x[0], it[2] - ship.x[1], it[3] - ship.x[2]], view); if (s) n = label(n, it[0], s[0] + 6, s[1], 'bh', { kind: 'gobj', layer: 'galaxies', i }); });
    if (L.blackholes.on) L.blackholes.items.forEach((it, i) => { const s = screenOf([it[1] - ship.x[0], it[2] - ship.x[1], it[3] - ship.x[2]], view); if (s) n = label(n, it[0], s[0] + 6, s[1], 'bh', { kind: 'gobj', layer: 'blackholes', i }); });
    if (L.clusters.on) {
      const big = [];
      L.clusters.items.forEach((it, i) => { const d = Math.hypot(it[1] - ship.x[0], it[2] - ship.x[1], it[3] - ship.x[2]); const px = it[4] / d / pixAng; if (px > 5) big.push([px, i, d]); });
      big.sort((a, b) => b[0] - a[0]);
      for (const [, i] of big.slice(0, 12)) { const it = L.clusters.items[i]; const s = screenOf([it[1] - ship.x[0], it[2] - ship.x[1], it[3] - ship.x[2]], view); if (s) n = label(n, String(it[0]).replace(/_/g, ' '), s[0], s[1], 'cl', { kind: 'gobj', layer: 'clusters', i }); }
    }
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
  if (ly < 0.05) return `${fmtN(ly / P.AU_LY, ly / P.AU_LY < 10 ? 2 : 1)} AU`;
  if (ly < 1e6) return `${fmtN(ly, ly < 10 ? 2 : ly < 1000 ? 1 : 0)} light-years`;   // never 3 decimals: 80.787 reads like 80,787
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
function fmtU(u) {           // a proper speed (γv, in c) as a readable speed
  if (u <= 0) return 'stop';
  const b = u / Math.sqrt(1 + u * u);
  if (b < 1e-3) return `${fmtN(b * 299792.458, b * 299792.458 < 10 ? 2 : 0)} km/s`;
  if (b < 0.999) return `${fmtN(b * 100, 1)}% of light speed`;
  return `${(b * 100).toFixed(Math.min(12, Math.ceil(-Math.log10(1 - b)) + 1))}% of light speed`;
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
  if (sstars && sstars.near) {
    let sk = -1; sstars.stars.forEach((_, k) => { const p = sstars.posOf(k); if (!p) return; const d = (p[0] - x[0]) ** 2 + (p[1] - x[1]) ** 2 + (p[2] - x[2]) ** 2; if (d < best) { best = d; sk = k; } });
    if (sk >= 0) return `${sstars.stars[sk].name}, orbiting Sagittarius A*, ${fmtDist(Math.sqrt(best))} (Gillessen et al. 2017)`;
  }
  let gkey = null;
  if (gaia) gaia.forEachNear(x, Math.sqrt(best), (key, sx, sy, sz) => {
    const d = (sx - x[0]) ** 2 + (sy - x[1]) ** 2 + (sz - x[2]) ** 2;
    if (d < best) { best = d; gkey = key; }
  });
  if (gkey) {
    const s = gaia.star(gkey), rs = s.r / 7.3535e-8;
    return `${gaia.name(gkey)}, ${fmtDist(Math.sqrt(best))}${rs > 0 ? ` · ${fmtN(rs, rs < 10 ? 2 : 0)}× the Sun's radius (from brightness and temperature)` : ''}`;
  }
  const nm = names.get(bi), hip = ids[bi * 2], hd = ids[bi * 2 + 1];
  const id = nm ? (nm.name ? `${nm.name}${nm.des ? ' (' + nm.des + ')' : ''}` : nm.des) : hip ? `HIP ${hip}` : hd ? `HD ${hd}` : `star ${bi}`;
  const rs = radius[bi] / 7.3535e-8, md = measuredDiam.get(bi);
  const size = bi === SUN_I ? '' : rs > 0 ? ` · ${fmtN(rs, rs < 10 ? 2 : 0)}× the Sun's radius (${md ? 'measured' : 'from brightness and temperature'})` : ' · size not reliably known';
  return `${id}, ${fmtDist(Math.sqrt(best))}${size}`;
}
// speed relative to a targeted planet or moon (they move at tens of km/s round the Sun)
function relSpeedRow() {
  const t = st.target;
  if (!t || t.kind !== 'body' || t.name === 'Sun' || ship.light) return '';
  // ship.u is proper velocity (γv); the planet moves at ~1e-4 c, so the plain difference of velocities is exact enough
  const tv = solar.velAt(t.name, utNow(ship)), g = Math.sqrt(1 + ship.u[0] ** 2 + ship.u[1] ** 2 + ship.u[2] ** 2);
  const b = Math.hypot(...ship.u.map((v, i) => v / g - tv[i]));
  return `<div class="row"><span class="k">Relative to ${t.name}</span><span>${b < 1e-3 ? fmtN(b * 299792.458, 2) + ' km/s' : fmtN(b * 100, 2) + '% of light speed'}</span></div>`;
}
const hud2 = document.getElementById('hud2'), hud = document.getElementById('hud'), modeEl = document.getElementById('mode');
function drawHud(now, frozen) {
  if (now - nearest.t > 500) nearest = { t: now, text: nearestStar() };
  const g = ship.light ? Infinity : P.gammaOf(ship.u);
  const thrusting = !ship.light && st.firing !== 0;
  const w = st.warpEff ?? WARP[st.warpI], limited = !st.autoFF && w < WARP[st.warpI] * 0.999;
  const row = (k, v) => `<div class="row"><span class="k">${k}</span><span>${v}</span></div>`;
  // flight: how fast, how hard the engine pushes, how fast time runs
  hud.innerHTML = `
    <div class="big">${fmtSpeed()}</div>
    ${relSpeedRow()}
    ${row('Time on board', ship.light ? '<span class="imp">stopped</span>' : g < 1 + 1e-12 ? 'runs normally' : g < 1.01 ? `${+((1 - 1 / g) * 100).toPrecision(2)}% slower than Earth` : fmtFactor(g) + '× slower than Earth')}
    ${ship.light ? '' : `<div class="row"><span class="k">${st.mode === 'game' ? 'Speed' : `${st.fa ? 'Throttle' : 'Engine'} ${THRUST[st.thrustI]} g`}</span><span class="thr"><i style="width:${Math.round(Math.max(st.throttle, st.firing > 0 ? st.firing : 0) * 100)}%"></i></span><span>${st.brake ? 'braking' : thrusting ? (st.firing < 0 ? 'retro-rockets' : Math.round(Math.max(st.throttle, st.firing) * 100) + '%') : st.throttle ? Math.round(st.throttle * 100) + '%' : 'off'}</span></div>`}
    ${ship.light ? row('Flight', 'light-speed mode <span class="k">· L: leave</span>') : st.mode === 'game' ? row('Flight', `game mode <span class="k">· Y: change</span>`) + row('Travel', st.gameA > 0 ? `${fmtDist(st.gameA / P.YEAR_S)} a second${st.arriving ? ' <span class="ok">· slowing for arrival</span>' : ''}` : 'stopped') :
      st.fa && !ship.light ? row('Flight assist', `set to ${fmtU(st.uSet)}${st.arriving ? ' <span class="ok">· slowing for arrival</span>' : st.reachIn > 1 / P.YEAR_S ? ` <span class="k">· there in ${fmtDur(st.reachIn)}</span>` : ''}`) : row('Flight', 'pure physics <span class="k">· Y: change</span>')}
    ${row('Fast-forward', st.ap ? (w === 0 ? 'held while turning' : `×${fmtFactor(w)} (autopilot)`) : st.mode === 'game' && st.gameA > 1 ? `×${fmtFactor(w)} <span class="k">(part of the travel speed)</span>` : w === 1 ? 'real time' : '×' + fmtFactor(w) + ` · 1 s = ${fmtDur(w / P.YEAR_S)}${st.autoFF ? ' <span class="ok">(while changing speed)</span>' : limited ? ' <span class="k">(eased)</span>' : ''}`)}
    ${st.cloudExp ? row('Exposure', `long <span class="k">· faint cloud stars · = / −</span>`) : ''}
    ${st.gamepad ? `<div class="k small">Gamepad: ${st.gamepad.replace(/\(.*\)/, '').slice(0, 40)}</div>` : ''}`;
  // where and when, plus anything worth knowing right now
  const notes = [
    sunInfo && radius[SUN_I] / Math.hypot(...ship.x) > 4 * camera.fov * Math.PI / 180 / innerHeight && screenOf(ship.x.map(v => -v), viewState())
      ? `<div class="k">The Sun's surface: NASA SDO image of ${new Date(sunInfo.image_time).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</div>` : '',
    st.tPeak > 700 ? `<div class="k">Sky ahead: the Big Bang afterglow, shifted to ${fmtN(Math.round(st.tPeak / 10) * 10)} K</div>` : '',
    st.dazzle ? `<div class="k">${st.realGlare ? `Dazzled by ${st.dazzle}: the rest of the sky is too faint to see (K: keep the sky visible)` : `Near ${st.dazzle}: sky slightly dimmed by its glare (K: real glare)`}</div>`
      : st.adapted ? '<div class="k">Eyes adapted to the glow: faint stars are washed out</div>' : '',
    Math.hypot(...ship.x) > 150000 && !(galaxy && galaxy.G.galaxies && galaxy.G.galaxies.some(gx => Math.hypot(...gx.slice(1, 4).map((v, i) => v - ship.x[i])) < gx[4] * 3))
      ? '<div class="warn">Outside the Milky Way: nothing out here is in the data yet. H to go home.</div>' : '',
    frozen ? '<div class="warn">Planet positions are only computed within 4,000 years of 2000.</div>' : '',
  ].join('');
  hud2.innerHTML = `
    ${row('Ship clock', fmtDur(ship.tau))}
    ${row('Earth clock', `${fmtDur(ship.t)} · ${fmtDate(utNow(ship))}`)}
    ${row('From the Sun', fmtDist(Math.hypot(...ship.x)))}
    ${row('Nearest star', nearest.text)}
    ${notes}`;
  modeEl.innerHTML = (ship.light ? '<div class="imp">LIGHT-SPEED MODE · physically impossible</div>' : '<div>Realistic physics</div>')
    + `<div class="k">View effects ${st.fx ? 'on' : 'off'}${ship.light && st.fx ? ' (as at 99.999% c)' : ''}</div>`
    + (st.paused ? '<div class="warn">Paused</div>' : '')
    + (st.msg && performance.now() < st.msg.until ? `<div class="msg">${st.msg.text}</div>` : '');
}

// ---------- any star: a HYG index (number) or a Gaia key ('g:node:k') ----------
function starOf(key) {
  if (typeof key === 'number') {
    const i = key;
    return { pos: [S.hi[i * 3] + S.lo[i * 3], S.hi[i * 3 + 1] + S.lo[i * 3 + 1], S.hi[i * 3 + 2] + S.lo[i * 3 + 2]], r: radius[i], teff: S.teff[i], absmag: S.absmag[i],
      sun: i === SUN_I, rot: rotators.get(i) };
  }
  return gaia && gaia.star(key);
}
const starTarget = key => (typeof key === 'number' ? { kind: 'star', i: key } : { kind: 'gaia', key });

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
  if (gaia) gaia.forEachNear(x, 1, (key, sx, sy, sz, r, te, am) => {      // Gaia stars within a light-year or so
    const dx = sx - x[0], dy = sy - x[1], dz = sz - x[2], d2 = dx * dx + dy * dy + dz * dz, ang = r / Math.sqrt(d2);
    if (ang > 0.25 * pixAng) best.push([ang, key]);
    const m = am + 2.5 * Math.log10(Math.max(d2, 1e-30) / (P.PC_LY * P.PC_LY)) - 5;
    if (m < bm) { bm = m; bi = key; }
  });
  best.sort((a, b) => b[0] - a[0]);
  discList = best.slice(0, discs.pool.length).map(b => b[1]);
  brightest = { i: bi, m: bm };
}

// ---------- camera rig: chase camera behind the ship, or the cockpit ----------
const clamp1 = v => Math.max(-1, Math.min(1, v));
function placeCamera() {
  craft.group.quaternion.copy(shipQ);
  if (st.map) {                       // look straight down on the disc, galactic centre "up" from the Sun
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), new THREE.Vector3(...ZG.map(v => -v)), new THREE.Vector3(...XG));
    camera.quaternion.setFromRotationMatrix(m); return;
  }
  const kickTo = st.paused ? 0 : st.firing > 0 ? st.firing : st.firing < 0 ? -0.5 : 0;
  st.kick = (st.kick || 0) + (kickTo - (st.kick || 0)) * 0.06;
  const tt = performance.now() / 1000, sh = 0.0025 * Math.max(0, Math.abs(st.kick) - 0.15);
  const shake = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(tt * 41) * sh, Math.sin(tt * 33 + 1) * sh, 0));
  if (st.cam === 'cockpit') { camera.quaternion.copy(shipQ).multiply(shake); return; }
  const orbitQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(st.orbit.pitch, st.orbit.yaw, 0, 'YXZ'));
  const camQ = shipQ.clone().multiply(orbitQ);
  const dk = st.dist * (1 + 0.22 * Math.max(0, st.kick) - 0.08 * Math.max(0, -st.kick));    // pulled back under thrust
  const pos = new THREE.Vector3(0, dk * 0.17, dk).applyQuaternion(camQ);
  const target = new THREE.Vector3(0, 0, -dk * 0.35).applyQuaternion(camQ);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camQ);
  const m = new THREE.Matrix4().lookAt(pos, target, up);
  camera.quaternion.setFromRotationMatrix(m).multiply(shake);
  shipCam.position.copy(pos); shipCam.quaternion.copy(camera.quaternion);
  if (shipCam.fov !== camera.fov) { shipCam.fov = camera.fov; shipCam.updateProjectionMatrix(); }
}
// the ship is lit by the brightest star in its sky (the Sun near home; out between the stars, almost nothing)
let brightest = { i: -1, m: 99 };
function lightShip() {
  if (brightest.i === -1) return;
  const s = starOf(brightest.i); if (!s) return;
  const rel = s.pos.map((v, j) => v - ship.x[j]);
  const d = Math.hypot(...rel), m = s.absmag + 5 * Math.log10(Math.max(d / P.PC_LY, 1e-12)) - 5;
  starLight.position.set(rel[0] / d * 1000, rel[1] / d * 1000, rel[2] / d * 1000);
  starLight.intensity = Math.min(6, 3 * Math.pow(10, -0.4 * (m + 26.74)));
  starLight.color.setRGB(...rgb(s.teff));
}

// ---------- layers panel (I) ----------
if (galaxy) {
  const box = document.querySelector('#layers .ls');
  for (const [key, L] of Object.entries(galaxy.layers)) {
    const lab = document.createElement('label');
    lab.innerHTML = `<input type="checkbox" ${L.on ? 'checked' : ''}><span class="sw" style="background:rgb(${L.color.map(c => Math.round(c * 255)).join(',')})"></span>${L.label} <span class="k">${fmtN(L.items.length)}</span>`;
    lab.querySelector('input').addEventListener('change', e => { galaxy.setLayer(key, e.target.checked); if (st.map) L.points.visible = true; });
    box.appendChild(lab);
  }
}

// ---------- galaxy map (U): looking down on the disc from above ----------
const GAL = galaxy ? galaxy.G.galactic.to_galactic : [[-0.0548755604162154, -0.8734370902348850, -0.4838350155487132], [0.4941094278755837, -0.4448296299600112, 0.7469822444972189], [-0.8676661490190047, -0.1980763734312015, 0.4559837761750669]];
const XG = GAL[0], YG = GAL[1], ZG = GAL[2];                       // galactic axes in the app's frame
const GC = galaxy ? galaxy.G.blackholes[0].slice(1, 4) : XG.map(v => v * 26996);
function toggleMap() {
  if (st.map) { st.map = null; cmb.mesh.visible = true; S.uniforms.uMap.value = 0; for (const [k, L] of Object.entries(galaxy ? galaxy.layers : {})) L.points.visible = L.on; return; }
  st.map = { c: GC.map((v, i) => (v + ship.x[i]) / 2), H: 95000 };
  cmb.mesh.visible = false; S.uniforms.uMap.value = 1;
  if (galaxy) for (const L of Object.values(galaxy.layers)) L.points.visible = true;
  closePick();
}
const mapEye = () => st.map.c.map((v, i) => v + ZG[i] * st.map.H);
function mapPan(dx, dy) {
  const k = st.map.H * camera.fov * Math.PI / 180 / innerHeight;
  return [0, 1, 2].map(i => (dx * YG[i] + dy * XG[i]) * k);     // screen right is −YG, screen up is XG
}
const overlay = document.getElementById('overlay'), octx = overlay.getContext('2d');
function project(p) {                                   // ly position -> screen px (map mode), or null
  const e = mapEye(), v = new THREE.Vector3(p[0] - e[0], p[1] - e[1], p[2] - e[2]).applyMatrix4(camera.matrixWorldInverse);
  if (v.z > 0) return null;
  v.applyMatrix4(camera.projectionMatrix);
  return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight];
}
const ARMS = { Per: 'Perseus arm', Sgr: 'Sagittarius–Carina arm', Sct: 'Scutum–Centaurus arm', Loc: 'Local arm', Out: 'Outer arm', Nor: 'Norma arm', '3kN': 'near 3-kpc arm', '3kF': 'far 3-kpc arm' };
let armLabels = null;
function outlined(text, x, y, col) {            // readable over the star cloud
  octx.lineWidth = 3; octx.strokeStyle = 'rgba(0,0,0,0.85)'; octx.strokeText(text, x, y);
  octx.fillStyle = col; octx.fillText(text, x, y);
}
function drawMap() {
  overlay.width = innerWidth * devicePixelRatio; overlay.height = innerHeight * devicePixelRatio;
  octx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  octx.clearRect(0, 0, innerWidth, innerHeight);
  if (!st.map) return;
  // rings round the galactic centre every 10,000 light-years
  octx.strokeStyle = 'rgba(120,150,210,0.35)'; octx.fillStyle = 'rgba(150,170,220,0.7)'; octx.font = '11px Segoe UI'; octx.lineWidth = 1;
  for (let R = 10000; R <= 60000; R += 10000) {
    octx.beginPath(); let first = true, lab = null;
    for (let a = 0; a <= 360; a += 3) {
      const t = a * Math.PI / 180, p = GC.map((v, i) => v + (XG[i] * Math.cos(t) + YG[i] * Math.sin(t)) * R), s = project(p);
      if (!s) { first = true; continue; }
      if (first) octx.moveTo(s[0], s[1]); else octx.lineTo(s[0], s[1]);
      first = false; if (a === 135) lab = s;
    }
    octx.stroke();
    if (lab) octx.fillText(`${R / 1000},000 ly`, lab[0] + 3, lab[1]);
  }
  // spiral arms named where their masers are
  if (galaxy && !armLabels) {
    const acc = {};
    for (const m of galaxy.G.masers) { const a = ARMS[m[4]]; if (!a) continue; (acc[a] ||= []).push(m.slice(1, 4)); }
    armLabels = Object.entries(acc).filter(([, v]) => v.length >= 4).map(([a, v]) => [a, [0, 1, 2].map(i => v.reduce((s, p) => s + p[i], 0) / v.length)]);
  }
  octx.font = '12px Segoe UI';
  for (const [a, p] of armLabels || []) { const s = project(p); if (s) outlined(a, s[0] + 6, s[1], 'rgba(255,150,225,0.95)'); }
  const mark = (p, text, col) => { const s = project(p); if (!s) return; octx.fillStyle = col; octx.beginPath(); octx.arc(s[0], s[1], 4, 0, 7); octx.fill(); octx.font = '13px Segoe UI'; outlined(text, s[0] + 8, s[1] + 4, col); };
  mark(GC, 'Galactic centre · Sagittarius A*', '#ffffff');
  mark([0, 0, 0], 'Sun', '#ffe7a8');
  if (Math.hypot(...ship.x) > 30) mark(ship.x, 'Your ship', '#8dffb0');
  octx.fillStyle = 'rgba(200,210,235,0.8)'; octx.font = '12px Segoe UI';
  octx.fillText('Galaxy map · everything shown has been measured · drag to pan, wheel to zoom, U or Esc to go back', 14, innerHeight - 92);
}

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  const dtReal = Math.min(0.1, (now - last) / 1000); last = now;
  const prevX = [...ship.x];
  simulate(dtReal);
  collide(prevX);
  const view = st.map ? { phi: 0, dir: [0, 0, 1] } : viewState();
  const eye = st.map ? mapEye() : ship.x;
  const [hx, lx] = split(eye[0]), [hy, ly] = split(eye[1]), [hz, lz] = split(eye[2]);
  if (galaxy) galaxy.update(eye);
  if (sstars) sstars.update(2000 + (utNow(ship) - 0.5) / 365.25 + 0.0013, eye);
  S.uniforms.uCamHi.value.set(hx, hy, hz); S.uniforms.uCamLo.value.set(lx, ly, lz);
  // the eye adapts: when the shifted background glows, faint stars drop below what can be seen
  const pixSr = (camera.fov * Math.PI / 180 / (innerHeight * renderer.getPixelRatio())) ** 2;
  const tPeak = peakT(view.phi), mPeak = SUN_MAG - 2.5 * (logY(tPeak) - logY(SUN_T)) - 2.5 * Math.log10(pixSr / SUN_SR);
  // near a Magellanic Cloud its stars are all faint (magnitude 9+ even from inside it): expose longer, like a camera
  const cloud = galaxy && galaxy.G.galaxies && !st.map ? galaxy.G.galaxies.find(gx => Math.hypot(...gx.slice(1, 4).map((v, i) => v - ship.x[i])) < gx[4] * 3) : null;
  st.cloudExp = cloud ? cloud[0] : null;
  let mlim = Math.min(st.mlim + (cloud ? 3 : 0), mPeak + 1.19), dazzle = null;
  const skyBase = mlim;          // what the sky would be without a bright star in view
  // stars close enough to show as discs; the eye adapts to the brightest disc in view
  const pixAng = camera.fov * Math.PI / 180 / innerHeight;
  if (frameNo++ % 10 === 0 && !st.map) pickDiscs(pixAng);
  if (st.map) discList = [];
  const shown = discList.map(i => {
    const s = starOf(i); if (!s) return null;
    return { i, ...s, rel: s.pos.map((v, j) => v - ship.x[j]) };
  }).filter(Boolean);
  for (const d of shown) {
    const dist = Math.hypot(...d.rel);
    if (d.r / dist < 1.5 * pixAng || !screenOf(d.rel, view)) continue;
    const D = view.phi > 0 ? P.aberrate((d.rel[0] * view.dir[0] + d.rel[1] * view.dir[1] + d.rel[2] * view.dir[2]) / dist, view.phi).D : 1;
    const mDisc = SUN_MAG - 2.5 * (logY(d.teff * D) - logY(SUN_T)) - 2.5 * Math.log10(pixSr / SUN_SR);
    if (mDisc + 0.85 < mlim) { mlim = mDisc + 0.85; dazzle = d.i === SUN_I ? 'the Sun' : targetInfo(starTarget(d.i)).name; }
  }
  discs.update(shown, utNow(ship));
  S.uniforms.uPixAng.value = pixAng;
  // A star in view gets its own exposure, so its surface looks right. The rest of the sky is only dimmed a
  // little, so you can still see where you are; K switches to what an eye would really get (the sky goes black).
  const discMlim = mlim;
  if (!st.realGlare && dazzle) mlim = Math.max(mlim, skyBase - 1.5);
  discs.shared.uVdir.value.set(...view.dir); discs.shared.uPhi.value = view.phi; discs.shared.uMlim.value = discMlim; discs.shared.uPixSr.value = pixSr;
  st.tPeak = tPeak; st.mlimEff = mlim; st.adapted = mlim < st.mlim - 0.05; st.dazzle = dazzle;
  if (st.map) mlim = -0.5;           // the map shows stars more luminous than absolute magnitude ~0 (giants, hot stars)
  S.uniforms.uVdir.value.set(...view.dir); S.uniforms.uPhi.value = view.phi; S.uniforms.uMlim.value = mlim;
  Object.assign(cmb.uniforms.uPhi, { value: view.phi }); cmb.uniforms.uVdir.value.set(...view.dir);
  cmb.uniforms.uMlim.value = mlim; cmb.uniforms.uPixSr.value = pixSr;
  SHARED.uVdir.value.set(...view.dir); SHARED.uPhi.value = view.phi;
  const { frozen } = solar.update(utNow(ship), eye);
  if (gaia) { if (frameNo % 15 === 0) gaia.update(eye, st.mlimEff ?? st.mlim, !!st.map); gaia.tick(dtReal); }
  // in the map, overlapping star dots show the brightest of them rather than their sum, so the crowded
  // neighbourhood of the Sun reads as dense rather than burned out
  for (const m of [S.points.material, ...(gaia ? [...gaia.loaded.values()].map(l => l.points.material) : [])]) {
    const want = st.map ? THREE.CustomBlending : THREE.AdditiveBlending;
    if (m.blending !== want) { m.blending = want; m.blendEquation = THREE.MaxEquation; m.needsUpdate = true; }
  }
  if (S.uniforms.uFade.value < 1) S.uniforms.uFade.value = Math.min(1, S.uniforms.uFade.value + dtReal / 1.0);   // the sky fades in on load
  placeCamera();
  camera.updateMatrixWorld();
  solar.setView(camera);
  { const ty = Math.tan(camera.fov * Math.PI / 360); cmb.uniforms.uTan.value.set(ty * camera.aspect, ty); } cmb.uniforms.uCamWorld.value.copy(camera.matrixWorld);
  renderer.clear();
  renderer.render(scene, camera);
  if (st.cam === 'chase' && !st.map) {
    craft.update(dtReal, { power: st.firing > 0 ? (0.35 + 0.65 * st.thrustI / 3) * (0.4 + 0.6 * st.firing) : 0,
      retro: st.firing < 0 ? 0.45 + 0.55 * st.thrustI / 3 : 0, strafe: st.strafe,
      turn: { yaw: clamp1(st.turnIn.yaw), pitch: clamp1(st.turnIn.pitch), roll: clamp1(st.turnIn.roll) } });
    lightShip();
    renderer.clearDepth();
    renderer.render(shipScene, shipCam);
  }
  st.turnIn = { yaw: 0, pitch: 0, roll: 0 };
  if (st.map) { for (const el of pool) el.style.display = 'none'; tmark.style.display = 'none'; } else { drawTarget(view); drawLabels(view); }
  drawMap();
  drawHud(now, frozen);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// for tests and the console
window.ls = { mapProject: p => project(p), sstars, galaxy, toggleMap, gaia, starOf, pickAt, openPick, THREE, ship, st, camera, shipQ, craft, setTarget, engageAuto, targetInfo, utNow: () => utNow(ship), S, solar, cmb, discs, radius, ids, P, lookAt, forward, view: viewState, ready: true };
if (q.has('test')) document.getElementById('help').classList.add('min');
