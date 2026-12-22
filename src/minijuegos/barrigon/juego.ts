import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

// Las láminas pesan: se descargan y se montan aparte, y se guardan para que «Otra vez» sea inmediato.
let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const barrigonJuego: Minijuego = {
  id: 'barrigon',
  version: 5,
  nombre: 'Tiro al Barrigón',
  categoria: 'Puntería',
  resumen: 'Clávale un desatascador en el ombligo.',
  instrucciones: [
    'Apunta: arrastra el dedo por la pantalla. Lo que marques se queda puesto.',
    'Altura: a la izquierda. Agachado tiembla menos el pulso; de pie, el tiro sale más recto.',
    'Fuerza: tira de la barra de la derecha y suelta para disparar. A tope vuela más tensa, pero tiembla más.',
    'El viento arrastra la flecha, y más si va alta o lenta.',
    'Son 3 tandas de 3 flechas, cada una más lejos. El ombligo vale 150.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
