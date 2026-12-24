import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const cuberoJuego: Minijuego = {
  id: 'cubero',
  version: 2,
  nombre: 'A Ojo de Buen Cubero',
  corto: 'Cubero',
  categoria: 'Cálculo',
  frase: 'Echa la misma agua.',
  instrucciones: [
    'Mantén el dedo y cae agua. Suelta y para.',
    'La misma cantidad, no la misma altura.',
    'Una de prueba y cinco que se suman.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
