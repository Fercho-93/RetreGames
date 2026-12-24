import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras: qué nota suena y cuánto vale acercarse. Las alturas van en centésimas de semitono desde la más grave:
// el oído compara notas por proporción, así que cien centésimas suenan igual de lejos abajo que arriba.

export const NOTAS_QUE_CUENTAN = 3;
/** De Mi4 a Mi6, de 330 a 1319 Hz: dos octavas donde el oído es fino y el altavoz de un móvil aún no pierde los graves. */
export const MAS_GRAVE = 440 * 2 ** (-5 / 12), ALTURAS = 2400;
/** Segundos para afinar. Al acabarse, vale el tono que haya. */
export const TIEMPO = 25;
/** Veces que se puede volver a oír la nota, y lo que cuesta. A un oído normal le sale a la par: compensa si te has perdido. */
export const REPETICIONES = 1, COSTE = 10;
export const PUNTOS_MAXIMOS = 100;
/** Hasta `CLAVADA`, casi nadie nota la diferencia. A partir de `PERDIDA`, una tercera mayor, nada. */
export const CLAVADA = 5, PERDIDA = 400;
/** Centésimas que mueve cada punto de pantalla: despacio, dos puntos por centésima; deprisa, media pantalla son las dos octavas. */
const FINA = 0.5, GRUESA = 5;
/** Según lo rápido que vaya el dedo, en puntos por segundo. */
export function ganancia(rapidez: number): number {
  const k = Math.max(0, Math.min(1, (rapidez - 60) / 540));
  return FINA + (GRUESA - FINA) * k * k * (3 - 2 * k);
}

export const frecuencia = (altura: number) => MAS_GRAVE * 2 ** (altura / 1200);

/** `altura`: la que hay que recordar. `salida`: la que tiene tu tono al empezar, siempre en otro sitio. */
export interface Nota { altura: number; salida: number }

/** La de prueba y las tres que cuentan. */
export function crearPrograma(semilla: number): Nota[] {
  const azar = crearAzar(semilla), notas: Nota[] = [];
  const sortear = (vale: (n: number) => boolean) => { for (;;) { const n = Math.round(150 + azar() * (ALTURAS - 300)); if (vale(n)) return n; } };
  while (notas.length < 1 + NOTAS_QUE_CUENTAN) {
    // Lejos de la anterior, para que no se arrastre de una a otra. La salida no se aleja más que lo justo: diría dónde no está la nota.
    const antes = notas.at(-1)?.altura, altura = sortear(n => antes === undefined || Math.abs(n - antes) >= 300);
    notas.push({ altura, salida: sortear(n => Math.abs(n - altura) >= 300) });
  }
  return notas;
}

/** El tono fijado y las veces que se ha vuelto a oír la nota. */
export type Jugada = [altura: number, repeticiones: number];

/** Los puntos según las centésimas de error: a diez, 90; a un cuarto de tono, 59; a un semitono, 32; a un tono, 6. */
export const puntosDe = (error: number, repeticiones = 0): number =>
  Math.max(0, Math.round(PUNTOS_MAXIMOS * Math.max(0, 1 - Math.abs(error) / PERDIDA) ** 4) - COSTE * repeticiones);

const entre = (n: unknown, max: number) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max;
/** Lo que vale una jugada. Una imposible no vale nada. */
export const valorar = (n: Nota, [altura, repeticiones]: number[]): number =>
  entre(altura, ALTURAS) && entre(repeticiones, REPETICIONES) ? puntosDe(altura! - n.altura, repeticiones) : 0;

/** Puntos de la partida: la mejor nota. La de prueba no viene en `jugadas`. */
export const puntuar = (semilla: number, jugadas: number[][]): number =>
  crearPrograma(semilla).slice(1).reduce((mejor, n, i) => Math.max(mejor, jugadas[i] ? valorar(n, jugadas[i]) : 0), 0);
