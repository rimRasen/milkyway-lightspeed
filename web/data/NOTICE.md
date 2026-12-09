# Data sources

Everything shown is real, measured data. Each source keeps its own licence.

| File | What | Source | Licence |
|---|---|---|---|
| `hyg.bin`, `hyg.json`, `hyg-ids.bin` | 108,404 stars with measured distances: position, absolute magnitude, temperature, names, Hipparcos and HD numbers | [HYG database v4.1](https://github.com/astronexus/HYG-Database) (David Nash), compiled from the Hipparcos, Yale Bright Star and Gliese catalogues | CC BY-SA 4.0 — these files are shared under the same licence |
| `hyg-radius.bin`, `radii.json` | Star radii: 768 from measured angular diameters, the rest from luminosity and temperature | [JMMC Measured stellar Diameters Catalogue](https://jmdc.jmmc.fr) (JMDC; Duvert 2016); bolometric corrections from Flower (1996) as corrected by Torres (2010) | JMDC: free to use, please acknowledge JMMC |
| `../tex/sun.png`, `sun.json` | The Sun's surface (sunspots, faculae) as seen that day | NASA SDO / HMI quick-look white-light image; the Earth-view limb darkening is divided out | NASA imagery, courtesy of NASA/SDO and the HMI science team |
| `../tex/earth.jpg` | Earth, December | NASA Earth Observatory, Blue Marble Next Generation (Reto Stöckli) | NASA imagery, free to use with credit |
| `../tex/moon.jpg` | Moon | NASA LRO LROC WAC global mosaic, via USGS Astrogeology | Public domain |

| `../tex/jupiter.jpg` | Jupiter | Cassini ISS cylindrical map PIA07782 (NASA/JPL/Space Science Institute), natural colour, December 2000 — Jupiter's clouds have moved on since | NASA imagery |
| `../tex/mercury.jpg` | Mercury | MESSENGER/USGS global mosaic PIA12397 (2009; the poles had not been imaged yet and are black), brightness tinted with Mercury's average colour | NASA imagery |
| `../tex/saturn_rings.png` | Saturn's rings, C ring to F ring | Cassini natural-colour radial scan PIA11142 (NASA/JPL/SSI), calibrated on five ring edges (checked against the Encke gap and F ring to 0.3%); opacity estimated from brightness | NASA imagery |
| `../tex/mars.jpg`, `pluto.jpg`, and the moons' maps | Mars, Pluto, Charon, Jupiter's four large moons, Phobos, Deimos, Saturn's and Uranus's major moons, Triton | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) texture maps from Viking, Voyager, Galileo, Cassini and New Horizons imagery; areas never imaged are left black or flat | Public domain |
| `../tex/earth_night.jpg`, `earth_clouds.jpg` | Earth's city lights and one day's clouds | NASA Black Marble 2016; NASA GIBS satellite clouds (VIIRS, MODIS), via the Earth project | NASA imagery |
| `worlds.json` | Moon orbits | [NASA JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) state vectors for the build date, propagated as two-body Kepler orbits (accurate for weeks to months; long-term perturbations are not modelled). Jupiter's four large moons come from astronomy-engine's theory instead | Free to use |

Built-in values, not files:

- **True colours** where a planet shows no surface to the eye: Venus's cloud deck, Saturn, Titan's haze; Uranus and Neptune after Irwin et al. 2024 (MNRAS 527, 11521), which showed Neptune is only slightly bluer than Uranus.
- **Polar flattening** of Earth, Mars, Jupiter, Saturn, Uranus and Neptune (measured values).
- **Fast-spinning stars**: Altair, Vega, Regulus, Rasalhague, Alderamin and Caph are drawn flattened, tilted and hotter at the poles, with the polar and equatorial radii and temperatures, inclination and position angle of the pole from interferometry as tabulated by van Belle (2012, A&ARv 20, 51, Table 1; original studies Monnier et al. 2007, Peterson et al. 2006, Che et al. 2011, Zhao et al. 2009). Temperature between pole and equator is interpolated, not modelled.
- **Atmospheres**: a glow at the sunlit limb whose strength follows the path length through the air; the colours are what is there (Rayleigh blue for Earth, dust for Mars, haze for Titan and Venus), the profile an approximation, not a radiative-transfer calculation.

- **Planet positions and rotation**: [astronomy-engine](https://github.com/cosinekitty/astronomy) (MIT), from the VSOP87 planetary theory and IAU rotation models.
- **Cosmic microwave background**: temperature 2.72548 K (Fixsen 2009, ApJ 707, 916); dipole from the Sun's motion, 369.82 km/s towards RA 167.94°, Dec −6.94° (Planck 2018 results I).
- **Limb darkening**: the Sun, I(μ)/I(1) = 0.30 + 0.93μ − 0.23μ² at 550 nm (Allen's Astrophysical Quantities); other stars, a linear law with the coefficient going from 0.8 at 3,500 K to 0.3 at 30,000 K (typical model-atmosphere values in visible light).
- **Star colours**: blackbody colour from each star's B−V colour index (Ballesteros 2012 temperature formula), seen through the CIE 1931 colour-matching functions (Wyman, Sloan & Shirley 2013 fit).

91 stars have no reliable radius: they are too red for the bolometric corrections (below 2,900 K, mostly stars reddened by interstellar dust) or the result exceeds the largest known stars (2,000 solar radii). They stay points of light.

Stars that HYG lists without a measured distance (about 10,000) are left out rather than placed at a guessed distance. About 1,000 more have neither a colour index nor a spectral type and are also left out.
