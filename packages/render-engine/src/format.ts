/**
 * Formato de textos del póster. Sin `Intl`: salida idéntica en todo runtime. El idioma es opcional
 * y por defecto español rioplatense, que es lo que usa la web.
 */
import { lexiconFor, type Language } from './lexicon.ts';

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

function parts(local: string): { year: string; month: number; day: number; hour: string; minute: string } {
  const m = LOCAL_RE.exec(local);
  if (m === null) throw new Error(`Fecha y hora local inválida: ${local}`);
  return { year: m[1] ?? '', month: Number(m[2]), day: Number(m[3]), hour: m[4] ?? '', minute: m[5] ?? '' };
}

/** "21 de junio de 2020" */
export function formatLongDate(local: string, language?: Language): string {
  const p = parts(local);
  const month = lexiconFor(language).months[p.month - 1] ?? '';
  return language === 'en' ? `${p.day} ${month} ${p.year}` : `${p.day} de ${month} de ${p.year}`;
}

/** "22:00 h" */
export function formatTime(local: string, language?: Language): string {
  const p = parts(local);
  return language === 'en' ? `${p.hour}:${p.minute}` : `${p.hour}:${p.minute} h`;
}

/** "21 · 06 · 2020" */
export function formatDotDate(local: string): string {
  const p = parts(local);
  return `${String(p.day).padStart(2, '0')} · ${String(p.month).padStart(2, '0')} · ${p.year}`;
}

/** "34,6037° S · 58,3816° O" (O = oeste). */
export function formatCoordinates(latitude: number, longitude: number, language?: Language): string {
  const f = (v: number): string => (language === 'en' ? Math.abs(v).toFixed(4) : Math.abs(v).toFixed(4).replace('.', ','));
  return `${f(latitude)}° ${latitude < 0 ? 'S' : 'N'} · ${f(longitude)}° ${longitude < 0 ? lexiconFor(language).west : 'E'}`;
}

/** Miles con punto, como se escribe en la Argentina ("3.250"). */
const thousands = (value: number, separator: string): string => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, separator);

/** Peso al nacer: "3.250 g" o "3,250 kg" (los gramos, enteros; el kilo con tres decimales). */
export function formatWeight(grams: number, unit: 'g' | 'kg', language?: Language): string {
  const g = Math.round(grams);
  const en = language === 'en';
  if (unit === 'g') return `${thousands(g, en ? ',' : '.')} g`;
  return `${Math.floor(g / 1000)}${en ? '.' : ','}${String(g % 1000).padStart(3, '0')} kg`;
}

/** Medida al nacer en milímetros → "49 cm" o "49,5 cm" (medio centímetro como mucho). */
export function formatLength(millimeters: number, language?: Language): string {
  const mm = Math.round(millimeters);
  const cm = Math.floor(mm / 10);
  const rest = mm % 10;
  return rest === 0 ? `${cm} cm` : `${cm}${language === 'en' ? '.' : ','}${rest} cm`;
}

/** Tiempo sidéreo "15 h 09 min". */
export function formatSiderealTime(hours: number): string {
  const totalMinutes = Math.round(hours * 60) % 1440;
  return `${Math.floor(totalMinutes / 60)} h ${String(totalMinutes % 60).padStart(2, '0')} min`;
}

export const BODY_NAMES_ES = {
  sun: 'Sol',
  moon: 'Luna',
  mercury: 'Mercurio',
  venus: 'Venus',
  mars: 'Marte',
  jupiter: 'Júpiter',
  saturn: 'Saturno',
  uranus: 'Urano',
  neptune: 'Neptuno',
} as const;

export const MOON_PHASE_NAMES_ES = {
  new: 'Luna nueva',
  'waxing-crescent': 'Luna creciente',
  'first-quarter': 'Cuarto creciente',
  'waxing-gibbous': 'Gibosa creciente',
  full: 'Luna llena',
  'waning-gibbous': 'Gibosa menguante',
  'last-quarter': 'Cuarto menguante',
  'waning-crescent': 'Luna menguante',
} as const;

export const SKY_LIGHT_NAMES_ES = {
  day: 'de día',
  'civil-twilight': 'en el crepúsculo civil',
  'nautical-twilight': 'en el crepúsculo náutico',
  'astronomical-twilight': 'en el crepúsculo astronómico',
  night: 'de noche',
} as const;
