import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const galloJuego: Minijuego = {
  id: 'gallo',
  version: 1,
  nombre: 'Soltar un Gallo',
  categoria: 'Oído',
  resumen: 'El gallo canta una nota y tú la clavas de oído.',
  instrucciones: [
    'El gallo canta una nota. Quédate con ella.',
    'Arrastra por la pantalla para buscarla: arriba, más agudo; abajo, más grave. Deprisa la recorres entera; despacio, afinas al detalle.',
    'Al soltar, tu tono sigue sonando un rato para que lo compares con el que recuerdas.',
    'Cuando la tengas, pulsa «¡Ahí!». Tienes 25 segundos; si se acaban, vale el tono que haya.',
    'Puedes pedirle que la repita dos veces, pero cada una te cuesta 10 puntos.',
    'La primera nota es de prueba. Luego tienes tres y vale la mejor.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
