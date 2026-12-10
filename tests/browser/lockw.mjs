// node lockw.mjs <webdir> — W makes the speed climb within a second or two; the autopilot locks the controls
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&mode=assist`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 120000 });
  await wait(1000);
  const km = () => page.evaluate(() => Math.hypot(...ls.ship.u) / Math.sqrt(1 + Math.hypot(...ls.ship.u) ** 2) * 299792.458);
  // hold W for one second, then watch the speed follow
  await page.keyboard.down('w'); await wait(1000); await page.keyboard.up('w');
  const row = [];
  for (let i = 0; i < 8; i++) { row.push(`${(i * 0.5).toFixed(1)}s ${(await km()).toFixed(0)} km/s`); await wait(500); }
  console.log('W held 1 s → set to', await page.evaluate(() => (ls.st.uSet * 299792.458).toFixed(0)), 'km/s; speed:', row.join(' | '));
  await page.screenshot({ path: 'lockw_accel.png' });
  // autopilot: keys and left-drag ignored, wheel zooms, right-drag looks around, left click stops
  await page.keyboard.press('x'); await wait(300);
  await page.keyboard.press('/'); await page.keyboard.type('Sirius'); await wait(400);
  await page.keyboard.down('Shift'); await page.keyboard.press('Enter'); await page.keyboard.up('Shift');
  await wait(1500);
  const q0 = await page.evaluate(() => ls.shipQ.toArray().map(v => v.toFixed(4)).join());
  await page.keyboard.down('ArrowLeft'); await page.keyboard.down('w'); await wait(600); await page.keyboard.up('ArrowLeft'); await page.keyboard.up('w');
  await page.keyboard.press('b'); await page.keyboard.press('h');
  const afterKeys = await page.evaluate(() => !!ls.st.ap);
  const d0 = await page.evaluate(() => ls.st.dist);
  await page.mouse.move(640, 360); await page.mouse.wheel({ deltaY: 400 }); await wait(300);
  const d1 = await page.evaluate(() => ls.st.dist);
  await page.mouse.move(640, 360); await page.mouse.down({ button: 'right' }); await page.mouse.move(760, 330, { steps: 6 }); await page.mouse.up({ button: 'right' });
  const orbit = await page.evaluate(() => ls.st.orbit.yaw.toFixed(2));
  const stillOn = await page.evaluate(() => !!ls.st.ap);
  await page.screenshot({ path: 'lockw_ap.png' });
  await page.mouse.click(300, 500); await wait(300);
  const stopped = await page.evaluate(() => !ls.st.ap);
  console.log(`autopilot: on after arrows/W/B/H: ${afterKeys} · wheel zoom ${d0.toFixed(0)}→${d1.toFixed(0)} · right-drag orbit yaw ${orbit} · still on: ${stillOn} · left click stopped it: ${stopped}`);
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
