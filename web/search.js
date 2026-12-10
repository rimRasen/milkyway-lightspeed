// Search for anything in the sky: star names, Bayer and Flamsteed designations (Greek letters typed in any
// form, constellations abbreviated or in full), HIP and HD numbers, planets, the Moon and the Sun.

const GREEK = { α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', ε: 'epsilon', ζ: 'zeta', η: 'eta', θ: 'theta', ι: 'iota', κ: 'kappa',
  λ: 'lambda', μ: 'mu', ν: 'nu', ξ: 'xi', ο: 'omicron', π: 'pi', ρ: 'rho', σ: 'sigma', τ: 'tau', υ: 'upsilon', φ: 'phi', χ: 'chi', ψ: 'psi', ω: 'omega' };
// three-letter abbreviations used in catalogues (alf, bet, …)
const GREEK3 = { alpha: 'alf', beta: 'bet', gamma: 'gam', delta: 'del', epsilon: 'eps', zeta: 'zet', eta: 'eta', theta: 'tet', iota: 'iot',
  kappa: 'kap', lambda: 'lam', mu: 'mu', nu: 'nu', xi: 'xi', omicron: 'omi', pi: 'pi', rho: 'rho', sigma: 'sig', tau: 'tau', upsilon: 'ups',
  phi: 'phi', chi: 'chi', psi: 'psi', omega: 'ome' };
// IAU constellation abbreviations and genitives
const CON = {
  And: 'Andromedae', Ant: 'Antliae', Aps: 'Apodis', Aqr: 'Aquarii', Aql: 'Aquilae', Ara: 'Arae', Ari: 'Arietis', Aur: 'Aurigae',
  Boo: 'Bootis', Cae: 'Caeli', Cam: 'Camelopardalis', Cnc: 'Cancri', CVn: 'Canum Venaticorum', CMa: 'Canis Majoris', CMi: 'Canis Minoris',
  Cap: 'Capricorni', Car: 'Carinae', Cas: 'Cassiopeiae', Cen: 'Centauri', Cep: 'Cephei', Cet: 'Ceti', Cha: 'Chamaeleontis', Cir: 'Circini',
  Col: 'Columbae', Com: 'Comae Berenices', CrA: 'Coronae Australis', CrB: 'Coronae Borealis', Crv: 'Corvi', Crt: 'Crateris', Cru: 'Crucis',
  Cyg: 'Cygni', Del: 'Delphini', Dor: 'Doradus', Dra: 'Draconis', Equ: 'Equulei', Eri: 'Eridani', For: 'Fornacis', Gem: 'Geminorum',
  Gru: 'Gruis', Her: 'Herculis', Hor: 'Horologii', Hya: 'Hydrae', Hyi: 'Hydri', Ind: 'Indi', Lac: 'Lacertae', Leo: 'Leonis',
  LMi: 'Leonis Minoris', Lep: 'Leporis', Lib: 'Librae', Lup: 'Lupi', Lyn: 'Lyncis', Lyr: 'Lyrae', Men: 'Mensae', Mic: 'Microscopii',
  Mon: 'Monocerotis', Mus: 'Muscae', Nor: 'Normae', Oct: 'Octantis', Oph: 'Ophiuchi', Ori: 'Orionis', Pav: 'Pavonis', Peg: 'Pegasi',
  Per: 'Persei', Phe: 'Phoenicis', Pic: 'Pictoris', Psc: 'Piscium', PsA: 'Piscis Austrini', Pup: 'Puppis', Pyx: 'Pyxidis', Ret: 'Reticuli',
  Sge: 'Sagittae', Sgr: 'Sagittarii', Sco: 'Scorpii', Scl: 'Sculptoris', Sct: 'Scuti', Ser: 'Serpentis', Sex: 'Sextantis', Tau: 'Tauri',
  Tel: 'Telescopii', Tri: 'Trianguli', TrA: 'Trianguli Australis', Tuc: 'Tucanae', UMa: 'Ursae Majoris', UMi: 'Ursae Minoris', Vel: 'Velorum',
  Vir: 'Virginis', Vol: 'Volantis', Vul: 'Vulpeculae',
};

const fold = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[αβγδεζηθικλμνξοπρστυφχψω]/g, c => GREEK[c] + ' ').replace(/[^a-z0-9]+/g, ' ').trim();

/** Every way of writing a designation like "α CMa" or "61 Cyg": Greek in any form, constellation abbreviated or in full. */
function forms(des) {
  const m = des.match(/^(\S+?)(\d*) (\S+)$/);
  if (!m) return [fold(des)];
  const [, letter, comp, con] = m;
  const full = CON[con] ? fold(CON[con]) : fold(con);
  const g = GREEK[letter];
  const letters = g ? [g, GREEK3[g]] : [letter];
  const out = [];
  for (const L of letters) for (const C of [fold(con), full]) out.push(fold(`${L}${comp ? ' ' + comp : ''} ${C}`), fold(`${L}${comp} ${C}`), fold(`${L} ${C}`));
  return [...new Set(out)];
}

/**
 * entries: [{ label, sub, keys: [folded strings], target, kind }]. Build once; query is fast enough for every keystroke.
 */
export function buildIndex({ names, ids, count, bodies, mag = () => 0, extra = [] }) {
  const entries = [];
  for (const x of bodies) {
    const b = typeof x === 'string' ? x : x.name, sub = typeof x === 'string' ? (b === 'Sun' ? 'our star' : b === 'Moon' ? "Earth's moon" : 'planet') : x.sub;
    entries.push({ label: b, sub, keys: [fold(b)], target: { kind: 'body', name: b }, kind: 'body' });
  }
  for (const [i, name, des] of names) {
    if (name === 'Sun') continue;
    const keys = [];
    if (name) keys.push(fold(name));
    if (des) keys.push(...forms(des));
    const hip = ids[i * 2], hd = ids[i * 2 + 1];
    if (hip) keys.push(`hip ${hip}`);
    if (hd) keys.push(`hd ${hd}`);
    entries.push({ label: name || des, sub: [name ? des : '', hip ? `HIP ${hip}` : hd ? `HD ${hd}` : ''].filter(Boolean).join(' · '), keys, target: { kind: 'star', i }, kind: 'star', mag: mag(i) });
  }
  for (const x of extra) entries.push({ label: x.label, sub: x.sub, keys: [fold(x.label), ...(x.keys || [])], target: x.target, kind: 'other' });
  // catalogue numbers for every star, looked up directly rather than listed
  const hipIndex = new Map(), hdIndex = new Map();
  for (let i = 0; i < count; i++) { if (ids[i * 2]) hipIndex.set(ids[i * 2], i); if (ids[i * 2 + 1]) hdIndex.set(ids[i * 2 + 1], i); }
  return { entries, hipIndex, hdIndex };
}

export function query(index, text, limit = 8) {
  const q = fold(text);
  if (!q) return [];
  const num = q.match(/^(hip|hd)\s*(\d+)$/);
  if (num) {
    const i = (num[1] === 'hip' ? index.hipIndex : index.hdIndex).get(+num[2]);
    if (i === undefined) return [];
    const named = index.entries.find(e => e.target.kind === 'star' && e.target.i === i);
    return [named || { label: `${num[1].toUpperCase()} ${num[2]}`, sub: 'no common name', target: { kind: 'star', i }, kind: 'star' }];
  }
  const scored = [];
  for (const e of index.entries) {
    let best = 0;
    for (const k of e.keys) {
      if (k === q) best = Math.max(best, 100);
      else if (k.startsWith(q)) best = Math.max(best, 80 - Math.min(20, k.length - q.length));
      else if (k.includes(' ' + q)) best = Math.max(best, 55);
      else if (k.includes(q)) best = Math.max(best, 35);
    }
    if (best) scored.push([best + (e.kind === 'body' ? 5 : 0), e]);
  }
  scored.sort((a, b) => b[0] - a[0] || (a[1].mag ?? -99) - (b[1].mag ?? -99));     // ties: brighter (as seen from Earth) first
  return scored.slice(0, limit).map(s => s[1]);
}
