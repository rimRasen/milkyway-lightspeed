# Milky Way Lightspeed — project plan

A sandbox for flying a ship at close to the speed of light through the real Milky Way.

## The rule: everything you see is real

- Every star, cluster, nebula, planet or black hole on screen is a real, catalogued object. Clicking it shows its catalogue name and where the data comes from.
- Positions, brightness and colour come from measurements. Where a value has to be estimated (mostly distances to faraway stars), it is a published scientific estimate, and its uncertainty can be shown.
- Nothing is generated or modelled: no random stars, no artist's impressions, no filler.
- The only things computed are physics: what a real ship would see at its speed, and how stars move over time from their measured velocities.

**What that means.** About 1% of the galaxy's stars have been mapped (Gaia, ~1.8 billion), and dust hides most of the far side. Flying out shows a dense mapped bubble a few thousand light-years around the Sun, plus real far-away tracers (Cepheids, masers, star-forming regions, the galactic centre) that outline the spiral arms. No real image of the Milky Way from outside exists, so it will look like a map, not a poster: exactly what humanity knows.

## Data

| What | Source |
|---|---|
| Nearby stars (phase 1) | HYG v4.1 (~108,000 with measured distances) |
| Most stars | Gaia DR3 with Bailer-Jones (2021) distances, up to 1.47 billion |
| Star velocities | Gaia DR3 (33 million with full 3D motion) |
| 3D interstellar dust | Edenhofer et al. 2024 |
| Spiral-arm tracers | OGLE Cepheids (Skowron 2019), maser parallaxes (Reid 2019), WISE H II regions |
| Star clusters | Hunt & Reffert 2023 (~7,200) |
| Exoplanets | NASA Exoplanet Archive (~6,000) |
| Pulsars, black holes | ATNF pulsar catalogue, Gaia BH1–3 |
| Galactic centre | Sgr A*, measured S-star orbits (Gillessen 2017), Event Horizon Telescope image |
| Solar System | planets, moons, asteroids, Voyager probes at real positions |
| Images | Roman Space Telescope and other telescope images, shown at their real distance and size, facing Earth (the only direction we know what they look like from), fading as you fly around them |
| Big Bang afterglow | CMB, 2.72548 K, with the measured dipole |

**Hosting (decided):** the website carries a selection of the 30–50 million most luminous real stars (fits GitHub Pages for free); the desktop app downloads the full set (~15–25 GB) to the PC.

## Physics

- **Realistic mode:** thrust from 1 g to 1,000 g; the ship approaches but never reaches light speed (top speed: time on board 10¹⁰ times slower). Two clocks: ship time and Earth time.
- **Light-speed mode (impossible, labelled):** exactly c; the ship's clock stops; Earth's runs.
- **Fast-forward:** ×1 to ×10¹⁰, eased off so one real second never covers more than 20,000 light-years.
- **Autopilot (phase 2):** accelerate, flip, brake, with arrival times on both clocks.
- **What you see at speed:** aberration (stars crowd ahead), Doppler colour shift from each star's measured temperature, the change in brightness, and the Big Bang afterglow shifted into visible light ahead at very high speed.
- **Time (phase 5):** stars move at their measured velocities as Earth time passes; optional light-travel-time view.

## Tech

Browser + three.js (WebGL), like the Earth project; a Windows desktop wrapper later. Positions are stored as float32 high + low parts and taken relative to the ship on the GPU, so planets up close and stars 100,000 light-years away both stay precise. Phase 3 adds a streaming octree in which each cell keeps its brightest real stars first.

## Phases

1. **Flight core** (done) — real Solar System; ~108,000 HYG stars in 3D; realistic mode with both clocks and fast-forward; light-speed mode; the relativistic view and the shifted Big Bang afterglow; stars as spheres up close (measured sizes), the Sun with the day's SDO image; a 3D ship with chase and cockpit cameras; targets, autopilot matching a moving body's velocity, surface stops.
2. **Navigation and flight** (done) — search for any object (stars by name, Bayer/Flamsteed designation, HIP or HD number; planets, moons, the Sun) that points you to it and can fly you there; arrival times on both clocks; better ship handling: rotation with inertia and RCS damping, a throttle you can set and leave, sideways RCS thrust for fine positioning, "match velocity" with the target; gamepad support; a cleaner HUD.
3. **A better 3D world** (done: maps, 20 moons, rings, clouds, city lights, flattening, atmospheres, fast rotators; open: a full-resolution MESSENGER map of Mercury, binary companions) — real global maps for Mercury, Venus (radar), Mars, Jupiter, Saturn and its rings, Pluto; the major moons (the Galilean moons, Titan and others) from spacecraft maps; Earth's clouds and city lights; atmospheres seen from space; measured shapes of fast-spinning stars (Vega, Altair, Regulus); binary companions where catalogued.
4. **Gaia at scale** (done) — the ~3 million Gaia DR3 stars brighter than G = 12, streamed by octree (brightest first), fading in as regions load. Dust correction comes with the 3D dust map in phase 5; the full catalogue is phase 9.
5. **The whole galaxy** (in progress: clusters, Cepheids, masers, WISE H II regions, pulsars, black holes, S-stars, galaxy map and the Magellanic Clouds with ~550,000 Gaia stars done; 3D dust next) — spiral-arm tracers, clusters, pulsars, black holes, the galactic centre with its orbiting stars, the Magellanic Clouds, 3D dust, a galaxy map.
6. **Time** — stars moving over time from their measured velocities; light-travel-time view.
7. **Images in 3D** — Roman and other telescope images at their real places.
8. **Release** — website, desktop app, v1.0.
9. **The full Gaia catalogue** (extra, after release) — all ~1.47 billion Gaia DR3 stars with distances (~15–25 GB) as a download for the desktop app, streamed the same way; position uncertainty shown.

Ideas raised along the way go into the phase they fit, or a new one.

Each phase is checked with tests and screenshots before it is pushed.
