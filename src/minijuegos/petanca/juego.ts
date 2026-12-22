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
  categoria: 'Puntería',
  resumen: 'Arrima la bola al boliche: rodando, a media altura o por alto.',
  instrucciones: [
    'Apunta: arrastra el dedo por la pantalla. Rasa rueda mucho; bombeada cae y se para antes.',
    'Fuerza: tira de la barra de la derecha y suelta para lanzar. Al frenar el dedo, afina. Cuanto más fuerte, más se mueve el pulso.',
    'Retroceso: a la izquierda. Un golpe de muñeca que frena la bola al caer.',
    'Mira el suelo: en tierra dura corre, en arena se clava y en gravilla hay que saltar las piedras. La caída se la lleva hacia su lado.',
    'La primera bola es de prueba. Luego tiras tres y cuenta la mejor. Pegada al boliche, 100; a un palmo, 60.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  preparar: () => (cargando ??= cargar().catch(e => { cargando = null; throw e; })),
  jugar: (caja, opciones) => modulo!.jugar(caja, opciones),
};
