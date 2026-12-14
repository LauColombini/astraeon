#!/usr/bin/env node
// Entry point. The sources are TypeScript and run through the tsx loader until the published build exists.
import { fileURLToPath } from 'node:url';
import { register } from 'tsx/esm/api';
// The loader must read this package's own tsconfig, never one found in the folder it is launched from.
register({ tsconfig: fileURLToPath(new URL('../tsconfig.json', import.meta.url)) });
const { main } = await import('../src/main.ts');
process.exitCode = await main(process.argv.slice(2));
