import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

// El 3D pesa: se descarga y se monta aparte, y se guarda para que «Otra vez» sea inmediato.
let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const barrigonJuego: Minijuego = {
  id: 'barrigon',
  version: 3,
  nombre: 'Tiro al Barrigón',
  categoria: 'Puntería',
  resumen: 'Clávale un desatascador en el ombligo.',
  instrucciones: [
    'Arrastra para apuntar. Luego tira de la barra de fuerza y suelta; para anular, vuelve a subirla.',
    'La flecha pesa y cae: más lejos o más flojo pide más inclinación. El viento la arrastra: mira la cinta del arco.',
    'Con mucha fuerza o si aguantas demasiado, tiembla el brazo. Si llega floja o muy torcida, rebota y vale la mitad.',
    'Son 3 tandas de 3 tiros. En cada una no cambian ni la distancia ni el viento: corrige. El ombligo vale 150.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
