import { crearBucle, ruido, sonidos } from '../../nucleo/sonido.ts';
import urlChorro from './sonidos/chorro.mp3';
import urlSiseo from './sonidos/siseo.mp3';

export const sonar = {
  /** Una racha que se lleva la obra y deja la nieve lisa. */
  cambia: () => ruido('bandpass', 700, 1500, 0.55, 0.12, 0, 0.8, 0.3),
  resultado: (gana: number) => { if (gana >= 75) sonidos.fanfarria(); else if (gana < 20) sonidos.fallo(); },
  muestra: (puntos: number) => { if (puntos >= 180) sonidos.fanfarria(); },
};

/** El chorro: siseo en la nieve virgen, y más sordo según ahonda el surco. */
export function crearChorro() {
  const chorro = crearBucle(urlChorro), siseo = crearBucle(urlSiseo);
  return {
    /** `caudal`: 1 es un chorro a media presión. `hondo`: centímetros del surco donde cae. */
    poner(caudal: number, hondo: number, grifo: number): void {
      const v = Math.sqrt(Math.min(2, caudal)), k = Math.min(1, hondo / 4);
      chorro.poner(0.26 * v, 0.92 + 0.14 * grifo - 0.1 * k, 4200 - 2000 * k);
      siseo.poner(0.09 * v * (1 - 0.75 * k), 1, 7000);
    },
    cerrar(): void { chorro.cerrar(); siseo.cerrar(); },
  };
}
