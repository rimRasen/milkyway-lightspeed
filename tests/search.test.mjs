// node tests/search.test.mjs — the search finds things however they are typed
import fs from 'node:fs';
import { buildIndex, query } from '../web/search.js';
const meta = JSON.parse(fs.readFileSync(new URL('../web/data/hyg.json', import.meta.url)));
const ids = new Int32Array(fs.readFileSync(new URL('../web/data/hyg-ids.bin', import.meta.url)).buffer.slice(0));
const hyg = new Float32Array(fs.readFileSync(new URL('../web/data/hyg.bin', import.meta.url)).buffer.slice(0));
const mag = i => { const o = i * 8, d = Math.hypot(hyg[o] + hyg[o + 3], hyg[o + 1] + hyg[o + 4], hyg[o + 2] + hyg[o + 5]) / 3.2616; return hyg[o + 6] + 5 * Math.log10(Math.max(d, 1e-9)) - 5; };
const idx = buildIndex({ mag, names: meta.names, ids, count: meta.count, bodies: ['Sun', 'Mercury', 'Venus', 'Earth', 'Moon', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'] });
let fail = 0;
const expect = (q, want) => { const r = query(idx, q)[0]; const ok = r && (r.label === want || r.sub.includes(want)); if (!ok) fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} "${q}" → ${r ? r.label + (r.sub ? ' (' + r.sub + ')' : '') : 'nothing'}`); };
expect('betelgeuse', 'Betelgeuse'); expect('Betel', 'Betelgeuse'); expect('alpha orionis', 'Betelgeuse'); expect('α Ori', 'Betelgeuse');
expect('alf ori', 'Betelgeuse'); expect('HIP 27989', 'Betelgeuse'); expect('hd39801', 'Betelgeuse');
expect('proxima', 'Proxima Centauri'); expect('alpha centauri', 'Rigil Kentaurus'); expect('61 cyg', '61 Cyg');
expect('sirius', 'Sirius'); expect('vega', 'Vega'); expect('mars', 'Mars'); expect('moon', 'Moon'); expect('polaris', 'Polaris');
expect('Barnard', "Barnard's Star"); expect('eps eri', 'Ran');
console.log(fail ? `${fail} FAILED` : 'all passed'); process.exit(fail ? 1 : 0);
