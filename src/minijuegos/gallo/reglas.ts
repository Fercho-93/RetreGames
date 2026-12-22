import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras: qué nota canta el gallo y cuánto vale acercarse. Las alturas van en centésimas de semitono desde la más grave:
// el oído compara notas por proporción, así que cien centésimas suenan igual de lejos abajo que arriba.

export const NOTAS_QUE_CUENTAN = 3;
/** De Do4 a Do6: dos octavas que un móvil hace sonar bien. */
export const MAS_GRAVE = 440 * 2 ** (-9 / 12), ALTURAS = 2400;
/** Segundos para afinar. Al acabarse, vale el tono que haya. */
export const TIEMPO = 25;
/** Veces que se puede volver a oír al gallo, y lo que cuesta cada una. */
export const REPETICIONES = 2, COSTE = 10;
export const PUNTOS_MAXIMOS = 100;
/** Hasta aquí casi nadie nota la diferencia: cuenta como clavada. A partir de un tritono arriba o abajo, nada. */
export const CLAVADA = 5, PERDIDA = 600;

/**
 * Centésimas de semitono que mueve cada punto de arrastre según lo rápido que vaya el dedo, en puntos por segundo.
 * Despacio, una centésima pide casi dos puntos; de un tirón, media pantalla recorre las dos octavas.
 */
export const centesimasPorPunto = (rapidez: number) => 0.6 * Math.min(30, Math.max(1, rapidez / 40)) ** 0.8;

export const frecuencia = (altura: number) => MAS_GRAVE * 2 ** (altura / 1200);
const NOMBRES = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
/** La nota más cercana del piano. */
export const nombreDe = (altura: number) => NOMBRES[Math.round(altura / 100) % 12]!;

/** `altura`: la que canta el gallo. `salida`: la que tienen los cables al empezar a afinar, siempre lejos. */
export interface Canto { altura: number; salida: number }

/** La de prueba y las tres que cuentan. */
export function crearPrograma(semilla: number): Canto[] {
  const azar = crearAzar(semilla), cantos: Canto[] = [];
  const sortear = (vale: (n: number) => boolean) => { for (;;) { const n = Math.round(150 + azar() * (ALTURAS - 300)); if (vale(n)) return n; } };
  while (cantos.length < 1 + NOTAS_QUE_CUENTAN) {
    // Lejos de la anterior, para que no se arrastre de una a otra.
    const antes = cantos.at(-1)?.altura, altura = sortear(n => antes === undefined || Math.abs(n - antes) >= 300);
    cantos.push({ altura, salida: sortear(n => Math.abs(n - altura) >= PERDIDA) });
  }
  return cantos;
}

/** El tono fijado y las veces que se ha vuelto a oír al gallo. */
export type Jugada = [altura: number, repeticiones: number];

/** Los puntos según las centésimas de error: a un cuarto de tono, 82; a un semitono, 65; a un tono, 37. */
export function puntosDe(error: number, repeticiones = 0): number {
  const lejos = Math.max(0, Math.abs(error) - CLAVADA) / (PERDIDA - CLAVADA);
  return lejos >= 1 ? 0 : Math.max(0, Math.round(PUNTOS_MAXIMOS * (1 - lejos) ** 2.5) - COSTE * repeticiones);
}

const entre = (n: unknown, max: number) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max;
/** Lo que vale una jugada. Una imposible no vale nada. */
export const valorar = (c: Canto, [altura, repeticiones]: number[]): number =>
  entre(altura, ALTURAS) && entre(repeticiones, REPETICIONES) ? puntosDe(altura! - c.altura, repeticiones) : 0;

/** Puntos de la partida: la mejor nota. La de prueba no viene en `jugadas`. */
export const puntuar = (semilla: number, jugadas: number[][]): number =>
  crearPrograma(semilla).slice(1).reduce((mejor, c, i) => Math.max(mejor, jugadas[i] ? valorar(c, jugadas[i]) : 0), 0);
