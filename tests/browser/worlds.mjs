// node worlds.mjs <webdir> — visit planets and moons and photograph them
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text().slice(0, 200)); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&fa=0`);
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 60000 });
  await wait(1500);
  // put the ship at `k` radii from a body, between the Sun-lit direction and the side by `mix`, looking at it
  const visit = (name, k, mix = 0.5, up = 0.25) => page.evaluate(([name, k, mix, up]) => {
    const b = ls.solar.byName[name], p = b.pos, d = Math.hypot(...p), toSun = p.map(v => -v / d);
    const side = [-toSun[1], toSun[0], 0], sl = Math.hypot(...side);
    const dir = toSun.map((v, i) => v * (1 - mix) + side[i] / sl * mix + (i === 2 ? up : 0)), dl = Math.hypot(...dir);
    ls.ship.x = p.map((v, i) => v + dir[i] / dl * b.r * k); ls.ship.u = [0, 0, 0];
    ls.lookAt(dir.map(v => -v)); ls.st.cam = 'cockpit';
    return `${name}: ${(b.r * 9.4607e12).toFixed(0)} km radius`;
  }, [name, k, mix, up]);
  for (const [name, k, mix, up] of [['Saturn', 7, 0.5, -0.35], ['Saturn', 7, 0.5, 0.35], ['Jupiter', 4, 0.4, 0.1], ['Io', 4, 0.3, 0.2], ['Mars', 3.2, 0.3, 0.2], ['Earth', 3.5, 1.25, 0.2], ['Titan', 4, 0.4, 0.2], ['Pluto', 5, 0.4, 0.2], ['Iapetus', 4, 0.3, 0.2]]) {
    console.log(await visit(name, k, mix, up));
    await wait(1500);
    await page.screenshot({ path: `w_${name}${up < 0 ? '_south' : ''}.png` });
  }
  console.log('Saturn moons near Saturn:', await page.evaluate(() => ['Titan', 'Rhea', 'Enceladus'].map(n => { const m = ls.solar.byName[n], s = ls.solar.byName.Saturn; return `${n} ${(Math.hypot(...m.pos.map((v, i) => v - s.pos[i])) * 9.4607e12 / 1000).toFixed(0)}k km`; }).join(', ')));
  console.log('Galilean:', await page.evaluate(() => ['Io', 'Europa', 'Ganymede', 'Callisto'].map(n => { const m = ls.solar.byName[n], s = ls.solar.byName.Jupiter; return `${n} ${(Math.hypot(...m.pos.map((v, i) => v - s.pos[i])) * 9.4607e12 / 1000).toFixed(0)}k km`; }).join(', ')));
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
