import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const tonoJuego: Minijuego = {
  id: 'tono',
  version: 2,
  nombre: 'Afinar de Oído',
  corto: 'De oído',
  categoria: 'Oído',
  frase: 'Busca la nota.',
  instrucciones: [
    'Escucha la nota y quédate con ella.',
    'Arrastra para buscarla: arriba, aguda; abajo, grave.',
    'Una de prueba y tres buenas. Vale la mejor.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
