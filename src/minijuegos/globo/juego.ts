import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const globoJuego: Minijuego = {
  id: 'globo',
  version: 1,
  nombre: 'El Globo Pedorro',
  corto: 'Globo',
  categoria: 'Pulso',
  frase: 'Cinco aros y a la paca.',
  instrucciones: [
    'Mantén el dedo para flotar y arrastra hacia donde quieras ir.',
    'Pasa por los aros y suéltalo sobre la paca.',
    'Una de prueba y tres buenas. Vale la mejor.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
