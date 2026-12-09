// node tests/physics.test.mjs  — checks the physics against textbook results
import * as P from '../web/physics.js';
import * as L from '../web/light.js';

let fail = 0;
function near(name, got, want, tol) {
  const ok = Math.abs(got - want) <= tol;
  if (!ok) fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${got.toPrecision(6)} (expected ${want} ± ${tol})`);
}

// 1 g in light-years per year²
near('1 g in ly/yr²', P.G, 1.0323, 0.0001);

// Proxima Centauri, 4.2465 ly, accelerate at 1 g to the midpoint, flip, brake
const prox = P.flipTrip(4.2465, P.G);
// independent check: constant acceleration from rest covers x in Earth time sqrt(x² + 2x/a) (hyperbolic motion)
const half = 4.2465 / 2;
near('Proxima flip trip, Earth years', prox.t, 2 * Math.sqrt(half * half + 2 * half / P.G), 1e-9);
near('Proxima flip trip, ship years', prox.tau, 3.54, 0.01);

// The same trip flown by the integrator: thrust forward to the midpoint, then brake to rest
{
  const s = P.newShip(), n = [1, 0, 0], d = 4.2465;
  while (s.x[0] < d / 2) P.step(s, P.G, n, 0.001);
  let stopped = false;
  while (!stopped) stopped = P.step(s, P.G, [-1, 0, 0], 0.001, true);
  near('integrated trip, ship years', s.tau, prox.tau, 0.01);
  near('integrated trip, Earth years', s.t, prox.t, 0.01);
  near('integrated trip, distance (ly)', s.x[0], d, 0.01);
}

// Galactic centre, 26,000 ly, 1 g flip: about 20 years on board
const gc = P.flipTrip(26000, P.G);
near('galactic centre at 1 g, ship years', gc.tau, 19.8, 0.2);
near('galactic centre at 1 g, Earth years', gc.t, 26002, 5);

// One year at 1 g from rest: β = tanh(gτ), Earth time sinh(gτ)/g
{
  const s = P.newShip();
  P.step(s, P.G, [0, 0, 1], 1);
  near('β after 1 ship-year at 1 g', P.betaOf(s.u), Math.tanh(P.G), 1e-12);
  near('Earth years after 1 ship-year at 1 g', s.t, Math.sinh(P.G) / P.G, 1e-12);
}

// Sideways thrust uses velocity composition; turning 90° at constant speed must keep |u| and give γ-consistent times
{
  const s = P.newShip(); s.u = [Math.sinh(2), 0, 0];
  P.step(s, P.G, [0, 1, 0], 0.5);
  near('sideways thrust: γ stays consistent with u', Math.hypot(...s.u) ** 2 + 1, P.gammaOf(s.u) ** 2, 1e-9);
  // composition of two collinear boosts adds rapidities
  const u = P.compose([Math.sinh(1), 0, 0], [1, 0, 0], 2);
  near('collinear boosts add rapidities', Math.asinh(u[0]), 3, 1e-12);
}

// Aberration: at 0.9 c a star 90° off the direction of travel appears 25.84° from it
{
  const phi = Math.atanh(0.9), a = P.aberrate(0, phi);
  near('aberration at 0.9 c, 90° → degrees', Math.acos(a.c) * 180 / Math.PI, 25.84, 0.01);
  near('Doppler dead ahead at 0.9 c', P.aberrate(1, phi).D, Math.sqrt(1.9 / 0.1), 1e-9);
  near('Doppler dead behind at 0.9 c', P.aberrate(-1, phi).D, Math.sqrt(0.1 / 1.9), 1e-9);
  near('no change at rest', P.aberrate(0.3, 0).c, 0.3, 1e-15);
  // very high speed stays finite
  const big = P.aberrate(0, 40);
  near('γ = 1e17: a star at 90° appears (degrees)', Math.acos(big.c) * 180 / Math.PI, 2 * Math.atan(Math.exp(-40)) * 180 / Math.PI, 1e-12);
}

// Light: the Sun (5772 K) is close to white, a 3000 K star orange-red, a 20,000 K star blue-white
{
  const sun = L.rgb(5772), red = L.rgb(3000), blue = L.rgb(20000);
  // a 6500 K blackbody is near sRGB white; published blackbody tables (Charity) give about (1, 0.95, 0.99)
  const w = L.rgb(6504);
  near('6500 K blackbody: green', w[1], 0.95, 0.02); near('6500 K blackbody: blue', w[2], 0.99, 0.03);
  near('Sun colour: blue/red ratio (blackbody tables give ~0.82)', sun[2] / sun[0], 0.82, 0.05);
  console.log(`     3000 K rgb ${red.map(v => v.toFixed(2))}, 20000 K rgb ${blue.map(v => v.toFixed(2))}`);
  if (!(red[0] > red[2] && blue[2] > blue[0])) { fail++; console.log('FAIL colour order'); }
  near('no Doppler, no change in brightness', L.dMag(5772, 1), 0, 1e-12);
  // Rayleigh-Jeans limit: very large D makes the star fade as 1/D (brightness ∝ D·T / D²)
  near('far UV shift fades: 10× more D → +2.5 mag', L.dMag(5772, 1e8) - L.dMag(5772, 1e7), 2.5, 0.01);
}

console.log(fail ? `\n${fail} FAILED` : '\nall passed');
process.exit(fail ? 1 : 0);
