// node pick.mjs <webdir> — direct mouse steering; click a star, a planet and a name; the menu's actions
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') logs.push('error: ' + m.text().slice(0, 300)); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&mode=assist&look=0.1305,0.9914,0`);
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 60000 });
  await wait(1000);
  // drag 100 px right: the nose should turn by exactly 100 px worth of view, and stop when the mouse stops
  const f0 = await page.evaluate(() => ls.forward());
  await page.mouse.move(900, 500); await page.mouse.down(); await page.mouse.move(950, 500, { steps: 5 }); await page.mouse.move(1000, 500, { steps: 5 }); await page.mouse.up();
  const f1 = await page.evaluate(() => ls.forward()); await wait(500); const f2 = await page.evaluate(() => ls.forward());
  const ang = (a, b) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180 / Math.PI;
  console.log(`drag 100 px: turned ${ang(f0, f1).toFixed(2)}° (100 px at 60° over 720 px = ${(100 * 60 / 720).toFixed(2)}°), then ${ang(f1, f2).toFixed(3)}° more after letting go`);
  await page.evaluate(() => ls.lookAt([0.1305, 0.9914, 0])); await wait(600);
  // click on Betelgeuse itself (its label sits 8 px to the right of the star)
  const lb = await page.evaluate(() => { const el = [...document.querySelectorAll('.lb')].find(e => e.textContent === 'Betelgeuse' && e.style.display !== 'none'); const r = el.getBoundingClientRect(); return { x: r.left - 8, y: r.top + r.height / 2 }; });
  await page.mouse.click(lb.x, lb.y); await wait(300);
  console.log('click on the star:', await page.evaluate(() => document.getElementById('pick').innerText.replace(/\n/g, ' | ')));
  await page.screenshot({ path: 'pick_menu.png' });
  // "Point ship at it": the ship turns to face it
  await page.evaluate(() => ls.lookAt([0, 0, 1])); await wait(200);
  await page.click('#pick [data-a=point]'); await wait(2500);
  console.log('after Point ship at it:', await page.evaluate(() => { const T = ls.targetInfo(ls.st.target), f = ls.forward(), r = T.pos.map((v, i) => v - ls.ship.x[i]), d = Math.hypot(...r);
    return `${T.name}, nose off by ${(Math.acos(Math.min(1, (f[0]*r[0]+f[1]*r[1]+f[2]*r[2]) / d)) * 180 / Math.PI).toFixed(3)}°`; }));
  // click a planet name label: Uranus, then Fly there
  await page.evaluate(() => ls.lookAt([0.1305, 0.9914, 0])); await wait(600);
  const ok = await page.evaluate(() => { const el = [...document.querySelectorAll('.lb.pl')].find(e => e.textContent === 'Uranus' && e.style.display !== 'none'); if (!el) return false; el.click(); return true; });
  await wait(300);
  console.log('click the Uranus label:', ok ? await page.evaluate(() => document.getElementById('pick').innerText.replace(/\n/g, ' | ')) : 'label not on screen');
  await page.screenshot({ path: 'pick_uranus.png' });
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
