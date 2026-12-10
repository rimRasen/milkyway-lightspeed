// node galaxytest.mjs <webdir> — galaxy layers, labels, the map, search and flying to Sagittarius A*
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') logs.push('error: ' + m.text().slice(0, 200)); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&mode=assist&look=0.1305,0.9914,0&cam=cockpit`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 120000 });
  await wait(2500);
  // Orion with clusters on: the Orion Nebula Cluster etc. should be labelled
  console.log('cluster labels on screen:', await page.evaluate(() => [...document.querySelectorAll('.lb.cl')].filter(e => e.style.display !== 'none').map(e => e.textContent).slice(0, 8).join(', ')));
  await page.screenshot({ path: 'gal_orion.png' });
  // the map
  await page.keyboard.press('u'); await wait(4000);
  await page.screenshot({ path: 'gal_map.png' });
  // all layers on, zoomed out a little more
  await page.evaluate(() => { ls.st.map.H = 120000; }); await wait(1500);
  await page.screenshot({ path: 'gal_map_wide.png' });
  await page.keyboard.press('u'); await wait(500);
  // search Sagittarius A* and fly there
  await page.keyboard.press('/'); await page.keyboard.type('sagittarius a'); await wait(300);
  console.log('search:', await page.evaluate(() => [...document.querySelectorAll('#qr li')].map(l => l.innerText.replace(/\s+/g, ' ')).slice(0, 3).join(' | ')));
  await page.keyboard.press('Escape');
  await page.keyboard.press('/'); await page.keyboard.type('pleiades'); await wait(300);
  console.log('search:', await page.evaluate(() => [...document.querySelectorAll('#qr li')].map(l => l.innerText.replace(/\s+/g, ' ')).slice(0, 2).join(' | ')));
  await page.keyboard.press('Escape');
  await page.evaluate(() => { const L = ls.galaxy.layers.blackholes; ls.setTarget({ kind: 'gobj', layer: 'blackholes', i: 0 }); });
  await page.keyboard.press('4'); await page.keyboard.press('g');
  const t0 = Date.now(); while (Date.now() - t0 < 60000 && await page.evaluate(() => !!ls.st.ap)) await wait(400);
  console.log('arrived:', await page.evaluate(() => ls.st.msg?.text), '·', await page.evaluate(() => { const T = ls.targetInfo(ls.st.target); return `${(Math.hypot(...T.pos.map((v, i) => v - ls.ship.x[i])) / 1.58125e-5).toFixed(1)} AU from it; Earth clock ${(ls.ship.t).toFixed(0)} years`; }));
  await page.keyboard.press('n'); await wait(2500);
  await page.screenshot({ path: 'gal_sgra.png' });
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
