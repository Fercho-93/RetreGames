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
  corto: 'Zahorí',
  categoria: 'Lógica',
  frase: 'Encuentra la olla.',
  instrucciones: [
    'Toca para clavar una vara: dice a cuántos pasos está.',
    'Arrastra la azada adonde se crucen y suelta. Solo se cava una vez.',
    'Uno de prueba y cuatro que se suman.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
