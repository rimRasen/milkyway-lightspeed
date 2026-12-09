// node views.mjs <webdir>  (from tests/browser: node views.mjs ../../web) — a set of views driven through window.ls, plus timing
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') logs.push('error: ' + m.text()); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1`);
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 60000 });
  const orion = [0.1305, 0.9914, 0];
  const at = (name, g, look = 1) => [name, `(() => { const L = ls; L.ship.light = false; L.lookAt([${orion}].map(v => v * ${look})); const u = Math.sinh(Math.acosh(${g})); L.ship.u = [${orion}].map(v => v * u); })()`];
  const shots = [
    at('g10', 10), at('g100', 100), at('g300', 300), at('g1000', 1000), ['g1000side', `(() => { const L = ls; L.ship.light = false; const u = Math.sinh(Math.acosh(1000)); L.ship.u = [${orion}].map(v => v * u); L.lookAt([0,0,1]); })()`],
    ['light', `(() => { const L = ls; L.ship.u = [0,0,0]; L.lookAt([${orion}]); L.ship.light = true; L.ship.ldir = L.forward(); })()`],
  ];
  for (const [name, js] of shots) {
    const r = await page.evaluate(js);
    await wait(1500);
    await page.screenshot({ path: `v_${name}.png` });
    console.log(name, r || '', '|', await page.evaluate(() => (document.getElementById('hud').innerText + '\n' + document.getElementById('hud2').innerText).split('\n').slice(0, 7).join(' | ')));
  }
  const fps = await page.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { if (++n === 120) res(120000 / (performance.now() - t0)); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  console.log('frames per second (headless):', fps.toFixed(0));
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
