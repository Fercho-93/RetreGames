import { ruido, sonidos, toma, tomar, tono } from '../../nucleo/sonido.ts';
import urlAstilla from './sonidos/astilla.mp3';
import urlCae from './sonidos/cae.mp3';
import urlHachazo from './sonidos/hachazo.mp3';
import urlNudo from './sonidos/nudo.mp3';
import urlPartir from './sonidos/partir.mp3';

const HACHAZO = tomar(urlHachazo, 5, 0.4), NUDO = tomar(urlNudo, 3, 0.3), ASTILLA = tomar(urlAstilla, 4, 0.4), PARTIR = tomar(urlPartir, 1, 0.8), CAE = tomar(urlCae, 3, 0.2);

/** Hachas y maderas de verdad; las fuerzas van de 0 a 1. */
export const suena = {
  aire: (fuerza: number) => sonidos.brazo(fuerza),
  /** Más fuerte, más grave y con más filo; en un nudo, seco. */
  hachazo: (fuerza: number, nudo: boolean) => {
    if (nudo) toma(NUDO, 0.2 + 0.25 * fuerza, 0.9);
    if (toma(HACHAZO, 0.15 + 0.45 * fuerza, 1.2 - 0.28 * fuerza, 3000 + 14000 * fuerza)) return;
    tono('triangle', 420, 160, 0.07, 0.4 * fuerza);
    ruido('lowpass', 2600, 500, 0.06, 0.6 * fuerza);
  },
  /** Cuanto mayor la astilla, más grave. */
  astilla: (tamano: number) => { if (!toma(ASTILLA, 0.16 + 0.24 * tamano, 1.35 - 0.4 * tamano, 20000, 0.03)) ruido('bandpass', 2600, 1400, 0.12, 0.3, 0, 1.4); },
  /** El hacha sale rechinando. */
  sacar: (fuerza: number) => { for (let i = 0; i < 1 + fuerza * 3; i++) toma('crujido', 0.12 + 0.2 * fuerza, 0.75, 20000, i * 0.05); },
  cae: (fuerza: number) => { if (!toma(CAE, 0.05 + 0.13 * fuerza, 0.75 + 0.35 * Math.random())) ruido('bandpass', 1100, 700, 0.03, 0.15 * fuerza, 0, 2); },
  /** Se quiebra y dan en tierra las dos mitades. */
  partir: () => { if (!toma(PARTIR, 0.6)) ruido('lowpass', 1800, 300, 0.45, 0.6); },
  vuelta: () => sonidos.toque(0.4),
};
