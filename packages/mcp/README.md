# @astraeon/mcp

A local [Model Context Protocol](https://modelcontextprotocol.io) server that lets an AI agent make
star maps on your machine: *"Make a star map of Madrid on 20 November 2021 at 18:00"*.

In Claude Code:

```bash
claude mcp add astraeon -- npx -y @astraeon/mcp@alpha --output-dir /absolute/path/to/maps
```

In any other application that takes an MCP configuration:

```json
{
  "mcpServers": {
    "astraeon": {
      "command": "npx",
      "args": ["-y", "@astraeon/mcp@alpha", "--output-dir", "/absolute/path/to/maps"]
    }
  }
}
```

Four tools: `list_designs`, `star_catalog_status`, `render_star_map` and `engrave_star_map`.

- It writes only inside `--output-dir`, and never replaces a file.
- It makes no network requests except the one-time catalogue download (`--offline` disables it).

Requires Node.js 22.12 or newer. [Guide for AI agents](https://github.com/LauColombini/astraeon/blob/main/docs/agents.md).

## More

- [Documentation and source](https://github.com/LauColombini/astraeon)
- The star catalogue (Hipparcos, ESA 1997, CC BY-NC 3.0 IGO) is not in the package: see
  [the terms](https://github.com/LauColombini/astraeon#the-star-catalogue-is-not-included).
- Code: Apache-2.0. Fonts and data keep their own licences, listed in `NOTICE`.

Pre-release: interfaces may change.
