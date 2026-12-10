import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&mode=assist&cam=cockpit`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 120000 });
  await wait(1000);
  // park 2,000 AU from Sgr A*, seen from the Sun's side, looking at it
  await page.evaluate(() => { const gc = ls.galaxy.G.blackholes[0].slice(1, 4), d = Math.hypot(...gc);
    ls.ship.x = gc.map(v => v * (1 - 2000 * 1.58125e-5 / d)); ls.ship.u = [0, 0, 0]; ls.lookAt(gc.map(v => v / d)); ls.st.fa = false; });
  await wait(2500);
  const s2 = () => page.evaluate(() => { const k = ls.sstars.stars.findIndex(x => x.name === 'S2'), p = ls.sstars.posOf(k), gc = ls.galaxy.G.blackholes[0].slice(1, 4);
    return `S2 ${(Math.hypot(...p.map((v, i) => v - gc[i])) / 1.58125e-5).toFixed(0)} AU from Sgr A* in ${(2000 + ls.utNow() / 365.25).toFixed(2)}`; });
  console.log(await s2());
  await page.screenshot({ path: 'gc_now.png' });
  // zoom in on the orbits
  await page.evaluate(() => { ls.camera.fov = 8; ls.camera.updateProjectionMatrix(); }); await wait(1200);
  await page.screenshot({ path: 'gc_zoom.png' });
  // fast-forward six years: S2 should swing through pericentre (2034.3 next, period 16 yr after 2018.4)
  await page.evaluate(() => { ls.ship.t += 7.5; }); await wait(800);
  console.log(await s2());
  await page.screenshot({ path: 'gc_2034.png' });
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
