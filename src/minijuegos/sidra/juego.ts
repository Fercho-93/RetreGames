import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const sidraJuego: Minijuego = {
  id: 'sidra',
  version: 1,
  nombre: 'Escanciar',
  categoria: 'Pulso',
  resumen: 'Botella arriba, vaso abajo y un chorro que romper en el borde.',
  instrucciones: [
    'Se juega con los dos pulgares: el de la izquierda inclina la botella y el de la derecha lleva el vaso.',
    'Echa 100 ml, hasta la raya. Al soltar la botella se corta, pero lo que va por el aire también cae: suelta antes.',
    'Que el chorro rompa en el borde derecho del vaso, no en el fondo ni en la hierba. La brisa lo mueve, y según se vacía la botella hay que inclinarla más.',
    'Cada culín vale 100: 60 por la cantidad, que se acaban si te equivocas en 50 ml, y 40 por lo que rompa en el borde.',
    'Antes hay uno de prueba, que no cuenta. Los otros seis se suman.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
