// node arrive.mjs <webdir> — fly to distant stars, point at them on arrival, check the screen isn't black
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
const stars = process.argv.slice(3).length ? process.argv.slice(3) : ['Rigel', 'Deneb', 'Polaris', 'Antares', 'Canopus', 'Betelgeuse', 'Arcturus', 'Spica'];
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') logs.push('error: ' + m.text().slice(0, 200)); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&mode=assist`);
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 60000 });
  await wait(800);
  for (const name of stars) {
    await page.keyboard.press('h'); await wait(300);
    await page.keyboard.press('4');
    await page.keyboard.press('/'); await page.keyboard.type(name.toLowerCase()); await wait(200);
    await page.keyboard.down('Shift'); await page.keyboard.press('Enter'); await page.keyboard.up('Shift');
    const t0 = Date.now();
    while (Date.now() - t0 < 40000 && await page.evaluate(() => !!ls.st.ap || performance.now() < 0)) await wait(250);
    await page.keyboard.press('n'); await wait(2500);              // point at it
    const r = await page.evaluate(() => {
      const c = document.querySelector('canvas'), g = document.createElement('canvas'); g.width = 128; g.height = 72;
      const x = g.getContext('2d'); x.drawImage(c, 0, 0, 128, 72); const px = x.getImageData(0, 0, 128, 72).data;
      let sum = 0, lit = 0; for (let i = 0; i < px.length; i += 4) { const v = px[i] + px[i + 1] + px[i + 2]; sum += v; if (v > 60) lit++; }
      const T = ls.targetInfo(ls.st.target);
      return { mean: (sum / (128 * 72 * 3)).toFixed(1), litPct: (lit / (128 * 72) * 100).toFixed(1), msg: ls.st.msg?.text, mlimEff: ls.st.mlimEff?.toFixed(1),
        dazzle: ls.st.dazzle, rSun: (T.r / 7.3535e-8).toFixed(1), stopAU: (T.stop / 1.58125e-5).toFixed(3),
        dAU: (Math.hypot(...T.pos.map((v, i) => v - ls.ship.x[i])) / 1.58125e-5).toFixed(3), hud: document.getElementById('hud').innerText.split('\n')[0] };
    });
    console.log(name.padEnd(11), JSON.stringify(r));
    await page.screenshot({ path: `arrive_${name}.png` });
  }
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
