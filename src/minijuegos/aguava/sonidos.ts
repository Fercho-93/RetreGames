import { crearBucle, ruido, toma, tomar, tono } from '../../nucleo/sonido.ts';
import urlDerrame from './sonidos/derrame.mp3';
import urlHierba from './sonidos/hierba.mp3';
import urlPaso from './sonidos/paso.mp3';
import urlPorcelana from './sonidos/porcelana.mp3';
import urlVaiven from './sonidos/vaiven.mp3';

const derrame = tomar(urlDerrame, 4, 0.75), hierba = tomar(urlHierba, 3, 0.5), paso = tomar(urlPaso, 5, 0.4), porcelana = tomar(urlPorcelana, 3, 0.5);

export const suena = {
  /** `k`: de un chorrito a medio orinal. */
  derrame(k: number): void {
    if (toma(derrame, 0.22 + 0.4 * k, 1.25 - 0.3 * k, 6000 + 9000 * k)) return;
    ruido('bandpass', 1900, 700, 0.35, 0.15 + 0.3 * k, 0, 0.8);
  },
  posar(): void {
    if (toma(porcelana, 0.45)) return;
    tono('sine', 2300, 2280, 0.3, 0.12);
    tono('sine', 900, 700, 0.08, 0.2);
  },
  bache(v: number): void {
    if (toma('tierra', 0.15 + Math.min(0.45, 0.6 * v), 0.9)) return;
    ruido('lowpass', 700, 300, 0.12, 0.15 + Math.min(0.4, v));
  },
  /** Una pisada: en la tierra o en la hierba seca. */
  paso(v: number, fuera: boolean): void {
    const f = Math.min(1, v / 0.7);
    if (toma(fuera ? hierba : paso, (fuera ? 0.16 : 0.12) + 0.22 * f, 0.95 + 0.15 * f, 3500 + 6000 * f)) return;
    ruido('bandpass', fuera ? 2600 : 900, fuera ? 1800 : 500, 0.12, 0.05 + 0.1 * f);
  },
};

/** El líquido dentro del orinal: se oye lo deprisa que se mueve la ola, en m/s de borde. */
export function crearOleaje() {
  const agua = crearBucle(urlVaiven);
  return {
    poner(agita: number): void { const k = Math.min(1, agita / 0.25); agua.poner(0.4 * k, 0.85 + 0.3 * k, 1200 + 5000 * k); },
    cerrar: agua.cerrar,
  };
}
