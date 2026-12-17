// Builds the packages as they would be published to npm: plain JavaScript with type declarations,
// no TypeScript loader at run time. It publishes nothing: the result is a set of tarballs in
// var/npm/ to inspect or install. Usage: npm run build:packages
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'var/npm');
// Dependency order. `bin` maps each command to the module that exports `main`.
const PACKAGES = [
  { dir: 'astro-engine', assets: ['data'], keywords: ['ephemeris', 'star-positions', 'time-zones'] },
  { dir: 'render-engine', assets: ['assets'], keywords: ['svg', 'poster', 'dxf'] },
  { dir: 'poster-export', assets: [], keywords: ['pdf', 'png', 'print'] },
  { dir: 'cli', assets: [], keywords: ['cli', 'poster', 'pdf', 'laser-engraving'], bin: { astraeon: "process.exitCode = await main(process.argv.slice(2));" } },
  { dir: 'mcp', assets: [], keywords: ['mcp', 'mcp-server', 'model-context-protocol', 'ai-agents'], bin: { 'astraeon-mcp': 'await main(process.argv.slice(2));' } },
];
// Derived from the Hipparcos Catalogue (non-commercial licence): never packaged. The tools download
// the catalogue on first use instead.
const NEVER = [/stars\.json$/, /faint-reference-stars\.json$/, /hip_main/];

const tsc = join(ROOT, 'node_modules/typescript/bin/tsc');
const toDist = (path, ext) => path.replace(/^\.\/src\//, './dist/').replace(/\.ts$/, ext);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'tarballs'), { recursive: true });

for (const pkg of PACKAGES) {
  const source = join(ROOT, 'packages', pkg.dir);
  const stage = join(OUT, pkg.dir);
  const manifest = JSON.parse(readFileSync(join(source, 'package.json'), 'utf8'));
  mkdirSync(stage, { recursive: true });

  const config = join(source, 'tsconfig.build.json');
  writeFileSync(
    config,
    JSON.stringify({
      extends: './tsconfig.json',
      include: ['src'],
      exclude: ['src/**/*.test.ts'],
      compilerOptions: { noEmit: false, outDir: join(stage, 'dist'), rootDir: 'src', rewriteRelativeImportExtensions: true, declaration: true, sourceMap: false },
    }),
  );
  try {
    execFileSync(process.execPath, [tsc, '-p', config], { stdio: 'inherit' });
  } finally {
    rmSync(config, { force: true });
  }

  for (const folder of pkg.assets) {
    cpSync(join(source, folder), join(stage, folder), { recursive: true, filter: (from) => !NEVER.some((pattern) => pattern.test(from)) });
  }
  for (const file of ['LICENSE', 'NOTICE']) cpSync(join(ROOT, file), join(stage, file));
  // The package's own README is its page on npm: links in it are absolute.
  cpSync(join(source, 'README.md'), join(stage, 'README.md'));

  const bin = {};
  for (const [command, call] of Object.entries(pkg.bin ?? {})) {
    mkdirSync(join(stage, 'bin'), { recursive: true });
    writeFileSync(join(stage, 'bin', `${command}.mjs`), `#!/usr/bin/env node\nimport { main } from '../dist/main.js';\n${call}\n`, { mode: 0o755 });
    bin[command] = `./bin/${command}.mjs`;
  }

  const exportsMap = Object.fromEntries(
    Object.entries(manifest.exports ?? {}).map(([key, target]) => [key, typeof target === 'string' ? target : { types: toDist(target.types, '.d.ts'), default: toDist(target.default, '.js') }]),
  );
  const dependencies = Object.fromEntries(Object.entries(manifest.dependencies ?? {}).map(([name, range]) => [name, name.startsWith('@astraeon/') ? manifest.version : range]));
  const published = {
    name: manifest.name,
    version: manifest.version,
    description: manifest.description,
    license: 'Apache-2.0',
    type: 'module',
    keywords: ['star-map', 'astronomy', 'sky', ...(pkg.keywords ?? [])],
    homepage: 'https://github.com/LauColombini/astraeon#readme',
    bugs: 'https://github.com/LauColombini/astraeon/issues',
    repository: { type: 'git', url: 'git+https://github.com/LauColombini/astraeon.git', directory: `packages/${pkg.dir}` },
    engines: { node: '>=22.12' },
    ...(Object.keys(bin).length > 0 && { bin }),
    exports: { ...exportsMap, './package.json': './package.json' },
    files: ['dist', 'bin', ...pkg.assets, 'LICENSE', 'NOTICE', 'README.md'],
    dependencies,
    publishConfig: { access: 'public' },
  };
  writeFileSync(join(stage, 'package.json'), `${JSON.stringify(published, null, 2)}\n`);

  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));
  const forbidden = walk(stage).filter((file) => NEVER.some((pattern) => pattern.test(file)));
  if (forbidden.length > 0) throw new Error(`Catalogue-derived files must not be packaged: ${forbidden.join(', ')}`);
  if (!existsSync(join(stage, 'dist/index.js'))) throw new Error(`${manifest.name}: dist/index.js was not built`);

  execFileSync('npm', ['pack', '--pack-destination', join(OUT, 'tarballs')], { cwd: stage, stdio: ['ignore', 'ignore', 'inherit'], shell: process.platform === 'win32' });
  console.log(`built ${manifest.name}@${manifest.version}`);
}
console.log(`Tarballs in ${join(OUT, 'tarballs')}. Nothing was published.`);
