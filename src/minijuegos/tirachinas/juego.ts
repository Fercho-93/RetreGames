import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const tirachinasJuego: Minijuego = {
  id: 'tirachinas',
  version: 3,
  nombre: 'Tirachinas',
  corto: 'Tirachinas',
  categoria: 'Puntería',
  frase: 'Revienta los globos.',
  instrucciones: [
    'Arrastra para apuntar. Tira de la goma y suelta.',
    'Varios globos de un tiro dan propina.',
    'Una china de prueba y cinco que se suman. La última, doble.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
