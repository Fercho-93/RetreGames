import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras: qué frases tocan y cuánto vale lo tocado. Cada frase es nueva y tiene una nota más que la anterior: solo se toca la que
// acaba de sonar. Cada nota recordada vale veinte puntos y llevar el compás, hasta dos más por nota: en una frase, recordar una más siempre gana al compás.

/** Las ocho láminas, de grave a aguda. */
export const NOTAS = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si', 'Do'];
/** De Do5 a Do6, en hercios y afinación temperada: lo que mejor se oye en el altavoz de un móvil. */
export const FRECUENCIAS = [0, 2, 4, 5, 7, 9, 11, 12].map(semitono => 440 * 2 ** ((3 + semitono) / 12));
/** Las notas de cada frase: la de prueba y las que cuentan, que se suman. */
export const NOTAS_POR_FRASE = [3, 3, 4, 5, 6, 7, 8, 9, 10], FRASES_QUE_CUENTAN = NOTAS_POR_FRASE.length - 1;
export const PUNTOS_POR_NOTA = 20, PUNTOS_DE_COMPAS = 2;
export const PUNTOS_MAXIMOS = NOTAS_POR_FRASE.slice(1).reduce((s, n) => s + n * (PUNTOS_POR_NOTA + PUNTOS_DE_COMPAS), 0);
/** Segundos sin tocar que acaban la frase. */
export const ESPERA = 7;
/** Milisegundos en los que un segundo dedo es el roce del primero, no otra nota. La más corta dura 210. */
export const REBOTE = 60;

/** Segundos que dura un pulso. */
export const PULSO = 0.42;
/** `figuras`: lo que dura cada nota, en pulsos. */
export interface Frase { notas: number[]; figuras: number[] }

/** Los ritmos de cada largo, en compases enteros de cuatro. La última nota siempre se queda sonando. */
export const RITMOS: Record<number, number[][]> = {
  3: [[1, 1, 2], [1.5, 0.5, 2]],
  4: [[1, 0.5, 0.5, 2], [0.5, 0.5, 1, 2]],
  5: [[0.5, 0.5, 0.5, 0.5, 2], [1, 1, 1, 1, 4], [1.5, 0.5, 1, 1, 4]],
  6: [[1, 1, 1, 0.5, 0.5, 4], [1.5, 0.5, 1, 1, 2, 2], [1, 1, 2, 1, 1, 2]],
  7: [[1, 1, 1, 1, 1, 1, 2], [1, 0.5, 0.5, 1, 1, 2, 2], [1.5, 0.5, 1, 1, 1, 1, 2]],
  8: [[1, 0.5, 0.5, 1, 1, 1, 1, 2], [1.5, 0.5, 1, 1, 1, 0.5, 0.5, 2], [0.5, 0.5, 1, 0.5, 0.5, 1, 2, 2]],
  9: [[0.5, 0.5, 1, 0.5, 0.5, 1, 1, 1, 2], [1, 0.5, 0.5, 1, 1, 0.5, 0.5, 1, 2], [1.5, 0.5, 1, 1, 0.5, 0.5, 0.5, 0.5, 2]],
  10: [[0.5, 0.5, 0.5, 0.5, 1, 1, 0.5, 0.5, 1, 2], [1, 0.5, 0.5, 0.5, 0.5, 1, 1, 0.5, 0.5, 2], [0.5, 0.5, 1, 0.5, 0.5, 1, 0.5, 0.5, 1, 2]],
};
/** Las láminas que casan con cada acorde. */
const DO = [0, 2, 4, 7], SOL = [1, 3, 4, 6];

/** Si la frase canta: los pulsos fuertes caen en el acorde, el penúltimo en el de Sol, y termina donde debe. */
function canta({ notas, figuras }: Frase, abierta: boolean): boolean {
  const fin = figuras.slice(0, -1).reduce((a, b) => a + b, 0);
  let pulso = 0;
  return new Set(notas).size >= Math.min(3, notas.length - 1) && (abierta ? [2, 4] : [0, 7]).includes(notas.at(-1)!) && notas.every((n, i) => {
    const antes = notas[i - 1], acorde = pulso > 0 && pulso === fin - 2 ? SOL : DO, fuerte = pulso % 2 === 0;
    pulso += figuras[i]!;
    // Ni fuera del xilófono, ni tres iguales seguidas, ni el salto de Fa a Si, que suena torcido.
    return n >= 0 && n < 8 && !(n === antes && n === notas[i - 2]) && !(antes !== undefined && n + antes === 9 && Math.abs(n - antes) === 3) && (!fuerte || acorde.includes(n));
  });
}

/**
 * Se inventa una frase que se pueda cantar: casi todo pasos y terceras, y tras un salto se vuelve de paso, como en las canciones
 * populares. No son canciones conocidas: quien se supiera la melodía jugaría con ventaja. `abierta`: acaba preguntando, no en Do.
 */
export function inventar(azar: () => number, largo: number, abierta: boolean): Frase {
  const ritmos = RITMOS[largo]!, figuras = ritmos[Math.floor(azar() * ritmos.length)]!;
  for (;;) {
    const notas = [[0, 2, 4][Math.floor(azar() * 3)]!];
    let salto = 0;
    while (notas.length < largo) {
      const suerte = azar(), sube = azar() < 0.5 ? -1 : 1, paso = Math.abs(salto) > 2 ? -Math.sign(salto) : sube * (suerte < 0.55 ? 1 : suerte < 0.8 ? 2 : suerte < 0.9 ? 0 : suerte < 0.96 ? 3 : 4);
      notas.push(notas.at(-1)! + paso);
      salto = paso;
    }
    if (canta({ notas, figuras }, abierta)) return { notas, figuras };
  }
}

/** La de prueba y las que cuentan, que van de dos en dos: una pregunta y la otra responde. */
export function crearPrograma(semilla: number): Frase[] {
  const azar = crearAzar(semilla);
  return NOTAS_POR_FRASE.map((largo, i) => inventar(azar, largo, i % 2 === 1));
}

/** Qué lámina toca un dedo, con `u` en anchos de lámina desde la izquierda. En la raya entre dos vale la buena: un dedo no hila más fino. */
export function laminaDe(u: number, buena: number): number {
  const raya = Math.round(u);
  return Math.abs(u - raya) <= 0.16 && (buena === raya || buena === raya - 1) ? buena : Math.max(0, Math.min(7, Math.floor(u)));
}

/** Todo lo tocado en una frase, seguido: lámina y milisegundos desde el toque anterior, una y otra vez. */
export type Jugada = number[];
export const anotar = (jugada: Jugada, lamina: number, ms: number): Jugada => [...jugada, lamina, Math.max(0, Math.min(ESPERA * 1000, Math.round(ms)))];

/**
 * Lo que se va cada nota de lo que debía durar, medido en temblores de una mano normal: unos 24 ms en una nota de 0,4 s y 39 en una de 0,8.
 * Así una frase de notas largas no pide más pulso que una de cortas. Negativo, corta. La velocidad la pone quien toca.
 */
function desvios(f: Frase, ratos: number[]): number[] {
  const veces = ratos.map((ms, i) => ({ v: ms / f.figuras[i]!, f: f.figuras[i]! })).sort((a, b) => a.v - b.v);
  let queda = veces.reduce((s, x) => s + x.f, 0) / 2;
  const ritmo = veces.find(x => (queda -= x.f) <= 0)?.v ?? 0;
  return ratos.map((ms, i) => { const debia = ritmo * f.figuras[i]!, va = ms - debia; return Math.sign(va) * Math.max(0, Math.abs(va) - 10) / Math.hypot(15, 0.045 * debia); });
}
/** De 0 a 1, cuánto se parecen los ratos entre notas a los de la frase. Las figuras raras pesan más: tocarlas todas iguales no es llevar el compás. */
export function compasDe(f: Frase, ratos: number[]): number {
  if (ratos.length < 2) return 0;
  const figuras = f.figuras.slice(0, ratos.length), pesos = figuras.map(a => figuras.filter(b => b === a).length ** -0.5);
  return desvios(f, ratos).reduce((s, d, i) => s + pesos[i]! / (1 + (d / 3) ** 2), 0) / pesos.reduce((a, b) => a + b);
}
/** La nota que más se ha ido del compás y hacia dónde: lo que hay que corregir. */
export function desliz(f: Frase, ratos: number[]): { sitio: number; corta: boolean } {
  const ds = desvios(f, ratos), sitio = ds.reduce((peor, d, i) => Math.abs(d) > Math.abs(ds[peor]!) ? i : peor, 0);
  return { sitio, corta: ds[sitio]! < 0 };
}

export interface Repaso {
  /** Notas seguidas bien tocadas, los ratos entre ellas, compás de 0 a 1 y puntos. */
  notas: number; ratos: number[]; compas: number; puntos: number;
  /** La nota equivocada, si la hay: en qué sitio de la frase y qué lámina se tocó. */
  fallo: { sitio: number; tocada: number } | null;
}

/** Repasa lo tocado hasta el primer fallo: lo acertado antes se queda. */
export function repasar(f: Frase, jugada: Jugada): Repaso {
  const ratos: number[] = [];
  let notas = 0, fallo: Repaso['fallo'] = null;
  for (; notas < f.notas.length && 2 * notas + 1 < jugada.length; notas++) {
    const tocada = jugada[2 * notas]!;
    if (tocada !== f.notas[notas]) { fallo = { sitio: notas, tocada }; break; }
    if (notas) ratos.push(jugada[2 * notas + 1]! || 0);
  }
  const compas = compasDe(f, ratos);
  return { notas, ratos, compas, puntos: notas * PUNTOS_POR_NOTA + Math.round(notas * PUNTOS_DE_COMPAS * compas), fallo };
}

/** Puntos de la partida: se suman todas las frases. La de prueba no viene en `jugadas`. */
export const puntuar = (semilla: number, jugadas: Jugada[]): number =>
  crearPrograma(semilla).slice(1).reduce((suma, f, i) => suma + (jugadas[i] ? repasar(f, jugadas[i]).puntos : 0), 0);
