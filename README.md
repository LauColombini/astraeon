<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-on-dark.svg">
    <img src="docs/images/logo-on-light.svg" width="360" alt="Astraeon">
  </picture>
</p>

<h3 align="center">The sky belongs to everyone.</h3>

<p align="center">
  <a href="https://www.npmjs.com/package/@astraeon/cli"><img src="https://img.shields.io/npm/v/%40astraeon%2Fcli/alpha?label=npm&color=c9aa6c" alt="Version on npm"></a>
  <a href="https://github.com/LauColombini/astraeon/actions/workflows/ci.yml"><img src="https://github.com/LauColombini/astraeon/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-Apache--2.0-1e2a4a" alt="Code licence: Apache 2.0"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="https://www.astraeon.com.ar">Website</a> ·
  <a href="docs/making-maps.md">Making maps</a> ·
  <a href="docs/engraving.md">Engraving</a> ·
  <a href="docs/agents.md">AI agents</a> ·
  <a href="docs/es/README.md">Español</a>
</p>

Astraeon computes the sky as it was seen from any place on Earth at any moment, and turns it into a
print-ready star map: vector PDF, high-resolution PNG or SVG. Free, open source, on your own
computer.

<p align="center">
  <img src="docs/images/deep-cosmos.webp" width="24%" alt="Star map: New York, 20 July 1969, 22:56: the first step on the Moon">
  <img src="docs/images/vintage-chart.webp" width="24%" alt="Star map: Berlin, 9 November 1989">
  <img src="docs/images/celestial-gold.webp" width="24%" alt="Star map: Buenos Aires, 18 December 2022">
  <img src="docs/images/aurora.webp" width="24%" alt="Star map: Paris, 26 July 2024">
</p>
<p align="center">
  <img src="docs/images/observatory.webp" width="24%" alt="Star map: Greenwich, 1 January 2000">
  <img src="docs/images/eclipse.webp" width="24%" alt="Star map: Nashville, 21 August 2017">
  <img src="docs/images/nebula.webp" width="24%" alt="Star map: Rosario, 14 March 2019">
  <img src="docs/images/cyanotype.webp" width="24%" alt="Star map: Buenos Aires, 6 May 1997">
</p>
<p align="center">
  <img src="docs/images/heart-bordeaux.webp" width="24%" alt="Star map: Madrid, 20 November 2021">
  <img src="docs/images/lunar-silver.webp" width="24%" alt="Star map: Buenos Aires, 21 June 2020">
  <img src="docs/images/two-skies-overlap.webp" width="24%" alt="Star map: Two nights: Buenos Aires 2015 and Madrid 2021">
  <img src="docs/images/architectural.webp" width="24%" alt="Star map: Greenwich, 1 January 2000">
</p>

Twelve of the 38 designs, each with the real sky of a real night: New York as Armstrong stepped onto
the Moon, Berlin the night the Wall fell, Buenos Aires the night Argentina won its third World Cup, and a few
that only matter to two people. Some are printed in English and some in Spanish (`--lang es`).
Every image was made with this tool; nothing is retouched.

## Quick start

Requires Node.js 22.12 or newer.

```bash
npm install -g @astraeon/cli@alpha
astraeon render \
  --date 2000-01-01 --time 00:00 --tz Europe/London \
  --lat 51.4779 --lon -0.0015 --place "Greenwich, London" \
  --title "The first night of 2000" --out first-night.pdf
```

The first map downloads the star catalogue once (53 MB) and verifies it; after that everything works
offline. To try it without installing anything, write `npx @astraeon/cli@alpha` in place of
`astraeon`.

The format follows the file name (`.pdf`, `.png` or `.svg`), `astraeon styles` lists the 38 designs
and `--lang es` prints the map in Spanish. [Making maps](docs/making-maps.md) covers the rest: time
zones, paper sizes, printing, and two skies on one map.

> Pre-release: interfaces may change.

## Four ways to use it

| | For | Start here |
|---|---|---|
| **Command line** | Maps and engraving files on your computer. No account, no limits | `npm install -g @astraeon/cli@alpha` |
| **AI agents** | Ask for a map in plain words; a local MCP server draws it on your machine | [`docs/agents.md`](docs/agents.md) |
| **Library** | The engine in your own TypeScript project, in Node or the browser | [`@astraeon/astro-engine`](packages/astro-engine), [`@astraeon/render-engine`](packages/render-engine) |
| **Website** | Design a map by looking at it. Free, in Spanish, with an account. Sign-in is still limited while it is being set up | [astraeon.com.ar](https://www.astraeon.com.ar) |

The website is built on this engine. Its pages and accounts are not in this repository; everything
that computes and draws the sky is.

## The same sky on a pendant

<p align="center">
  <img src="docs/images/pendant.webp" width="70%" alt="Simulated picture of a 25 mm round pendant: the sky of Madrid on 20 November 2021 on the front, initials, date and place on the back">
</p>

<p align="center"><sub>Computer simulation, not a photograph: the sky of Madrid on 20 November 2021 on a 25 mm piece.</sub></p>

`astraeon engrave` writes the file a laser engraver needs, DXF or SVG, in millimetres at real size,
with a simulated picture to look at first. It describes geometry only: power and speed depend on your
machine and material. It has not been run on a real machine yet, so if you have one,
[your test is the most useful contribution](docs/engraving.md#where-engraving-can-grow).

## Why this exists

Astraeon started two years ago as a personal project. Making money from it is not the goal.

There is a whole industry that sells this: you type a date and a place, and you pay for a poster of
the sky above it. But nobody owns that sky. The stars were there for everyone who looked up, the
catalogues that list them were measured with public money, and the mathematics that puts each one
back in its place is centuries old. Charging for it is charging for something that already belongs
to all of us.

So here is the whole thing, open: the astronomy, the designs, a command line, and a server for AI
agents. Anyone can make their own map, on their own computer, for free, and print it or engrave it
wherever they like. No account, no watermark, no checkout.

## What works today

| | Status |
|---|---|
| Star maps to PDF, PNG and SVG | Works; covered by tests |
| Two skies on one map (four designs) | Works from the command line and in the MCP server |
| English or Spanish on the map | Works. Design names and summaries are listed in English only |
| Engraving files, SVG and DXF | Work; the DXF was read and drawn with an independent library (ezdxf): clean audit, right size, same drawing as the preview. Not yet opened in LightBurn or EZCAD, nor run on a real machine |
| MCP server | Works with the official SDK client and inside Claude Code. Other agent applications untried |
| npm packages | Pre-release. The command line and the MCP server were tested installed from npm on macOS |
| Operating systems | Developed on macOS (Apple silicon). Every change is checked on Linux and Windows: install, tests, and a real map and engraving file. Nobody has used it day to day on Windows yet |
| Desktop application, installers | Do not exist yet |

## What is here

| Package | What it does |
|---|---|
| [`@astraeon/astro-engine`](packages/astro-engine) | Civil time, apparent positions of stars, Sun, Moon and planets, visibility, projection. Pure TypeScript, runs in Node and in the browser. |
| [`@astraeon/render-engine`](packages/render-engine) | Composes the map as a scene and serialises it to SVG. Text is converted to outlines. Also the engraving layouts and their fabrication files (SVG and DXF). |
| [`@astraeon/poster-export`](packages/poster-export) | Node: vector PDF, PNG, WebP, and the star-catalogue download. |
| [`@astraeon/cli`](packages/cli) | The `astraeon` command. |
| [`@astraeon/mcp`](packages/mcp) | The local MCP server. |
| `skills/` | Agent Skill. |
| `tools/reference` | Python scripts that produce the validation fixtures with Skyfield and Astropy. |

## The star catalogue is not included

Astraeon uses the Hipparcos Catalogue (ESA, 1997). ESA distributes it under CC BY-NC 3.0 IGO, a
non-commercial licence, so it is not part of this repository or of its packages. The tools download
it once from the VizieR archive (its mirror at CfA Harvard, or the copy the Internet
Archive kept), verify its
SHA-256 and keep a compact copy in your user cache. After that everything works offline.

`ASTRAEON_DATA_DIR` changes where that copy is kept. If neither server answers, download
`hip_main.dat` from any VizieR mirror (catalogue I/239) and run `astraeon data fetch --file
hip_main.dat`: the checksum is verified the same way. `ASTRAEON_HIP_MAIN_URL` sets another address
to download from.

If you use maps made with Astraeon commercially, complying with the catalogue's licence is your
responsibility. Credit: ESA.

## Accuracy

Civil time, sidereal time and the positions of the Sun, the Moon and the planets are validated
against Skyfield with the JPL DE421 ephemeris over 48 places and moments between 1905 and 2049. The
tolerances are in `packages/astro-engine/test/tolerances.ts` and the tests fail if they are exceeded.

Star positions have the same kind of test, against Skyfield with DE421 and the Hipparcos Catalogue.
Its reference rows derive from Hipparcos, so they are not in the repository: a plain `npm test`
skips those 48 cases, and the `star-validation` job of the CI generates the rows and runs them on
every push. [`tools/reference`](tools/reference/README.md) says how to do the same on your machine.

## Sample images

The images in `docs/images`, and the reference images of the tests in
`packages/poster-export/test/golden`, show star positions computed from the Hipparcos Catalogue (credit: ESA,
CC BY-NC 3.0 IGO). They are illustrations, not part of the Apache-licensed code.

## Contributing

Issues and pull requests are welcome, in English or Spanish: [`CONTRIBUTING.md`](CONTRIBUTING.md) says
how to set up. Good places to start are a piece measured on a real blank, a test on a real laser, or a
map that looks wrong to you.

## Licence

Code: Apache-2.0 (see `LICENSE`). Third-party data and fonts keep their own licences; see `NOTICE`.
The Astraeon name and logo are not covered by the code licence.
