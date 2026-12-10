// node afterarrive.mjs <webdir> — after arriving, the ship can fly closer, around, and away
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&mode=assist`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 120000 });
  await wait(800);
  const dist = () => page.evaluate(() => { const T = ls.targetInfo(ls.st.target); return Math.hypot(...T.pos.map((v, i) => v - ls.ship.x[i])) / T.stop; });
  for (const [how, go] of [['autopilot (G)', async () => { await page.keyboard.down('Shift'); await page.keyboard.press('Enter'); await page.keyboard.up('Shift'); }],
                           ['flight assist (point and throttle)', async () => { await page.keyboard.press('Enter'); await wait(2500); await page.keyboard.press('z'); await page.evaluate(() => { ls.st.warpI = 9; }); }]]) {
    await page.keyboard.press('h'); await wait(300); await page.keyboard.press('3');
    await page.keyboard.press('/'); await page.keyboard.type('sirius'); await wait(200);
    await go();
    const t0 = Date.now(); while (Date.now() - t0 < 40000 && !/Arrived/.test(await page.evaluate(() => ls.st.msg?.text || ''))) await wait(250);
    await page.evaluate(() => { ls.st.warpI = 0; }); await wait(500);
    const d0 = await dist();
    // fly closer: nose on Sirius, throttle up
    await page.keyboard.press('n'); await wait(1500);
    await page.keyboard.down('w'); await wait(1200); await page.keyboard.up('w');
    await page.evaluate(() => { ls.st.warpI = 6; }); await wait(2500); await page.evaluate(() => { ls.st.warpI = 0; });
    const d1 = await dist(), msg1 = await page.evaluate(() => ls.st.msg?.text);
    // turn away and fly off
    await page.evaluate(() => { const f = ls.forward(); ls.lookAt(f.map(v => -v)); });
    await page.keyboard.down('w'); await wait(1200); await page.keyboard.up('w');
    await page.evaluate(() => { ls.st.warpI = 6; }); await wait(2500); await page.evaluate(() => { ls.st.warpI = 0; });
    const d2 = await dist();
    console.log(`${how}: arrived at ${d0.toFixed(2)}× stop distance → flew in to ${d1.toFixed(2)}× ("${msg1}") → turned and flew off to ${d2.toFixed(1)}×`);
  }
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
