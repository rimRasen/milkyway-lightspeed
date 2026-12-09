# Milky Way Lightspeed

Fly a ship at close to the speed of light among the real stars, and see what relativity really looks like.

Everything you see is real: every star is a catalogued star at its measured position, brightness and colour. Nothing is generated. See [PLAN.md](PLAN.md) for where the project is going.

**Status:** phases 1 and 2 of 8 done — flight, navigation and search among the ~108,000 nearest well-measured stars and the Solar System.

## What it does now

- **The Solar System** at its real positions today, with real sizes and rotation; Earth and Moon in NASA imagery.
- **108,404 real stars** (HYG catalogue) in 3D, coloured by their measured temperature. Fly to Betelgeuse and Orion falls apart into a different shape.
- **Stars up close are spheres** at their real size: 768 from measured diameters (Betelgeuse ~700 times the Sun's radius, Sirius 1.7, Vega 2.7), the rest from their luminosity and temperature. They darken towards the edge as real stars do, and your eyes adapt to their glare. No surface detail is invented: the only star whose surface we can show is the Sun, which wears NASA SDO's white-light image of the day, sunspots and all, turning with the Sun.
- **Your ship**, seen from a chase camera or the cockpit: an original design built like a real interstellar ship would be — a main engine at the back (its plume grows with thrust), radiators to shed the engine's heat, small thrusters that puff when you turn, a rotating ring, a dish, navigation lights and floodlights. Braking turns it tail-first and fires the engine, as real spacecraft do. It is lit by whichever real star is brightest where you are, so out between the stars only its own floodlights show it.
- **Search** for any star or planet by name, designation (α Ori, alpha orionis, alf Ori…) or catalogue number; results show distance and the trip time on both clocks.
- **Targets and autopilot.** Click any name (or press T for what's mid-screen) to target it: a marker shows its distance and, for planets and moons, how much of its face is lit from where you are. G flies there: turn, accelerate, flip at the right moment, brake, and stop just outside it. For a planet or moon the autopilot flies in that body's moving frame, so you arrive matching its velocity and stay with it. You can't fly into a planet, moon or star: the ship stops at the surface.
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

| Key | |
|---|---|
| / | search stars (name, Bayer or Flamsteed designation in any form, HIP or HD number), planets, the Moon, the Sun · Enter targets and turns you to face it · Shift+Enter flies there |
| Drag · arrows | steer (turning has momentum; the thrusters damp it out when you let go) · Q / E roll |
| Right-drag | look around the ship · wheel: camera distance · O: reset |
| C | chase camera / cockpit |
| W / S | main engine / nose thrusters while held |
| Shift / Ctrl | throttle up / down (it stays set) · Z full · X cut |
| A / D · R / F | slide left / right · up / down (0.2 g side thrusters) |
| 1 – 4 | engine 1 g, 10 g, 100 g, 1000 g |
| B | brake: turn tail-first and fire to a stop |
| Click a name · T | target it · T picks what's in the middle of the screen · N points the nose at it |
| G | autopilot to the target · M: match its speed · Esc clears |
| , / . | fast-forward slower / faster |
| Space | pause |
| L | light-speed mode (impossible) on / off |
| V | light-speed view effects on / off |
| Ctrl+wheel | zoom · − / = fainter / brighter star limit |
| H | start over near Earth |
| Gamepad | left stick steers, right stick slides, triggers thrust, bumpers roll, A go, B brake, X target, Y camera, d-pad fast-forward |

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
