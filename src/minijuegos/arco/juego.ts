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
    'Apunta: arrastra el dedo por la pantalla. La mira es a donde miras por encima de la punta, no donde da: cerca cae más arriba y lejos más abajo.',
    'Fuerza: tira de la barra de la derecha y suelta para disparar. Con más fuerza la flecha cae menos, pero tiembla más el pulso.',
    'Espera un segundo a que se asiente el brazo y suelta cuando la mira pase por su sitio. Si tardas mucho, te cansas.',
    'El viento arrastra la flecha, y más si va lenta.',
    'La primera flecha es de prueba. Luego tiras tres y cuenta la mejor. Cada anillo son cien puntos; el centro exacto, 1100.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
