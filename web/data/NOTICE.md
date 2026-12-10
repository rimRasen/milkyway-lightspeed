# Data sources

Everything shown is real, measured data. Each source keeps its own licence.

| File | What | Source | Licence |
|---|---|---|---|
| `hyg.bin`, `hyg.json`, `hyg-ids.bin` | 108,404 stars with measured distances: position, absolute magnitude, temperature, names, Hipparcos and HD numbers | [HYG database v4.1](https://github.com/astronexus/HYG-Database) (David Nash), compiled from the Hipparcos, Yale Bright Star and Gliese catalogues | CC BY-SA 4.0 — these files are shared under the same licence |
| `hyg-radius.bin`, `radii.json` | Star radii: 768 from measured angular diameters, the rest from luminosity and temperature | [JMMC Measured stellar Diameters Catalogue](https://jmdc.jmmc.fr) (JMDC; Duvert 2016); bolometric corrections from Flower (1996) as corrected by Torres (2010) | JMDC: free to use, please acknowledge JMMC |
| `../tex/sun.png`, `sun.json` | The Sun's surface (sunspots, faculae) as seen that day | NASA SDO / HMI quick-look white-light image; the Earth-view limb darkening is divided out | NASA imagery, courtesy of NASA/SDO and the HMI science team |
| `gaia/` | About 3 million Gaia DR3 stars brighter than G = 12 (not already in HYG), in an octree streamed by region | Gaia DR3 (ESA/Gaia/DPAC) via the [GAVO Data Center](https://dc.g-vo.org) TAP service; distances from Bailer-Jones et al. 2021 (AJ 161, 147), photogeometric where available | CC BY-SA 3.0 IGO (Gaia) — these files are shared under the same licence |
| `../tex/earth.jpg` | Earth, December | NASA Earth Observatory, Blue Marble Next Generation (Reto Stöckli) | NASA imagery, free to use with credit |
| `../tex/moon.jpg` | Moon | NASA LRO LROC WAC global mosaic, via USGS Astrogeology | Public domain |

| `../tex/jupiter.jpg` | Jupiter | Cassini ISS cylindrical map PIA07782 (NASA/JPL/Space Science Institute), natural colour, December 2000 — Jupiter's clouds have moved on since | NASA imagery |
| `../tex/mercury.jpg` | Mercury | MESSENGER/USGS global mosaic PIA12397 (2009; the poles had not been imaged yet and are black), brightness tinted with Mercury's average colour | NASA imagery |
| `../tex/saturn_rings.png` | Saturn's rings, C ring to F ring | Cassini natural-colour radial scan PIA11142 (NASA/JPL/SSI), calibrated on five ring edges (checked against the Encke gap and F ring to 0.3%); opacity estimated from brightness | NASA imagery |
| `../tex/mars.jpg`, `pluto.jpg`, and the moons' maps | Mars, Pluto, Charon, Jupiter's four large moons, Phobos, Deimos, Saturn's and Uranus's major moons, Triton | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) texture maps from Viking, Voyager, Galileo, Cassini and New Horizons imagery; areas never imaged are left black or flat | Public domain |
| `../tex/earth_night.jpg`, `earth_clouds.jpg` | Earth's city lights and one day's clouds | NASA Black Marble 2016; NASA GIBS satellite clouds (VIIRS, MODIS), via the Earth project | NASA imagery |
| `worlds.json` | Moon orbits | [NASA JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) state vectors for the build date, propagated as two-body Kepler orbits (accurate for weeks to months; long-term perturbations are not modelled). Jupiter's four large moons come from astronomy-engine's theory instead | Free to use |

| `galaxy.json` | 7,167 star clusters; 2,214 classical Cepheids; 199 masers in high-mass star-forming regions; 1,411 H II regions with a measured distance; 4,165 pulsars; 5 black holes; the Large and Small Magellanic Clouds | Hunt & Reffert 2023 (A&A 673, A114); WISE Catalog of Galactic H II Regions (Anderson et al. 2014, ApJS 212, 1); LMC distance 49.59 kpc (Pietrzyński et al. 2019, Nature 567, 200), SMC 62.44 kpc (Graczyk et al. 2020, ApJ 904, 13); Skowron et al. 2019 (Science 365, 478); Reid et al. 2019 (ApJ 885, 131); ATNF Pulsar Catalogue v2.9 (Manchester et al. 2005); Sagittarius A* (GRAVITY Collaboration 2021, 2022; Reid & Brunthaler 2004), Gaia BH1 and BH2 (El-Badry et al. 2023), Gaia BH3 (Panuzzo et al. 2024), Cygnus X-1 (Miller-Jones et al. 2021). VizieR tables via the CDS mirror at Harvard (vizier.cfa.harvard.edu) | VizieR: free with citation; ATNF: free with citation |

Magellanic Cloud stars (in `gaia/`, nodes `m…`): 548,855 Gaia DR3 sources brighter than G = 17 within 10° of the LMC and 6° of the SMC whose parallax is consistent with zero and whose proper motion matches the cloud's. Gaia cannot measure distances this far, so each star is placed at its cloud's measured distance: LMC stars on the cloud's tilted disc (inclination 34.7°, line of nodes at 122.5°, van der Marel & Cioni 2001, AJ 122, 1807); SMC stars all at 62.44 kpc, since its depth along the line of sight is irregular. Their positions across the sky are measured; their depth is the cloud's.

S-stars (in `galaxy.json`): orbital elements of 39 stars orbiting Sagittarius A* from Gillessen et al. 2017 (ApJ 837, 30), taken from the paper's source on arXiv (1611.09144). Brightness from their measured K magnitudes with A_K ≈ 2.4 of dust removed; temperature by spectral class (early-type B star or late-type giant).

Pulsar distances: parallax where it is at least three times its error (337), otherwise an independent distance (135), otherwise the distance from the dispersion measure with the YMW16 electron-density model (3,693), which can be off by tens of percent. Cluster names like "Pleiades" are the everyday names of the catalogue's designations (Melotte 22).

**Gaia acknowledgement.** This work has made use of data from the European Space Agency (ESA) mission Gaia (https://www.cosmos.esa.int/gaia), processed by the Gaia Data Processing and Analysis Consortium (DPAC, https://www.cosmos.esa.int/web/gaia/dpac/consortium). Funding for the DPAC has been provided by national institutions, in particular the institutions participating in the Gaia Multilateral Agreement.

How the Gaia stars are prepared (`tools/build_gaia.py`): a star is kept only if its distance is known to about ±25% (Bailer-Jones photogeometric or geometric distance), or failing that its parallax is at least five times its error with RUWE < 1.4. Stars already in HYG are matched by position (HYG moved to Gaia's epoch with its proper motions) and left out so none appears twice. V magnitude and B−V colour are converted from G and BP−RP with polynomials fitted to those ~94,000 matched stars (scatter 0.02 and 0.04 mag). Brightness and colour are not yet corrected for interstellar dust, so distant stars behind dust look fainter and redder than they are.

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
