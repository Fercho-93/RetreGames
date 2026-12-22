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
  categoria: 'Oído',
  resumen: 'Suena una nota y tú la encuentras de memoria.',
  instrucciones: [
    'Suena una nota. Quédate con ella.',
    'Arrastra por la escena para buscarla: arriba, más agudo; abajo, más grave.',
    'Con la rueda de abajo la ajustas al detalle.',
    'Cuando la tengas, pulsa «¡Ahí!». Tienes 25 segundos; si se acaban, vale el tono que haya.',
    'Puedes volver a oírla una vez, por 10 puntos.',
    'La primera nota es de prueba. Luego tienes tres y vale la mejor.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
