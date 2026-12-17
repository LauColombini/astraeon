# Changelog

## 2.0.0-alpha.1 — 2026-12-16

- The star catalogue has a second source again: the copy the Internet Archive kept, verified against
  the same checksum. The one at CDS stopped answering.
- `astraeon <command> --help` prints the help instead of an error.
- Each npm package has its own page, with what it does and an example.
- Documentation split into guides: making maps, engraving and AI agents.

## 2.0.0-alpha.0 — 2026-12-14

First public pre-release.

- Star maps as PDF, PNG and SVG from the command line: 38 designs, 34 with one sky and 4 with two,
  in English or Spanish.
- Engraving files for small pieces, SVG and DXF, with a simulated picture of the piece.
- Local MCP server with four tools, and an Agent Skill.
- Packages on npm under `@astraeon`, with the `alpha` tag (2026-12-16).
- The star catalogue is downloaded on first use and verified against a pinned checksum.
- Notes for the person when a clock time was skipped or repeated by daylight saving, when the Sun
  was up at that moment, and when a title had to be cut.

The version number starts at 2.0 because the engine comes from the second generation of a private
project; this is its first public release.
