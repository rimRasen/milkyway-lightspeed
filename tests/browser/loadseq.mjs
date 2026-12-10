// node loadseq.mjs <webdir> <tag> — frames during page load, and how many stars are drawn
import { serve, launch, wait } from './serve.mjs';
const [webdir, tag] = process.argv.slice(2);
const srv = await serve(webdir), browser = await launch();
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&mode=assist&look=0.1305,0.9914,0&cam=cockpit`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 120000 });
  const t0 = Date.now();
  for (const t of [300, 900, 1800, 4000]) {
    await wait(t - (Date.now() - t0));
    await page.screenshot({ path: `load_${tag}_${t}.png` });
    // count bright pixels as a proxy for how busy the sky is
    const lit = await page.evaluate(() => { const c = document.querySelector('canvas'), g = document.createElement('canvas'); g.width = 640; g.height = 360;
      const x = g.getContext('2d'); x.drawImage(c, 0, 0, 640, 360); const p = x.getImageData(0, 0, 640, 360).data; let n = 0; for (let i = 0; i < p.length; i += 4) if (p[i] + p[i + 1] + p[i + 2] > 45) n++; return n; });
    console.log(`${tag} ${t} ms: lit pixels ${lit}, gaia stars loaded ${await page.evaluate(() => ls.gaia ? ls.gaia.count() : 0)}`);
  }
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
