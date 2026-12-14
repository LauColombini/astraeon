<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-on-dark.svg">
    <img src="docs/images/logo-on-light.svg" width="360" alt="Astraeon">
  </picture>
</p>

<h3 align="center">The sky belongs to everyone.</h3>

<p align="center"><b>Create your own sky. Free and open source.</b></p>

Astraeon computes the sky as it was seen from any place on Earth at any moment, and turns it into a
print-ready star map: vector PDF, high-resolution PNG or SVG.

<p align="center">
  <img src="docs/images/celestial-noir.webp" width="32%" alt="Star map, dark design">
  <img src="docs/images/deep-cosmos.webp" width="32%" alt="Star map, deep blue design with star colours">
  <img src="docs/images/ivory-atlas.webp" width="32%" alt="Star map, ivory atlas design">
</p>
<p align="center">
  <img src="docs/images/observatory.webp" width="32%" alt="Star map, technical chart design">
  <img src="docs/images/heart-noir.webp" width="32%" alt="Star map inside a heart">
  <img src="docs/images/two-hearts.webp" width="32%" alt="Two skies, two hearts">
</p>

Six of the 38 designs. The first five show the sky over Greenwich on the first night of 2000; the
last one, two different nights side by side. Every image was made with the commands below; nothing
is retouched.

## Why this exists

Astraeon started two years ago as a personal project. Making money from it is not the goal.

A map of the sky on the night you met someone, or the night a child was born, is usually something
you have to buy. But nobody owns that sky. The stars were there for everyone who looked up, and the
mathematics that puts them back in place is public knowledge.

So the engine is open: the astronomy, the designs, a command line, and a server for AI agents, so
that anyone can make their own map, on their own computer, for free, and print it or engrave it
wherever they like.

> Pre-release. Interfaces may change, nothing is published to npm yet, and the tools run from
> source. [Leer en español](docs/es/README.md).

## Quick start

Requires Node.js 22.12 or newer.

```bash
npm install
npm run data          # one time: downloads the star catalogue (53 MB) and verifies it
node packages/cli/bin/astraeon.mjs render \
  --date 2000-01-01 --time 00:00 --tz Europe/London \
  --lat 51.4779 --lon -0.0015 --place "Greenwich, London" \
  --title "The first night of 2000" --out first-night.pdf
```

The output format follows the file name: `.pdf` (vector, the one to print), `.png` or `.svg`.
`astraeon help` lists every option; `astraeon styles` and `astraeon sizes` list the designs and
paper sizes. Nothing is overwritten unless you pass `--force`.

## Fabrication files

```bash
node packages/cli/bin/astraeon.mjs engrave \
  --date 2000-01-01 --time 00:00 --tz Europe/London --lat 51.4779 --lon -0.0015 \
  --level celestial --reference --out pendant-front.dxf
```

<img src="docs/images/engraving-front.svg" width="260" alt="Engraving layout for a 25 mm round piece">

`engrave` composes the same sky for a small piece (round or heart, 20 to 30 mm) and writes SVG or
DXF in millimetres, with fills and lines on separate layers. `astraeon profiles` lists the pieces.

- The files describe **geometry only**. Power, speed and number of passes depend on your machine
  and your material, and are deliberately not included.
- The built-in pieces are nominal shapes, not measured parts. Measure your blank and test on scrap.
- The `REFERENCE` layer (outline, safe area) is for inspection: do not engrave it.

## For AI agents

`packages/mcp` is a local [Model Context Protocol](https://modelcontextprotocol.io) server (stdio).
It gives an agent four tools: `list_designs`, `star_catalog_status`, `render_star_map` and
`engrave_star_map`.

```json
{
  "mcpServers": {
    "astraeon": {
      "command": "node",
      "args": ["/absolute/path/to/astraeon/packages/mcp/bin/astraeon-mcp.mjs", "--output-dir", "/absolute/path/to/maps"]
    }
  }
}
```

What it can and cannot do on your machine:

- It writes only inside `--output-dir`. The agent chooses a file name, never a folder; names with
  path separators are refused, existing files are never replaced, and symlinks are not followed.
- Inputs are validated against closed schemas: unknown fields are rejected.
- It makes no network requests except the one-time catalogue download (disable it with `--offline`).
- It runs one job at a time.

`skills/astraeon-star-map` is an Agent Skill that teaches an agent how to ask for the moment and
the place and how to use the command line.

## What works today

| | Status |
|---|---|
| Star maps to PDF, PNG and SVG from the command line | Works; covered by tests |
| Engraving files, SVG and DXF | Works; DXF checked with ezdxf (reads and audits clean). Not yet opened in LightBurn, Inkscape, LibreCAD or run on a real machine |
| MCP server over stdio | Works with the official SDK client (tests and a real stdio session). Not yet tried inside a specific agent application |
| Maps with two skies (`--date2`, `--tz2`, `--lat2`, `--lon2`) | Works from the command line; not yet in the MCP server |
| Desktop application, installers, npm packages | Do not exist yet |
| Operating systems | Developed and tested on macOS (Apple silicon). CI runs on Linux. Windows untested |

## What is here

| Package | What it does |
|---|---|
| `packages/astro-engine` | Civil time, apparent positions of stars, Sun, Moon and planets, visibility, projection. Pure TypeScript, runs in Node and in the browser. |
| `packages/render-engine` | Composes the map as a scene and serialises it to SVG. Text is converted to outlines. Also the engraving layouts and their fabrication files (SVG and DXF). |
| `packages/poster-export` | Node: vector PDF, PNG, WebP, and the star-catalogue download. |
| `packages/cli` | The `astraeon` command. |
| `packages/mcp` | The local MCP server. |
| `skills/` | Agent Skill. |
| `tools/reference` | Python scripts that produce the validation fixtures with Skyfield and Astropy. |

Design names, summaries and some messages are still in Spanish; translating them is planned.

## The star catalogue is not included

Astraeon uses the Hipparcos Catalogue (ESA, 1997). ESA distributes it under CC BY-NC 3.0 IGO, a
non-commercial licence, so it is not part of this repository or of its packages. The tools download
it once from its official source (CDS, or the VizieR mirror at CfA), verify its SHA-256 and keep a
compact copy in your user cache. After that everything works offline.

If you use maps made with Astraeon commercially, complying with the catalogue's licence is your
responsibility. Credit: ESA.

## Accuracy

Positions are validated against Skyfield with the JPL DE421 ephemeris over 48 places and moments
between 1905 and 2049. The tolerances are in `packages/astro-engine/test/tolerances.ts` and the tests
fail if they are exceeded. The copy of the reference fixture in this repository keeps the cases for
civil time, sidereal time, Sun, Moon and planets; the star rows derive from Hipparcos and are
regenerated with `tools/reference`.

## Sample images

The images in `docs/images` show star positions computed from the Hipparcos Catalogue (credit: ESA,
CC BY-NC 3.0 IGO). They are illustrations, not part of the Apache-licensed code.

## Licence

Code: Apache-2.0 (see `LICENSE`). Third-party data and fonts keep their own licences; see `NOTICE`.
The Astraeon name and logo are not covered by the code licence.
