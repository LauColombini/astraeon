import { closeSync, mkdirSync, openSync, realpathSync, writeSync } from 'node:fs';
import { join, sep } from 'node:path';

/** A request the server refuses; the message goes back to the agent as a tool error. */
export class RefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RefusedError';
  }
}

/** Plain file names only: no folders, no leading dot, nothing a shell or a path could reinterpret. */
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,79}$/;

/** A stem as it will be written, or a refusal. */
function checkedStem(stem: string): string {
  if (!SAFE_NAME.test(stem) || stem.includes('..')) {
    throw new RefusedError('The file name may only contain letters, digits, spaces, dots, dashes and underscores (no folders), up to 80 characters.');
  }
  return stem;
}

/**
 * The name without its extension, or a refusal. Call it before doing any work. Only the extensions
 * the server writes are removed: a name such as `madrid-20.11.2021` keeps its dots.
 */
export function safeStem(name: string): string {
  return checkedStem(name.replace(/\.(pdf|png|svg|dxf)$/i, ''));
}

/** Room that `-preview` takes in the name of the picture written next to an engraving file. */
export const PREVIEW_SUFFIX = '-preview';

/** As `safeStem`, for a file that also gets a preview picture: both names must fit. */
export function safeStemWithPreview(name: string): string {
  const stem = safeStem(name);
  if (stem.length + PREVIEW_SUFFIX.length > 80) {
    throw new RefusedError(`With a preview, the file name can have up to ${String(80 - PREVIEW_SUFFIX.length)} characters.`);
  }
  return stem;
}

/**
 * Writes `bytes` inside `outputDir` and returns the absolute path. The agent chooses a name, never a
 * location: `stem` comes from `safeStem` (it is checked again, never trimmed again), it cannot hold a path, the extension is the server's, and an existing file is
 * never replaced (a numbered name is used instead). `wx` also refuses a symlink planted at the target.
 */
export function writeOutput(outputDir: string, stem: string, extension: string, bytes: Uint8Array | string): string {
  checkedStem(stem);
  mkdirSync(outputDir, { recursive: true });
  const root = realpathSync(outputDir);
  for (let n = 1; n <= 999; n += 1) {
    const target = join(root, `${stem}${n === 1 ? '' : `-${String(n)}`}.${extension}`);
    if (!target.startsWith(root + sep)) throw new RefusedError('That file name would be written outside the output folder.');
    let fd: number;
    try {
      fd = openSync(target, 'wx', 0o644);
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'EEXIST') continue;
      throw error;
    }
    try {
      writeSync(fd, typeof bytes === 'string' ? Buffer.from(bytes, 'utf8') : bytes);
    } finally {
      closeSync(fd);
    }
    return target;
  }
  throw new RefusedError('There are too many files with that name in the output folder. Choose another name.');
}
