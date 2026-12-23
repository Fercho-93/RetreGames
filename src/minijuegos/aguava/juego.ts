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
  categoria: 'Velocidad',
  resumen: 'Lleva el orinal lleno hasta la losa, deprisa y sin derramar.',
  instrucciones: [
    'Arrastra el dedo por donde quieras: el orinal va detrás. Si lo levantas, frena solo.',
    'Arranca y frena poco a poco, más cuanto más corras. La ola va y viene en medio segundo: un frenazo más corto la dispara.',
    'Rodea los baches y no te salgas a la hierba, que frena y empuja.',
    'Déjalo quieto en la losa. Puntúan los segundos que te sobran, por lo que llegue dentro.',
    'La primera es de prueba. Luego tienes tres y cuenta la mejor.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
