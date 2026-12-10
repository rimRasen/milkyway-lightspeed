// node assist.mjs <webdir> — flight assist: speed up, turn round, slide, arrive at a star without overshooting
import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage(); const logs = [];
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') logs.push('error: ' + m.text().slice(0, 300)); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1&mode=assist`);
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 60000 });
  await wait(800);
  const st = () => page.evaluate(() => { const f = ls.forward(), u = ls.ship.u, l = Math.hypot(...u);
    return { kms: (ls.P.betaOf(u) * 299792.458).toFixed(2), along: l ? ((f[0]*u[0]+f[1]*u[1]+f[2]*u[2]) / l).toFixed(3) : '—', set: ls.st.uSet, firing: ls.st.firing }; });
  // speed up: W for 1 s raises the set speed; the engines follow
  await page.keyboard.down('w'); await wait(1000); await page.keyboard.up('w'); await wait(2500);
  console.log('after W 1 s:', JSON.stringify(await st()), '(set speed', await page.evaluate(() => (ls.P.betaOf([ls.st.uSet, 0, 0]) * 299792.458).toFixed(2)), 'km/s)');
  // turn round 180°: velocity should follow the nose (along → +1)
  await page.evaluate(() => { const f = ls.forward(); ls.lookAt(f.map(v => -v)); });
  for (const t of [300, 1000, 3000]) { await wait(t === 300 ? 300 : t - 300); console.log(`turned round, +${t} ms:`, JSON.stringify(await st())); }
  // slide: D adds a sideways component
  await page.keyboard.down('d'); await wait(1200);
  console.log('sliding right:', await page.evaluate(() => { const r = new ls.THREE.Vector3(1, 0, 0).applyQuaternion(ls.shipQ), u = ls.ship.u, l = Math.hypot(...u); return `sideways share of velocity ${((u[0]*r.x+u[1]*r.y+u[2]*r.z) / l).toFixed(2)}`; }));
  await page.keyboard.up('d'); await wait(1500);
  // arrive at Barnard's Star: point at it, full throttle, fast-forward; it must stop in front, not overshoot
  await page.keyboard.press('/'); await page.keyboard.type('barnard'); await page.keyboard.press('Enter'); await wait(2500);
  await page.keyboard.press('3'); await page.keyboard.press('z');
  for (let i = 0; i < 9; i++) await page.keyboard.press('.');
  const t0 = Date.now(); let minD = 1e9, lastD = 0;
  while (Date.now() - t0 < 30000) {
    const s = await page.evaluate(() => { const T = ls.targetInfo(ls.st.target); return { d: Math.hypot(...T.pos.map((v, i) => v - ls.ship.x[i])) / T.stop, b: ls.P.betaOf(ls.ship.u), arr: ls.st.arriving }; });
    minD = Math.min(minD, s.d); lastD = s.d;
    if (s.b < 1e-6 && s.d < 3) break;
    await wait(300);
  }
  console.log(`Barnard's Star: closest ${minD.toFixed(3)} × stop distance, now ${lastD.toFixed(3)} × (1 = parked right in front), ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await page.screenshot({ path: 'assist_barnard.png' });
  // the case from play-testing: fly past Sirius fast, then turn round towards it
  await page.evaluate(() => { const S = ls.S; let bi = 0; for (let i = 0; i < S.n; i++) if (ls.ids[i * 2] === 32349) bi = i;
    const p = [S.hi[bi*3] + S.lo[bi*3], S.hi[bi*3+1] + S.lo[bi*3+1], S.hi[bi*3+2] + S.lo[bi*3+2]], d = Math.hypot(...p), out = p.map(v => v / d);
    ls.ship.x = p.map((v, i) => v + out[i] * 0.5); ls.ship.u = out.map(v => v * 2); ls.lookAt(out); ls.setTarget({ kind: 'star', i: bi }); ls.st.throttle = 0.65; ls.st.warpI = 7; });
  await wait(1500);
  console.log('Sirius, flying away at 89% c:', await page.evaluate(() => { const T = ls.targetInfo(ls.st.target); return `${(Math.hypot(...T.pos.map((v, i) => v - ls.ship.x[i]))).toFixed(2)} ly away`; }));
  await page.keyboard.press('n');                    // turn to face it; flight assist does the rest
  const t1 = Date.now(); let out = '';
  while (Date.now() - t1 < 40000) {
    const s = await page.evaluate(() => { const T = ls.targetInfo(ls.st.target); return { d: Math.hypot(...T.pos.map((v, i) => v - ls.ship.x[i])) / T.stop, b: ls.P.betaOf(ls.ship.u), msg: ls.st.msg?.text }; });
    out = `${s.d.toFixed(3)} � stop distance, ${(s.b * 100).toFixed(4)}% c, "${s.msg}"`;
    if (s.b < 1e-7 && s.d < 2) break;
    await wait(300);
  }
  console.log(`Sirius after turning round: ${out}, ${((Date.now() - t1) / 1000).toFixed(1)} s`);
  await page.screenshot({ path: 'assist_sirius.png' });
  console.log(logs.join('\n') || 'no errors');
} finally { await browser.close(); srv.close(); }
