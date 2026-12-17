# @astraeon/cli

The sky of any date and place, as a print-ready star map: vector PDF, high-resolution PNG or SVG. On
your own computer, without an account.

<p>
  <img src="https://raw.githubusercontent.com/LauColombini/astraeon/main/docs/images/deep-cosmos.webp" width="24%" alt="Star map: New York, 20 July 1969">
  <img src="https://raw.githubusercontent.com/LauColombini/astraeon/main/docs/images/vintage-chart.webp" width="24%" alt="Star map: Berlin, 9 November 1989">
  <img src="https://raw.githubusercontent.com/LauColombini/astraeon/main/docs/images/celestial-gold.webp" width="24%" alt="Star map: Buenos Aires, 18 December 2022">
  <img src="https://raw.githubusercontent.com/LauColombini/astraeon/main/docs/images/aurora.webp" width="24%" alt="Star map: Paris, 26 July 2024">
</p>

```bash
npm install -g @astraeon/cli@alpha
astraeon render \
  --date 2000-01-01 --time 00:00 --tz Europe/London \
  --lat 51.4779 --lon -0.0015 --place "Greenwich, London" \
  --title "The first night of 2000" --out first-night.pdf
```

Requires Node.js 22.12 or newer. The first map downloads the star catalogue once (53 MB) and verifies
it; after that everything works offline.

- `astraeon styles`: the 38 designs. `astraeon sizes`: the paper sizes.
- `--lang es` prints the map in Spanish.
- `astraeon engrave` writes SVG or DXF files for laser engravers (geometry only).
- `astraeon help`: every option. [Guide to making maps](https://github.com/LauColombini/astraeon/blob/main/docs/making-maps.md).

## More

- [Documentation and source](https://github.com/LauColombini/astraeon)
- The star catalogue (Hipparcos, ESA 1997, CC BY-NC 3.0 IGO) is not in the package: see
  [the terms](https://github.com/LauColombini/astraeon#the-star-catalogue-is-not-included).
- Code: Apache-2.0. Fonts and data keep their own licences, listed in `NOTICE`.

Pre-release: interfaces may change.
