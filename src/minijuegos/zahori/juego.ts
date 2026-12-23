import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const zahoriJuego: Minijuego = {
  id: 'zahori',
  version: 1,
  nombre: 'El Zahorí',
  categoria: 'Lógica',
  resumen: 'Clava varas de avellano para saber a cuántos pasos está la olla de monedas, y cava una sola vez.',
  instrucciones: [
    'Arrastra el dedo por donde quieras para mover la vara. Con «Medir» se clava y dice a cuántos pasos está la olla.',
    'Cruza de cabeza lo que dicen las varas. La cuerda del suelo mide diez pasos, con un nudo en cada uno.',
    'Lleva la vara a ese sitio y mantén pulsado «Cavar». Solo se cava una vez por olla: cuanto más cerca, más monedas.',
    'La olla vale 100 los primeros 15 segundos. Luego baja un punto por segundo, hasta 50.',
    'El primer campo es de prueba. Luego hay cuatro y se suman. En los dos últimos hay dos ollas, y cada vara dice la más cercana.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
