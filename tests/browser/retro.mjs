// node retro.mjs <webdir> — Fly there: the nose stays on the target while braking (assist on); flips with assist off
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  for (const fa of ['1', '0']) {
    const page = await browser.newPage(); const logs = [];
    page.on('pageerror', e => logs.push('pageerror: ' + e.message));
    await page.setViewport({ width: 1280, height: 720 });
    await page.goto(`${srv.url}?test=1&fa=${fa}`);
    await page.waitForFunction('window.ls && window.ls.ready', { timeout: 60000 });
    await wait(800);
    await page.keyboard.press('/'); await page.keyboard.type('vega'); await wait(200);
    await page.keyboard.down('Shift'); await page.keyboard.press('Enter'); await page.keyboard.up('Shift');
    const t0 = Date.now(); let worst = 0, phases = new Set(), shot = false;
    while (Date.now() - t0 < 40000) {
      const s = await page.evaluate(() => { const T = ls.targetInfo(ls.st.target), f = ls.forward(), r = T.pos.map((v, i) => v - ls.ship.x[i]), d = Math.hypot(...r);
        return { phase: ls.st.ap?.phase || 'off', ang: Math.acos(Math.max(-1, Math.min(1, (f[0]*r[0]+f[1]*r[1]+f[2]*r[2]) / d))) * 180 / Math.PI, firing: ls.st.firing }; });
      phases.add(s.phase);
      if (s.phase === 'brake') { worst = Math.max(worst, s.ang); if (!shot) { await wait(400); await page.screenshot({ path: `retro_fa${fa}.png` }); shot = true; } }
      if (s.phase === 'off' && Date.now() - t0 > 2000) break;
      await wait(200);
    }
    console.log(`assist ${fa === '1' ? 'on ' : 'off'}: phases ${[...phases].join(' → ')} · while braking the nose was up to ${worst.toFixed(1)}° from the target ·`,
      await page.evaluate(() => ls.st.msg?.text), logs.join(' ') || '· no errors');
    await page.close();
  }
} finally { await browser.close(); srv.close(); }
