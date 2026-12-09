// Special-relativistic ship physics. Units: light-years and Julian years, so c = 1.
// Positions and times are in the galaxy's rest frame ("Earth time"); tau is the ship's own clock.

export const YEAR_S = 365.25 * 86400;
export const LY_M = 9460730472580800;
export const G = 9.80665 * YEAR_S * YEAR_S / LY_M;        // 1 g in ly / yr²  (≈ 1.0323)
export const AU_LY = 149597870700 / LY_M;
export const PC_LY = 3.261563777;
export const GAMMA_MAX = 1e10;                            // the ship's top speed: time on board 10 billion times slower
export const PHI_MAX = Math.acosh(GAMMA_MAX);

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.sqrt(dot(a, a));

export const gammaOf = u => Math.sqrt(1 + dot(u, u));    // u = proper velocity γv
export const rapidityOf = u => Math.asinh(len(u));
export const betaOf = u => { const l = len(u); return l / Math.sqrt(1 + l * l); };
/** 1 - β, accurate even when β is 0.999999999999 */
export const oneMinusBeta = u => { const l = len(u), g = Math.sqrt(1 + l * l); return 1 / (g * (g + l)); };

export function newShip(x = [0, 0, 0]) {
  return { x: [...x], u: [0, 0, 0], tau: 0, t: 0, light: false, ldir: [0, 0, 1] };
}

function coast(s, h) {
  const g = gammaOf(s.u);
  for (let i = 0; i < 3; i++) s.x[i] += s.u[i] * h;
  s.t += g * h; s.tau += h;
}

// Thrust a (ly/yr²) along the unit vector n, with n parallel to the velocity (or the ship at rest):
// rapidity grows linearly with ship time and everything has a closed form.
// Returns the ship time used (less than h if braking stops the ship or the rapidity cap is reached).
function parallel(s, a, n, h, brake) {
  const ul = len(s.u);
  const phi0 = ul === 0 ? 0 : Math.sign(dot(s.u, n)) * Math.asinh(ul);
  let used = h, phi1 = phi0 + a * h, stopped = false;
  if (brake && phi0 < 0 && phi1 >= 0) { phi1 = 0; used = -phi0 / a; stopped = true; }
  if (phi1 > PHI_MAX) { phi1 = PHI_MAX; used = (PHI_MAX - phi0) / a; }
  const dx = (Math.cosh(phi1) - Math.cosh(phi0)) / a, dt = (Math.sinh(phi1) - Math.sinh(phi0)) / a;
  for (let i = 0; i < 3; i++) { s.x[i] += n[i] * dx; s.u[i] = n[i] * Math.sinh(phi1); }
  s.t += dt; s.tau += used;
  return { used, stopped };
}

/** Velocity composition: a boost of rapidity d along n, as measured in the ship's rest frame. Returns the new proper velocity. */
export function compose(u, n, d) {
  const g = gammaOf(u), ul2 = dot(u, u), ch = Math.cosh(d), sh = Math.sinh(d);
  const k = ul2 > 0 ? (g - 1) / ul2 * dot(u, n) * sh + ch : 0;     // coefficient on u
  return [n[0] * sh + k * u[0], n[1] * sh + k * u[1], n[2] * sh + k * u[2]];
}

/**
 * Advance the ship by h years of ship time with thrust a (ly/yr²) along the unit vector n (galaxy-frame
 * direction the ship faces). brake: n is against the velocity and the thrust cuts out at rest.
 * Returns true if braking brought the ship to rest.
 */
export function step(s, a, n, h, brake = false) {
  if (!(a > 0) || h <= 0) { coast(s, h); return false; }
  let rem = h, subs = 0, maxSubs = 4000;
  while (rem > 1e-15) {
    const ul = len(s.u);
    if (ul < 1e-300 || Math.abs(dot(s.u, n)) / ul > 1 - 1e-12) {
      const r = parallel(s, a, n, rem, brake);
      rem -= r.used;
      if (r.stopped) { coast(s, rem); return true; }
      if (rem > 1e-15) { coast(s, rem); }          // rapidity cap reached: coast the rest
      return false;
    }
    // general direction: small steps of exact velocity composition, trapezoid for position and time
    let hs = Math.min(rem, 0.02 / a);
    if (subs + rem / hs > maxSubs) hs = rem / Math.max(1, maxSubs - subs);
    const u0 = s.u, g0 = gammaOf(u0), u1 = compose(u0, n, a * hs);
    if (rapidityOf(u1) > PHI_MAX) { const k = Math.sinh(PHI_MAX) / len(u1); for (let i = 0; i < 3; i++) u1[i] *= k; }
    const g1 = gammaOf(u1);
    for (let i = 0; i < 3; i++) s.x[i] += 0.5 * (u0[i] + u1[i]) * hs;
    s.u = u1; s.t += 0.5 * (g0 + g1) * hs; s.tau += hs; rem -= hs; subs++;
    if (brake && dot(s.u, n) > 0) { s.u = [0, 0, 0]; coast(s, rem); return true; }
  }
  return false;
}

/** The impossible mode: exactly light speed along n for dt years of Earth time. The ship's clock stands still. */
export function stepLight(s, n, dt) {
  for (let i = 0; i < 3; i++) s.x[i] += n[i] * dt;
  s.t += dt;
}

/** Accelerate to the midpoint, flip, brake: ship time and Earth time to cover distance d (ly) at a (ly/yr²). */
export function flipTrip(d, a) {
  const tau = 2 / a * Math.acosh(1 + a * d / 2);
  return { tau, t: 2 / a * Math.sinh(a * tau / 2), peakGamma: 1 + a * d / 2 };
}

/**
 * What a moving observer sees. c = cos of the angle between the velocity and the direction to a source,
 * in the galaxy frame; phi = rapidity. Returns the cosine of the angle in the ship's frame and the
 * Doppler factor D (observed / emitted frequency). Stable for any rapidity.
 */
export function aberrate(c, phi) {
  const e2 = Math.exp(-2 * phi);
  const cp = ((1 + c) - e2 * (1 - c)) / ((1 + c) + e2 * (1 - c));
  const D = 1 / (Math.exp(-phi) * (1 + c) / 2 + Math.exp(phi) * (1 - c) / 2);
  return { c: cp, D };
}
