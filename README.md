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
the Moon, Berlin the night the Wall fell, Buenos Aires the night of the third World Cup, and a few
that only matter to two people. Some are printed in English and some in Spanish (`--lang es`).
Every image was made with the commands below; nothing is retouched.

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
After `npm install`, `npx astraeon` is the same command. `npx astraeon help` lists every option;
`styles` and `sizes` list the designs and paper sizes. Nothing is overwritten unless you pass
`--force`. Dates from 1900 to 2050 are supported, and titles and place names must be in Latin script.

The map is printed in English by default: the date, the cardinal points and the names of planets,
Moon phases and constellations (the official Latin names). `--lang es` prints it in Spanish. Your own
title, place and dedication are printed exactly as you write them, in either case.

`ASTRAEON_DATA_DIR` changes where the star catalogue is kept (by default, your user cache folder).

## Engraving: files for laser machines

Astraeon is not only for paper. The same sky can be engraved on a small piece of metal (a pendant,
a tag, a charm), and the tool writes the file a laser engraver needs:

- **DXF** (R12, millimetres): the format that the software of fibre and galvo lasers imports.
- **SVG** (millimetres): the format that the software of diode and CO2 lasers usually takes, and
  that any vector editor opens.

Both carry the same geometry: stars as filled dots on one layer and constellation lines on another,
at real size, not mirrored.

```bash
node packages/cli/bin/astraeon.mjs engrave \
  --date 2021-11-20 --time 18:00 --tz Europe/Madrid --lat 40.4168 --lon -3.7038 \
  --profile pendant-circle-25-steel-polished --level celestial \
  --back-initials "L & M" --back-date "20 · 11 · 2021" --back-place "Madrid" \
  --out pendant-front.dxf --preview pendant.png
```

That writes the file for the machine and, with `--preview`, a simulated picture of the piece to look
at before making anything. `--side back` writes the file for the back.

`engrave` composes the same sky for a small piece (round, 20 to 30 mm, or heart, 20 or 25 mm) and writes SVG or
DXF in millimetres, with fills and lines on separate layers. `astraeon profiles` lists the pieces.

- The files describe **geometry only**. Power, speed and number of passes depend on your machine
  and your material, and are deliberately not included.
- The built-in pieces are nominal shapes, not measured parts. Measure your blank and test on scrap.
- The preview is a computer simulation, not a photograph: real metal, real machines and real
  finishes will look different.
- `--reference` adds a `REFERENCE` layer (outline, safe area) for inspection: do not engrave it.
- The command prints warnings about the piece (for instance, lines closer together than
  recommended). They do not stop the file from being written: read them before engraving.

### Where engraving can grow

This part is young and built to be extended. The pieces are plain data
(`packages/render-engine/src/jewelry/profiles.ts`): shape, size, margins and the smallest dot, line
and text a finish allows. The sky, the checks and the writers of each format are separate steps, so
each of these can be added without touching the others:

- **Measured pieces.** Today every piece is a nominal shape. A profile measured on a real blank,
  with its hole and its safe area, is the most useful contribution.
- **More shapes and sizes**: tags, bars, rings, coins.
- **More materials and finishes**, each with limits tested on a real machine.
- **More formats**, if a machine needs one that DXF and SVG do not cover.

Machine settings (power, speed, passes) will stay out: they depend on each machine and material.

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
| Engraving files, SVG and DXF, with a simulated picture of the piece | Works; DXF checked with ezdxf (reads and audits clean). Not yet opened in LightBurn, Inkscape, LibreCAD or run on a real machine |
| MCP server over stdio | Works with the official SDK client and inside Claude Code (one real session: a map and a refused path). Other agent applications untried |
| Maps with two skies (`--date2`, `--tz2`, `--lat2`, `--lon2`) | Works from the command line and in the MCP server (`second_sky`) |
| Maps in English or Spanish (`--lang`) | Works. Design names and summaries are listed in English only |
| Desktop application, installers, npm packages | Do not exist yet |
| Operating systems | Developed on macOS (Apple silicon). Every change is checked on Linux and Windows: install, tests, and a real map and engraving file. Nobody has used it day to day on Windows yet |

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

## The star catalogue is not included

Astraeon uses the Hipparcos Catalogue (ESA, 1997). ESA distributes it under CC BY-NC 3.0 IGO, a
non-commercial licence, so it is not part of this repository or of its packages. The tools download
it once from its official source (CDS, or the VizieR mirror at CfA), verify its SHA-256 and keep a
compact copy in your user cache. After that everything works offline.

If you use maps made with Astraeon commercially, complying with the catalogue's licence is your
responsibility. Credit: ESA.

## Accuracy

Civil time, sidereal time and the positions of the Sun, the Moon and the planets are validated
against Skyfield with the JPL DE421 ephemeris over 48 places and moments between 1905 and 2049. The
tolerances are in `packages/astro-engine/test/tolerances.ts` and the tests fail if they are exceeded.

Star positions have the same kind of test, but **it does not run in this repository**: its
reference rows derive from Hipparcos, so they are not included, and those 48 cases are skipped
here and in CI. They can be regenerated with `tools/reference`.

## Sample images

The images in `docs/images` show star positions computed from the Hipparcos Catalogue (credit: ESA,
CC BY-NC 3.0 IGO). They are illustrations, not part of the Apache-licensed code.

## Licence

Code: Apache-2.0 (see `LICENSE`). Third-party data and fonts keep their own licences; see `NOTICE`.
The Astraeon name and logo are not covered by the code licence.
