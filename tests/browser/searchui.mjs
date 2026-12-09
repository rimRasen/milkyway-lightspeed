// node searchui.mjs <webdir> — search, target, face; then search and fly to Proxima Centauri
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
  await page.keyboard.press('/'); await page.keyboard.type('alpha ori', { delay: 30 }); await wait(300);
  console.log('results:', await page.evaluate(() => [...document.querySelectorAll('#qr li')].map(l => l.innerText.replace(/\s+/g, ' ')).join(' | ')));
  await page.screenshot({ path: 'search_results.png' });
  await page.keyboard.press('Enter'); await wait(2500);
  console.log('target:', await page.evaluate(() => { const T = ls.targetInfo(ls.st.target), f = ls.forward(), r = T.pos.map((v, i) => v - ls.ship.x[i]), d = Math.hypot(...r);
    return `${T.name}, facing error ${(Math.acos(Math.min(1, (f[0]*r[0]+f[1]*r[1]+f[2]*r[2]) / d)) * 180 / Math.PI).toFixed(2)}°`; }));
  console.log('marker:', await page.evaluate(() => document.querySelector('#tmark .tx').innerText.replace(/\n/g, ' | ')));
  await page.screenshot({ path: 'search_facing.png' });
  await page.keyboard.press('/'); await page.keyboard.type('proxima', { delay: 30 }); await wait(300);
  await page.keyboard.down('Shift'); await page.keyboard.press('Enter'); await page.keyboard.up('Shift');
  const t0 = Date.now(); let last = '';
  while (Date.now() - t0 < 45000) {
    const s = await page.evaluate(() => ({ phase: ls.st.ap?.phase || 'off', hud: ((document.getElementById('hud').innerText + '\n' + document.getElementById('hud2').innerText) + '\n' + document.getElementById('hud2').innerText).split('\n').slice(0, 1).join(''), msg: ls.st.msg?.text }));
    if (s.phase !== last) { console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', JSON.stringify(s)); last = s.phase; }
    if (s.phase === 'off' && Date.now() - t0 > 2000) break;
    await wait(300);
  }
  console.log('arrived:', JSON.stringify(await page.evaluate(() => { const T = ls.targetInfo(ls.st.target); return { shipYears: ls.ship.tau.toFixed(3), earthYears: ls.ship.t.toFixed(3), distFromProximaAU: ((Math.hypot(...T.pos.map((v, i) => v - ls.ship.x[i]))) / 1.58125e-5).toFixed(4), stopAU: (T.stop / 1.58125e-5).toFixed(4) }; })));
  await page.screenshot({ path: 'search_proxima.png' });
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
