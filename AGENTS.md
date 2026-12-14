# Notes for AI agents working in this repository

Astraeon draws the real sky of a date and a place as a poster (PDF, PNG, SVG) or as a file for a
laser engraver (SVG, DXF). Everything runs locally. If you were asked to *make a map*, read
"Make a map". If you were asked to *change the code*, read "Change the code".

## Set up

```bash
npm install          # Node.js 22.12 or newer
npm run data         # one time: downloads the star catalogue (53 MB) and verifies it
```

There is no build step: the TypeScript sources run directly.

## Make a map

```bash
node packages/cli/bin/astraeon.mjs render \
  --date 2021-11-20 --time 18:00 --tz Europe/Madrid --lat 40.4168 --lon -3.7038 \
  --place "Madrid" --title "Our night" --out madrid-2021.pdf
```

- You need a date, a place and, if the person knows it, the local time. Turn the place into decimal
  coordinates (south and west negative) and an IANA time zone yourself, and tell the person which
  ones you used. Never pass a UTC offset as the zone.
- `help`, `styles`, `sizes` and `profiles` list every option and every valid id. Do not invent ids.
- Exit code 0: the path of the file is on stdout. 2: the request was wrong and stderr says what to
  fix. 1: it failed.
- Nothing is overwritten without `--force`. Prefer another file name.
- Limits: dates from 1900 to 2050; title and place up to 60 characters each; Latin script only.
  A long line is drawn smaller so that it fits; if a title still had to be cut, a note says so.
  Prefer a short title and "City, Country" for the place.
- Two skies on one map: add `--date2`, `--time2`, `--tz2`, `--lat2`, `--lon2`, `--place2` and a
  two-sky design (`--style two-skies-side`, `two-skies-stacked`, `two-skies-overlap` or `two-hearts`).
- `--lang es` prints the map's own words in Spanish (default: English).
- Notes printed on stderr (a clock time skipped or repeated by daylight saving, the Sun being up at
  that moment, warnings about an engraving) are for the person: pass them on.
- For an engraving use `engrave` with `--preview piece.png` and show the picture before anyone makes
  anything. See the README section "Engraving".
- Do not describe what is in the sky unless the tool told you, and never give laser power, speed or
  passes: the files are geometry only.

The longer version of this is `skills/astraeon-star-map/SKILL.md`. If the MCP server in
`packages/mcp` is connected, use its tools instead of the shell.

## Change the code

```bash
npm run check        # type-check and all tests; must pass before you finish
npm run build:packages   # only if you touched packaging: builds the npm tarballs, publishes nothing
```

| Package | What it is | Rule |
|---|---|---|
| `packages/astro-engine` | Time, positions, visibility, projection | Pure: no Node or browser APIs in `src`. Tolerances in `test/tolerances.ts` are never relaxed |
| `packages/render-engine` | Scene, designs, SVG, engraving layouts | Pure. A style option never changes which stars are drawn or where |
| `packages/poster-export` | PDF, PNG, WebP, catalogue download | Node |
| `packages/cli` | The `astraeon` command | English messages, exit codes 0, 1, 2 |
| `packages/mcp` | Local MCP server | Closed schemas; writes only inside `--output-dir` |

- Strict TypeScript, ES modules, relative imports with the `.ts` extension. No `any`, no
  `@ts-ignore`, no enums, namespaces or parameter properties.
- Comments and test names inside the engine are in Spanish (the project's first language). Leave
  them; write new public text (messages, documentation) in English.
- Never commit the star catalogue or anything derived from it (`stars.json`, `hip_main.dat`): its
  licence does not allow redistribution here. `.gitignore` already covers them.
- No made-up astronomical data, and no machine settings in fabrication files.
- If a change alters what a design draws, render it and look at it.
