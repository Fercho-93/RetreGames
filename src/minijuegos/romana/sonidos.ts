import { ruido, toma, tomar, tono } from '../../nucleo/sonido.ts';
import urlChirrido from './sonidos/chirrido.mp3';
import urlMelon from './sonidos/melon.mp3';
import urlMuesca from './sonidos/muesca.mp3';
import urlPasador from './sonidos/pasador.mp3';
import urlTope from './sonidos/tope.mp3';

const MUESCA = tomar(urlMuesca, 5, 0.2), TOPE = tomar(urlTope, 4, 0.5), PASADOR = tomar(urlPasador, 2, 0.45), CHIRRIDO = tomar(urlChirrido, 4, 0.65), MELON = tomar(urlMelon, 3, 0.45);

/** Grabados de verdad, como los del núcleo; `fuerza` va de 0 a 1. */
export const suena = {
  /** El pilón cae en una muesca. */
  muesca: () => { if (!toma(MUESCA, 0.07, 0.85)) ruido('bandpass', 2400, 1700, 0.025, 0.2, 0, 4); },
  /** El pasador sale de un tirón. */
  pasador: () => { if (!toma(PASADOR, 0.24)) tono('triangle', 1900, 1750, 0.16, 0.12); },
  /** El hierro da en el tope: flojo, además de sonar menos, suena más apagado. */
  tope: (fuerza: number) => {
    if (toma(TOPE, 0.04 + 0.2 * fuerza, 0.8, 1800 + 9000 * fuerza)) return;
    tono('triangle', 1100, 1000, 0.18, 0.25 * fuerza);
    ruido('bandpass', 2000, 900, 0.06, 0.6 * fuerza, 0, 1.5);
  },
  /** El cuchillo rechina en cada vuelta del vaivén. */
  chirrido: (fuerza: number) => { if (!toma(CHIRRIDO, 0.1 * fuerza, 0.6 + 0.15 * fuerza)) tono('triangle', 1900, 1600, 0.2, 0.03 * fuerza); },
  /** Mimbre: unos cuantos crujidos menudos, mal repartidos. */
  mimbre: (fuerza: number) => { for (let i = 0; i < 4; i++) toma('crujido', 0.18 * fuerza * (0.5 + Math.random() / 2), 1.25, 20000, i * 0.07 + Math.random() * 0.05); },
  melon: (fuerza: number) => {
    if (toma(MELON, 0.12 + 0.6 * fuerza, 1.15 - 0.25 * fuerza, 1500 + 9000 * fuerza)) return;
    tono('sine', 330, 120, 0.12, 0.3 * fuerza);
    ruido('lowpass', 1400, 300, 0.07, 0.4 * fuerza);
  },
};
