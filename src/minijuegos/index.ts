import type { Minijuego } from '../nucleo/contrato.ts';
import { aguavaJuego } from './aguava/juego.ts';
import { romanaJuego } from './romana/juego.ts';
import { zahoriJuego } from './zahori/juego.ts';
import { sidraJuego } from './sidra/juego.ts';
import { barrigonJuego } from './barrigon/juego.ts';
import { petancaJuego } from './petanca/juego.ts';
import { tirachinasJuego } from './tirachinas/juego.ts';
import { tonoJuego } from './tono/juego.ts';
import { xilofonoJuego } from './xilofono/juego.ts';

export const MINIJUEGOS: Minijuego[] = [barrigonJuego, petancaJuego, tirachinasJuego, xilofonoJuego, tonoJuego, aguavaJuego, romanaJuego, zahoriJuego, sidraJuego];
