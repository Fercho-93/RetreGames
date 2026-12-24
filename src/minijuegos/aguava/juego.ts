import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const aguavaJuego: Minijuego = {
  id: 'aguava',
  version: 1,
  nombre: '¡Agua Va!',
  corto: '¡Agua va!',
  categoria: 'Velocidad',
  frase: 'Corre sin derramar.',
  instrucciones: [
    'Arrastra: el orinal va detrás del dedo.',
    'Los tirones hacen ola, y la ola se sale.',
    'Una de prueba y tres buenas. Vale la mejor.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
