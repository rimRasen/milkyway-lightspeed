// node mapzoom.mjs <webdir> — zoom the map with the cursor on the Sun; the Sun should stay under it
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 120000 });
  await wait(1500); await page.keyboard.press('u'); await wait(2500);
  const sun = await page.evaluate(() => ls.mapProject([0, 0, 0]));
  console.log('Sun on screen before:', sun.map(Math.round));
  await page.mouse.move(sun[0], sun[1]);
  for (let i = 0; i < 8; i++) { await page.mouse.wheel({ deltaY: -300 }); await wait(150); }
  await wait(800);
  console.log('after zooming ×', (95000 / await page.evaluate(() => ls.st.map.H)).toFixed(1), '· Sun on screen:', (await page.evaluate(() => ls.mapProject([0, 0, 0]))).map(Math.round));
  await page.screenshot({ path: 'pt/36_mapzoom_sun.png' });
} finally { await browser.close(); srv.close(); }
