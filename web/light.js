// How a blackbody looks to the eye: colour and visual brightness against temperature.
// Used to colour stars by their measured temperature, and to show what Doppler shifting does to them.

// CIE 1931 colour-matching functions, multi-lobe Gaussian fit (Wyman, Sloan & Shirley 2013).
const lobe = (l, mu, s1, s2) => { const t = (l - mu) / (l < mu ? s1 : s2); return Math.exp(-0.5 * t * t); };
const xbar = l => 1.056 * lobe(l, 599.8, 37.9, 31.0) + 0.362 * lobe(l, 442.0, 16.0, 26.7) - 0.065 * lobe(l, 501.1, 20.4, 26.2);
const ybar = l => 0.821 * lobe(l, 568.8, 46.9, 40.5) + 0.286 * lobe(l, 530.9, 16.3, 31.1);
const zbar = l => 1.217 * lobe(l, 437.0, 11.8, 36.0) + 0.681 * lobe(l, 459.0, 26.0, 13.8);
const C2 = 1.4387769e7;            // hc/k in nm·K

/** Blackbody at temperature T as seen by the eye: [X, Y, Z] (arbitrary but consistent units; Y = brightness). */
export function xyz(T) {
  let X = 0, Y = 0, Z = 0;
  for (let l = 380; l <= 780; l += 2) {
    const x = C2 / (l * T), b = 1 / (Math.pow(l, 5) * Math.expm1(x));   // Planck, per unit wavelength
    if (!isFinite(b)) continue;
    X += b * xbar(l); Y += b * ybar(l); Z += b * zbar(l);
  }
  return [X, Y, Z];
}

/** Linear sRGB colour of a blackbody, scaled so the largest channel is 1. */
export function rgb(T) {
  const [X, Y, Z] = xyz(T);
  let r = 3.2406 * X - 1.5372 * Y - 0.4986 * Z, g = -0.9689 * X + 1.8758 * Y + 0.0415 * Z, b = 0.0557 * X - 0.2040 * Y + 1.0570 * Z;
  r = Math.max(r, 0); g = Math.max(g, 0); b = Math.max(b, 0);
  const m = Math.max(r, g, b) || 1;
  return [r / m, g / m, b / m];
}

// Table over log10(T) from LOG_T0 to LOG_T1: rgb and log10(Y). Above LOG_T1 the eye only sees the
// Rayleigh-Jeans tail: the colour stops changing and brightness grows in proportion to T.
export const LOG_T0 = 2, LOG_T1 = 12, TABLE_N = 512;
export function table() {
  const data = new Float32Array(TABLE_N * 4);
  for (let i = 0; i < TABLE_N; i++) {
    const T = Math.pow(10, LOG_T0 + (LOG_T1 - LOG_T0) * i / (TABLE_N - 1));
    const c = rgb(T), Y = xyz(T)[1];
    data.set([c[0], c[1], c[2], Y > 0 ? Math.log10(Y) : -300], i * 4);
  }
  return data;
}

/** log10 of visual brightness; the JS twin of the shader lookup, for labels and tests. */
export function logY(T) {
  if (T >= Math.pow(10, LOG_T1)) return Math.log10(xyz(Math.pow(10, LOG_T1))[1]) + Math.log10(T) - LOG_T1;
  const Y = xyz(T)[1];
  return Y > 0 ? Math.log10(Y) : -300;
}

/**
 * Change in visual magnitude of a star of temperature T seen with Doppler factor D by a moving observer:
 * the spectrum looks like a blackbody at D·T, and the star's solid angle shrinks by D².
 */
export function dMag(T, D) {
  return -2.5 * (logY(D * T) - logY(T) - 2 * Math.log10(D));
}

/** Fast twin of logY using a table (for per-frame work on the CPU). */
export function makeLogY(tab = table()) {
  return T => {
    const lt = Math.log10(T);
    if (lt < LOG_T0) return -300;
    const u = Math.min(1, (lt - LOG_T0) / (LOG_T1 - LOG_T0)) * (TABLE_N - 1), i = Math.min(TABLE_N - 2, Math.floor(u)), f = u - i;
    const v = tab[i * 4 + 3] * (1 - f) + tab[(i + 1) * 4 + 3] * f;
    return lt > LOG_T1 ? v + lt - LOG_T1 : v;
  };
}
