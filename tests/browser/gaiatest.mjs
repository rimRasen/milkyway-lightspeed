// node gaiatest.mjs <webdir> — Gaia stars load and stream; pick one, fly to it; frame rate
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text().slice(0, 200)); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&mode=assist&look=0.1305,0.9914,0`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 120000 });
  await wait(3000);
  const info = () => page.evaluate(() => ({ nodes: [...ls.gaia.loaded.values()].filter(l => l.points.visible).length, stars: ls.gaia.count(), total: ls.gaia.index.count }));
  console.log('at home:', JSON.stringify(await info()));
  await page.screenshot({ path: 'gaia_home.png' });
  // jump 6,000 ly towards the galactic centre (RA 266.4°, Dec −28.9°) and look further in
  await page.evaluate(() => { const ra = 266.4 * Math.PI / 180, de = -28.94 * Math.PI / 180, n = [Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de)];
    ls.ship.x = n.map(v => v * 6000); ls.lookAt(n); ls.st.fa = false; });
  await wait(6000);
  console.log('6,000 ly out:', JSON.stringify(await info()), '|', await page.evaluate(() => (document.getElementById('hud').innerText + '\n' + document.getElementById('hud2').innerText).split('\n').map((l, i, a) => l === 'Nearest star' ? a[i + 1] : null).find(Boolean)));
  await page.screenshot({ path: 'gaia_far.png' });
  // click the brightest Gaia star in view
  const target = await page.evaluate(() => {
    let best = null, bm = 99; const v = ls.view();
    for (const l of ls.gaia.loaded.values()) { if (!l.points.visible) continue;
      for (let k = 0; k < l.n.n; k++) { const p = [0, 1, 2].map(j => l.n.c[j] + l.off[k * 3 + j] - ls.ship.x[j]), d = Math.hypot(...p);
        const f = ls.forward(), c = (p[0] * f[0] + p[1] * f[1] + p[2] * f[2]) / d; if (c < 0.9) continue;
        const m = l.absmag[k] + 5 * Math.log10(d / 3.2616) - 5; if (m < bm) { bm = m; best = `g:${l.n.id}:${k}`; } } }
    ls.setTarget({ kind: 'gaia', key: best }); return best; });
  await wait(800);
  console.log('targeted:', await page.evaluate(() => ls.targetInfo(ls.st.target).name));
  await page.keyboard.press('g');
  const t0 = Date.now(); while (Date.now() - t0 < 40000 && await page.evaluate(() => !!ls.st.ap)) await wait(300);
  console.log('arrived:', await page.evaluate(() => ls.st.msg?.text), '|', await page.evaluate(() => (document.getElementById('hud').innerText + '\n' + document.getElementById('hud2').innerText).split('\n').map((l, i, a) => l === 'Nearest star' ? a[i + 1] : null).find(Boolean)));
  await page.keyboard.press('n'); await wait(2000);
  await page.screenshot({ path: 'gaia_arrived.png' });
  const fps = await page.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { if (++n === 120) res(120000 / (performance.now() - t0)); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  console.log('fps', fps.toFixed(0));
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
