import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras: qué canciones tocan y cuánto vale lo tocado. La canción crece de tres en tres notas y cada vez se toca desde el
// principio. Cada nota recordada vale cinco puntos, y llevar el compás de la canción, hasta diez más.

/** Las ocho láminas, de grave a aguda. */
export const NOTAS = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si', 'Do'];
/** De Do5 a Do6, en hercios y afinación temperada: lo que mejor se oye en el altavoz de un móvil. */
export const FRECUENCIAS = [0, 2, 4, 5, 7, 9, 11, 12].map(semitono => 440 * 2 ** ((3 + semitono) / 12));
export const CANCIONES_QUE_CUENTAN = 3;
export const POR_TRAMO = 3, TRAMOS = 6, NOTAS_POR_CANCION = POR_TRAMO * TRAMOS;
/** La de prueba es corta: lo justo para ver cómo crece. */
export const TRAMOS_DE_PRUEBA = 2;
export const PUNTOS_POR_NOTA = 5, PUNTOS_DE_COMPAS = 10;
export const PUNTOS_MAXIMOS = NOTAS_POR_CANCION * PUNTOS_POR_NOTA + PUNTOS_DE_COMPAS;
/** Segundos sin tocar que acaban la canción. */
export const ESPERA = 7;

/** `figuras`: lo que dura cada nota, en pulsos de `pulso` segundos. */
export interface Cancion { nombre: string; notas: number[]; figuras: number[]; pulso: number }

const cancion = (nombre: string, pulso: number, texto: string): Cancion => {
  const partes = texto.split(' ').map(p => p.split(':'));
  return { nombre, pulso, notas: partes.map(p => Number(p[0])), figuras: partes.map(p => Number(p[1] ?? 1)) };
};
/** Todas populares o de dominio público, y todas caben en las teclas blancas. `lámina:pulsos`; sin nada, un pulso. */
export const CANCIONES: Cancion[] = [
  cancion('Himno a la alegría', 0.44, '2 2 3 4 4 3 2 1 0 0 1 2 2:1.5 1:0.5 1:2 2 2 3'),
  cancion('Estrellita, ¿dónde estás?', 0.46, '0 0 4 4 5 5 4:2 3 3 2 2 1 1 0:2 4 4 3 3'),
  cancion('Martinillo', 0.44, '0 1 2 0 0 1 2 0 2 3 4:2 2 3 4:2 4:0.5 5:0.5 4:0.5 3:0.5'),
  cancion('Jingle Bells', 0.36, '2 2 2:2 2 2 2:2 2 4 0:1.5 1:0.5 2:3 3 3 3:1.5 3:0.5 3 2 2'),
  cancion('La cucaracha', 0.5, '0:0.5 0:0.5 0:0.5 3:1.5 5 0:0.5 0:0.5 0:0.5 3:1.5 5:1.5 3 3:0.5 2:0.5 2:0.5 1:0.5 1:0.5 0:2 0:0.5'),
  cancion('El puente de Londres', 0.42, '4:1.5 5:0.5 4 3 2 3 4:2 1 2 3:2 2 3 4:2 4:1.5 5:0.5 4 3 2'),
  cancion('¡Oh, Susana!', 0.42, '0:0.5 1:0.5 2 4 4:1.5 5:0.5 4 2 0:1.5 1:0.5 2 2 1 0 1:2.5 0:0.5 1:0.5 2'),
  cancion('When the Saints', 0.36, '0 2 3 4:3 0 2 3 4:3 0 2 3 4:2 2:2 0:2 2:2 1:3 2 2'),
  cancion('Claro de luna', 0.4, '0 0 0 1 2:2 1:2 0 2 1 1 0:3 0 0 0 1 2:2 1:2 0'),
  cancion('El cancán', 0.52, '0:1.5 1:0.5 3:0.5 2:0.5 1:0.5 4 4 4:0.5 5:0.5 2:0.5 3:0.5 1 1 1:0.5 3:0.5 2:0.5 1:0.5 0'),
  cancion('Mary tenía un corderito', 0.42, '2:1.5 1:0.5 0 1 2 2 2:2 1 1 1:2 2 4 4:2 2:1.5 1:0.5 0 1 2'),
  cancion('En la granja de Pepito', 0.4, '3 3 3 0 1 1 0:2 5 5 4 4 3:2.5 0:0.5 3 3 3 0 1'),
  cancion('Rema en tu barca', 0.5, '0:1.5 0:1.5 0 1:0.5 2:1.5 2 1:0.5 2 3:0.5 4:2 7:0.5 7:0.5 7:0.5 4:0.5 4:0.5 4:0.5 2:0.5 2:0.5'),
];

/** La de prueba y las tres que cuentan, todas distintas. */
export function crearPrograma(semilla: number): Cancion[] {
  const azar = crearAzar(semilla), bolsa = [...CANCIONES];
  return Array.from({ length: 1 + CANCIONES_QUE_CUENTAN }, () => bolsa.splice(Math.floor(azar() * bolsa.length), 1)[0]!);
}

/** Todo lo tocado en una canción, seguido: lámina y milisegundos desde el toque anterior, una y otra vez. */
export type Jugada = number[];
export const anotar = (jugada: Jugada, lamina: number, ms: number): Jugada => [...jugada, lamina, Math.max(0, Math.min(ESPERA * 1000, Math.round(ms)))];

/** De 0 a 1, cuánto se parecen los ratos entre notas a los de la canción. La velocidad la pone quien toca: solo cuenta la proporción. */
export function compasDe(c: Cancion, ratos: number[]): number {
  if (ratos.length < 2) return 0;
  const veces = ratos.map((ms, i) => Math.max(1, ms) / c.figuras[i]!), ritmo = [...veces].sort((a, b) => a - b)[veces.length >> 1]!;
  // Hasta un 25 % de más o de menos ni se nota; al doble o a la mitad, ya es otra figura.
  return veces.reduce((s, v) => s + Math.max(0, Math.min(1, (0.69 - Math.abs(Math.log(v / ritmo))) / 0.47)), 0) / veces.length;
}

export interface Repaso {
  /** De la mejor vuelta: notas seguidas bien tocadas, compás de 0 a 1 y puntos. */
  notas: number; compas: number; puntos: number;
  /** La nota equivocada, si la hay: en qué sitio de la canción y qué lámina se tocó. */
  fallo: { sitio: number; tocada: number } | null;
}

/** Repasa lo tocado vuelta a vuelta: 3 notas, 6, 9… Se queda con la mejor y para en el primer fallo. */
export function repasar(c: Cancion, jugada: Jugada, tramos = TRAMOS): Repaso {
  const mejor: Repaso = { notas: 0, compas: 0, puntos: 0, fallo: null };
  for (let vuelta = 1, i = 0; vuelta <= tramos; vuelta++) {
    const ratos: number[] = [];
    for (let sitio = 0; sitio < vuelta * POR_TRAMO; sitio++, i += 2) {
      if (i + 1 >= jugada.length) return mejor;
      const tocada = jugada[i]!;
      if (tocada !== c.notas[sitio]) return { ...mejor, fallo: { sitio, tocada } };
      if (sitio) ratos.push(jugada[i + 1]!);
      const notas = sitio + 1, compas = compasDe(c, ratos);
      const puntos = notas * PUNTOS_POR_NOTA + Math.round(PUNTOS_DE_COMPAS * compas * notas / NOTAS_POR_CANCION);
      if (puntos >= mejor.puntos) Object.assign(mejor, { notas, compas, puntos });
    }
  }
  return mejor;
}

/** Puntos de la partida: la mejor canción. La de prueba no viene en `jugadas`. */
export const puntuar = (semilla: number, jugadas: Jugada[]): number =>
  crearPrograma(semilla).slice(1).reduce((mejor, c, i) => Math.max(mejor, jugadas[i] ? repasar(c, jugadas[i]).puntos : 0), 0);
