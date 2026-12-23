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
  version: 4,
  nombre: 'Xilófono',
  categoria: 'Memoria',
  resumen: 'Repite la melodía al xilófono: cada una trae una nota más.',
  instrucciones: [
    'Mira y escucha dónde da la maza, y repítelo tocando las láminas.',
    'Son ocho melodías y todas son nuevas: toca solo la que acaba de sonar. La primera tiene tres notas y cada una trae una más, hasta diez.',
    'Cada nota seguida que aciertes vale 20 puntos, y llevar bien el compás suma hasta 2 más por nota.',
    'Si fallas una nota, o pasas siete segundos sin tocar, te quedas con lo acertado y suena la siguiente.',
    'Antes hay una de prueba, que no cuenta. Las otras ocho se suman.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
