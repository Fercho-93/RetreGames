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
  version: 2,
  nombre: 'Gancheros',
  corto: 'Gancheros',
  categoria: 'Pulso',
  frase: 'Baja el tronco sin chocar.',
  instrucciones: [
    'Engancha un extremo y tira de lado.',
    'Mira bien las piedras: luego entra la niebla.',
    'Una de prueba y tres buenas. Vale la mejor.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
