import { crearAzar } from '../nucleo/azar.ts';

// Sonidos calculados muestra a muestra: la madera de las láminas. Son funciones puras que devuelven `hz` muestras por segundo, con pico 1.
// Siempre salen iguales, no pesan nada y suenan sin conexión.

const VUELTA = Math.PI * 2;
const suave = (n: number) => { const x = Math.max(0, Math.min(1, n)); return x * x * (3 - 2 * x); };
const crearRuido = (semilla: number) => { const azar = crearAzar(semilla); return () => azar() * 2 - 1; };

/** Una frecuencia que resuena: lo que deja pasar una caja de madera. */
function resonar(centro: number, ancho: number, hz: number): (x: number) => number {
  const r = Math.exp(-Math.PI * ancho / hz), a = 2 * r * Math.cos(VUELTA * centro / hz), b = r * r, g = (1 - b) * Math.sin(VUELTA * centro / hz);
  let y1 = 0, y2 = 0;
  return x => { const y = g * x + a * y1 - b * y2; y2 = y1; y1 = y; return y; };
}

/** Pico a 1 y el final fundido, para que nada chasque. */
function rematar(s: Float32Array, hz: number, cola: number): Float32Array {
  const n = Math.round(cola * hz);
  let pico = 1e-6;
  for (let i = 0; i < s.length; i++) { s[i]! *= suave((s.length - 1 - i) / n); pico = Math.max(pico, Math.abs(s[i]!)); }
  for (let i = 0; i < s.length; i++) s[i]! /= pico;
  return s;
}

/**
 * Una lámina de palosanto con su tubo debajo. La madera, vaciada por el centro, da la nota, otra dos octavas más arriba y alguna aún más
 * alta, cada una con su propia caída: las altas duran lo que el golpe, y queda sonando casi solo la nota.
 */
export function lamina(nota: number, hz: number): Float32Array {
  const agudo = 523.25 / nota, s = new Float32Array(Math.round(hz * 1.35 * agudo ** 0.4)), ruido = crearRuido(9);
  // La maza de goma está un instante apoyada y se come lo más agudo.
  const maza = (f: number) => 1 / (1 + (f / 3600) ** 2);
  for (const [veces, vol, cae] of [[1, 1, 1.15 * agudo ** 0.7], [3.98, 0.34, 0.24 * agudo ** 0.5], [9.2, 0.16, 0.075], [16.2, 0.06, 0.035]] as const) {
    const f = nota * veces, k = VUELTA * f / hz, c = Math.exp(-6.91 / (cae * hz));
    if (f > hz * 0.4) continue;
    // El tubo tarda un poco en llenarse: la nota florece justo después del golpe.
    for (let i = 0, g = vol * maza(f); i < s.length; i++, g *= c) s[i]! += Math.sin(k * i) * g * (veces === 1 ? 1 - 0.4 * Math.exp(-i / hz / 0.016) : 1);
  }
  // El toc: goma contra madera y el bastidor que lo acusa.
  const toc = resonar(780, 520, hz), hueco = VUELTA * 196 / hz, fin = Math.round(hz * 0.12);
  for (let i = 0; i < fin; i++) { const t = i / hz; s[i]! += toc(ruido() * Math.exp(-t / 0.005) * suave(t / 0.0008)) * 2.2 + Math.sin(hueco * i) * 0.16 * Math.exp(-t / 0.018); }
  return rematar(s, hz, 0.12);
}
