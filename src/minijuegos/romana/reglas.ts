import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras: qué cuelga de la romana, dónde equilibra el pilón, cómo cae al soltar el freno y cuánto vale acercarse.
// Distancias en palmos desde el cuchillo, pesos en kilos y ángulos en radianes, positivos si baja el lado del pilón.

export const PESADAS_QUE_CUENTAN = 8;
/** Hasta dónde corre el pilón. Sale pegado a la cruz, a `LEJOS` o más de cualquier solución: quien no lo mueve no puntúa. */
export const SALIDA = 0.5, PUNTA = 11.5;
/** Segundos para soltar. Al acabarse, el freno se suelta solo, esté donde esté el pilón. */
export const TIEMPO = 18;
/** Hasta aquí la rapidez se paga entera. */
export const PRONTO = 4;
export const CLAVADA = 100, RAPIDEZ = 25, PUNTOS_MAXIMOS = PESADAS_QUE_CUENTAN * (CLAVADA + RAPIDEZ);
/** A esta distancia ya no se gana nada; por rapidez, solo a menos de `CASI`. */
export const LEJOS = 3, CASI = 0.25;
/** El brazo tiene una muesca cada medio palmo: el pilón cae en ella si pasa así de cerca. */
export const MUESCA = 0.12;

/** `lugar`: palmos desde el cuchillo; negativos en el brazo corto, el de la cabeza. */
export interface Cesta { kilos: number; lugar: number }
export interface Pesada { cestas: Cesta[]; pilon: number; solucion: number }

/** Lo que tira cada cosa: kilos por palmos. En cero, equilibra. */
export const desnivel = ({ cestas, pilon }: Pesada, lugar: number): number => cestas.reduce((s, c) => s + c.kilos * c.lugar, pilon * lugar);

/** Cestas en el brazo corto y en el largo. La primera es la de prueba. */
const FORMAS = [[1, 0], [1, 0], [1, 0], [2, 0], [2, 0], [2, 0], [1, 1], [2, 1], [2, 1]] as const;
/** Lo que mide de media una cesta: con esto adivina quien solo mira los pesos o solo las distancias. */
const PALMOS_MEDIOS = 4, KILOS_MEDIOS = 5.5;

/** La de prueba y las ocho que cuentan. De cada cuarto del brazo salen dos soluciones: ni ponerlo siempre en el mismo sitio sirve ni hay semillas más largas. */
export function crearPrograma(semilla: number): Pesada[] {
  const azar = crearAzar(semilla), entero = (a: number, b: number) => a + Math.floor(azar() * (b - a + 1));
  const cuartos = [0, 1, 2, 3, 0, 1, 2, 3];
  for (let i = cuartos.length - 1; i; i--) { const j = entero(0, i); [cuartos[i], cuartos[j]] = [cuartos[j]!, cuartos[i]!]; }
  return FORMAS.map(([cortas, largas], i) => {
    const cuarto = i ? cuartos[i - 1]! : 1, desde = 3.5 + cuarto * 2;
    for (;;) {
      const cestas: Cesta[] = [];
      for (let n = 0; n < cortas; n++) cestas.push({ kilos: entero(2, 9), lugar: -entero(2, 6) });
      for (let n = 0; n < largas; n++) cestas.push({ kilos: entero(2, 9), lugar: entero(3, 9) });
      const pilon = entero(2, 6), solucion = -desnivel({ cestas, pilon, solucion: 0 }, 0) / pilon;
      if (solucion < desde || solucion > desde + 1.5 || solucion * 2 % 1) continue;
      cestas.sort((a, b) => a.lugar - b.lugar);
      // Dos cestas del mismo brazo, separadas; y la solución, fuera de donde cuelga otra cosa.
      if (cortas > 1 && cestas[1]!.lugar - cestas[0]!.lugar < 2) continue;
      if (largas) {
        const { kilos, lugar } = cestas.at(-1)!, resta = kilos * lugar / pilon;
        if (Math.abs(lugar - solucion) < 1 || resta < 1.5 || resta > 4.5) continue;
      }
      // Que no salga mirando solo los pesos ni solo las distancias.
      const pesos = -cestas.reduce((s, c) => s + c.kilos * Math.sign(c.lugar), 0) * PALMOS_MEDIOS / pilon, palmos = -cestas.reduce((s, c) => s + c.lugar, 0);
      if ([pesos, palmos, palmos * KILOS_MEDIOS / PALMOS_MEDIOS].some(n => Math.abs(limitar(n) - solucion) < 1.5)) continue;
      return { cestas, pilon, solucion };
    }
  });
}
const limitar = (n: number) => Math.max(SALIDA, Math.min(PUNTA, n));

/** Dónde se queda el pilón: en la muesca si la tiene al lado y, si no, en el centésimo de palmo que toque. */
export function encajar(lugar: number): number {
  const muesca = Math.round(limitar(lugar) * 2) / 2;
  return Math.abs(lugar - muesca) < MUESCA ? muesca : Math.round(limitar(lugar) * 100) / 100;
}

// ---- La física ----

/** El palmo romano: cuatro dedos, 7,4 cm. La romana entera mide metro y medio. */
export const PALMO = 0.074, GRAVEDAD = 9.81;
/** El brazo de hierro: kilos, y su inercia en kg·palmo². Su peso está compensado en la cabeza, como en las de verdad. */
export const HIERRO = 5, INERCIA = 170;
/** Palmos que el brazo cuelga por debajo del cuchillo: es lo que lo devuelve a su sitio. */
export const CAIDA = 1.65;
/** Rozamiento del cuchillo y del aire, en N·m·s. */
export const ROCE = 4.6;
/** Donde el brazo da con el tope de la horquilla, y la velocidad que devuelve. */
export const TOPE = 14 * Math.PI / 180, REBOTE = 0.28;

export interface Balanceo { angulo: number; giro: number; choque: number }
/**
 * Un paso de la romana suelta: un péndulo con todo colgado `CAIDA` palmos por debajo del cuchillo.
 * El peso que sobra la vence y el que cuelga la endereza. `choque`: la velocidad con que da en el tope, si da.
 */
export function balancear(p: Pesada, lugar: number, { angulo, giro }: Balanceo, dt: number): Balanceo {
  const masas = [...p.cestas, { kilos: p.pilon, lugar }], total = masas.reduce((s, m) => s + m.kilos, HIERRO);
  const inercia = (INERCIA + HIERRO * CAIDA ** 2 + masas.reduce((s, m) => s + m.kilos * (m.lugar ** 2 + CAIDA ** 2), 0)) * PALMO ** 2;
  const par = GRAVEDAD * PALMO * (desnivel(p, lugar) * Math.cos(angulo) - total * CAIDA * Math.sin(angulo)) - ROCE * giro;
  giro += par / inercia * dt;
  angulo += giro * dt;
  if (Math.abs(angulo) < TOPE) return { angulo, giro, choque: 0 };
  const choque = Math.max(0, giro * Math.sign(angulo));
  return { angulo: TOPE * Math.sign(angulo), giro: choque ? -giro * REBOTE : giro, choque };
}
/** Donde se queda quieta. */
export function reposo(p: Pesada, lugar: number): number {
  const total = p.cestas.reduce((s, c) => s + c.kilos, HIERRO + p.pilon), angulo = Math.atan(desnivel(p, lugar) / (total * CAIDA));
  return Math.max(-TOPE, Math.min(TOPE, angulo));
}

// ---- Los puntos ----

/** El sitio del pilón en centésimas de palmo y los milisegundos que se tardó en soltar. */
export type Jugada = [lugar: number, ms: number];

/** A medio palmo, 61; a uno, 33; a dos, 5. La rapidez se paga entera si se clava y se apaga a un cuarto de palmo. */
export function puntosDe(error: number, ms: number): number {
  const lejos = Math.abs(error), pronto = Math.min(1, (TIEMPO - ms / 1000) / (TIEMPO - PRONTO)) ** 2;
  return Math.round(CLAVADA * Math.max(0, 1 - lejos / LEJOS) ** 2.7 + RAPIDEZ * pronto * Math.max(0, 1 - lejos / CASI));
}

const entre = (n: unknown, a: number, b: number) => Number.isInteger(n) && (n as number) >= a && (n as number) <= b;
/** Lo que vale una jugada. Una imposible no vale nada. */
export const valorar = (p: Pesada, [lugar, ms]: number[]): number =>
  entre(lugar, SALIDA * 100, PUNTA * 100) && entre(ms, 0, TIEMPO * 1000) ? puntosDe(lugar! / 100 - p.solucion, ms!) : 0;

/** Puntos de la partida: la suma de las ocho. La de prueba no viene en `jugadas`. */
export const puntuar = (semilla: number, jugadas: number[][]): number =>
  crearPrograma(semilla).slice(1).reduce((s, p, i) => s + (jugadas[i] ? valorar(p, jugadas[i]) : 0), 0);
