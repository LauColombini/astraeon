# Security

## Reporting a vulnerability

Please do not open a public issue for a security problem. Use GitHub's private vulnerability
reporting for this repository ("Security" tab → "Report a vulnerability"). Include what you found,
how to reproduce it and which version or commit you tested.

You will get an acknowledgement, and a fix or an explanation once the report has been reviewed. This
is a small project maintained in spare time, so there is no guaranteed response time.

## What is in scope

- The packages in this repository: the engine, the renderer, the exporters and the command line.
- The way the tools download and verify the star catalogue.

The hosted website is a separate, closed-source service and is not covered by this repository.

## What the tools do on your machine

- They read the options you pass and write only the output file you name with `--out`. An existing
  file is never overwritten unless you pass `--force`.
- The first time the star catalogue is needed, they download one data file from its official source
  over HTTPS, check its SHA-256 against a value pinned in the source code, and store a compact copy
  in your user cache directory. A file that does not match is discarded. Nothing downloaded is
  executed. `--offline` disables the download.
- They do not collect or send any information about you or your maps.
