import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const aizkolariJuego: Minijuego = {
  id: 'aizkolari',
  version: 1,
  nombre: 'Aizkolari',
  corto: 'Aizkolari',
  categoria: 'Velocidad',
  frase: 'Parte el tronco.',
  instrucciones: [
    'Cada trazo es un hachazo: más largo, más hondo.',
    'Dos cortes en V sacan la astilla.',
    'Uno de prueba y tres que se suman.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
