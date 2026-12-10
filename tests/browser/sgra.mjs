// node sgra.mjs <webdir> — trace the autopilot to Sagittarius A*: phases, speed, clocks, fast-forward
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage();
  page.on('pageerror', e => console.log('pageerror:', e.message));
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&mode=assist`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 120000 });
  await wait(1500);
  await page.evaluate(() => {
    window.t0 = performance.now(); window.__log = []; let last = null;
    ls.setTarget({ kind: 'gobj', layer: 'blackholes', i: 0 });
    const t = () => ((performance.now() - window.t0) / 1000).toFixed(1) + 's';
    setInterval(() => { const p = ls.st.ap ? ls.st.ap.phase : 'off'; if (p !== last) { window.__log.push(`${t()} ${p} @ ${ls.ship.t.toFixed(1)} yr ${ls.st.msg?.text || ''}`); last = p; } }, 50);
    let frames = 0; const f = () => { frames++; requestAnimationFrame(f); }; requestAnimationFrame(f);
    setInterval(() => { window.__log.push(`   ${t()} fps=${(frames / 2).toFixed(0)} gaia nodes=${[...ls.gaia.loaded.values()].filter(l => l.points.visible).length}/${ls.gaia.loaded.size}`); frames = 0; }, 2000);
    setInterval(() => { if (ls.st.ap) window.__log.push(`   ${t()} gamma=${ls.P.gammaOf(ls.ship.u).toExponential(2)} earth=${ls.ship.t.toFixed(0)}yr ship=${(ls.ship.tau * 365.25).toFixed(2)}d warpEff=${(ls.st.warpEff || 0).toExponential(2)}`); }, 2000);
  });
  await page.keyboard.press('4'); await page.keyboard.press('g');
  await wait(Number(process.argv[3] || 30000));
  console.log((await page.evaluate(() => window.__log)).join('\n'));
} finally { await browser.close(); srv.close(); }
