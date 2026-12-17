Pre-release. Interfaces may change. Install it with `npm install -g @astraeon/cli@alpha` and follow
the README.

New in this version: a second source for the star catalogue, `--help` after any command, a page of its
own for each npm package, and shorter documentation with guides.

What is in it:

- Star maps of any date and place between 1900 and 2050, as PDF, PNG or SVG, in 38 designs, in
  English or Spanish, with one sky or two.
- Files for laser engravers (SVG and DXF) with a simulated picture of the piece.
- A local MCP server and an Agent Skill for AI agents.

Not verified yet: the engraving files in laser software or on a real machine, and the MCP server in
applications other than Claude Code. See "What works today" in the README.

The star catalogue is not included: it is downloaded on first use (ESA Hipparcos, CC BY-NC 3.0 IGO).
`astraeon-sbom.cdx.json` lists every runtime dependency and its licence.
