import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const petancaJuego: Minijuego = {
  id: 'petanca',
  version: 3,
  nombre: 'Petanca',
  corto: 'Petanca',
  categoria: 'Puntería',
  frase: 'Arrímala al boliche.',
  instrucciones: [
    'Apunta con el dedo. Tira de la bola hacia ti y suelta.',
    'En la arena se clava; en la tierra corre.',
    'Una de prueba y tres buenas. Vale la mejor.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
