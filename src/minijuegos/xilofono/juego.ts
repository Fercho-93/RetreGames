import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const xilofonoJuego: Minijuego = {
  id: 'xilofono',
  version: 3,
  nombre: 'Xilófono',
  categoria: 'Memoria',
  resumen: 'Repite la canción al xilófono, cada vez más larga.',
  instrucciones: [
    'Mira y escucha dónde da la maza, y repítelo tocando las láminas.',
    'Luego suena otro trozo. Toca todo desde el principio: lo de antes y lo nuevo. Y así hasta dieciocho notas.',
    'Cada nota que recuerdes seguida vale 50 puntos. Llevar el compás de la canción suma hasta 100 más.',
    'La canción acaba con el primer fallo, o si pasas siete segundos sin tocar.',
    'La primera canción es corta y de prueba. Luego tienes tres y vale la mejor.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
