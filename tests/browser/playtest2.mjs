// node playtest2.mjs <webdir> — hand flying: long W, clicking a sky star, flying to Saturn by hand
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
const shot = async (page, n) => page.screenshot({ path: `pt/${n}.png` });
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') logs.push(m.type() + ': ' + m.text().slice(0, 200)); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(srv.url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 120000 });
  await wait(2500);
  const st = () => page.evaluate(() => `sun ${Math.hypot(...ls.ship.x).toPrecision(4)} ly · travel ${document.getElementById('hud').innerText.match(/Travel\s+([^\n]+)/)?.[1]} · earth ${ls.ship.t.toPrecision(4)} y`);
  await page.mouse.move(640, 360);
  await page.keyboard.down('w');
  for (let s = 1; s <= 10; s++) { await wait(1000); console.log(`W ${s}s:`, await st()); if (s === 6) await shot(page, '20_w6'); if (s === 10) await shot(page, '21_w10'); }
  await page.keyboard.up('w');
  for (let s = 1; s <= 4; s++) { await wait(1000); console.log(`coast ${s}s:`, await st()); }
  await page.keyboard.press('x'); await wait(500); console.log('after X:', await st());
  await shot(page, '22_after');
  await page.keyboard.press('h'); await wait(2000); console.log('after H:', await st());
  // click the brightest star visible on screen (not under the ship)
  const p = await page.evaluate(() => {
    const v = ls.view(); let best = null;
    for (let i = 0; i < ls.ids.length; i++) { const s = ls.starOf(i); if (!s) continue; const rel = s.pos.map((x, j) => x - ls.ship.x[j]);
      const d = Math.hypot(...rel); const m = s.mag + 5 * Math.log10(d / 32.6156); if (!(m < 1.5)) continue;
      const sc = (() => { const t = new ls.THREE.Vector3(...rel.map(x => x / d)).applyMatrix4(ls.camera.matrixWorldInverse); if (t.z > 0) return null; t.applyMatrix4(ls.camera.projectionMatrix); return Math.abs(t.x) < 0.8 && Math.abs(t.y) < 0.8 ? [(t.x + 1) / 2 * innerWidth, (1 - t.y) / 2 * innerHeight] : null; })();
      if (sc && (sc[1] < 200 || sc[1] > 520) && (!best || m < best.m)) best = { m, sc, i }; }
    return best;
  });
  console.log('sky star to click:', p && JSON.stringify(p));
  if (p) { await page.mouse.click(p.sc[0], p.sc[1]); await wait(700); await shot(page, '23_skyclick');
    console.log('card:', await page.evaluate(() => document.getElementById('pick')?.innerText.replace(/\s+/g, ' ').slice(0, 200))); }
  await page.keyboard.press('Escape'); await wait(300);
  // Saturn by hand: target it, face it, hold W
  await page.keyboard.press('/'); await page.keyboard.type('saturn', { delay: 40 }); await wait(400); await page.keyboard.press('Enter'); await wait(2500);
  await page.keyboard.down('w');
  for (let s = 1; s <= 14; s++) { await wait(1000); const r = await page.evaluate(() => { const T = ls.targetInfo(ls.st.target); return `${(Math.hypot(...T.pos.map((v, i) => v - ls.ship.x[i])) / 1.58125e-5).toFixed(3)} AU from Saturn · ${ls.st.msg?.text || ''}`; }); console.log(`W→Saturn ${s}s:`, r, '·', await st()); if (s === 5) await shot(page, '24_saturn5'); }
  await page.keyboard.up('w'); await wait(1500); await shot(page, '25_saturn');
  console.log(logs.slice(0, 10).join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
