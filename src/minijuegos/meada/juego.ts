import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const meadaJuego: Minijuego = {
  id: 'meada',
  version: 1,
  nombre: 'Meada en la Nieve',
  corto: 'Meada',
  categoria: 'Pulso',
  frase: 'Repasa el dibujo.',
  instrucciones: [
    'Repasa el dibujo con el dedo. Al soltar, se corta.',
    'El chorro tarda en caer y la vejiga se acaba.',
    'Uno de prueba y tres que se suman.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
