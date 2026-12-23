import { crearBucle, sonidos, toma, tono } from '../../nucleo/sonido.ts';
import urlPedo from './sonidos/pedo.mp3';
import urlPetardeo from './sonidos/petardeo.mp3';
import { ABRE, LLENO, presion, queda } from './reglas.ts';

/** Un aro, una nota: la escala sube con cada uno. */
const ESCALA = [523.25, 587.33, 659.26, 783.99, 1046.5];

export const suena = {
  aro: (cual: number) => { sonidos.lamina(ESCALA[cual]!); },
  /** Goma llena de aire contra la paja o contra la tierra. */
  bote: (golpe: number, paja: boolean) => {
    const f = Math.min(1, golpe / 1.5);
    if (toma('lona', 0.08 + 0.3 * f, paja ? 1.1 : 0.8, 1500 + 5000 * f)) toma(paja ? 'arena' : 'goma', 0.05 + 0.1 * f, 1.3);
    else tono('sine', 190, 90, 0.12, 0.1 + 0.2 * f);
  },
  /** Tres soplidos y la goma que cede. */
  hinchar: () => { for (let i = 0; i < 3; i++) toma('goma', 0.05 + 0.015 * i, 0.8 + 0.2 * i, 20000, i * 0.13); },
  /** El último coletazo, ya vacío. */
  seco: () => { toma('gomazo', 0.12, 1.25); },
};

/** El pedo: más fuerte cuanto más aire sale y más agudo cuanto más aprieta la goma. Casi cerrado, o con el último aire, petardea. */
export function crearPedo() {
  const pedo = crearBucle(urlPedo), petardeo = crearBucle(urlPetardeo);
  return {
    /** `v`: el aire de dentro · `mm`: lo que abre la boquilla · `vacio`: los segundos que hace que se quedó seco. */
    poner(v: number, mm: number, vacio: number): void {
      // El hilillo del final, mientras cae.
      if (vacio && vacio < 1) { pedo.poner(0); petardeo.poner(0.26 * (1 - vacio), 0.9 - 0.45 * vacio, 3500); return; }
      const p = presion(v) / presion(LLENO), abre = mm / ABRE, sale = abre * Math.sqrt(p);
      if (sale < 0.01) { pedo.poner(0); petardeo.poner(0); return; }
      const s = performance.now() / 1000, tiembla = Math.sin(s * 23) + Math.sin(s * 37.3) + Math.sin(s * 9.1), flojo = Math.max(0, 1 - queda(v) / 0.07, 1 - abre / 0.35);
      const ritmo = (0.62 + 0.95 * abre + 1.2 * (p - 1)) * (1 + (0.012 + 0.03 * abre) * tiembla), fuerte = 0.09 + 0.23 * Math.sqrt(sale);
      pedo.poner(fuerte * Math.max(0, 1 - flojo * 1.1) * (1 + 0.09 * tiembla), ritmo, 1800 + 9000 * sale);
      petardeo.poner(fuerte * Math.min(1, 0.18 + flojo), 0.7 + 0.9 * p * (0.4 + abre), 2500 + 8000 * sale);
    },
    cerrar(): void { pedo.cerrar(); petardeo.cerrar(); },
  };
}
