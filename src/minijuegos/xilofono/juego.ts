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
  corto: 'Xilófono',
  categoria: 'Memoria',
  frase: 'Repite la melodía.',
  instrucciones: [
    'Mira, escucha y repítela en las láminas.',
    'Cada una trae una nota más.',
    'Una de prueba y ocho que se suman.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
