import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras: qué canciones tocan y cuánto vale lo tocado. La canción crece trozo a trozo, por donde respira, y cada vez se toca
// desde el principio. Cada nota recordada vale cincuenta puntos, y llevar el compás de la canción, hasta cien más.

/** Las ocho láminas, de grave a aguda. */
export const NOTAS = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si', 'Do'];
/** De Do5 a Do6, en hercios y afinación temperada: lo que mejor se oye en el altavoz de un móvil. */
export const FRECUENCIAS = [0, 2, 4, 5, 7, 9, 11, 12].map(semitono => 440 * 2 ** ((3 + semitono) / 12));
export const CANCIONES_QUE_CUENTAN = 3, NOTAS_POR_CANCION = 18;
/** La de prueba es corta: lo justo para ver cómo crece. */
export const TRAMOS_DE_PRUEBA = 2;
export const PUNTOS_POR_NOTA = 50, PUNTOS_DE_COMPAS = 100;
export const PUNTOS_MAXIMOS = NOTAS_POR_CANCION * PUNTOS_POR_NOTA + PUNTOS_DE_COMPAS;
/** Segundos sin tocar que acaban la canción. */
export const ESPERA = 7;
/** Milisegundos en los que un segundo dedo es el roce del primero, no otra nota. La más corta de las canciones dura 180. */
export const REBOTE = 60;

/** `figuras`: lo que dura cada nota, en pulsos de `pulso` segundos. `tramos`: cuántas notas se tocan en cada vuelta. */
export interface Cancion { nombre: string; notas: number[]; figuras: number[]; pulso: number; tramos: number[] }

const cancion = (nombre: string, pulso: number, texto: string): Cancion => {
  const trozos = texto.split(' | ').map(t => t.split(' ').map(p => p.split(':'))), partes = trozos.flat();
  let van = 0;
  return { nombre, pulso, notas: partes.map(p => Number(p[0])), figuras: partes.map(p => Number(p[1] ?? 1)), tramos: trozos.map(t => van += t.length) };
};
/** Todas populares o de dominio público, y todas caben en las teclas blancas. `lámina:pulsos`; sin nada, un pulso. Cada `|`, un trozo. */
export const CANCIONES: Cancion[] = [
  cancion('Himno a la alegría', 0.44, '2 2 3 4 | 4 3 2 1 | 0 0 1 2 | 2:1.5 1:0.5 1:2 | 2 2 3'),
  cancion('Estrellita, ¿dónde estás?', 0.46, '0 0 4 4 | 5 5 4:2 | 3 3 2 2 | 1 1 0:2 | 4 4 3 3'),
  cancion('Martinillo', 0.44, '0 1 2 0 | 0 1 2 0 | 2 3 4:2 | 2 3 4:2 | 4:0.5 5:0.5 4:0.5 3:0.5'),
  cancion('Jingle Bells', 0.36, '2 2 2:2 | 2 2 2:2 | 2 4 0:1.5 1:0.5 2:4 | 3 3 3:1.5 3:0.5 | 3 2 2'),
  cancion('La cucaracha', 0.44, '0:0.5 0:0.5 0:0.5 3:1.5 5 | 0:0.5 0:0.5 0:0.5 3:1.5 5:3 | 3 3:0.5 2:0.5 2:0.5 | 1:0.5 1:0.5 0:2.5 0:0.5'),
  cancion('El puente de Londres', 0.42, '4:1.5 5:0.5 4 3 | 2 3 4:2 | 1 2 3:2 | 2 3 4:2 | 4:1.5 5:0.5 4 3 2'),
  cancion('¡Oh, Susana!', 0.42, '0:0.5 1:0.5 2 4 | 4:1.5 5:0.5 4 2 | 0:1.5 1:0.5 2 2 | 1 0 1:3 | 0:0.5 1:0.5 2'),
  cancion('When the Saints', 0.3, '0 2 3 4:5 | 0 2 3 4:5 | 0 2 3 4:2 | 2:2 0:2 2:2 | 1:5 2 2'),
  cancion('Au clair de la lune', 0.4, '0 0 0 1 | 2:2 1:2 | 0 2 1 1 0:4 | 0 0 0 1 | 2:2 1:2 0'),
  cancion('El cancán', 0.52, '0:2 1:0.5 3:0.5 2:0.5 1:0.5 | 4 4 | 4:0.5 5:0.5 2:0.5 3:0.5 | 1 1 | 1:0.5 3:0.5 2:0.5 1:0.5 0'),
  cancion('Mary tenía un corderito', 0.42, '2:1.5 1:0.5 0 1 | 2 2 2:2 | 1 1 1:2 | 2 4 4:2 | 2:1.5 1:0.5 0 1 2'),
  cancion('En la granja de Pepito', 0.4, '3 3 3 0 | 1 1 0:2 | 5 5 4 4 3:3 | 0 3 3 3 | 0 1'),
  cancion('Los pollitos dicen', 0.52, '0:0.5 1:0.5 2:0.5 3:0.5 | 4 4 | 5:0.5 7:0.5 5:0.5 7:0.5 | 4 4 | 3:0.5 3:0.5 3:0.5 4:0.5 | 2 2'),
];

/** La de prueba y las tres que cuentan, todas distintas. */
export function crearPrograma(semilla: number): Cancion[] {
  const azar = crearAzar(semilla), bolsa = [...CANCIONES];
  return Array.from({ length: 1 + CANCIONES_QUE_CUENTAN }, () => bolsa.splice(Math.floor(azar() * bolsa.length), 1)[0]!);
}

/** Qué lámina toca un dedo, con `u` en anchos de lámina desde la izquierda. En la raya entre dos vale la buena: un dedo no hila más fino. */
export function laminaDe(u: number, buena: number): number {
  const raya = Math.round(u);
  return Math.abs(u - raya) <= 0.16 && (buena === raya || buena === raya - 1) ? buena : Math.max(0, Math.min(7, Math.floor(u)));
}

/** Todo lo tocado en una canción, seguido: lámina y milisegundos desde el toque anterior, una y otra vez. */
export type Jugada = number[];
export const anotar = (jugada: Jugada, lamina: number, ms: number): Jugada => [...jugada, lamina, Math.max(0, Math.min(ESPERA * 1000, Math.round(ms)))];

/**
 * Lo que se va cada nota de lo que debía durar, medido en temblores de una mano normal: unos 24 ms en una nota de 0,4 s y 39 en una de 0,8.
 * Así una canción de notas largas no pide más pulso que una de cortas. Negativo, corta. La velocidad la pone quien toca.
 * Entre trozo y trozo se respira: ahí no cuenta lo que sobre, hasta un pulso.
 */
function desvios(c: Cancion, ratos: number[]): number[] {
  const veces = ratos.map((ms, i) => ({ v: ms / c.figuras[i]!, f: c.figuras[i]! })).sort((a, b) => a.v - b.v);
  let queda = veces.reduce((s, x) => s + x.f, 0) / 2;
  const ritmo = veces.find(x => (queda -= x.f) <= 0)?.v ?? 0;
  return ratos.map((ms, i) => { const debia = ritmo * c.figuras[i]!, de = ms - debia, va = c.tramos.includes(i + 1) && de > 0 ? Math.max(0, de - ritmo) : de; return Math.sign(va) * Math.max(0, Math.abs(va) - 10) / Math.hypot(15, 0.045 * debia); });
}
/** De 0 a 1, cuánto se parecen los ratos entre notas a los de la canción. Las figuras raras pesan más: tocarlas todas iguales no es llevar el compás. */
export function compasDe(c: Cancion, ratos: number[]): number {
  if (ratos.length < 2) return 0;
  const figuras = c.figuras.slice(0, ratos.length), pesos = figuras.map(f => figuras.filter(g => g === f).length ** -0.5);
  return desvios(c, ratos).reduce((s, d, i) => s + pesos[i]! / (1 + (d / 3) ** 2), 0) / pesos.reduce((a, b) => a + b);
}
/** La nota que más se ha ido del compás y hacia dónde: lo que hay que corregir. */
export function desliz(c: Cancion, ratos: number[]): { sitio: number; corta: boolean } {
  const ds = desvios(c, ratos), sitio = ds.reduce((peor, d, i) => Math.abs(d) > Math.abs(ds[peor]!) ? i : peor, 0);
  return { sitio, corta: ds[sitio]! < 0 };
}

export interface Repaso {
  /** De la mejor vuelta: notas seguidas bien tocadas, los ratos entre ellas, compás de 0 a 1 y puntos. */
  notas: number; ratos: number[]; compas: number; puntos: number;
  /** La nota equivocada, si la hay: en qué sitio de la canción y qué lámina se tocó. */
  fallo: { sitio: number; tocada: number } | null;
}

/** Repasa lo tocado vuelta a vuelta. Se queda con la mejor y para en el primer fallo. */
export function repasar(c: Cancion, jugada: Jugada): Repaso {
  const mejor: Repaso = { notas: 0, ratos: [], compas: 0, puntos: 0, fallo: null };
  let i = 0;
  for (const meta of c.tramos) {
    const ratos: number[] = [];
    for (let sitio = 0; sitio < meta; sitio++, i += 2) {
      if (i + 1 >= jugada.length) return mejor;
      const tocada = jugada[i]!;
      if (tocada !== c.notas[sitio]) return { ...mejor, fallo: { sitio, tocada } };
      if (sitio) ratos.push(jugada[i + 1]!);
      const notas = sitio + 1, compas = compasDe(c, ratos);
      const puntos = notas * PUNTOS_POR_NOTA + Math.round(PUNTOS_DE_COMPAS * compas * notas / NOTAS_POR_CANCION);
      if (puntos >= mejor.puntos) Object.assign(mejor, { notas, ratos: [...ratos], compas, puntos });
    }
  }
  return mejor;
}

/** Puntos de la partida: la mejor canción. La de prueba no viene en `jugadas`. */
export const puntuar = (semilla: number, jugadas: Jugada[]): number =>
  crearPrograma(semilla).slice(1).reduce((mejor, c, i) => Math.max(mejor, jugadas[i] ? repasar(c, jugadas[i]).puntos : 0), 0);
