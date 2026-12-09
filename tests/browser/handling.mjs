// node handling.mjs <webdir> — rotation inertia, throttle, sideways thrust, match speed, and a fake gamepad
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') logs.push('error: ' + m.text().slice(0, 300)); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1`);
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 60000 });
  await wait(800);
  const av = () => page.evaluate(() => ls.st.av.yaw.toFixed(3));
  await page.keyboard.down('ArrowLeft'); await wait(150); const a1 = await av(); await wait(600); const a2 = await av();
  await page.keyboard.up('ArrowLeft'); await wait(150); const a3 = await av(); await wait(600); const a4 = await av();
  console.log(`yaw rate: 0.15 s ${a1}, 0.75 s ${a2} (max 1.1) · released 0.15 s ${a3}, 0.75 s ${a4} (damped to 0)`);
  await page.keyboard.down('Shift'); await wait(700); await page.keyboard.up('Shift');
  const thr = await page.evaluate(() => ls.st.throttle);
  await wait(1000);
  const sp1 = await page.evaluate(() => ({ b: ls.P.betaOf(ls.ship.u) * 299792.458, firing: ls.st.firing }));
  console.log(`throttle after 0.7 s of Shift: ${(thr * 100).toFixed(0)}% · stays on: firing ${sp1.firing.toFixed(2)}, speed ${sp1.b.toFixed(4)} km/s`);
  await page.keyboard.press('x'); await wait(300);
  console.log('after X:', await page.evaluate(() => `throttle ${ls.st.throttle}, firing ${ls.st.firing}`));
  // sideways thrust: velocity should grow along the ship's right axis
  const before = await page.evaluate(() => ls.ship.u.slice());
  await page.keyboard.down('d'); await wait(1000); await page.keyboard.up('d');
  console.log('slide right (D, 1 s):', await page.evaluate(b => { const r = new ls.THREE.Vector3(1, 0, 0).applyQuaternion(ls.shipQ); const du = ls.ship.u.map((v, i) => v - b[i]);
    const m = Math.hypot(...du); return `Δv ${(m * 299792458).toFixed(2)} m/s (0.2 g for 1 s = 1.96), along the right axis: ${((du[0]*r.x+du[1]*r.y+du[2]*r.z) / m).toFixed(4)}`; }, before));
  // match speed with Mars
  await page.evaluate(() => ls.setTarget({ kind: 'body', name: 'Mars' }));
  await page.keyboard.press('m');
  const t0 = Date.now(); while (Date.now() - t0 < 30000 && await page.evaluate(() => !!ls.st.ap)) await wait(250);
  console.log('match Mars:', await page.evaluate(() => `${ls.st.msg?.text} · ` + ((document.getElementById('hud').innerText + '\n' + document.getElementById('hud2').innerText) + '\n' + document.getElementById('hud2').innerText).split('\n').find(l => l.startsWith('Relative to'))), `(${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  // a fake gamepad: left stick right, right trigger half
  await page.evaluate(() => { const b = i => ({ pressed: i === 7, value: i === 7 ? 0.5 : 0 });
    navigator.getGamepads = () => [{ connected: true, id: 'Test pad (STANDARD GAMEPAD)', axes: [0.8, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => b(i)) }]; });
  await wait(800);
  console.log('gamepad:', await page.evaluate(() => `yaw rate ${ls.st.av.yaw.toFixed(2)} (stick right → negative), firing ${ls.st.firing.toFixed(2)}, ${((document.getElementById('hud').innerText + '\n' + document.getElementById('hud2').innerText) + '\n' + document.getElementById('hud2').innerText).split('\n').find(l => l.startsWith('Gamepad'))}`));
  await page.screenshot({ path: 'handling.png' });
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
