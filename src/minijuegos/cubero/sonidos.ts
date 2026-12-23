import { crearBucle, sonidos, toma, tomar, tono } from '../../nucleo/sonido.ts';
import urlLlena from './sonidos/llena.mp3';
import urlManantial from './sonidos/manantial.mp3';
import urlVidrio from './sonidos/vidrio.mp3';

// Todo grabado y CC0: `llena` (R29-25) y `manantial` (WATRFoun), de la USC en archive.org; `vidrio`, de «100 CC0 SFX» de rubberduck.
const VIDRIO = tomar(urlVidrio, 3, 0.6);
/** La nota que canta en la grabación de `llena`, en hercios. */
const CANTA = 620;

export const sonar = {
  /** Unos vidrios que se van y otros que llegan. */
  vidrio: () => { if (!toma(VIDRIO, 0.2, 1, 20000, 0.28)) tono('triangle', 1900, 1850, 0.25, 0.08, 0.28); },
  listo: () => { if (!toma('corcho', 0.2, 1.1)) tono('sine', 420, 900, 0.05, 0.2); },
  resultado: (gana: number) => { if (gana >= 85) sonidos.fanfarria(); else if (gana < 25) sonidos.fallo(); else toma(VIDRIO, 0.22, 1.3); },
};

/** El manantial, siempre detrás, y el agua que llena el vidrio: canta más agudo cuanto menos aire queda encima. */
export function crearAgua() {
  const llena = crearBucle(urlLlena), manantial = crearBucle(urlManantial);
  return {
    /** `cae`: ml por segundo. `nota`: la del aire que queda, en hercios; se estrecha para que la dé un altavoz de móvil. */
    poner(cae: number, nota: number, rebosa: number): void {
      llena.poner(cae < 1 ? 0 : 0.42 * Math.min(1.15, Math.sqrt(cae / 200)), Math.min(2.5, Math.max(0.6, (nota / CANTA) ** 0.75)));
      manantial.poner(0.065 + 0.2 * rebosa, 1 + 0.15 * rebosa, 5000 + 7000 * rebosa);
    },
    cerrar(): void { llena.cerrar(); manantial.cerrar(); },
  };
}
