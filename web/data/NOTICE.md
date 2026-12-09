# Data sources

Everything shown is real, measured data. Each source keeps its own licence.

| File | What | Source | Licence |
|---|---|---|---|
| `hyg.bin`, `hyg.json`, `hyg-ids.bin` | 108,404 stars with measured distances: position, absolute magnitude, temperature, names, Hipparcos and HD numbers | [HYG database v4.1](https://github.com/astronexus/HYG-Database) (David Nash), compiled from the Hipparcos, Yale Bright Star and Gliese catalogues | CC BY-SA 4.0 — these files are shared under the same licence |
| `hyg-radius.bin`, `radii.json` | Star radii: 768 from measured angular diameters, the rest from luminosity and temperature | [JMMC Measured stellar Diameters Catalogue](https://jmdc.jmmc.fr) (JMDC; Duvert 2016); bolometric corrections from Flower (1996) as corrected by Torres (2010) | JMDC: free to use, please acknowledge JMMC |
| `../tex/sun.png`, `sun.json` | The Sun's surface (sunspots, faculae) as seen that day | NASA SDO / HMI quick-look white-light image; the Earth-view limb darkening is divided out | NASA imagery, courtesy of NASA/SDO and the HMI science team |
| `../tex/earth.jpg` | Earth, December | NASA Earth Observatory, Blue Marble Next Generation (Reto Stöckli) | NASA imagery, free to use with credit |
| `../tex/moon.jpg` | Moon | NASA LRO LROC WAC global mosaic, via USGS Astrogeology | Public domain |

Built-in values, not files:

- **Planet positions and rotation**: [astronomy-engine](https://github.com/cosinekitty/astronomy) (MIT), from the VSOP87 planetary theory and IAU rotation models.
- **Cosmic microwave background**: temperature 2.72548 K (Fixsen 2009, ApJ 707, 916); dipole from the Sun's motion, 369.82 km/s towards RA 167.94°, Dec −6.94° (Planck 2018 results I).
- **Limb darkening**: the Sun, I(μ)/I(1) = 0.30 + 0.93μ − 0.23μ² at 550 nm (Allen's Astrophysical Quantities); other stars, a linear law with the coefficient going from 0.8 at 3,500 K to 0.3 at 30,000 K (typical model-atmosphere values in visible light).
- **Star colours**: blackbody colour from each star's B−V colour index (Ballesteros 2012 temperature formula), seen through the CIE 1931 colour-matching functions (Wyman, Sloan & Shirley 2013 fit).

91 stars have no reliable radius: they are too red for the bolometric corrections (below 2,900 K, mostly stars reddened by interstellar dust) or the result exceeds the largest known stars (2,000 solar radii). They stay points of light.

Stars that HYG lists without a measured distance (about 10,000) are left out rather than placed at a guessed distance. About 1,000 more have neither a colour index nor a spectral type and are also left out.
