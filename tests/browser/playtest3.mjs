// node playtest3.mjs <webdir> — the galaxy map: zoom, click an object, fly there from the map; light-speed in and out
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
  await page.keyboard.press('u'); await wait(3000); await shot(page, '30_map');
  // zoom in with the wheel at the centre a few times
  await page.mouse.move(640, 360); for (let k = 0; k < 6; k++) { await page.mouse.wheel({ deltaY: -400 }); await wait(250); }
  await wait(1500); await shot(page, '31_mapzoom');
  // click the first visible map label
  const lb = await page.evaluate(() => { const e = [...document.querySelectorAll('.lb, .ml, #map *')].find(e => e.offsetParent && /Pleiades|Orion|Carina|Cygnus|Perseus|Sagittarius/.test(e.textContent) && e.getBoundingClientRect().width > 0 && e.children.length === 0); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + 5, y: r.y + r.height / 2, t: e.textContent, cls: e.className }; });
  console.log('map label:', JSON.stringify(lb));
  if (lb) { await page.mouse.click(lb.x, lb.y); await wait(800); await shot(page, '32_mapclick');
    console.log('card:', await page.evaluate(() => { const p = document.getElementById('pick'); return p && p.offsetParent ? p.innerText.replace(/\s+/g, ' ').slice(0, 200) : 'no card'; })); }
  // click on a random spot of stars in the map
  await page.mouse.click(700, 330); await wait(800); await shot(page, '33_mapclick2');
  console.log('card2:', await page.evaluate(() => { const p = document.getElementById('pick'); return p && p.offsetParent ? p.innerText.replace(/\s+/g, ' ').slice(0, 200) : 'no card'; }));
  const fly = await page.evaluate(() => { const b = [...document.querySelectorAll('#pick button')].find(b => /Fly there/.test(b.textContent)); if (!b) return null; b.click(); return true; });
  console.log('fly there clicked:', fly, '· map still open:', await page.evaluate(() => !!ls.st.map), '· autopilot:', await page.evaluate(() => ls.st.ap?.phase));
  await wait(3000); await shot(page, '34_flying');
  const t1 = Date.now(); while (Date.now() - t1 < 60000 && await page.evaluate(() => !!ls.st.ap)) await wait(500);
  console.log('arrived:', await page.evaluate(() => ls.st.msg?.text));
  await wait(1000); await shot(page, '35_arrived');
  console.log(logs.slice(0, 10).join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
