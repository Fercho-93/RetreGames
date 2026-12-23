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
  categoria: 'Velocidad',
  resumen: 'Parte el tronco de haya con los menos hachazos y cuanto antes.',
  instrucciones: [
    'Arrastra para elegir dónde pega el hacha y mueve la Inclinación. La línea es el corte: por ahí entra.',
    'Tira de Fuerza y suelta: hachazo. Si vuelves arriba, no pega.',
    'Un corte solo no saca casi nada. Hazle otro contrario: si el filo llega a la franja amarilla, salta la astilla.',
    'Si te pasas, el hacha se clava y cuesta sacarla. Los hachazos fuertes seguidos quitan el aliento.',
    'Los nudos son hierro: rodéalos. Puntúan los hachazos y el tiempo, con 40 segundos por tronco.',
    'El primero es de prueba. Los tres siguientes se suman.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
