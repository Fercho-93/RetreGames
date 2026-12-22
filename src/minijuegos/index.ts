import type { Minijuego } from '../nucleo/contrato.ts';
import { barrigonJuego } from './barrigon/juego.ts';
import { petancaJuego } from './petanca/juego.ts';
import { tirachinasJuego } from './tirachinas/juego.ts';

export const MINIJUEGOS: Minijuego[] = [barrigonJuego, petancaJuego, tirachinasJuego];
