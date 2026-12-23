import { ruido, toma, tomar, tono } from '../../nucleo/sonido.ts';
import urlAzada from './sonidos/azada.mp3';
import urlBota from './sonidos/bota.mp3';
import urlClavar from './sonidos/clavar.mp3';
import urlLata from './sonidos/lata.mp3';
import urlMonedas from './sonidos/monedas.mp3';
import urlOrinal from './sonidos/orinal.mp3';
import urlVibra from './sonidos/vibra.mp3';

const clavar = tomar(urlClavar, 3, 0.45), vibra = tomar(urlVibra, 2, 0.95), azada = tomar(urlAzada, 3, 0.45), monedas = tomar(urlMonedas, 1, 1.7);
/** Las tomas de cada trasto y su volumen. */
const TRASTOS = { bota: [tomar(urlBota, 2, 0.45), 0.9], lata: [tomar(urlLata, 2, 0.7), 0.3], orinal: [tomar(urlOrinal, 1, 1.5), 0.4] } as const;
/** Lo que tarda el trasto en caer al hoyo. */
const CAE = 0.38;

/** Grabados. Mientras llegan, calculados. */
export const suena = {
  /** La punta en la tierra seca y el palo, que se queda temblando. */
  clavar: () => {
    if (toma(clavar, 0.6)) { toma(vibra, 0.1, 1, 9000, 0.02); return; }
    ruido('bandpass', 1900, 700, 0.05, 0.7, 0, 2);
    tono('triangle', 620, 600, 0.5, 0.06, 0.02);
  },
  /** Cada golpe entra más hondo. */
  azada: (n: number) => { if (!toma(azada, 0.36 + 0.05 * n, 1.08 - 0.08 * n)) ruido('bandpass', 1300, 500, 0.12, 0.5 + 0.1 * n); },
  monedas: () => { if (!toma(monedas, 0.35, 1, 20000, 0.1)) for (let i = 0; i < 9; i++) tono('sine', 3200 + (i * 737) % 1900, 3000, 0.12, 0.05, 0.1 + i * 0.06); },
  trasto: (cual: keyof typeof TRASTOS) => {
    const [tomas, volumen] = TRASTOS[cual];
    if (toma(tomas, volumen, 1, 20000, CAE)) return;
    if (cual === 'bota') ruido('lowpass', 900, 300, 0.16, 0.6, CAE); else tono('triangle', cual === 'lata' ? 1700 : 820, 700, 0.3, 0.16, CAE);
  },
};
