import type { Minijuego } from '../nucleo/contrato.ts';
import { aguavaJuego } from './aguava/juego.ts';
import { aizkolariJuego } from './aizkolari/juego.ts';
import { barrigonJuego } from './barrigon/juego.ts';
import { cuberoJuego } from './cubero/juego.ts';
import { gancherosJuego } from './gancheros/juego.ts';
import { globoJuego } from './globo/juego.ts';
import { meadaJuego } from './meada/juego.ts';
import { perfilJuego } from './perfil/juego.ts';
import { petancaJuego } from './petanca/juego.ts';
import { riegoJuego } from './riego/juego.ts';
import { romanaJuego } from './romana/juego.ts';
import { sidraJuego } from './sidra/juego.ts';
import { tirachinasJuego } from './tirachinas/juego.ts';
import { tonoJuego } from './tono/juego.ts';
import { xilofonoJuego } from './xilofono/juego.ts';
import { zahoriJuego } from './zahori/juego.ts';

/** Por categorías, como salen en la portada. */
export const MINIJUEGOS: Minijuego[] = [
  barrigonJuego, petancaJuego, tirachinasJuego,
  sidraJuego, globoJuego, gancherosJuego, meadaJuego,
  aguavaJuego, aizkolariJuego,
  xilofonoJuego, perfilJuego, tonoJuego,
  romanaJuego, cuberoJuego,
  zahoriJuego, riegoJuego,
];
