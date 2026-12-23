import type { Minijuego } from '../../nucleo/contrato.ts';
import { PUNTOS_MAXIMOS } from './reglas.ts';

let modulo: typeof import('./partida.ts') | null = null;
let cargando: Promise<void> | null = null;

async function cargar(): Promise<void> {
  const m = await import('./partida.ts');
  await m.montar();
  modulo = m;
}

export const romanaJuego: Minijuego = {
  id: 'romana',
  version: 1,
  nombre: 'La Romana',
  categoria: 'Cálculo',
  resumen: 'Pon el pilón donde equilibre la fruta. A ojo o con la cuenta.',
  instrucciones: [
    'Cada cosa tira lo que pesa por lo lejos que cuelga: 4 kilos a 3 palmos tiran como 2 kilos a 6.',
    'Arrastra el pilón por el brazo hasta donde equilibre. Si vas despacio, afina.',
    'Suelta el freno. Solo se suelta una vez.',
    'Tienes 18 segundos por pesada: si clavas el sitio, la rapidez da hasta 25 puntos más.',
    'La primera es de prueba. Las ocho siguientes se suman.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
