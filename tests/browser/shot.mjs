// node shot.mjs <webdir> <out.png> "<query>" [wait ms]  — render one view headless and report errors + HUD text
import { serve, launch, wait } from './serve.mjs';
const [webdir, out, query, ms] = process.argv.slice(2);
const srv = await serve(webdir), browser = await launch();
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&mode=assist&${query || ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 120000 });
  await wait(+(ms || 3000));
  await page.screenshot({ path: out });
  console.log(await page.evaluate(() => (document.getElementById('hud').innerText + '\n' + document.getElementById('hud2').innerText).replace(/\n+/g, ' | ')));
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
