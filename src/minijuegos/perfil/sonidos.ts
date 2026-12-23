import { crearBucle, ruido, toma, tomar } from '../../nucleo/sonido.ts';
import urlLapiz from './sonidos/lapiz.mp3';
import urlPiedra from './sonidos/piedra.mp3';
import urlViento from './sonidos/viento.mp3';

const PIEDRA = tomar(urlPiedra, 2, 0.75);

export function crearSonidos() {
  const viento = crearBucle(urlViento), lapiz = crearBucle(urlLapiz);
  let prisa = 0;
  return {
    /** El que mueve las nubes. `fuerza`: 1 es una racha. */
    viento: (fuerza: number) => viento.poner(0.3 * fuerza, 0.8 + 0.3 * fuerza, 900 + 5000 * fuerza),
    /** El roce del trazo, a la velocidad de la punta, en puntos por segundo. */
    lapiz(corre: number): void {
      prisa += (Math.min(1, corre / 700) - prisa) * 0.35;
      lapiz.poner(prisa < 0.02 ? 0 : 0.05 + 0.2 * prisa, 0.75 + 0.45 * prisa, 3500 + 7000 * prisa);
    },
    /** Una montaña que se planta en su sitio, dentro de `retraso` segundos. */
    monte(volumen: number, retraso = 0): void { if (!toma(PIEDRA, volumen, 0.9 + Math.random() * 0.15, 20000, retraso)) ruido('lowpass', 1400, 400, 0.3, volumen, retraso); },
    cerrar(): void { viento.cerrar(); lapiz.cerrar(); },
  };
}
