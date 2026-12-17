# Making maps

Everything here uses the command line. Install it with `npm install -g @astraeon/cli@alpha`, or write
`npx @astraeon/cli@alpha` in place of `astraeon`.

```bash
astraeon render \
  --date 2000-01-01 --time 00:00 --tz Europe/London \
  --lat 51.4779 --lon -0.0015 --place "Greenwich, London" \
  --title "The first night of 2000" --out first-night.pdf
```

`astraeon help` lists every option; `styles` and `sizes` list the designs and paper sizes. Nothing is
overwritten unless you pass `--force`.

## Getting the inputs right

- **Coordinates.** Decimal degrees, south and west negative. Any map application shows them when
  you right-click a spot; two decimals are plenty for a city.
- **Time zone.** An IANA name such as `Europe/Madrid` or `America/Argentina/Buenos_Aires`, not an
  offset like `+01:00`: the zone knows the daylight-saving rules of that year, an offset does not.
- **Time.** Local clock time at that place. Without `--time` the map prints no time and uses 00:00,
  the very start of that date (not the night that follows it). The sky is drawn as it was above the
  place at that moment, by day too: the stars are there, the Sun just hides them.
- **Size.** `--size` takes a paper size (`astraeon sizes`; A4, A3, 50×70 cm and others). The PDF
  is vector, so it is sharp at any size.
- **Printing.** Send the PDF to a print shop or a home printer at 100 % scale. If the shop asks for
  bleed, add `--bleed` (3 mm on each side). For a PNG, `--dpi 300` is the usual print resolution.

- **Dates.** From 1900 to 2050.

## Text and language

The map is printed in English by default: the date, the cardinal points and the names of planets,
Moon phases and constellations (the official Latin names). `--lang es` prints it in Spanish. Your own
title, place and dedication are printed exactly as you write them, in either case.

Titles and place names must be in Latin script. Keep them short (up to 60 characters each): a long
line is drawn smaller so that it fits, and the command tells you if a title still had to be cut.

## Formats

The output format follows the file name: `.pdf` (vector, the one to print), `.png` or `.svg`. Text is
converted to outlines in all three, so a print shop does not need the fonts.

## Two skies on one map

```bash
astraeon render --style two-skies-overlap \
  --date 2015-02-14 --time 22:00 --tz America/Argentina/Buenos_Aires --lat -34.6037 --lon -58.3816 --place "Buenos Aires" \
  --date2 2021-11-20 --time2 18:00 --tz2 Europe/Madrid --lat2 40.4168 --lon2 -3.7038 --place2 "Madrid" \
  --title "Two nights" --out two-nights.pdf
```

The second moment takes the same options with a `2`, and needs one of the four designs made for two
skies: `two-skies-side`, `two-skies-stacked`, `two-skies-overlap` or `two-hearts`.

## From source

Clone the repository, run `npm install` and `npm run data`, and use `npx astraeon` inside it.
