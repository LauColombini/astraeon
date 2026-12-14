# Contributing

Thanks for your interest. Astraeon is a small project; issues and pull requests are welcome.

## Getting set up

```bash
npm install
npm run data      # one time: star catalogue (not in the repository; see NOTICE)
npm run check     # type-check and tests
```

Node.js 22.12 or newer. The sources are TypeScript and run directly, without a build step.

## Ground rules

- **Astronomy is not a style choice.** No visual option may change which objects are in the sky or
  where they are, and no made-up astronomical data is accepted.
- **Accuracy is tested.** Changes to `packages/astro-engine` must keep the full suite green. The
  tolerances in `packages/astro-engine/test/tolerances.ts` are not relaxed to make a change pass;
  if you believe one is wrong, open an issue with the evidence.
- **No data without a licence that allows redistribution.** In particular, do not commit the
  Hipparcos catalogue or files derived from it.
- **`packages/astro-engine` and `packages/render-engine` stay pure**: no Node.js or browser APIs in
  their `src`, so they run in both.
- Strict TypeScript: no `any`, no `@ts-ignore`.
- Keep pull requests focused, and add or update tests for behaviour you change.

## Language

The project was born in Spanish, and it shows: comments, test names and some internal messages in
the engine are in Spanish. Everything a user reads (the command line, the MCP server, the
documentation) is in English. New public text goes in English; you do not need to translate what is
there, and issues and pull requests are welcome in either language.

## Fabrication files

The engraving outputs (SVG and DXF) describe geometry only. Please do not add machine settings such
as laser power, speed or number of passes: they depend on the machine and the material, and wrong
values are a safety problem.

## Licence of contributions

By contributing you agree that your contribution is licensed under Apache-2.0, like the rest of the
code.
