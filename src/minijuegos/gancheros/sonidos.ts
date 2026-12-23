import { crearBucle, ruido, sonidos, toma, tomar, tono } from '../../nucleo/sonido.ts';
import urlGolpe from './sonidos/golpe.mp3';
import urlRio from './sonidos/rio.mp3';

const golpe = tomar(urlGolpe, 3, 0.55);

/** Grabados. Mientras llegan, calculados. */
export const suena = {
  /** El tronco contra la piedra: hueco, y con más agua cuanto más fuerte. */
  golpe: (k: number) => {
    if (toma(golpe, 0.12 + 0.5 * k, 0.9, 2500 + 9000 * k)) { if (k > 0.35) toma('agua', 0.09 * k, 0.8, 9000, 0.04); return; }
    tono('triangle', 300, 170, 0.16, 0.15 + 0.4 * k);
    ruido('bandpass', 900, 400, 0.07, 0.2 + 0.5 * k, 0, 2);
  },
  /** El hierro que se clava en la corteza. */
  gancho: () => { if (!toma('tabla', 0.1, 1.15, 5000)) ruido('bandpass', 1500, 700, 0.04, 0.2, 0, 2); },
  agua: () => { if (!toma('agua', 0.16, 0.85, 9000)) ruido('lowpass', 1800, 500, 0.5, 0.2, 0, 1, 0.08); },
  /** Al cruzar un paso, más alto cuanto mejor. */
  paso: (k: number) => { sonidos.lamina(k > 0.75 ? 1046.5 : k > 0.35 ? 784 : 523.25); },
};

/** El río, siempre de fondo. */
export function crearRumor(): { poner(k: number): void; cerrar(): void } {
  const bucle = crearBucle(urlRio);
  return { poner: k => bucle.poner(0.11 * k, 0.9, 5200), cerrar: bucle.cerrar };
}
