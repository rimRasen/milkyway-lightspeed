// node game.mjs <webdir> — game flight (the default): goes where it points, W speeds up, coasts, autopilot
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 120000 });
  await wait(1000);
  const S = () => page.evaluate(() => { const u = ls.ship.u, ul = Math.hypot(...u), f = ls.forward();
    return { mode: ls.st.mode, kms: ul / Math.sqrt(1 + ul * ul) * 299792.458, along: ul ? (u[0] * f[0] + u[1] * f[1] + u[2] * f[2]) / ul : 0, travel: ls.st.gameA }; });
  console.log('mode at start:', (await S()).mode);
  const row = [], t0 = Date.now();
  await page.keyboard.down('w');
  for (let i = 0; i < 10; i++) { if (i === 6) await page.keyboard.up('w'); const s = await S(); row.push(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s.kms.toFixed(1)}`); await wait(500); }
  console.log('W held 3 s then released, km/s:', row.join(' | '));
  // turning: the velocity follows the nose straight away
  await page.keyboard.down('ArrowLeft'); await wait(700); await page.keyboard.up('ArrowLeft'); await wait(50);
  const s1 = await S();
  console.log(`after turning: velocity along the nose ${s1.along.toFixed(4)} (1 = straight ahead)`);
  // Shift: fast travel; stop with X
  await page.keyboard.down('Shift'); await wait(3000); await page.keyboard.up('Shift');
  console.log('Shift 3 s → travel', await page.evaluate(() => ls.st.gameA.toExponential(2)), 'light-seconds a second; speed', (await S()).kms.toFixed(0), 'km/s');
  await page.keyboard.press('x'); await wait(200);
  console.log('X →', (await S()).kms.toFixed(3), 'km/s');
  // autopilot to Sirius: turns, flies, eases in, stops in front
  await page.keyboard.press('h'); await wait(300);
  await page.keyboard.press('/'); await page.keyboard.type('Sirius'); await wait(400);
  await page.keyboard.down('Shift'); await page.keyboard.press('Enter'); await page.keyboard.up('Shift');
  const ta = Date.now(); let res = null;
  while (Date.now() - ta < 60000) { await wait(300); res = await page.evaluate(() => { const T = ls.targetInfo(ls.st.target); return { ap: !!ls.st.ap, x: Math.hypot(...T.pos.map((v, i) => v - ls.ship.x[i])) / T.stop, msg: ls.st.msg?.text }; }); if (!res.ap) break; }
  console.log(`Fly there (Sirius): ${((Date.now() - ta) / 1000).toFixed(1)} s, ended at ${res.x.toFixed(3)} × stop distance, "${res.msg}"`);
  await page.screenshot({ path: 'game_sirius.png' });
  // flying at a target by hand: ease in and stop in front of it
  await page.keyboard.press('h'); await wait(300);
  await page.keyboard.press('/'); await page.keyboard.type('Vega'); await wait(400); await page.keyboard.press('Enter'); await wait(2500);
  await page.keyboard.down('Shift');
  for (let i = 0; i < 40 && (await page.evaluate(() => ls.st.gameA)) < 3e9; i++) await wait(200);
  await page.keyboard.up('Shift');
  const tb = Date.now(); let r2 = null;
  while (Date.now() - tb < 40000) { await wait(300); r2 = await page.evaluate(() => { const T = ls.targetInfo(ls.st.target); return { x: Math.hypot(...T.pos.map((v, i) => v - ls.ship.x[i])) / T.stop, arr: ls.st.arrivedAt }; }); if (r2.arr) break; }
  console.log(`by hand to Vega: ${r2.arr ? 'stopped in front, ' : 'not arrived, '}${r2.x.toFixed(3)} × stop distance`);
  // Y cycles the modes
  const modes = [];
  for (let i = 0; i < 3; i++) { await page.keyboard.press('y'); await wait(100); modes.push(await page.evaluate(() => ls.st.mode)); }
  console.log('Y cycles:', modes.join(' → '));
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
