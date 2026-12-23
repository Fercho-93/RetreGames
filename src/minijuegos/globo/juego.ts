import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const globoJuego: Minijuego = {
  id: 'globo',
  version: 1,
  nombre: 'El Globo Pedorro',
  categoria: 'Pulso',
  resumen: 'Pasa el globo por los aros a base de pedos y pósalo en la paca.',
  instrucciones: [
    'El pulgar derecho abre la boquilla: sube el pomo hasta la raya y el globo flota. Más arriba, sube. Si sueltas, se cierra y cae.',
    'El izquierdo lo gira hacia donde quieras ir. Si lo sueltas, vuelve a empujar recto hacia arriba.',
    'Pasa por los cinco aros, en el orden que quieras: cuanto más centrado, más vale cada uno.',
    'Pósalo en la paca de paja y suelta. En el centro y con aire de sobra, los aros valen hasta el doble.',
    'Conforme se vacía va más ligero y más nervioso.',
    'La primera es de prueba. Luego tienes tres y cuenta la mejor.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
