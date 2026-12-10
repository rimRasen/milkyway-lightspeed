// node playtest.mjs <webdir> — a new player's first session, screenshot at every step
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
const shot = async (page, n) => page.screenshot({ path: `pt/${n}.png` });
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text().slice(0, 200)); });
  await page.setViewport({ width: 1280, height: 720 });
  const t0 = Date.now();
  await page.goto(srv.url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await wait(1000); await shot(page, '01_load1s');
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 120000 });
  console.log('ready after', ((Date.now() - t0) / 1000).toFixed(1), 's');
  await wait(3000); await shot(page, '02_start');
  const hud = () => page.evaluate(() => document.getElementById('hud')?.innerText.replace(/\s+/g, ' ').slice(0, 220));
  console.log('HUD at start:', await hud());
  // hold W 3 s
  await page.mouse.move(640, 360);
  await page.keyboard.down('w'); await wait(3000); await page.keyboard.up('w'); await wait(500);
  console.log('after W 3s:', await hud()); await shot(page, '03_w3s');
  // drag to turn
  await page.mouse.move(640, 360); await page.mouse.down(); for (let i = 1; i <= 20; i++) { await page.mouse.move(640 + i * 15, 360 - i * 5); await wait(30); } await page.mouse.up();
  await wait(800); await shot(page, '04_turned');
  // search
  await page.keyboard.press('/'); await page.keyboard.type('betelg', { delay: 60 }); await wait(500); await shot(page, '05_search');
  await page.keyboard.down('Shift'); await page.keyboard.press('Enter'); await page.keyboard.up('Shift');
  await wait(4000); await shot(page, '06_autopilot');
  const t1 = Date.now(); while (Date.now() - t1 < 60000 && await page.evaluate(() => !!ls.st.ap)) await wait(500);
  console.log('Betelgeuse trip', ((Date.now() - t1) / 1000 + 4).toFixed(0), 's ·', await page.evaluate(() => ls.st.msg?.text));
  await wait(1500); await shot(page, '07_betelgeuse');
  // click the brightest star label on screen
  const lb = await page.evaluate(() => { const e = [...document.querySelectorAll('.lb')].find(e => e.style.display !== 'none' && e.getBoundingClientRect().width > 0 && !/Betelgeuse/.test(e.textContent)); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + 4, y: r.y + r.height / 2, t: e.textContent }; });
  console.log('clicking label', lb && lb.t);
  if (lb) { await page.mouse.click(lb.x, lb.y); await wait(800); await shot(page, '08_card'); }
  await page.keyboard.press('Escape'); await wait(300);
  // map
  await page.keyboard.press('u'); await wait(3500); await shot(page, '09_map'); await page.keyboard.press('u'); await wait(800);
  // light speed
  await page.keyboard.press('l'); await wait(3000); await shot(page, '10_light'); console.log('light:', await hud()); await page.keyboard.press('l'); await wait(800);
  // cockpit
  await page.keyboard.press('c'); await wait(1200); await shot(page, '11_cockpit'); await page.keyboard.press('c');
  // help
  await page.keyboard.press('?'); await wait(600); await shot(page, '12_help'); await page.keyboard.press('?');
  // small window
  await page.setViewport({ width: 800, height: 600 }); await wait(1500); await shot(page, '13_small');
  console.log(logs.slice(0, 15).join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
