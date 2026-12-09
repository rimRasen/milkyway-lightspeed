// node ship.mjs <webdir> — the ship from several angles, firing, braking, at speed
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') logs.push('error: ' + m.text().slice(0, 300)); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&fa=0`);
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 60000 });
  await wait(1500);
  const snap = async (name, note = '') => { await wait(700); await page.screenshot({ path: `ship_${name}.png` }); console.log(name.padEnd(10), note); };
  await snap('home', 'chase camera at home');
  await page.keyboard.press('3'); await page.keyboard.down('w'); await wait(900);
  await snap('firing', 'main engine at 100 g');
  await page.keyboard.up('w');
  await page.evaluate(() => { ls.st.orbit = { yaw: 2.2, pitch: 0.35 }; ls.st.dist = 90; });
  await snap('side', 'orbiting the camera to the front-side');
  await page.evaluate(() => { ls.st.orbit = { yaw: 0, pitch: 0 }; ls.st.dist = 110; });
  // brake: the ship should turn tail-first, then fire
  const before = await page.evaluate(() => { const f = ls.forward(), u = ls.ship.u, l = Math.hypot(...u); return (f[0]*u[0]+f[1]*u[1]+f[2]*u[2]) / l; });
  await page.keyboard.press('b'); await wait(1200);
  const mid = await page.evaluate(() => { const f = ls.forward(), u = ls.ship.u, l = Math.hypot(...u); return { c: l ? (f[0]*u[0]+f[1]*u[1]+f[2]*u[2]) / l : null, firing: ls.st.firing }; });
  await snap('braking', `facing·velocity before ${before.toFixed(2)}, during brake ${mid.c?.toFixed(2)} (−1 = tail-first), firing ${mid.firing}`);
  await wait(4000);
  console.log('after brake:', await page.evaluate(() => (document.getElementById('hud').innerText + '\n' + document.getElementById('hud2').innerText).split('\n')[0]));
  await page.keyboard.press('c'); await snap('cockpit', 'cockpit view');
  await page.keyboard.press('c');
  await page.evaluate(() => { const o = [0.1305, 0.9914, 0]; ls.lookAt(o); const u = Math.sinh(Math.atanh(0.9)); ls.ship.u = o.map(v => v * u); });
  await snap('fast', '90% of light speed');
  await page.evaluate(() => { ls.ship.u = [0, 0, 0]; const S = ls.S; let bi = 0; for (let i = 0; i < S.n; i++) if (ls.ids[i * 2] === 27989) bi = i;
    const p = [S.hi[bi*3] + S.lo[bi*3], S.hi[bi*3+1] + S.lo[bi*3+1], S.hi[bi*3+2] + S.lo[bi*3+2]], r = ls.radius[bi];
    const off = [0.6, 0.2, 0.77].map(v => v * r * 3); ls.ship.x = p.map((v, i) => v + off[i]); ls.lookAt(off.map(v => -v)); });
  await wait(800);
  await snap('betelgeuse', 'ship at Betelgeuse, lit orange');
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
