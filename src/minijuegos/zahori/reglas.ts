import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras y deterministas: con la semilla y las jugadas se recalculan los puntos en cualquier sitio.
// Todo en pasos. x: derecha · y: hacia abajo, con el cero en la esquina de arriba a la izquierda. Un paso mide lo mismo en todas direcciones.

export interface Punto { x: number; y: number }
/** `vara`: la primera, que ya está clavada y es igual para todos. */
export interface Campo { ollas: Punto[]; vara: Punto }
/** Dónde se cava, en centésimas de paso, y cuánto se ha tardado en esa olla, en ms. */
export type Jugada = [x: number, y: number, tarda: number];

export const ANCHO = 12, ALTO = 16;
/** Ollas de cada campo. El primero es de prueba y no se anota. */
export const OLLAS = [1, 1, 1, 2, 2];
/** Varas que se pueden clavar, contando la que ya está. */
export const VARAS = [3, 3, 3, 5, 5];
export const CAMPOS_QUE_CUENTAN = OLLAS.length - 1;
/** Las azadas que cuentan: una por olla. */
export const HOYOS = OLLAS.slice(1).reduce((a, b) => a + b);
/** Lo que vale una olla recién llegado, lo que le queda por mucho que se tarde y los segundos que se tarda sin que baje. Luego, uno por segundo. */
export const VALOR = 100, RESTO = 50, GRACIA = 15;
/** Hasta aquí, en pasos, se da de lleno en la olla; a más de `LEJOS`, ni una moneda. */
export const DE_LLENO = 0.2, LEJOS = 2;
export const PUNTOS_MAXIMOS = VALOR * HOYOS;
/** Abajo y en medio, donde descansa el pulgar: ahí nunca hay olla. */
export const SALIDA: Punto = { x: ANCHO / 2, y: ALTO - 1 };
/** Lo que se aparta una olla del borde, de la salida y de otra olla. */
const BORDE = 1.2, APARTA = 4, SEPARA = 4.5;
/** A cuánto cae la olla de la primera vara. */
const CERCA = 3.5, FUERA = 8;

export const distancia = (a: Punto, b: Punto) => Math.hypot(a.x - b.x, a.y - b.y);
const enElCampo = (n: number, tope: number) => Number.isFinite(n) ? Math.max(0, Math.min(tope, n)) : 0;
/** La que queda más cerca. */
export const cercana = (ollas: Punto[], p: Punto): Punto => ollas.reduce((a, b) => distancia(b, p) < distancia(a, p) ? b : a);
/** Lo que dice una vara: los pasos hasta la olla más cercana, con un decimal. */
export const leer = (ollas: Punto[], p: Punto) => Math.round(distancia(cercana(ollas, p), p) * 10) / 10;

export function crearCampos(semilla: number): Campo[] {
  const azar = crearAzar(semilla), donde = (borde: number): Punto => ({ x: borde + azar() * (ANCHO - 2 * borde), y: borde + azar() * (ALTO - 2 * borde) });
  return OLLAS.map(cuantas => {
    for (;;) {
      const ollas = Array.from({ length: cuantas }, () => donde(BORDE)), vara = donde(1), dice = leer(ollas, vara);
      if (dice >= CERCA && dice <= FUERA && ollas.every((o, i) => distancia(o, SALIDA) >= APARTA && ollas.every((q, j) => j >= i || distancia(o, q) >= SEPARA)) && distancia(vara, SALIDA) > 2) return { ollas, vara };
    }
  });
}

export const anotar = (p: Punto, tarda: number): Jugada => [Math.round(p.x * 100), Math.round(p.y * 100), Math.round(tarda * 1000)];

/** Lo que vale la olla a esos segundos. */
export const valorEn = (tarda: number) => Math.max(RESTO, VALOR - Math.max(0, tarda - GRACIA));
/** Qué parte de la olla se lleva quien cava a esa distancia. */
export const parteDe = (d: number) => (1 - Math.min(1, Math.max(0, d - DE_LLENO) / (LEJOS - DE_LLENO))) ** 2;

export interface Hoyo { p: Punto; olla: Punto; lejos: number; puntos: number }
/** Se cava una vez por olla. Cada hoyo se mide con la más cercana de las que quedan, y esa ya no está. */
export function cavar(ollas: Punto[], [x, y, tarda]: Jugada): Hoyo {
  const p = { x: enElCampo(x / 100, ANCHO), y: enElCampo(y / 100, ALTO) }, olla = cercana(ollas, p), lejos = distancia(olla, p);
  return { p, olla, lejos, puntos: Math.round(valorEn(Number.isFinite(tarda) ? tarda / 1000 : Infinity) * parteDe(lejos)) };
}

export function puntuar(semilla: number, jugadas: number[][]): number {
  let n = 0, puntos = 0;
  for (const { ollas } of crearCampos(semilla).slice(1)) {
    let quedan = ollas;
    while (quedan.length && n < jugadas.length) {
      const hoyo = cavar(quedan, jugadas[n++] as Jugada);
      puntos += hoyo.puntos;
      quedan = quedan.filter(o => o !== hoyo.olla);
    }
  }
  return puntos;
}
