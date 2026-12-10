# Milky Way Lightspeed

Fly a ship at close to the speed of light among the real stars, and see what relativity really looks like.

Everything you see is real: every star is a catalogued star at its measured position, brightness and colour. Nothing is generated. See [PLAN.md](PLAN.md) for where the project is going.

**Status:** phases 1 and 2 of 8 done — flight, navigation and search among the ~108,000 nearest well-measured stars and the Solar System.

## What it does now

- **The Solar System** at its real positions today, with real sizes and rotation; Earth and Moon in NASA imagery.
- **About 3 million more real stars from ESA's Gaia mission**: every star brighter than magnitude 12 as seen from Earth, with published distances, streamed region by region as you fly (the brightest of each region first). Click any of them for its Gaia DR3 number.
- **The galaxy beyond the stars**: 7,167 star clusters (Pleiades to Omega Centauri), 2,214 Cepheids and 199 star-forming regions that trace the spiral arms, 4,165 pulsars, and black holes from Sagittarius A* at the galactic centre to Gaia BH1–3 — each at its own measured distance, searchable, clickable, and switchable in the layers panel (I).
- **The Magellanic Clouds**: fly to either of the Milky Way's two companion galaxies and about 550,000 of their real stars stream in, measured by Gaia (placed at each cloud's measured distance; the Large Cloud's disc tilted as measured). The exposure lengthens automatically near them, because even their brightest stars are faint.
- **Star-forming regions**: 1,411 H II regions from the WISE catalogue, at their measured distances (layer off by default; turn it on with I).
- **The stars orbiting the black hole**: fly to Sagittarius A* and 39 S-stars move on their measured orbits around it; fast-forward to watch S2 swing past at 120 AU every 16 years.
- **A galaxy map (U)**: look down on the disc and see everything that has been mapped: the dense neighbourhood Gaia measured around the Sun, the arms traced by masers, the galactic centre, your ship.
- **108,404 real stars** (HYG catalogue) in 3D, coloured by their measured temperature. Fly to Betelgeuse and Orion falls apart into a different shape.
- **The Solar System in detail**: real spacecraft maps of Mercury, Mars, Jupiter (Cassini), Pluto and Charon; true colours where there's no surface to see (Venus's clouds, Saturn, Titan's haze, Uranus and Neptune — Neptune is only slightly bluer than Uranus, as a 2024 reprocessing showed); Saturn's rings from a Cassini natural-colour scan, with the Cassini Division, Saturn's shadow, and a dark unlit face (in 2026 the Sun lights their south side); Earth's clouds and city lights; measured polar flattening; and 20 major moons on their real orbits, tidally locked like the real ones.
- **Fast-spinning stars are flattened**: Altair, Vega, Regulus and three others bulge at the equator, tilt the way interferometry measured, and glow hotter (bluer) at the poles.
- **Atmospheres** glow at the sunlit edge: Earth's thin blue line, Titan's thick orange haze.
- **Stars up close are spheres** at their real size: 768 from measured diameters (Betelgeuse ~700 times the Sun's radius, Sirius 1.7, Vega 2.7), the rest from their luminosity and temperature. They darken towards the edge as real stars do, and your eyes adapt to their glare. No surface detail is invented: the only star whose surface we can show is the Sun, which wears NASA SDO's white-light image of the day, sunspots and all, turning with the Sun.
- **Your ship**, seen from a chase camera or the cockpit: an original design built like a real interstellar ship would be — a main engine at the back (its plume grows with thrust), four retro-rockets at the nose for braking, radiators to shed the engine's heat, small thrusters that puff when you turn, a rotating ring, a dish, navigation lights and floodlights. Braking turns it tail-first and fires the engine, as real spacecraft do. It is lit by whichever real star is brightest where you are, so out between the stars only its own floodlights show it.
- **Search** for any star or planet by name, designation (α Ori, alpha orionis, alf Ori…) or catalogue number; results show distance and the trip time on both clocks.
- **Targets and autopilot.** Click any name (or press T for what's mid-screen) to target it: a marker shows its distance and, for planets and moons, how much of its face is lit from where you are. G flies there: turn, accelerate, start braking at exactly the right moment, and stop just outside it. With flight assist on the nose stays on the target and four forward retro-rockets do the braking; with it off the ship flips round and brakes with its main engine, as a real spacecraft would. For a planet or moon the autopilot flies in that body's moving frame, so you arrive matching its velocity and stay with it. You can't fly into a planet, moon or star: the ship stops at the surface.
- **Realistic physics.** Thrust from 1 g to 1,000 g. You get ever closer to light speed but never reach it. Two clocks: a year at 1 g from rest takes 1.19 years on Earth; a trip to the galactic centre at 1 g (accelerate, flip, brake) takes about 20 years on board and 26,000 on Earth.
- **What a fast ship sees:**
  - the stars crowd into the direction you're heading (aberration)
  - they shift blue ahead and red behind, brighten and then fade as their light shifts out of the visible range
  - at around 300× time dilation the Big Bang's afterglow (2.7 K) is shifted into visible light, and the sky ahead glows red, then white
- **Light-speed mode**, labelled as physically impossible: exactly c, the ship's clock stops.

## Run it

```
powershell -ExecutionPolicy Bypass -File tools\setup.ps1   # only needed if web/data is missing
python tools/serve.py
```

then open http://localhost:8000.

## Controls

Three flight modes, switched with Y. **Game flight** (the default) is direct: the ship goes exactly where it points, W speeds up (Shift much faster), let go and it coasts and slowly loses speed, S slows down, X stops. Speed is how far you travel each real second, from 300 m/s to 20,000 light-years; past ~70% of light speed the rest is fast-forward, and both clocks show the real time it takes. Fly at a target and it eases in and stops in front of it. **Flight assist** uses real thrust (1–1000 g), steered for you so the ship flies where it points. **Pure physics** leaves it all to you: turning doesn't change your course and W / S fire the engines. On autopilot the controls lock; scroll zooms, right-drag looks around, left-click takes back control. The controls panel shows the basics; **?** shows every key, and **?** again hides it.

| Key | |
|---|---|
| Drag | steer: the ship turns exactly as far as the mouse moves · arrows also steer · Q / E roll |
| Click | a star, planet or name: a card with what it is, how far, the trip time, and Point ship at it / Fly there / Match speed / Just target |
| W / S | faster / slower (game and assist) · fire the engines (pure physics) · X stop · Shift / Ctrl much faster / slower |
| A / D · R / F | slide left / right · up / down |
| 1 – 4 | engine power 1 g, 10 g, 100 g, 1000 g |
| Y | flight mode: game · assisted · pure physics |
| / | search stars (name, Bayer or Flamsteed designation in any form, HIP or HD number), planets, the Moon, the Sun · Enter targets and turns you to face it · Shift+Enter flies there |
| T · N | target what's in the middle of the screen · point the nose at the target |
| G · M · Esc | autopilot to the target · match its speed · clear the target |
| Right-drag | look around the ship · wheel: camera distance · O: reset · C: cockpit |
| , / . | fast-forward slower / faster · Space: pause |
| = / − | show fainter / fewer stars (near the Magellanic Clouds the exposure lengthens by itself) |
| U · I | galaxy map (drag pans, the wheel zooms towards the cursor) · layers |
| L · V · K | light-speed mode (impossible) · light-speed view effects · real glare (near a bright star the sky stays visible unless K is on) |
| B · H | brake (assist off: turn tail-first and fire) · start over near Earth |
| Gamepad | sticks steer and slide · triggers faster / slower · bumpers roll · A go · B stop · X target · Y camera · d-pad fast-forward |

## Tests

```
node tests/physics.test.mjs                 # physics against textbook results
node tests/search.test.mjs                  # search finds stars however they are typed
cd tests/browser && npm install && node views.mjs ../../web && node fly.mjs ../../web
```

The physics tests check, among others: 1 g in light-years per year², a 1 g flip trip to Proxima Centauri (3.54 years on board, 5.87 on Earth) both from the closed form and flown by the integrator, the galactic centre trip, aberration at 0.9 c (a star at 90° appears at 25.84°), Doppler factors, and blackbody colours.

## Code

`web/physics.js` relativistic ship motion and aberration · `web/light.js` blackbody colour and brightness · `web/stars.js` star rendering (positions split into float32 high + low parts for precision anywhere in the galaxy) · `web/cmb.js` the Big Bang afterglow · `web/stardisc.js` stars as spheres, the Sun's SDO surface · `web/solar.js` the Solar System · `web/ship.js` the ship · `web/main.js` controls, cameras, HUD, labels · `tools/build_data.py` builds the data files.

## Credits

Data sources and licences: [web/data/NOTICE.md](web/data/NOTICE.md). Star data from HYG v4.1 (CC BY-SA 4.0). Code: MIT, see [LICENSE](LICENSE).
