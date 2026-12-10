import { serve, launch, wait } from './serve.mjs';
const srv = await serve(process.argv[2]), browser = await launch();
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(`${srv.url}?test=1`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('window.ls && window.ls.ready', { timeout: 120000 });
  await wait(1500); await page.keyboard.press('u'); await wait(1500);
  for (let k = 0; k < 4; k++) {
    const r = await page.evaluate(async () => {
      const s0 = ls.mapProject([0, 0, 0]); const c0 = [...ls.st.map.c], H0 = ls.st.map.H;
      document.querySelector('canvas').dispatchEvent(new WheelEvent('wheel', { deltaY: -300, clientX: s0[0], clientY: s0[1] }));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const s1 = ls.mapProject([0, 0, 0]);
      return `H ${H0.toFixed(0)}→${ls.st.map.H.toFixed(0)} sun ${s0.map(Math.round)} → ${s1.map(Math.round)} · dc ${ls.st.map.c.map((v, i) => (v - c0[i]).toFixed(0))}`;
    });
    console.log(r);
  }
} finally { await browser.close(); srv.close(); }
