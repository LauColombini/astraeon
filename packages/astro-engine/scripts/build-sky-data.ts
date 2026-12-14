/**
 * Construye los datos de constelaciones, nombres de estrellas y Vía Láctea.
 *
 *   npm run build:sky-data -w @astraeon/astro-engine
 *
 * Entrada (no versionada): var/raw/d3-celestial/*.json, de https://github.com/ofrohn/d3-celestial
 *   (BSD-3-Clause, © 2015 Olaf Frohn). Ver data/NOTICE.md.
 * Salida: data/constellations.json, data/star-names.json, data/milky-way.json
 *
 * Decisiones:
 *  - Los vértices de las figuras se anclan a estrellas del catálogo (por HIP) cuando hay una a
 *    menos de MATCH_RADIUS_DEG: así las líneas siguen exactamente a las estrellas dibujadas
 *    (movimiento propio y lugar aparente incluidos). Los vértices sin estrella quedan como
 *    coordenadas J2000.
 *  - La Vía Láctea se convierte de contornos poligonales a una nube de puntos de muestreo
 *    equiespaciados (espiral de Fibonacci) con nivel de brillo 1..5. Evita recortar polígonos
 *    esféricos contra el horizonte y deja al renderer libertad de representación.
 */
import { geoContains } from 'd3-geo';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MATCH_RADIUS_DEG = 0.12;
const MILKY_WAY_SAMPLES = 60_000;
const DEG = Math.PI / 180;

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const raw = (name: string): unknown => JSON.parse(readFileSync(resolve(root, 'var/raw/d3-celestial', name), 'utf8'));
const out = (name: string, value: unknown): void => {
  const path = resolve(here, '../data', name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value)}\n`);
  console.log(`${name}: ${(JSON.stringify(value).length / 1024).toFixed(0)} KB`);
};

interface Catalog { hip: number[]; ra: number[]; dec: number[]; mag: number[] }
const catalog = JSON.parse(readFileSync(resolve(here, '../data/stars.json'), 'utf8')) as Catalog;

const norm360 = (deg: number): number => ((deg % 360) + 360) % 360;
const round = (v: number, digits: number): number => Number(v.toFixed(digits));

function separationDeg(ra1: number, dec1: number, ra2: number, dec2: number): number {
  const s =
    Math.sin(dec1 * DEG) * Math.sin(dec2 * DEG) +
    Math.cos(dec1 * DEG) * Math.cos(dec2 * DEG) * Math.cos((ra1 - ra2) * DEG);
  return Math.acos(Math.min(1, Math.max(-1, s))) / DEG;
}

function nearestStar(ra: number, dec: number): number | null {
  let best: number | null = null;
  let bestSep = MATCH_RADIUS_DEG;
  for (let i = 0; i < catalog.hip.length; i += 1) {
    const d = catalog.dec[i] ?? 0;
    if (Math.abs(d - dec) > MATCH_RADIUS_DEG) continue;
    const sep = separationDeg(ra, dec, catalog.ra[i] ?? 0, d);
    if (sep < bestSep) {
      bestSep = sep;
      best = catalog.hip[i] ?? null;
    }
  }
  return best;
}

// ---------------------------------------------------------------- constelaciones
interface LineFeature { id: string; properties: { rank: string }; geometry: { coordinates: [number, number][][] } }
interface NameFeature { id: string; properties: Record<string, unknown>; geometry: { coordinates: [number, number] } }

/** Nombres en español revisados (Sociedad Española de Astronomía / uso habitual en Argentina). */
const ES: Record<string, string> = {
  And: 'Andrómeda', Ant: 'Máquina Neumática', Aps: 'Ave del Paraíso', Aqr: 'Acuario', Aql: 'Águila', Ara: 'Altar',
  Ari: 'Aries', Aur: 'Auriga', Boo: 'Boyero', Cae: 'Cincel', Cam: 'Jirafa', Cnc: 'Cáncer', CVn: 'Lebreles',
  CMa: 'Can Mayor', CMi: 'Can Menor', Cap: 'Capricornio', Car: 'Carina', Cas: 'Casiopea', Cen: 'Centauro',
  Cep: 'Cefeo', Cet: 'Ballena', Cha: 'Camaleón', Cir: 'Compás', Col: 'Paloma', Com: 'Cabellera de Berenice',
  CrA: 'Corona Austral', CrB: 'Corona Boreal', Crv: 'Cuervo', Crt: 'Copa', Cru: 'Cruz del Sur', Cyg: 'Cisne',
  Del: 'Delfín', Dor: 'Dorado', Dra: 'Dragón', Equ: 'Caballito', Eri: 'Erídano', For: 'Horno', Gem: 'Géminis',
  Gru: 'Grulla', Her: 'Hércules', Hor: 'Reloj', Hya: 'Hidra', Hyi: 'Hidra Macho', Ind: 'Indio', Lac: 'Lagarto',
  Leo: 'Leo', LMi: 'León Menor', Lep: 'Liebre', Lib: 'Libra', Lup: 'Lobo', Lyn: 'Lince', Lyr: 'Lira', Men: 'Mesa',
  Mic: 'Microscopio', Mon: 'Unicornio', Mus: 'Mosca', Nor: 'Escuadra', Oct: 'Octante', Oph: 'Ofiuco', Ori: 'Orión',
  Pav: 'Pavo', Peg: 'Pegaso', Per: 'Perseo', Phe: 'Fénix', Pic: 'Caballete del Pintor', Psc: 'Piscis',
  PsA: 'Pez Austral', Pup: 'Popa', Pyx: 'Brújula', Ret: 'Retículo', Sge: 'Flecha', Sgr: 'Sagitario', Sco: 'Escorpio',
  Scl: 'Escultor', Sct: 'Escudo', Ser: 'Serpiente', Sex: 'Sextante', Tau: 'Tauro', Tel: 'Telescopio', Tri: 'Triángulo',
  TrA: 'Triángulo Austral', Tuc: 'Tucán', UMa: 'Osa Mayor', UMi: 'Osa Menor', Vel: 'Vela', Vir: 'Virgo',
  Vol: 'Pez Volador', Vul: 'Zorra',
};

const lineFeatures = (raw('constellations.lines.json') as { features: LineFeature[] }).features;
const nameFeatures = (raw('constellations.json') as { features: NameFeature[] }).features;

type Vertex = number | [number, number];
interface Constellation { id: string; la: string; es: string; rank: number; labels: [number, number][]; lines: Vertex[][] }
const byId = new Map<string, Constellation>();
let matched = 0;
let unmatched = 0;

for (const f of nameFeatures) {
  const existing = byId.get(f.id);
  const label: [number, number] = [round(norm360(f.geometry.coordinates[0]), 2), round(f.geometry.coordinates[1], 2)];
  if (existing !== undefined) {
    existing.labels.push(label);
    continue;
  }
  const es = ES[f.id];
  if (es === undefined) throw new Error(`Falta el nombre en español de ${f.id}`);
  byId.set(f.id, { id: f.id, la: String(f.properties['la'] ?? f.properties['name']), es, rank: Number(f.properties['rank']), labels: [label], lines: [] });
}
for (const f of lineFeatures) {
  const c = byId.get(f.id);
  if (c === undefined) throw new Error(`Figura sin constelación: ${f.id}`);
  for (const polyline of f.geometry.coordinates) {
    c.lines.push(
      polyline.map(([lon, lat]): Vertex => {
        const ra = norm360(lon);
        const hip = nearestStar(ra, lat);
        if (hip === null) {
          unmatched += 1;
          return [round(ra, 4), round(lat, 4)];
        }
        matched += 1;
        return hip;
      }),
    );
  }
}
const constellations = [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
if (constellations.length !== 88) throw new Error(`Se esperaban 88 constelaciones, hay ${constellations.length}`);
console.log(`figuras: ${matched} vértices anclados a HIP, ${unmatched} por coordenadas; sin líneas: ${constellations.filter((c) => c.lines.length === 0).map((c) => c.id).join(',') || 'ninguna'}`);
out('constellations.json', {
  meta: {
    source: 'd3-celestial (constellations.json, constellations.lines.json), BSD-3-Clause © 2015 Olaf Frohn',
    note: 'Vértices: número HIP (anclado al catálogo) o [ra, dec] J2000 en grados. labels: [ra, dec] J2000.',
    names: 'la: nombre latino IAU; es: nombre en español revisado a mano',
  },
  constellations,
});

// ---------------------------------------------------------------- nombres de estrellas
interface StarName { name?: string; bayer?: string; flam?: string; c?: string; es?: string }
const starNames = raw('starnames.json') as Record<string, StarName>;
const hipSet = new Set(catalog.hip);
const names: Record<string, { n?: string; es?: string; b?: string; c?: string }> = {};
for (const [hip, s] of Object.entries(starNames)) {
  if (!hipSet.has(Number(hip))) continue;
  const proper = (s.name ?? '').trim();
  const bayer = (s.bayer ?? '').trim();
  if (proper === '' && bayer === '') continue;
  const entry: { n?: string; es?: string; b?: string; c?: string } = {};
  if (proper !== '') entry.n = proper;
  if (s.es !== undefined && s.es.trim() !== '' && s.es.trim() !== proper) entry.es = s.es.trim();
  if (bayer !== '') entry.b = bayer;
  if (s.c !== undefined && s.c !== '') entry.c = s.c;
  names[hip] = entry;
}
out('star-names.json', {
  meta: {
    source: 'd3-celestial starnames.json (BSD-3-Clause © 2015 Olaf Frohn); nombres propios IAU WGSN',
    columns: 'n: nombre propio, es: nombre en español si difiere, b: letra de Bayer, c: constelación',
  },
  names,
});

// ---------------------------------------------------------------- Vía Láctea
interface MwFeature { id: string; geometry: { type: 'MultiPolygon'; coordinates: [number, number][][][] } }
const mw = (raw('mw.json') as { features: MwFeature[] }).features;
const levels = ['ol1', 'ol2', 'ol3', 'ol4', 'ol5'].map((id) => {
  const f = mw.find((x) => x.id === id);
  if (f === undefined) throw new Error(`Falta el nivel ${id} de la Vía Láctea`);
  return f;
});
const golden = Math.PI * (3 - Math.sqrt(5));
const samples: number[] = [];
const perLevel = [0, 0, 0, 0, 0];
for (let i = 0; i < MILKY_WAY_SAMPLES; i += 1) {
  const z = 1 - (2 * (i + 0.5)) / MILKY_WAY_SAMPLES;
  const lon = ((i * golden) / DEG) % 360;
  const dec = Math.asin(z) / DEG;
  const point: [number, number] = [lon > 180 ? lon - 360 : lon, dec];
  let level = 0;
  for (let k = 0; k < levels.length; k += 1) {
    const feature = levels[k];
    if (feature !== undefined && geoContains(feature as never, point)) level = k + 1;
    else break;
  }
  if (level === 0) continue;
  perLevel[level - 1] = (perLevel[level - 1] ?? 0) + 1;
  samples.push(round(norm360(lon), 2), round(dec, 2), level);
}
console.log(`vía láctea: ${samples.length / 3} muestras de ${MILKY_WAY_SAMPLES} (por nivel máximo 1..5: ${perLevel.join(', ')})`);
out('milky-way.json', {
  meta: {
    source: 'Derivado de d3-celestial mw.json (BSD-3-Clause © 2015 Olaf Frohn; contornos atribuidos allí al Milky Way Outline Catalog de J. R. Vieira)',
    note: 'Muestreo equiespaciado de la esfera (espiral de Fibonacci). Terna plana [ra, dec, nivel]; nivel 1 (halo exterior) a 5 (núcleo más brillante). J2000, grados.',
    samplesOnSphere: MILKY_WAY_SAMPLES,
  },
  samples,
});
