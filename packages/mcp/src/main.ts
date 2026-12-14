import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { resolve } from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { createServer } from './server.ts';

const HELP = `astraeon-mcp — Astraeon as a local Model Context Protocol server (stdio).

Options:
  --output-dir <folder>   The only folder files are written to (default: ./astraeon-output, or ASTRAEON_OUTPUT_DIR)
  --offline               Never download the star catalogue
`;

export async function main(argv: readonly string[]): Promise<void> {
  const { values } = parseArgs({ args: [...argv], strict: true, options: { 'output-dir': { type: 'string' }, offline: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } });
  if (values.help === true) {
    process.stderr.write(HELP);
    return;
  }
  const outputDir = resolve(values['output-dir'] ?? process.env['ASTRAEON_OUTPUT_DIR'] ?? 'astraeon-output');
  const log = (line: string): void => void process.stderr.write(`${line}\n`);
  const server = createServer({ outputDir, offline: values.offline ?? false, log });
  await server.connect(new StdioServerTransport());
  log(`astraeon-mcp ready. Files go to ${outputDir}`);
}
