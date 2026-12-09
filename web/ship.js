// The player's ship: an original design, built from simple shapes in metres. Forward is −Z, up is +Y.
// It follows what a real interstellar ship would need: a main engine at the back (so braking means turning
// tail-first), radiators to shed the engine's heat, small RCS thrusters for turning, a rotating ring, a dish.
import * as THREE from 'three';

function panelTexture(base = 0xd9dde3) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  const col = new THREE.Color(base);
  g.fillStyle = `#${col.getHexString()}`; g.fillRect(0, 0, 512, 512);
  // panels of slightly different shade, with seams
  for (let y = 0; y < 512; y += 64) for (let x = 0; x < 512; x += 128) {
    const off = (y / 64) % 2 ? 64 : 0, k = 0.92 + Math.random() * 0.1;
    g.fillStyle = `rgb(${col.r * 255 * k | 0},${col.g * 255 * k | 0},${col.b * 255 * k | 0})`;
    g.fillRect(x + off, y, 128, 64);
  }
  g.strokeStyle = 'rgba(40,45,55,0.55)'; g.lineWidth = 2;
  for (let y = 0; y <= 512; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  for (let y = 0; y < 512; y += 64) for (let x = 0; x < 640; x += 128) {
    const xx = x + ((y / 64) % 2 ? 64 : 0); g.beginPath(); g.moveTo(xx, y); g.lineTo(xx, y + 64); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function glowSprite(color, size) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(size);
  return s;
}

// lathe profile along the ship's axis: [radius, z]
const lathe = (pts, mat, segs = 64) => {
  const g = new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), segs);
  g.rotateX(Math.PI / 2);          // lathe runs along +Y; turn it to run along +Z
  return new THREE.Mesh(g, mat);
};

const PLUME_VS = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const PLUME_FS = /* glsl */`
uniform float uPower, uTime;
varying vec2 vUv;
void main() {
  float along = 1.0 - vUv.y;                  // 0 at the nozzle, 1 at the tip
  float flicker = 0.9 + 0.1 * sin(uTime * 60.0 + vUv.y * 40.0);
  float a = pow(1.0 - along, 1.6) * uPower * flicker;
  vec3 col = mix(vec3(1.0, 0.95, 1.0), vec3(0.35, 0.55, 1.0), smoothstep(0.0, 0.6, along));
  gl_FragColor = vec4(col * a, a);
}`;

export function buildShip() {
  const ship = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ map: panelTexture(), metalness: 0.35, roughness: 0.5 });
  hullMat.map.repeat.set(6, 3);
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x3a3f48, metalness: 0.7, roughness: 0.35 });
  const radMat = new THREE.MeshStandardMaterial({ map: panelTexture(0xeeeeea), metalness: 0.1, roughness: 0.7, side: THREE.DoubleSide });
  radMat.map.repeat.set(4, 2);
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0d1626, metalness: 0.2, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 });

  // hull: nose to engine section
  const hull = lathe([[0, -31], [1.2, -29.5], [2.4, -26], [3.1, -21], [3.3, -16], [3.3, 10], [3.0, 14], [2.6, 17], [2.0, 18.5], [0, 18.6]], hullMat);
  ship.add(hull);
  // cockpit canopy
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.9, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), glassMat);
  canopy.scale.set(1, 0.6, 2.2); canopy.position.set(0, 2.55, -20);
  ship.add(canopy);
  // engine bell (open nozzle) and its hot throat
  const bell = lathe([[1.1, 18.4], [1.3, 19.2], [2.0, 21.5], [2.9, 24.5], [3.5, 27.5], [3.6, 27.7]], new THREE.MeshStandardMaterial({ color: 0x5a5f68, metalness: 0.8, roughness: 0.35, side: THREE.DoubleSide }));
  ship.add(bell);
  const throatMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const throat = new THREE.Mesh(new THREE.CircleGeometry(1.25, 32), throatMat);
  throat.position.z = 19.0; ship.add(throat);
  // exhaust plume
  const plumeU = { uPower: { value: 0 }, uTime: { value: 0 } };
  const plumeGeo = new THREE.CylinderGeometry(3.4, 1.2, 1, 40, 1, true);
  plumeGeo.rotateX(-Math.PI / 2); plumeGeo.translate(0, 0, 0.5);
  const plume = new THREE.Mesh(plumeGeo, new THREE.ShaderMaterial({ vertexShader: PLUME_VS, fragmentShader: PLUME_FS, uniforms: plumeU,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  plume.position.z = 27.6; ship.add(plume);
  const plumeGlow = glowSprite(0x9ec2ff, 22); plumeGlow.position.z = 29; ship.add(plumeGlow);
  const engineLight = new THREE.PointLight(0xaac8ff, 0, 120, 2); engineLight.position.z = 32; ship.add(engineLight);

  // four retro-rockets near the nose, pointing forward, for braking while facing where you're going
  const retros = [];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2, x = Math.cos(a) * 3.0, y = Math.sin(a) * 3.0;
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 3.2, 16), darkMat);
    pod.rotation.x = Math.PI / 2; pod.position.set(x, y, -16); ship.add(pod);
    const noz = lathe([[0.35, -17.5], [0.5, -18.3], [0.8, -19.4]], new THREE.MeshStandardMaterial({ color: 0x5a5f68, metalness: 0.8, roughness: 0.35, side: THREE.DoubleSide }), 24);
    noz.position.set(x, y, 0); ship.add(noz);
    const pl = new THREE.Mesh(plumeGeo, new THREE.ShaderMaterial({ vertexShader: PLUME_VS, fragmentShader: PLUME_FS, uniforms: { uPower: { value: 0 }, uTime: plumeU.uTime },
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    pl.rotation.y = Math.PI; pl.position.set(x, y, -19.3); ship.add(pl);
    const gl = glowSprite(0x9ec2ff, 4); gl.position.set(x, y, -20); ship.add(gl);
    retros.push({ pl, gl });
  }

  // rotating ring on four spokes
  const ring = new THREE.Group(); ring.position.z = -4;
  ring.add(new THREE.Mesh(new THREE.TorusGeometry(8.5, 0.9, 16, 96), hullMat));
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 5.4, 12), darkMat);
    sp.position.set(Math.cos(i * Math.PI / 2) * 5.9, Math.sin(i * Math.PI / 2) * 5.9, 0);
    sp.rotation.z = i * Math.PI / 2 + Math.PI / 2; ring.add(sp);
  }
  ship.add(ring);
  // radiators, edge-on to the engine
  for (const side of [-1, 1]) {
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 4.5, 12), darkMat);
    boom.rotation.z = Math.PI / 2; boom.position.set(side * 5.4, 0, 6); ship.add(boom);
    const rad = new THREE.Mesh(new THREE.BoxGeometry(14, 0.12, 9), radMat);
    rad.position.set(side * 14.5, 0, 6); ship.add(rad);
  }
  // dish antenna on a mast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 3, 8), darkMat); mast.position.set(0, 4.6, 2); ship.add(mast);
  const dish = new THREE.Mesh(new THREE.LatheGeometry([0, 0.4, 0.8, 1.2, 1.6, 2.0].map(r => new THREE.Vector2(r, r * r * 0.18)), 32),
    new THREE.MeshStandardMaterial({ color: 0xe8e8e8, metalness: 0.2, roughness: 0.4, side: THREE.DoubleSide }));
  dish.position.set(0, 6.2, 2); dish.rotation.x = -0.6; ship.add(dish);

  // RCS thruster blocks with puffs
  const rcs = [];
  for (const z of [-14, 13]) for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, dir = new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
    const blk = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), darkMat);
    blk.position.copy(dir.clone().multiplyScalar(3.5)).setZ(z); ship.add(blk);
    const puff = glowSprite(0xffffff, 3.5); puff.position.copy(dir.clone().multiplyScalar(4.6)).setZ(z); puff.material.opacity = 0;
    ship.add(puff); rcs.push({ puff, dir, z });
  }
  // navigation lights: red port (left), green starboard (right), white strobe on top
  const nav = [[0xff2020, -21.5, 0, 6], [0x20ff40, 21.5, 0, 6]].map(([c, x, y, z]) => {
    const s = glowSprite(c, 2.2); s.position.set(x, y, z); ship.add(s); return s;
  });
  const strobe = glowSprite(0xffffff, 3); strobe.position.set(0, 3.6, 12); ship.add(strobe);
  // floodlights so the hull can be seen far from any star: two over the nose, one lighting the tail
  const tailLight = new THREE.PointLight(0xffeedd, 1800, 140, 2); tailLight.position.set(0, 11, 36); ship.add(tailLight);
  for (const x of [-1, 1]) {
    const f = new THREE.SpotLight(0xfff2e0, 4000, 180, 0.9, 0.6, 2);
    f.position.set(x * 6, 9, -26); f.target.position.set(x * 2, 0, 12);
    ship.add(f, f.target);
  }

  let t = 0;
  /** power: 0..1 main engine; turn: {yaw, pitch, roll} in −1..1 for the RCS puffs; reverse: firing the nose thrusters */
  let retroPower = 0;
  function update(dt, { power = 0, retro = 0, turn = { yaw: 0, pitch: 0, roll: 0 }, reverse = false, strafe = { x: 0, y: 0 } }) {
    retroPower += (retro - retroPower) * Math.min(1, dt * 8);
    for (const r of retros) {
      r.pl.material.uniforms.uPower.value = retroPower;
      r.pl.scale.set(0.24, 0.24, 2 + 14 * retroPower); r.pl.visible = retroPower > 0.01;
      r.gl.material.opacity = retroPower; r.gl.scale.setScalar(3 + 6 * retroPower);
    }
    t += dt;
    plumeU.uPower.value += (power - plumeU.uPower.value) * Math.min(1, dt * 8);
    plumeU.uTime.value = t;
    const p = plumeU.uPower.value;
    plume.scale.set(1 + 0.4 * p, 1 + 0.4 * p, 5 + 26 * p); plume.visible = p > 0.01;
    plumeGlow.material.opacity = p; plumeGlow.scale.setScalar(10 + 24 * p);
    throatMat.color.setRGB(0.6 * p + 0.04, 0.7 * p + 0.04, 1.0 * p + 0.06);
    engineLight.intensity = 4000 * p;
    ring.rotation.z += dt * 0.25;
    strobe.material.opacity = (t % 1.4) < 0.08 ? 1 : 0;
    nav.forEach(s => { s.material.opacity = 0.9; });
    // RCS: a turn fires opposite blocks at the nose and the tail
    for (const r of rcs) {
      const nose = r.z < 0 ? 1 : -1;
      let fire = 0;
      fire += Math.max(0, nose * turn.yaw * r.dir.x);
      fire += Math.max(0, -nose * turn.pitch * r.dir.y);
      if (Math.abs(turn.roll) > 0.1 && Math.abs(r.dir.x) > 0.5) fire += 0.6;
      if (reverse && r.z < 0) fire += 0.4;
      // sideways thrust: both blocks on the far side fire to push the ship across
      fire += Math.max(0, -strafe.x * r.dir.x) + Math.max(0, -strafe.y * r.dir.y);
      r.puff.material.opacity += (Math.min(1, fire) * (0.7 + 0.3 * Math.random()) - r.puff.material.opacity) * Math.min(1, dt * 20);
    }
  }
  return { group: ship, update, length: 60 };
}
