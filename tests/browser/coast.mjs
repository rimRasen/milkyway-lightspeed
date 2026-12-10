// node coast.mjs <webdir> — hold W, let go: the ship keeps moving and slowly loses speed
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&mode=assist`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 120000 });
  await wait(1000);
  const km = () => page.evaluate(() => { const u = Math.hypot(...ls.ship.u); return u / Math.sqrt(1 + u * u) * 299792.458; });
  const row = [], t0 = Date.now();
  await page.keyboard.down('w');
  for (let i = 0; i < 36; i++) { if (i === 8) await page.keyboard.up('w'); if (i % 2 === 0) row.push(`${((Date.now() - t0) / 1000).toFixed(0)}s ${Math.round(await km())}`); await wait(500); }
  console.log('W held 4 s, then released; km/s: ' + row.join(' | '));
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
