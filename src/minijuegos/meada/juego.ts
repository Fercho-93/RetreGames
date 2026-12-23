import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const meadaJuego: Minijuego = {
  id: 'meada',
  version: 1,
  nombre: 'Meada en la Nieve',
  categoria: 'Pulso',
  resumen: 'Nieve virgen, 300 ml y un dibujo por firmar.',
  instrucciones: [
    'Se juega con los dos pulgares: el de la izquierda dirige y el de la derecha aprieta. Mientras aprietas, sale; al soltar, se corta.',
    'Aprieta más y llegará más lejos. Tarda medio segundo en caer y el viento se lo lleva: adelántate.',
    'Repasa los puntos sin salirte y sin parar mucho: hay 300 ml, y al final el chorro se acorta.',
    'Con el chorro cortado puedes mover el aro por la nieve y seguir en otro sitio, pero aguantas 6 segundos en total.',
    'Cada dibujo vale 100: lo que pintes del trazo, menos lo que caiga fuera. Antes hay uno de prueba, que no cuenta. Los otros tres se suman.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
