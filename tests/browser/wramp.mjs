import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&mode=assist`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 120000 });
  await wait(1000);
  const km = () => page.evaluate(() => { const u = Math.hypot(...ls.ship.u); return [u / Math.sqrt(1 + u * u) * 299792.458, ls.st.uSet * 299792.458]; });
  const row = [], t0 = Date.now();
  await page.keyboard.down('w');
  for (let i = 0; i < 20; i++) { if (i === 12) await page.keyboard.up('w'); const [v, set] = await km(); row.push(`${((Date.now() - t0) / 1000).toFixed(1)}s ${v < 100 ? v.toFixed(1) : Math.round(v)} (set ${set < 100 ? set.toFixed(1) : Math.round(set)})`); await wait(500); }
  console.log('W held 6 s, km/s:\n ' + row.join('\n '));
} finally { await browser.close(); srv.close(); }
