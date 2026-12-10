import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage();
  page.on('pageerror', e => console.log('pageerror:', e.message));
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&mode=assist`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 120000 });
  await wait(1000);
  console.log(await page.evaluate(() => { const c = ls.galaxy.layers.clusters.items.find(it => it[0].startsWith('Melotte_22')); return JSON.stringify(c); }));
  for (const q of ['pleiades', 'omega cen', 'm13', 'gaia bh1', 'psr j0437', 'sgr b2', 'w49', 'lmc', 'small magellanic']) {
    await page.keyboard.press('/'); await page.keyboard.type(q); await wait(400);
    console.log(q.padEnd(12), '→', await page.evaluate(() => [...document.querySelectorAll('#qr li')].map(l => l.innerText.replace(/\s+/g, ' ')).slice(0, 2).join(' | ')));
    await page.keyboard.press('Escape'); await wait(200);
  }
} finally { await browser.close(); srv.close(); }
