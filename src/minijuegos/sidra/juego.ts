import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const sidraJuego: Minijuego = {
  id: 'sidra',
  version: 1,
  nombre: 'Escanciar',
  corto: 'Sidra',
  categoria: 'Pulso',
  frase: 'Hasta la raya, ni gota más.',
  instrucciones: [
    'Baja el dedo para echar y muévelo de lado para llevar el vaso.',
    'Suelta para cortar. Que rompa en el borde del vaso.',
    'Uno de prueba y seis que se suman.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
