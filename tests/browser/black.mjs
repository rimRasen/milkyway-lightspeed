// reproduce: point at the Moon / Sun and fly there; log the state and how dark the screen is
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  for (const target of ['Moon', 'Sun']) {
    const page = await browser.newPage(); const logs = [];
    page.on('pageerror', e => logs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text().slice(0, 200)); });
    await page.setViewport({ width: 1280, height: 720 });
    await page.goto(`${srv.url}?test=1&fa=0`);
    await page.waitForFunction('window.ls && window.ls.ready', { timeout: 60000 });
    await page.evaluate(t => { const b = ls.solar.bodies.find(x => x.name === t); ls.lookAt(b.pos.map((v, i) => v - ls.ship.x[i])); }, target);
    await wait(800);
    const probe = async label => {
      const r = await page.evaluate(t => {
        const b = ls.solar.bodies.find(x => x.name === t), d = Math.hypot(...b.pos.map((v, i) => v - ls.ship.x[i]));
        const c = document.querySelector('canvas'), g = document.createElement('canvas'); g.width = 64; g.height = 36;
        const x = g.getContext('2d'); x.drawImage(c, 0, 0, 64, 36); const px = x.getImageData(0, 0, 64, 36).data;
        let sum = 0; for (let i = 0; i < px.length; i += 4) sum += px[i] + px[i + 1] + px[i + 2];
        return { distKm: Math.round((d - b.r) * 9.4607e12), mlimEff: ls.st.mlimEff?.toFixed(1), q: ls.shipQ.toArray().map(v => v.toFixed(3)).join(','),
                 x: ls.ship.x.some(Number.isNaN) ? 'NaN!' : 'ok', bright: (sum / (64 * 36 * 3)).toFixed(1), speed: (document.getElementById('hud').innerText + '\n' + document.getElementById('hud2').innerText).split('\n')[0] };
      }, target);
      console.log(target, label.padEnd(14), JSON.stringify(r));
    };
    await probe('pointing');
    await page.screenshot({ path: `black_${target}_0.png` });
    for (let i = 0; i < 5; i++) await page.keyboard.press('.');      // ×100,000
    await page.keyboard.press('4');
    await page.keyboard.down('w');
    for (let k = 1; k <= 6; k++) { await wait(500); await probe(`firing ${k * 0.5}s`); }
    await page.keyboard.up('w');
    await page.screenshot({ path: `black_${target}_1.png` });
    for (let k = 1; k <= 3; k++) { await wait(700); await probe(`coasting ${k}`); }
    await page.screenshot({ path: `black_${target}_2.png` });
    console.log(logs.join('\n') || 'no errors');
    await page.close();
  }
} finally { await browser.close(); srv.close(); }
