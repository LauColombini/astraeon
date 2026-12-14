import { describe, expect, it } from 'vitest';
import { formatCoordinates, formatLength, formatLongDate, formatTime, formatWeight } from '../src/format.ts';
import { constellationName, lexiconFor, projectionLine } from '../src/lexicon.ts';

describe('idioma de los textos del póster', () => {
  it('sin idioma, todo sale en español como siempre', () => {
    expect(formatLongDate('2000-01-01T00:00')).toBe('1 de enero de 2000');
    expect(formatTime('2000-01-01T00:00')).toBe('00:00 h');
    expect(formatCoordinates(-34.6037, -58.3816)).toBe('34,6037° S · 58,3816° O');
    expect(formatWeight(3250, 'kg')).toBe('3,250 kg');
    expect(formatWeight(3250, 'g')).toBe('3.250 g');
    expect(formatLength(495)).toBe('49,5 cm');
    expect(lexiconFor().language).toBe('es');
  });

  it('en inglés cambian las palabras y los separadores, no los valores', () => {
    expect(formatLongDate('2000-01-01T00:00', 'en')).toBe('1 January 2000');
    expect(formatTime('2000-01-01T00:00', 'en')).toBe('00:00');
    expect(formatCoordinates(-34.6037, -58.3816, 'en')).toBe('34.6037° S · 58.3816° W');
    expect(formatWeight(3250, 'kg', 'en')).toBe('3.250 kg');
    expect(formatWeight(3250, 'g', 'en')).toBe('3,250 g');
    expect(formatLength(495, 'en')).toBe('49.5 cm');
  });

  it('las constelaciones usan el nombre latino en inglés y el español en español', () => {
    const c = { latinName: 'Ursa Major', spanishName: 'Osa Mayor' };
    expect(constellationName(lexiconFor('en'), c)).toBe('Ursa Major');
    expect(constellationName(lexiconFor('es'), c)).toBe('Osa Mayor');
    expect(projectionLine(lexiconFor('en'), 'stereographic')).toBe('STEREOGRAPHIC PROJECTION');
    expect(projectionLine(lexiconFor('es'), 'stereographic')).toBe('PROYECCIÓN ESTEREOGRÁFICA');
  });

  it('los dos idiomas definen exactamente las mismas claves', () => {
    const keys = (value: object): string[] => Object.entries(value).flatMap(([k, v]) => (typeof v === 'object' && v !== null && !Array.isArray(v) ? keys(v as object).map((inner) => `${k}.${inner}`) : [k]));
    expect(keys(lexiconFor('en'))).toEqual(keys(lexiconFor('es')));
  });
});
