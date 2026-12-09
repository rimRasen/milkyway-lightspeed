// node close.mjs <webdir> — fly up to stars and the Sun and photograph them
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') logs.push('error: ' + m.text().slice(0, 300)); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&fa=0`);
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 60000 });
  await page.evaluate(() => {
    window.goStar = (hip, radii, side = [0.3, 0.5, 0.8]) => {
      const L = ls, S = L.S; let bi = 0;
      if (hip) for (let i = 0; i < S.n; i++) if (L.ids[i * 2] === hip) { bi = i; break; }
      const p = [S.hi[bi*3] + S.lo[bi*3], S.hi[bi*3+1] + S.lo[bi*3+1], S.hi[bi*3+2] + S.lo[bi*3+2]];
      const r = L.radius[bi], n = Math.hypot(...side), off = side.map(v => v / n * r * radii);
      L.ship.x = p.map((v, i) => v + off[i]); L.ship.u = [0, 0, 0]; L.ship.light = false;
      L.lookAt(off.map(v => -v));
      return `star ${bi}, radius ${(r / 7.3535e-8).toFixed(1)} solar radii`;
    };
  });
  const views = [
    ['sun_earth', `(() => { const L = ls, e = L.solar.bodies.find(b => b.name === 'Earth').pos; L.ship.x = e.map(v => v * 1.0000001); L.lookAt(e.map(v => -v)); return 'from Earth'; })()`],
    ['sun_close', `goStar(0, 4, [1, 0.2, 0.1])`],
    ['sun_side', `goStar(0, 3, [0.1, 1, 0.3])`],
    ['betelgeuse', `goStar(27989, 4)`],
    ['sirius', `goStar(32349, 5)`],
    ['vega', `goStar(91262, 4)`],
    ['altair', `goStar(97649, 3.2, [0.2, 0.9, 0.3])`],
    ['regulus', `goStar(49669, 3.2, [0.5, 0.3, 0.8])`],
  ];
  for (const [name, js] of views) {
    const r = await page.evaluate(js);
    await wait(1500);
    await page.screenshot({ path: `c_${name}.png` });
    const h = await page.evaluate(() => (document.getElementById('hud').innerText + '\n' + document.getElementById('hud2').innerText).split('\n').filter(l => /Nearest|From the Sun|Eyes/.test(l) || l.startsWith('Nearest')).join(' | '));
    console.log(name.padEnd(12), r, '|', (await page.evaluate(() => (document.getElementById('hud').innerText + '\n' + document.getElementById('hud2').innerText).split('\n').map((l, i, a) => l === 'Nearest star' ? a[i + 1] : null).find(Boolean))) );
  }
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
