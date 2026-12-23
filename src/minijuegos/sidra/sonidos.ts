import { crearBucle, ruido, sonidos, toma, tomar, tono } from '../../nucleo/sonido.ts';
import urlFondo from './sonidos/fondo.mp3';
import urlGluglu from './sonidos/gluglu.mp3';
import urlVaso from './sonidos/vaso.mp3';
import urlVidrio from './sonidos/vidrio.mp3';

const GLUGLU = tomar(urlGluglu, 4, 0.35), TINTINEO = tomar(urlVaso, 3, 0.5);

export const sonar = {
  corcho: () => { if (!toma('corcho', 0.2, 1.1)) tono('sine', 420, 900, 0.05, 0.2); },
  gluglu: (lleno: number) => { if (!toma(GLUGLU, 0.1 + 0.25 * lleno)) tono('sine', 330, 520, 0.09, 0.12); },
  /** Un vaso que se va y otro que llega. */
  vaso: () => { if (!toma(TINTINEO, 0.22, 1, 20000, 0.2)) tono('triangle', 2300, 2250, 0.25, 0.08, 0.2); },
  resultado: (gana: number) => { if (gana >= 85) sonidos.fanfarria(); else if (gana < 30) sonidos.fallo(); else toma(TINTINEO, 0.2, 1.2) || ruido('highpass', 3000, 3000, 0.04, 0.1); },
};

/** El chorro: seco y con chispa cuando rompe en el vidrio, hondo cuando cae en la sidra. Al llenarse el vaso, más agudo. */
export function crearChorro() {
  const vidrio = crearBucle(urlVidrio), fondo = crearBucle(urlFondo);
  return {
    /** `caudal`: 1 es un chorro normal. */
    poner(caudal: number, rompe: number, en: 'pared' | 'sidra' | 'hierba', lleno: number): void {
      const v = Math.sqrt(caudal), fuera = en === 'hierba', sube = 0.9 + 0.3 * Math.min(1.4, lleno);
      vidrio.poner(fuera ? 0.12 * v : v * (0.05 + 0.32 * rompe), fuera ? 0.7 : 0.95 + 0.1 * lleno, fuera ? 1800 : 12000);
      fondo.poner(fuera ? 0 : v * (en === 'sidra' ? 0.32 : 0.1) * (1 - 0.6 * rompe), sube, 9000);
    },
    cerrar(): void { vidrio.cerrar(); fondo.cerrar(); },
  };
}
