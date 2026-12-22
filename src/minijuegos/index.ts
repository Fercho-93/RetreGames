import type { Minijuego } from '../nucleo/contrato.ts';
import { arcoJuego } from './arco/juego.ts';
import { petancaJuego } from './petanca/juego.ts';
import { tirachinasJuego } from './tirachinas/juego.ts';
import { tonoJuego } from './tono/juego.ts';
import { xilofonoJuego } from './xilofono/juego.ts';

export const MINIJUEGOS: Minijuego[] = [arcoJuego, petancaJuego, tirachinasJuego, xilofonoJuego, tonoJuego];
