// node mc.mjs <webdir> — fly to the Large Magellanic Cloud; its Gaia stars should stream in
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') logs.push('error: ' + m.text().slice(0, 200)); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 120000 });
  await wait(2000);
  const mcount = () => page.evaluate(() => [...ls.gaia.loaded.values()].filter(l => l.n.id.startsWith('m')).reduce((s, l) => s + l.n.n, 0));
  console.log('roots:', await page.evaluate(() => JSON.stringify(ls.gaia.index.roots)), '· cloud stars loaded at home:', await mcount());
  const i = await page.evaluate(re => ls.galaxy.layers.galaxies.items.findIndex(x => new RegExp(re).test(x[0])), process.env.CLOUD || 'Large');
  await page.evaluate(i => ls.setTarget({ kind: 'gobj', layer: 'galaxies', i }), i);
  await page.keyboard.press('g');
  const t0 = Date.now(); while (Date.now() - t0 < 90000 && await page.evaluate(() => !!ls.st.ap)) await wait(500);
  console.log('arrived after', ((Date.now() - t0) / 1000).toFixed(1), 's:', await page.evaluate(() => ls.st.msg?.text),
    '· distance from Sun', await page.evaluate(() => Math.hypot(...ls.ship.x).toFixed(0)), 'ly');
  await wait(4000);
  console.log('cloud stars loaded:', await mcount());
  await page.keyboard.press('n'); await wait(3000);
  const fps = await page.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(); const f = () => { if (++n < 60) requestAnimationFrame(f); else r((60000 / (performance.now() - t)).toFixed(0)); }; requestAnimationFrame(f); }));
  console.log('fps', fps, '· HUD:', await page.evaluate(() => document.getElementById('hud')?.innerText.replace(/\s+/g, ' ').slice(0, 300)));
  await page.screenshot({ path: `mc_${process.env.CLOUD || 'Large'}.png` });
  // look back at the Milky Way
  await page.evaluate(() => { const p = ls.ship.x; ls.lookAt([-p[0], -p[1], -p[2]]); }); await wait(2500);
  await page.screenshot({ path: 'mc_back.png' });
  // click the brightest nearby cloud star: card text
  const card = await page.evaluate(() => { let best = null; ls.gaia.forEachNear(ls.ship.x, 20000, (key, x, y, z, r, t, m) => { if (key.includes(':m') && (!best || m < best.m)) best = { key, m }; }); return best && best.key; });
  console.log('brightest nearby cloud star key:', card);
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
