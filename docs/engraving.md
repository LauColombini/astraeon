# Engraving: files for laser machines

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
astraeon engrave \
  --date 2021-11-20 --time 18:00 --tz Europe/Madrid --lat 40.4168 --lon -3.7038 \
  --profile pendant-circle-25-steel-polished --level celestial \
  --back-initials "L & M" --back-date "20 · 11 · 2021" --back-place "Madrid" \
  --reference --out pendant-front.dxf --preview pendant.png
```

That writes the file for the front and, with `--preview`, a simulated picture of the piece (both
sides) to look at before making anything. For the file of the back, run it again with
`--side back --out pendant-back.dxf` in place of the last line.

The pieces are round (20, 25 or 30 mm) or heart-shaped (20 or 25 mm), in three steel finishes;
`astraeon profiles` lists them. `--level` chooses how much sky is engraved: `minimal`,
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

<p align="center">
  <img src="images/pendant.webp" width="70%" alt="Simulated picture of the pendant of the example, front and back">
</p>

## Where engraving can grow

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
