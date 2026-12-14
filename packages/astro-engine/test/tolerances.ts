/**
 * Tolerancias de validación contra Skyfield, fijadas ANTES de medir (2026-11-23).
 *
 * Presupuesto de error de las estrellas (efectos omitidos a propósito):
 *   paralaje anual <= 0.77" (Proxima), aberración diurna 0.3", movimiento polar <= 0.6",
 *   deflexión gravitatoria < 0.1" a más de 3° del Sol (hasta ~1.8" en estrellas rasantes al disco solar, siempre de día), diferencias de modelo de nutación < 0.1".
 *   Suma en el peor caso ~2"; se fija 5" como máximo admisible.
 * Sol, Luna y planetas: astronomy-engine documenta +-1 arcmin contra NOVAS/JPL; se exige esa cota.
 *
 * Escala de producto: en un disco de 50 cm (radio 25 cm para 90° de distancia cenital en
 * estereográfica), 1 arcmin ~ 0.05 mm. El objetivo del producto es 0.1° (360").
 */
export const TOLERANCE_ARCSEC = {
  starMax: 5,
  starMean: 1.5,
  sunAndPlanetsMax: 60,
  moonMax: 60,
} as const;

/** La conversión hora civil -> UTC debe coincidir exactamente con zoneinfo (CPython). */
export const TOLERANCE_UTC_SECONDS = 0;

/** Tiempo sidéreo aparente de Greenwich: 0.05 s de tiempo = 0.75" de rotación. */
export const TOLERANCE_GAST_SECONDS = 0.05;
