import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const riegoJuego: Minijuego = {
  id: 'riego',
  version: 1,
  nombre: 'El Turno del Agua',
  categoria: 'Lógica',
  resumen: 'Abre y cierra compuertas para que a cada bancal le lleguen sus litros justos, y suelta el agua.',
  instrucciones: [
    'Toca las compuertas de madera para abrirlas o cerrarlas. Todo se prepara en seco.',
    'Cada partidor reparte el agua a partes iguales entre las salidas que tenga abiertas. Donde dos acequias se juntan, se suman.',
    'El cartel de cada bancal dice los litros que quiere, ni uno más ni uno menos. Con «Soltar el agua» se ve qué ha pasado.',
    'Hay tres sueltas por huerta: acertar a la primera vale 200, a la segunda 140 y a la tercera 90, y hasta 100 más por rapidez.',
    'Si no aciertas, algo sacas por los litros bien repartidos. Un partidor con todo cerrado se desborda.',
    'La primera huerta es de prueba. Luego hay tres, cada una con más compuertas, y se suman.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
