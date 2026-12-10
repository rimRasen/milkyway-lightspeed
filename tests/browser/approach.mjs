// node approach.mjs <webdir> — the last part of an autopilot trip should take several seconds, not one frame
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  for (const name of ['Vega', 'Moon', 'Sagittarius A*']) {
    const page = await browser.newPage(); const logs = [];
    page.on('pageerror', e => logs.push('pageerror: ' + e.message));
    await page.setViewport({ width: 1280, height: 720 });
    await page.goto(`${srv.url}?test=1&mode=assist`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction('window.ls && window.ls.ready', { timeout: 120000 });
    await wait(1000);
    await page.keyboard.press('/'); await page.keyboard.type(name); await wait(400);
    await page.keyboard.down('Shift'); await page.keyboard.press('Enter'); await page.keyboard.up('Shift');
    const t0 = Date.now(), rows = [];
    let firstVisible = null, arrived = null;
    while (Date.now() - t0 < 90000) {
      await wait(250);
      const s = await page.evaluate(() => { const T = ls.targetInfo(ls.st.target); if (!T) return null;
        const d = Math.hypot(...T.pos.map((v, i) => v - ls.ship.x[i])), r = Math.max(T.r || 0, T.stop / 6);
        return { d, x: d / T.stop, px: r / d / (ls.camera.fov * Math.PI / 180 / innerHeight), ap: !!ls.st.ap }; });
      if (!s) break;
      const t = (Date.now() - t0) / 1000;
      if (firstVisible === null && s.px > 1) firstVisible = t;
      rows.push(`${t.toFixed(1)}s ${s.x.toExponential(1)}×stop ${s.px.toFixed(1)}px`);
      if (!s.ap) { arrived = t; break; }
    }
    console.log(`${name}: disc visible at ${firstVisible?.toFixed(1)} s, arrived at ${arrived?.toFixed(1)} s → approach ${(arrived - firstVisible).toFixed(1)} s`);
    console.log('   ', rows.filter((_, i) => i % 4 === 0 || i > rows.length - 6).slice(-12).join(' | '));
    console.log('   ', logs.join(' ') || 'no errors');
    await page.close();
  }
} finally { await browser.close(); srv.close(); }
