import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const tirachinasJuego: Minijuego = {
  id: 'tirachinas',
  version: 1,
  nombre: 'Guerra de Azoteas',
  categoria: 'Puntería',
  resumen: 'Revienta con el tirachinas los globos de agua del vecino.',
  instrucciones: [
    'Apunta: arrastra el dedo por la pantalla.',
    'Dispara: tira de la barra de la derecha y suelta. Con más goma va más recto, pero tiembla el pulso.',
    'Cada globo lleva escrito lo que vale. Si revientas varios de un tiro, 20 más por cada uno de propina.',
    'Los globos se mecen, el vecino pasea y la ropa tendida frena las chinas. Si fallas, te contesta.',
    'La primera china es de prueba. Luego tienes cinco y se suman todas. La última vale el doble.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
