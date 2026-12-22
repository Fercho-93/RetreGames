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

export const arcoJuego: Minijuego = {
  id: 'arco',
  version: 2,
  nombre: 'Tiro con Arco',
  categoria: 'Puntería',
  resumen: 'Tres flechas a una diana de paja, a treinta, cuarenta o cincuenta metros.',
  instrucciones: [
    'Apunta: arrastra por la pantalla. La mira es hacia donde miras por encima de la punta. Cerca, la flecha da más arriba; lejos, más abajo.',
    'Fuerza: tira de la barra de la derecha y suelta. A más fuerza, menos caída y peor pulso.',
    'El brazo tarda un segundo en asentarse, y a los pocos segundos se cansa.',
    'El viento se lleva la flecha, sobre todo si va lenta.',
    'Una flecha de prueba y tres que cuentan: vale la mejor. Cada anillo son cien puntos, y el centro, 1100.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
