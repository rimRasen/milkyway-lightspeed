// node fly.mjs <webdir> — fly with the keyboard: thrust, fast-forward, brake, light-speed mode
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&fa=0`);
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 60000 });
  const hud = async l => console.log(l.padEnd(28), '|', (await page.evaluate(() => (document.getElementById('hud').innerText + '\n' + document.getElementById('hud2').innerText))).split('\n').slice(0, 9).join(' | '));
  const state = () => page.evaluate(() => ({ b: ls.P.betaOf(ls.ship.u), tau: ls.ship.tau, t: ls.ship.t }));
  for (let i = 0; i < 6; i++) await page.keyboard.press('.');        // fast-forward ×1,000,000
  await page.keyboard.down('w'); await wait(2000); await page.keyboard.up('w');
  const s1 = await state();
  await hud('after 2 s of W at ×10⁶');
  // check against the closed form: thrusting from rest for ship time τ at 1 g gives β = tanh(gτ)
  console.log('   β vs tanh(g·τ_thrust): consistent if β ≈', Math.tanh(1.0323 * s1.tau).toFixed(4), '(τ includes a moment of coasting, so β is a little lower)');
  await page.keyboard.press('b');                      // turns tail-first (~2 s), then fires until stopped
  const t0 = Date.now();
  while (Date.now() - t0 < 15000 && await page.evaluate(() => Math.hypot(...ls.ship.u) > 0)) await wait(250);
  await hud(`after braking (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  await page.keyboard.press('4'); for (let i = 0; i < 3; i++) await page.keyboard.press('.');
  await page.keyboard.down('w'); await wait(1500); await page.keyboard.up('w');
  await hud('1000 g, ×10⁹, 1.5 s');
  await page.keyboard.press('l'); await wait(1000);
  await hud('light-speed mode');
  await page.screenshot({ path: 'fly_light.png' });
  await page.keyboard.press('l'); await page.keyboard.press('h'); await wait(500);
  await hud('home');
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
