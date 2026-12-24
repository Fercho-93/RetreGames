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
  corto: 'Riego',
  categoria: 'Lógica',
  frase: 'A cada bancal, lo suyo.',
  instrucciones: [
    'Toca las compuertas. El agua se reparte a partes iguales.',
    'Toca la grande para soltarla. Tienes tres sueltas.',
    'Una de prueba y tres que se suman.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
