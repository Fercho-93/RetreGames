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
  categoria: 'Memoria',
  resumen: 'Dibuja de memoria una sierra que solo has visto a trozos.',
  instrucciones: [
    'Un claro entre las nubes cruza la sierra en 6 segundos. Nunca se ve entera, y solo pasa una vez.',
    'Luego la dibujas con el dedo sobre la nube. La línea sale un poco por encima de la yema.',
    'Si repasas un trozo, lo nuevo sustituye a lo viejo.',
    'Tienes 18 segundos. Si acabas antes, pulsa «Así era».',
    'Tu dibujo se vuelve montaña y se compara con la buena. Una raya vale cero.',
    'La primera, de dos agujas, es de prueba. Luego van cuatro, de 3, 4, 5 y 7, y se suman.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
