import { crearBucle, ruido, toma, tomar, tono } from '../../nucleo/sonido.ts';
import urlAbre from './sonidos/abre.mp3';
import urlCierra from './sonidos/cierra.mp3';
import urlCorre from './sonidos/corre.mp3';
import urlMadre from './sonidos/madre.mp3';

const abre = tomar(urlAbre, 2, 0.5), cierra = tomar(urlCierra, 3, 0.45), madre = tomar(urlMadre, 1, 0.9);

export const crearCorriente = () => crearBucle(urlCorre);

/** Grabados. Mientras llegan, calculados. */
export const suena = {
  /** La tabla roza al subir y topa; al bajar, golpea en el fondo. */
  compuerta: (sube: boolean) => {
    if (toma(sube ? abre : cierra, sube ? 0.4 : 0.55)) return;
    if (sube) ruido('bandpass', 700, 1500, 0.16, 0.25, 0, 1.5, 0.05);
    ruido('bandpass', 1400, 500, 0.06, 0.6, sube ? 0.15 : 0.05, 2);
  },
  /** La compuerta grande y, detrás, la tromba. */
  madre: () => {
    if (!toma(madre, 0.6)) ruido('bandpass', 420, 1100, 0.5, 0.4, 0, 1.5, 0.1);
    if (!toma('agua', 0.22, 0.8, 20000, 0.15)) ruido('bandpass', 1200, 500, 0.6, 0.3, 0.15, 0.8, 0.05);
  },
  /** El bancal que se ahoga hace glu, glu. */
  ahoga: () => { for (const [i, f] of [430, 520, 380, 470].entries()) tono('sine', f, f * 1.7, 0.09, 0.16, 0.05 + i * 0.13); },
  /** La tierra que se agrieta. */
  agrieta: () => { for (let i = 0; i < 6; i++) if (!toma('rodar', 0.13, 1.25, 20000, i * 0.07)) ruido('bandpass', 2600 - 200 * i, 1400, 0.03, 0.3, i * 0.07, 3); },
};
