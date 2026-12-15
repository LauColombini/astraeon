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
the Moon, Berlin the night the Wall fell, Buenos Aires the night Argentina won its third World Cup, and a few
that only matter to two people. Some are printed in English and some in Spanish (`--lang es`).
Every image was made with this tool; nothing is retouched.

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

There is also a free website built on this engine (in Spanish; its address will be linked here once
it has its own domain). Its pages and accounts are not in this
repository; everything that computes and draws the sky is.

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
Keep them short (up to 60 characters each): a long line is drawn smaller so that it fits, and the
command tells you if a title still had to be cut.

The map is printed in English by default: the date, the cardinal points and the names of planets,
Moon phases and constellations (the official Latin names). `--lang es` prints it in Spanish. Your own
title, place and dedication are printed exactly as you write them, in either case.

### Two skies on one map

```bash
node packages/cli/bin/astraeon.mjs render --style two-skies-overlap \
  --date 2015-02-14 --time 22:00 --tz America/Argentina/Buenos_Aires --lat -34.6037 --lon -58.3816 --place "Buenos Aires" \
  --date2 2021-11-20 --time2 18:00 --tz2 Europe/Madrid --lat2 40.4168 --lon2 -3.7038 --place2 "Madrid" \
  --title "Two nights" --out two-nights.pdf
```

The second moment takes the same options with a `2`, and needs one of the four designs made for two
skies: `two-skies-side`, `two-skies-stacked`, `two-skies-overlap` or `two-hearts`.

### Getting the inputs right

- **Coordinates.** Decimal degrees, south and west negative. Any map application shows them when
  you right-click a spot; two decimals are plenty for a city.
- **Time zone.** An IANA name such as `Europe/Madrid` or `America/Argentina/Buenos_Aires`, not an
  offset like `+01:00`: the zone knows the daylight-saving rules of that year, an offset does not.
- **Time.** Local clock time at that place. Without `--time` the map prints no time and uses 00:00,
  the very start of that date (not the night that follows it). The sky is drawn as it was above the
  place at that moment, by day too: the stars are there, the Sun just hides them.
- **Size.** `--size` takes a paper size (`npx astraeon sizes`; A4, A3, 50×70 cm and others). The PDF
  is vector, so it is sharp at any size.
- **Printing.** Send the PDF to a print shop or a home printer at 100 % scale. If the shop asks for
  bleed, add `--bleed` (3 mm on each side). For a PNG, `--dpi 300` is the usual print resolution.

## Engraving: files for laser machines

Astraeon is not only for paper. The same sky can be engraved on a small piece of metal (a pendant,
a tag, a charm), and the tool writes the file a laser engraver needs:

- **DXF** (R12, millimetres): the format that the software of fibre and galvo lasers imports.
- **SVG** (millimetres): the format that the software of diode and CO2 lasers usually takes, and
  that any vector editor opens.

Both describe the same drawing at real size, not mirrored, with stars and constellation lines on
separate layers. They differ in one thing: in the SVG the stars are filled shapes and the lines have
their width; in the DXF the stars are closed outlines (fill or hatch that layer in your laser
software) and the lines are centre lines without width.

```bash
node packages/cli/bin/astraeon.mjs engrave \
  --date 2021-11-20 --time 18:00 --tz Europe/Madrid --lat 40.4168 --lon -3.7038 \
  --profile pendant-circle-25-steel-polished --level celestial \
  --back-initials "L & M" --back-date "20 · 11 · 2021" --back-place "Madrid" \
  --reference --out pendant-front.dxf --preview pendant.png
```

That writes the file for the front and, with `--preview`, a simulated picture of the piece (both
sides) to look at before making anything. For the file of the back, run it again with
`--side back --out pendant-back.dxf` in place of the last line.

The pieces are round (20, 25 or 30 mm) or heart-shaped (20 or 25 mm), in three steel finishes;
`npx astraeon profiles` lists them. `--level` chooses how much sky is engraved: `minimal`,
`constellation` or `celestial`.

- The files describe **geometry only**. Power, speed and number of passes depend on your machine
  and your material, and are deliberately not included.
- The built-in pieces are nominal shapes, not measured parts. Measure your blank and test on scrap.
- The preview is a computer simulation, not a photograph: real metal, real machines and real
  finishes will look different.
- `--reference` adds a `REFERENCE` layer with the outline of the piece and its safe area, to align
  the drawing on your blank. Set that layer not to engrave. Without it the file holds only the
  stars and lines.
- The command prints warnings about the piece (for instance, lines closer together than
  recommended). They do not stop the file from being written: read them before engraving.

### Where engraving can grow

This part is young. What makes it possible to extend:

- The pieces are data, not code paths: a shape, a size, margins, and the smallest dot, line and
  text each finish allows. They are generated in `packages/render-engine/src/engraving/profiles.ts`,
  and their English names are in `packages/cli/src/english.ts`.
- Composing the sky for a piece, checking it against the piece's limits, and writing each format
  are separate steps (`compose.ts`, `validate.ts`, `export-svg.ts`, `export-dxf.ts`).

Be warned that this code is older than the rest and its comments are in Spanish. What would help
most:

- **Measured pieces.** Every piece today is a nominal shape without a hole. A profile measured on a
  real blank, with its hole and its safe area, is the most useful contribution
  (there is an issue template for it).
- **More shapes and sizes**: tags, bars, rings, coins.
- **More materials and finishes**, each with limits tested on a real machine.
- **More formats**, if a machine needs one that DXF and SVG do not cover.

Machine settings (power, speed, passes) will stay out: they depend on each machine and material.

## For AI agents

There are three ways in, depending on the agent:

- **An agent that works in this repository** (a coding agent): [`AGENTS.md`](AGENTS.md) tells it how
  to set up, make a map and check its work.
- **An agent with a shell**: the Agent Skill in `skills/astraeon-star-map` teaches it what to ask the
  person and how to run the command line.
- **An agent that speaks MCP**: the local server below.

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

In Claude Code the same thing is one command:

```bash
claude mcp add astraeon -- node /absolute/path/to/astraeon/packages/mcp/bin/astraeon-mcp.mjs --output-dir /absolute/path/to/maps
```

Then ask in plain words: *"Make a star map of Madrid on 20 November 2021 at 18:00, in Spanish"*.
The agent resolves the place to coordinates and a time zone, calls `render_star_map` and tells you
where the file is.

What it can and cannot do on your machine:

- It writes only inside `--output-dir`. The agent chooses a file name, never a folder; names with
  path separators are refused, existing files are never replaced, and symlinks are not followed.
- Inputs are validated against closed schemas: unknown fields are rejected.
- It makes no network requests except the one-time catalogue download (disable it with `--offline`).
- It runs one job at a time.

## What works today

| | Status |
|---|---|
| Star maps to PDF, PNG and SVG from the command line | Works; covered by tests |
| Engraving files, SVG and DXF, with a simulated picture of the piece | Works; the DXF was read and drawn with an independent library (ezdxf): clean audit, right size in millimetres, and the same drawing as the preview. Not yet opened in LightBurn or EZCAD, nor run on a real machine |
| MCP server over stdio | Works with the official SDK client and inside Claude Code (one real session: a map and a refused path). Other agent applications untried |
| Maps with two skies (four designs) | Works from the command line and in the MCP server (`second_sky`) |
| Maps in English or Spanish (`--lang`) | Works. Design names and summaries are listed in English only |
| npm packages | Not published yet. `npm run build:packages` builds them as plain JavaScript (no TypeScript loader) into `var/npm/tarballs`; installed from there, the command line and the MCP server work |
| Desktop application, installers | Do not exist yet |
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
it once from the VizieR archive (its mirror at CfA Harvard, or CDS in Strasbourg), verify its
SHA-256 and keep a compact copy in your user cache. After that everything works offline.

`ASTRAEON_DATA_DIR` changes where that copy is kept. If neither server answers, download
`hip_main.dat` from any VizieR mirror (catalogue I/239) and run `npx astraeon data fetch --file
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

## Licence

Code: Apache-2.0 (see `LICENSE`). Third-party data and fonts keep their own licences; see `NOTICE`.
The Astraeon name and logo are not covered by the code licence.
