# @astraeon/astro-engine

The astronomy behind [Astraeon](https://github.com/LauColombini/astraeon): civil time with historical time zones, apparent positions of
stars, Sun, Moon and planets, visibility and projection. Pure TypeScript, for Node and the browser.

```bash
npm install @astraeon/astro-engine@alpha
```

```js
import { computeBodyPosition, createObserverFrame, resolveCivilTime } from '@astraeon/astro-engine';

const moment = resolveCivilTime('2000-01-01T00:00', 'Europe/London');
const frame = createObserverFrame(moment.utcMs, 51.4779, -0.0015);
const jupiter = computeBodyPosition('jupiter', frame);
console.log(jupiter.altitude, jupiter.azimuth); // degrees; azimuth 0 is north, 90 is east
```

Time, Sun, Moon, planets and stars are validated against Skyfield with the JPL DE421 ephemeris over 48
places and moments between 1905 and 2049.

## More

- [Documentation and source](https://github.com/LauColombini/astraeon)
- The star catalogue (Hipparcos, ESA 1997, CC BY-NC 3.0 IGO) is not in the package: see
  [the terms](https://github.com/LauColombini/astraeon#the-star-catalogue-is-not-included).
- Code: Apache-2.0. Fonts and data keep their own licences, listed in `NOTICE`.

Pre-release: interfaces may change.
