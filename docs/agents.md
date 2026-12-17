# For AI agents

There are three ways in, depending on the agent:

- **An agent that works in this repository** (a coding agent): [`AGENTS.md`](../AGENTS.md) tells it how
  to set up, make a map and check its work.
- **An agent with a shell**: the Agent Skill in [`skills/astraeon-star-map`](../skills/astraeon-star-map/SKILL.md) teaches it what to ask the
  person and how to run the command line.
- **An agent that speaks MCP**: the local server below.

`packages/mcp` is a local [Model Context Protocol](https://modelcontextprotocol.io) server (stdio).
It gives an agent four tools: `list_designs`, `star_catalog_status`, `render_star_map` and
`engrave_star_map`.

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

In Claude Code the same thing is one command:

```bash
claude mcp add astraeon -- npx -y @astraeon/mcp@alpha --output-dir /absolute/path/to/maps
```

Then ask in plain words: *"Make a star map of Madrid on 20 November 2021 at 18:00, in Spanish"*.
The agent resolves the place to coordinates and a time zone, calls `render_star_map` and tells you
where the file is.

What it can and cannot do on your machine:

- It writes only inside `--output-dir`. The agent chooses a file name, never a folder; names with
  path separators are refused, existing files are never replaced, and symlinks are not followed.
- Inputs are validated against closed schemas: unknown fields are rejected.
- It makes no network requests except the one-time catalogue download (disable it with `--offline`).
- It runs one job at a time.
