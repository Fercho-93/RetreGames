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
  version: 4,
  nombre: 'Tiro al Barrigón',
  categoria: 'Puntería',
  resumen: 'Clávale un desatascador en el ombligo.',
  instrucciones: [
    'Toca, tira hacia abajo y suelta. Cuanto más bajas, más fuerza y más alto apuntas.',
    'La flecha pesa y cae: de lejos hay que apuntar más arriba.',
    'El viento la arrastra. Mueve el dedo a los lados para compensarlo.',
    'No te lo pienses mucho: si aguantas, te tiembla el pulso.',
    'Son 3 tandas de 3 flechas, cada una más lejos. El ombligo vale 150.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
