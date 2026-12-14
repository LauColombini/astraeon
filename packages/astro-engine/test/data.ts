import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { SkyData } from '../src/sky/types.ts';

function readJson<T>(relative: string): T {
  return JSON.parse(readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')) as T;
}

export const skyData: SkyData = {
  stars: readJson('../data/stars.json'),
  constellations: readJson('../data/constellations.json'),
  starNames: readJson('../data/star-names.json'),
  milkyWay: readJson('../data/milky-way.json'),
};
