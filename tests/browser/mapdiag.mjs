import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&mode=assist`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 120000 });
  await wait(1500); await page.keyboard.press('u'); await wait(5000);
  const lit = () => page.evaluate(() => { const c = document.querySelector('canvas'), g = document.createElement('canvas'); g.width = 320; g.height = 180;
    const x = g.getContext('2d'); x.drawImage(c, 0, 0, 320, 180); const p = x.getImageData(0, 0, 320, 180).data; let n = 0; for (let i = 0; i < p.length; i += 4) if (p[i] + p[i + 1] + p[i + 2] > 600) n++; return n; });
  console.log('all:', await lit(), 'saturated px');
  await page.evaluate(() => { for (const L of Object.values(ls.galaxy.layers)) L.points.visible = false; }); await wait(300);
  console.log('markers off:', await lit());
  await page.evaluate(() => { ls.S.points.visible = false; }); await wait(300);
  console.log('+ HYG off:', await lit());
  await page.evaluate(() => { ls.gaia.tick = () => {}; for (const l of ls.gaia.loaded.values()) l.points.visible = false; }); await wait(300);
  console.log('+ Gaia off:', await lit());
  await page.evaluate(() => { for (const b of ls.solar.bodies) b.mesh.visible = false; }); await wait(300);
  console.log('+ planets off:', await lit());
  await page.screenshot({ path: 'mapdiag.png' });
} finally { await browser.close(); srv.close(); }
