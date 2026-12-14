# Security

## Reporting a vulnerability

Please do not open a public issue for a security problem. Use GitHub's private vulnerability
reporting for this repository ("Security" tab → "Report a vulnerability"). Include what you found,
how to reproduce it and which version or commit you tested.

You will get an acknowledgement, and a fix or an explanation once the report has been reviewed. This
is a small project maintained in spare time, so there is no guaranteed response time.

## What is in scope

- The packages in this repository: the engine, the renderer, the exporters, the command line and
  the MCP server.
- The way the tools download and verify the star catalogue.

The Astraeon website is a separate service whose code is not in this repository, and is not covered
here.

## What the tools do on your machine

- **Files they write.** The command line writes the file you name with `--out` and, if you ask for
  it, the picture you name with `--preview`. An existing file is never overwritten unless you pass
  `--force`. The MCP server writes only inside the folder given with `--output-dir`: the agent
  chooses a file name, never a folder, existing files are never replaced and symlinks are not
  followed.
- **The star catalogue.** The first time it is needed, the tools download one data file over HTTPS,
  check its SHA-256 against a value pinned in the source code, and store a compact copy in your user
  cache directory (or in `ASTRAEON_DATA_DIR`). `npm run data` also writes that copy inside the
  repository folder, where git ignores it. A file that does not match is discarded. Nothing
  downloaded is executed. `--offline` disables the download.
- **Nothing else leaves your machine.** The tools do not collect or send any information about you
  or your maps.
