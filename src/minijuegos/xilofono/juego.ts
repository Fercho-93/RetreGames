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
  version: 1,
  nombre: 'La Cabra Maestra',
  categoria: 'Memoria',
  resumen: 'Repite la canción al xilófono, cada vez más larga.',
  instrucciones: [
    'Escucha tres notas y repítelas tocando las láminas.',
    'Luego suenan otras tres. Toca todo desde el principio: las de antes y las nuevas. Y así hasta dieciocho.',
    'Cada nota que recuerdes seguida vale 5 puntos. Llevar el compás de la canción suma hasta 10 más.',
    'La canción acaba con el primer fallo, o si pasas siete segundos sin tocar.',
    'La primera canción es corta y de prueba. Luego tienes tres y vale la mejor.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
