import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const perfilJuego: Minijuego = {
  id: 'perfil',
  version: 1,
  nombre: 'El Perfil',
  corto: 'El perfil',
  categoria: 'Memoria',
  frase: 'Mira la sierra y dibújala.',
  instrucciones: [
    'Fíjate en la sierra: solo se ve a trozos.',
    'Luego dibújala con el dedo, de memoria.',
    'Una de prueba y cuatro que se suman.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
