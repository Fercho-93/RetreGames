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
  version: 7,
  nombre: 'Tiro al Barrigón',
  corto: 'Barrigón',
  categoria: 'Puntería',
  frase: 'Dale en el ombligo.',
  instrucciones: [
    'Arrastra para apuntar. Tira de la ventosa y suelta.',
    'El viento la empuja: mira los pétalos.',
    'Una de prueba y tres buenas. Vale la mejor.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
