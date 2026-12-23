import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras y deterministas: con la semilla y las jugadas se recalculan los puntos en cualquier sitio.
// El agua baja por capas: de la acequia madre a los partidores y de ahí a los bancales, que son la última capa. Todo en litros, y siempre enteros.

/** Un tramo de acequia, de un partidor al siguiente. `puerta`: su compuerta, o -1 si es la única salida y no lleva. */
export interface Tramo { de: number; a: number; puerta: number }
/** `capas`: cuántos nudos hay en cada una; se numeran seguidos. `solucion`: las compuertas abiertas, una por bit. */
export interface Huerta { capas: number[]; tramos: Tramo[]; puertas: number; caudal: number; pide: number[]; solucion: number; segundos: number }
/** En qué huerta, qué compuertas estaban abiertas y a los cuántos ms de empezarla se soltó el agua. */
export type Jugada = [huerta: number, abiertas: number, tarda: number];

export const HUERTAS_QUE_CUENTAN = 3;
export const SUELTAS = 3;
/** Lo que vale acertar en cada suelta, lo que se gana por rapidez y lo que se saca, como mucho, sin acertar. */
export const VALOR = [200, 140, 90], PRISA = 100, PARTE = 60;
/** Segundos en los que aún no baja la rapidez. */
export const GRACIA = 6;
export const PUNTOS_MAXIMOS = (VALOR[0]! + PRISA) * HUERTAS_QUE_CUENTAN;

/** Cada huerta: compuertas, formas posibles, pasos que cuesta deducirla y segundos. */
const NIVELES = [
  { puertas: [6, 8], formas: [[1, 3, 3], [1, 3, 4], [1, 2, 3, 3]], pasos: [20, 38], segundos: 40 },
  { puertas: [8, 9], formas: [[1, 3, 4], [1, 2, 3, 3], [1, 2, 3, 4], [1, 3, 3, 3]], pasos: [39, 65], segundos: 50 },
  { puertas: [9, 10], formas: [[1, 3, 3, 3], [1, 2, 3, 4], [1, 3, 3, 4]], pasos: [70, 130], segundos: 60 },
] as const;
/** Por encima de esto las cuentas dejan de hacerse de cabeza. */
const CAUDAL = [24, 72] as const;

/** La de prueba, igual para todos: un solo partidor. Con todo abierto se ve que reparte a partes iguales, y que a un bancal le llegan dos. */
const PRUEBA: Huerta = { capas: [1, 2], tramos: [{ de: 0, a: 1, puerta: 0 }, { de: 0, a: 2, puerta: 1 }, { de: 0, a: 2, puerta: 2 }], puertas: 3, caudal: 24, pide: [12, 12], solucion: 0b011, segundos: Infinity };

export interface Reparto {
  /** Litros por cada tramo, por cada nudo y los que llegan a cada bancal. */
  tramos: number[]; nudos: number[]; llega: number[];
  /** Los que se salen en cada nudo por no tener ninguna salida abierta. */
  fuera: number[];
}

const suma = (l: number[]) => l.reduce((a, b) => a + b, 0);
const abierta = (t: Tramo, abiertas: number) => t.puerta < 0 || (abiertas >> t.puerta & 1) === 1;

/** Cada partidor reparte a partes iguales entre sus salidas abiertas. Si no tiene ninguna, se desborda ahí mismo. */
export function repartir({ capas, tramos, caudal }: Huerta, abiertas: number): Reparto {
  const n = suma(capas), primero = n - capas.at(-1)!, nudos = Array<number>(n).fill(0), fuera = Array<number>(n).fill(0), lleva = Array<number>(tramos.length).fill(0), salidas = Array<number>(n).fill(0);
  for (const t of tramos) if (abierta(t, abiertas)) salidas[t.de]!++;
  nudos[0] = caudal;
  // Los tramos van ordenados de arriba abajo: cuando toca uno, a su partidor ya le ha llegado todo.
  tramos.forEach((t, i) => { if (abierta(t, abiertas)) nudos[t.a]! += lleva[i] = nudos[t.de]! / salidas[t.de]!; });
  for (let i = 0; i < primero; i++) if (!salidas[i]) fuera[i] = nudos[i]!;
  return { tramos: lleva, nudos, llega: nudos.slice(primero), fuera };
}

/** Litros que han llegado a quien los pedía, de 0 a 1. */
export const aprovecha = (h: Huerta, llega: number[]) => suma(h.pide.map((p, i) => Math.min(p, llega[i]!))) / h.caudal;

/** Cuántas comprobaciones pide deducirla: ir partidor a partidor, probando salidas y descartando en cuanto un bancal no cuadra. */
export function deducir({ capas, tramos, caudal, pide }: Huerta): { pasos: number; soluciones: number } {
  const n = suma(capas), primero = n - pide.length, salidas = Array.from({ length: primero }, (_, i) => tramos.filter(t => t.de === i));
  /** El último partidor que echa agua a cada bancal: a partir de ahí ya se sabe lo que recibe. */
  const ultimo = pide.map((_, b) => Math.max(...tramos.filter(t => t.a === primero + b).map(t => t.de)));
  let pasos = 0, soluciones = 0;
  const probar = (i: number, nudos: number[]): void => {
    if (i === primero) { soluciones++; return; }
    const de = salidas[i]!, todas = 1 << de.length;
    if (!nudos[i]) { if (pide.every((p, b) => ultimo[b] !== i || nudos[primero + b] === p)) probar(i + 1, nudos); return; }
    for (let m = 1; m < todas; m++) {
      const cada = nudos[i]! / de.filter((_, j) => m >> j & 1).length, va = [...nudos];
      de.forEach((t, j) => { if (m >> j & 1) va[t.a]! += cada; });
      pasos++;
      if (pide.every((p, b) => va[primero + b]! <= p && (ultimo[b] !== i || va[primero + b] === p))) probar(i + 1, va);
    }
  };
  probar(0, nudosDe(n, caudal));
  return { pasos, soluciones };
}
const nudosDe = (n: number, caudal: number) => { const l = Array<number>(n).fill(0); l[0] = caudal; return l; };

/** Quien no hace cuentas: abre todo y en cada suelta toca la compuerta que más arregla. Con cuántos toques acierta, o infinito si se atasca. */
export function corregir(h: Huerta): number {
  let abiertas = 2 ** h.puertas - 1, bien = aprovecha(h, repartir(h, abiertas).llega);
  for (let toques = 0; ; toques++) {
    if (bien === 1) return toques;
    let mejor = -1;
    for (let p = 0; p < h.puertas; p++) {
      const va = aprovecha(h, repartir(h, abiertas ^ 1 << p).llega);
      if (va > bien) { bien = va; mejor = p; }
    }
    if (mejor < 0) return Infinity;
    abiertas ^= 1 << mejor;
  }
}

const divisor = (a: number, b: number): number => b ? divisor(b, a % b) : a;

function crearHuerta(azar: () => number, { puertas: [pocas, muchas], formas, pasos: [facil, dificil], segundos }: typeof NIVELES[number]): Huerta {
  const uno = <T>(l: readonly T[]): T => l[Math.floor(azar() * l.length)]!;
  for (;;) {
    // De una capa a la siguiente se baja en escalera, para que ninguna acequia cruce a otra.
    const capas = [...uno<readonly number[]>(formas)], tramos: Tramo[] = [];
    let base = 0;
    for (let k = 0; k + 1 < capas.length; k++) {
      const a = capas[k]!, b = capas[k + 1]!;
      for (let i = 0, j = 0; ;) {
        tramos.push({ de: base + i, a: base + a + j, puerta: -1 });
        if (i === a - 1 && j === b - 1) break;
        const baja = i === a - 1 ? 1 : j === b - 1 ? 0 : azar() * 2.4;
        if (baja < 1 || baja >= 2) i++;
        if (baja >= 1) j++;
      }
      base += a;
    }
    const salen = Array<number>(base).fill(0), entran = Array<number>(suma(capas)).fill(0);
    for (const t of tramos) { salen[t.de]!++; entran[t.a]!++; }
    let puertas = 0;
    for (const t of tramos) if (salen[t.de]! > 1) t.puerta = puertas++;
    if (puertas < pocas || puertas > muchas || Math.max(...salen) > 3 || Math.max(...entran) < 2) continue;
    // El caudal se puede partir por cualquier camino sin que salga un decimal.
    const parte = Array<number>(suma(capas)).fill(1);
    for (const t of tramos) { const p = parte[t.de]! * [1, 1, 2, 6][salen[t.de]!]!; parte[t.a] = parte[t.a]! * p / divisor(parte[t.a]!, p); }
    const minimo = parte.slice(base).reduce((a, b) => a * b / divisor(a, b));
    const caudales = Array.from({ length: Math.floor(CAUDAL[1] / minimo) }, (_, i) => minimo * (i + 1)).filter(q => q >= CAUDAL[0]);
    if (!caudales.length) continue;
    const h: Huerta = { capas, tramos, puertas, caudal: uno(caudales), pide: [], solucion: 0, segundos };
    for (let vez = 0; vez < 30; vez++) {
      // Cada partidor, con una salida abierta por lo menos.
      let solucion = 0, va = 0;
      for (const n of salen) if (n > 1) { solucion |= (1 + Math.floor(azar() * (2 ** n - 1))) << va; va += n; }
      const { llega, fuera, nudos } = repartir(h, solucion);
      // Como mucho un bancal en barbecho, que no quiere ni gota: así salen muchas más huertas distintas.
      if (suma(fuera) || llega.filter(q => !q).length > 1) continue;
      h.pide = llega;
      // Las compuertas de un partidor en seco dan igual: se quedan cerradas.
      h.solucion = tramos.reduce((m, t) => t.puerta < 0 || nudos[t.de] ? m : m & ~(1 << t.puerta), solucion);
      const { pasos, soluciones } = deducir(h);
      if (soluciones === 1 && pasos >= facil && pasos <= dificil && corregir(h) >= SUELTAS) return h;
    }
  }
}

export function crearHuertas(semilla: number): Huerta[] {
  const azar = crearAzar(semilla);
  return [PRUEBA, ...NIVELES.map(n => crearHuerta(azar, n))];
}

export interface Suelta extends Reparto { exacta: boolean; puntos: number }
/** Lo que vale acertar a los `tarda` segundos. `van`: cuántas sueltas se llevan en esta huerta, sin contar esta. */
export const valorEn = (h: Huerta, tarda: number, van: number) => Math.round(VALOR[van]! + PRISA * (1 - Math.min(1, Math.max(0, tarda - GRACIA) / (h.segundos - GRACIA))));

export function soltar(h: Huerta, abiertas: number, tarda: number, van: number): Suelta {
  const reparto = repartir(h, abiertas), util = aprovecha(h, reparto.llega), exacta = util === 1;
  return { ...reparto, exacta, puntos: exacta ? valorEn(h, tarda, van) : Math.round(PARTE * Math.max(0, 2 * util - 1) ** 2) };
}

const entero = (n: number, tope: number) => Number.isFinite(n) ? Math.max(0, Math.min(tope, Math.trunc(n))) : 0;

/** De cada huerta vale la mejor suelta, y se suman las tres huertas. */
export function puntuar(semilla: number, jugadas: number[][]): number {
  return crearHuertas(semilla).slice(1).reduce((total, h, i) => {
    let mejor = 0, acabada = false;
    jugadas.filter(j => j[0] === i + 1).slice(0, SUELTAS).forEach(([, abiertas, tarda], van) => {
      if (acabada) return;
      const s = soltar(h, entero(abiertas!, 2 ** h.puertas - 1), Number.isFinite(tarda) ? Math.max(0, tarda! / 1000) : h.segundos, van);
      mejor = Math.max(mejor, s.puntos);
      acabada = s.exacta;
    });
    return total + mejor;
  }, 0);
}
