---
name: astraeon-star-map
description: Make a star map (the real sky of a date and place) as a print-ready PDF, PNG or SVG, or as an engraving file (SVG, DXF), with the Astraeon command line. Use when someone asks for a star map, a "night sky of the day we met / were born / got married" poster, or a sky to engrave on a pendant.
---

# Astraeon star map

Astraeon computes where the stars, the Moon and the planets really were. Your job is to get the
moment and the place right; the tool does the astronomy.

## 1. Ask for what you need

- **Date** (required) and **local time** (optional: if the person does not know it, leave it out;
  the map then prints no time and uses midnight).
- **Place**: a city or town is enough.
- Optional: a title, a dedication, the design, the paper size.

Resolve the place yourself to latitude, longitude and an **IANA time zone** (for example
`America/Argentina/Buenos_Aires`), and tell the person which ones you used. Never pass a UTC offset
as the time zone: historical dates need the zone's own rules.

## 2. Run it

From the Astraeon repository (Node.js 22.12+, after `npm install`):

```bash
node packages/cli/bin/astraeon.mjs render \
  --date 1997-05-06 --time 22:00 --tz America/Argentina/Buenos_Aires \
  --lat -34.6037 --lon -58.3816 --place "Buenos Aires, Argentina" \
  --title "Our night" --style celestial-noir --size a3 --out our-night.pdf
```

- `npx astraeon styles`, `npx astraeon sizes` and `npx astraeon profiles` list the valid ids. Do not invent ids.
- PDF is the format to print. PNG takes `--dpi` (72 to 600). `--bleed` adds 3 mm for a print shop.
- The first run downloads the star catalogue once (about 53 MB). `astraeon data status` shows
  whether it is there. If the machine is offline, say so instead of retrying.
- An existing file is not overwritten: choose another name rather than adding `--force`, unless the
  person asked to replace it.
- Exit code 2 means the request was wrong (the message says what to fix); 1 means it failed.
- Dates from 1900 to 2050. Titles and place names up to 60 characters, in Latin
  script only.
- Without a time the map uses 00:00, the very start of that date. If the person means "that
  night", ask for an approximate time.
- The map prints its own words (date, cardinal points, planet, Moon and constellation names) in
  English by default; pass `--lang es` for Spanish. Use the language of the person the map is for.
- Two skies on one map: add `--date2`, `--time2`, `--tz2`, `--lat2`, `--lon2`, `--place2` and one of
  the two-sky designs (`two-skies-side`, `two-skies-stacked`, `two-skies-overlap`, `two-hearts`).
- Keep the title short and the place as "City, Country". A long line is drawn smaller so that it
  fits, and the command says so when a title had to be cut: pass that on.
- If the command says the Sun was up or it was twilight at that moment, tell the person: the map is
  still right, but they may have meant a later hour.
- If the command prints a note about the clock time (a time skipped or repeated by a daylight-saving
  change), tell the person: they may want to check the time.

For an engraved piece use `engrave` with `--out file.svg` or `file.dxf`, `--level`
(`minimal`, `constellation`, `celestial`) and, for the back, `--side back` with
`--back-initials`, `--back-name`, `--back-date` or `--back-place`. Add `--preview piece.png`
to get a simulated picture of the piece (both sides) and show it to the person before they make
anything: it is a simulation, not a photograph. Each run writes one side: run again with
`--side back` for the other file. Add `--reference` so the file has the outline of the piece to
align it, and tell the person that layer is not to be engraved. Pass on every warning the command
prints.

If the Astraeon MCP server is connected, prefer its tools (`render_star_map`, `engrave_star_map`):
they take the same information.

## 3. Rules

- Do not describe what is in the sky (constellations, planets, Moon phase) unless the tool told
  you. Do not "correct" or decorate the sky: no option changes where the stars are.
- Engraving files are geometry only. Do not suggest laser power, speed or passes unless the person
  has told you the exact machine and material, and even then tell them to test on scrap first.
- The star catalogue is ESA's Hipparcos Catalogue, licensed for non-commercial use. If the person
  plans to sell the result, tell them that licence is theirs to check.
