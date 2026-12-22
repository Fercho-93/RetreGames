import type { Minijuego } from '../nucleo/contrato.ts';
import { barrigonJuego } from './barrigon/juego.ts';
import { galloJuego } from './gallo/juego.ts';
import { petancaJuego } from './petanca/juego.ts';
import { tirachinasJuego } from './tirachinas/juego.ts';
import { xilofonoJuego } from './xilofono/juego.ts';

export const MINIJUEGOS: Minijuego[] = [barrigonJuego, petancaJuego, tirachinasJuego, xilofonoJuego, galloJuego];
