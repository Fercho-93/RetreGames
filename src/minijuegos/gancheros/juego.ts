import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const gancherosJuego: Minijuego = {
  id: 'gancheros',
  version: 1,
  nombre: 'Gancheros',
  categoria: 'Pulso',
  resumen: 'Baja el tronco por el río a ganchazos, y a ciegas por la niebla.',
  instrucciones: [
    'El río lleva el tronco. Tú tienes dos ganchos, uno por pulgar: uno empuja de lado la cola y el otro, la punta.',
    'Los dos hacia el mismo lado lo corren. Uno contra otro, lo giran.',
    'Pasa entre las piedras centrado y enfilado. El tronco pesa: empuja antes de llegar y frénalo con el empujón contrario.',
    'Antes de soltarlo, mira bien el río: luego entra la niebla y tapa dos pasos, que valen el doble.',
    'La primera es de prueba. Luego tienes tres y cuenta la mejor.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
