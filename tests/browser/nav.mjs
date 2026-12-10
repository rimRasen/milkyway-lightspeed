// node nav.mjs <webdir> — target the Moon, autopilot there; then the Sun; then fly into Mars by hand
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') logs.push('error: ' + m.text().slice(0, 300)); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&mode=assist`);
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 60000 });
  await wait(1000);
  const status = () => page.evaluate(() => {
    const T = ls.targetInfo(ls.st.target), d = T ? Math.hypot(...T.pos.map((v, i) => v - ls.ship.x[i])) : 0;
    return { phase: ls.st.ap?.phase || 'off', distKm: Math.round(d * 9.4607e12), stopKm: T ? Math.round(T.stop * 9.4607e12) : 0,
      speed: (document.getElementById('hud').innerText + '\n' + document.getElementById('hud2').innerText).split('\n')[0], msg: ls.st.msg?.text, ship: ls.ship.tau.toFixed(5) + ' yr' };
  });
  for (const [name, thrust] of [['Moon', '1'], ['Sun', '3']]) {
    await page.keyboard.press(thrust);
    await page.evaluate(n => ls.setTarget({ kind: 'body', name: n }), name);
    await wait(300);
    await page.screenshot({ path: `nav_${name}_target.png` });
    await page.keyboard.press('g');
    const t0 = Date.now(); let last = '';
    while (Date.now() - t0 < 40000) {
      const s = await status();
      if (s.phase !== last) { console.log(name, ((Date.now() - t0) / 1000).toFixed(1) + 's', JSON.stringify(s)); last = s.phase; }
      if (s.phase === 'off') break;
      await wait(250);
    }
    console.log(name, 'final', JSON.stringify(await status()));
    await wait(500);
    await page.screenshot({ path: `nav_${name}_arrived.png` });
  }
  // fly straight into Mars by hand: should stop at its surface
  await page.evaluate(() => { const m = ls.solar.bodies.find(b => b.name === 'Mars'); const dir = [0.3, 0.2, 0.93], n = Math.hypot(...dir);
    const mv = ls.solar.velAt('Mars', 0 + ls.st && (Date.now(), 0) || 0); ls.setTarget({ kind: 'body', name: 'Mars' }); ls.ship.x = m.pos.map((v, i) => v + dir[i] / n * m.r * 3); const tv = ls.solar.velAt('Mars', ls.utNow()); ls.ship.u = dir.map((v, i) => -v / n * 0.00005 + tv[i]); ls.lookAt(dir.map(v => -v)); ls.st.warpI = 3; });
  await wait(3000);
  console.log('Mars', JSON.stringify(await page.evaluate(() => { const m = ls.solar.bodies.find(b => b.name === 'Mars'); return { msg: ls.st.msg?.text, altKm: Math.round((Math.hypot(...m.pos.map((v, i) => v - ls.ship.x[i])) - m.r) * 9.4607e12) }; })));
  await page.screenshot({ path: 'nav_mars.png' });
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
