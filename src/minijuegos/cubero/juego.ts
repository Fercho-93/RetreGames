import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const cuberoJuego: Minijuego = {
  id: 'cubero',
  version: 1,
  nombre: 'A Ojo de Buen Cubero',
  categoria: 'Cálculo',
  resumen: 'La misma agua en otro vidrio. A ojo, que engaña.',
  instrucciones: [
    'El vidrio de la izquierda ya tiene agua. Echa la misma cantidad en el tuyo, que es de otra forma. La escala es la misma.',
    'Desliza hacia la derecha para meter la teja en el agua: cuanto más adentro, más cae. Al soltar se aparta, pero lo que lleva encima aún cae.',
    'El agua no se puede quitar. Si te quedas corto, echa otro poco y pulsa «¡Listo!». Tienes 15 segundos desde que cae la primera.',
    'Cada ronda vale 100 con un 1 % de error o menos. Con un 5 % son 75; con un 10 %, 52; con un 20 %, 25.',
    'Antes hay una de prueba, que no cuenta. Las otras cinco se suman.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
