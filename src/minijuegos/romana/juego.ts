import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const romanaJuego: Minijuego = {
  id: 'romana',
  version: 2,
  nombre: 'La Romana',
  corto: 'Romana',
  categoria: 'Cálculo',
  frase: 'Equilibra el peso.',
  instrucciones: [
    'Pesa por lejos: 4 kilos a 3 palmos son 2 a 6.',
    'Mueve el pilón y toca el pasador rojo.',
    'Una de prueba y ocho que se suman.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
