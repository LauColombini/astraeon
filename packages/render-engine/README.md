# @astraeon/render-engine

The drawing behind [Astraeon](https://github.com/LauColombini/astraeon): composes a star map as a scene and serialises it to SVG, with 38
designs and the layouts for engraving (SVG and DXF). Pure TypeScript, for Node and the browser; text
is converted to outlines.

```bash
npm install @astraeon/render-engine@alpha
```

To get a file from a date and a place, use [`@astraeon/cli`](https://www.npmjs.com/package/@astraeon/cli).
This package is for building your own tool on the same engine.

## More

- [Documentation and source](https://github.com/LauColombini/astraeon)
- The star catalogue (Hipparcos, ESA 1997, CC BY-NC 3.0 IGO) is not in the package: see
  [the terms](https://github.com/LauColombini/astraeon#the-star-catalogue-is-not-included).
- Code: Apache-2.0. Fonts and data keep their own licences, listed in `NOTICE`.

Pre-release: interfaces may change.
