import { crearAzar } from '../nucleo/azar.ts';

// Sonidos calculados muestra a muestra: madera, cabra y gallinas. Son funciones puras que devuelven `hz` muestras por segundo, con pico 1.
// Siempre salen iguales, no pesan nada y suenan sin conexión.

const VUELTA = Math.PI * 2;
const suave = (n: number) => { const x = Math.max(0, Math.min(1, n)); return x * x * (3 - 2 * x); };
const crearRuido = (semilla: number) => { const azar = crearAzar(semilla); return () => azar() * 2 - 1; };

/** Una frecuencia que resuena: lo que deja pasar una boca o una caja de madera. */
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

interface Grito {
  dura: number;
  /** Altura y volumen a los `t` segundos. */
  altura(t: number): number; volumen(t: number): number;
  /** Cuánto se abre la boca, de 0 a 1: cerrada, solo pasa lo grave. */
  abre(t: number): number;
  /** Centro, anchura y volumen de cada resonancia de la garganta. */
  garganta: readonly (readonly [number, number, number])[];
  /** Voz rota y aire que se escapa, de 0 a 1. */
  ronca: number; aire: number;
}

/** Una garganta: los armónicos de las cuerdas, filtrados por la boca, más el aire. */
function gritar(g: Grito, hz: number, semilla: number): Float32Array {
  const s = new Float32Array(Math.round(g.dura * hz)), ruido = crearRuido(semilla), TROZO = 64, N = 26;
  const vol = new Float32Array(N + 1), va = new Float32Array(N + 1), bocas = g.garganta.map(([c, a]) => resonar(c, a * 1.6, hz));
  let fase = 0, f = g.altura(0), df = 0, tiembla = 0, hasta = N, antes = N;
  for (let i = 0; i < s.length; i++) {
    const t = i / hz;
    if (i % TROZO === 0) {
      // Ninguna garganta aguanta la nota quieta.
      tiembla = tiembla * 0.8 + ruido() * 0.006;
      const meta = g.altura(t + TROZO / hz) * (1 + tiembla), abre = g.abre(t);
      df = (meta - f) / TROZO;
      // Por encima de 7,5 kHz no hay voz: esos armónicos ni se calculan, salvo mientras se apagan.
      const caben = Math.min(N, Math.floor(7500 / meta));
      hasta = Math.max(caben, antes);
      antes = caben;
      for (let k = 1; k <= N; k++) {
        const F = k * meta;
        let boca = 0.05;
        for (const [c, a, v] of g.garganta) boca += v / (1 + ((F - c) / a * 2) ** 2);
        va[k] = ((F > 7500 ? 0 : boca * k ** -0.45 * (F < 600 ? 1 : 0.08 + 0.92 * abre)) - vol[k]!) / TROZO;
      }
    }
    f += df;
    fase = (fase + VUELTA * f / hz) % (2 * VUELTA);
    const dos = 2 * Math.cos(fase);
    let a = 0, b = Math.sin(fase), voz = 0;
    for (let k = 1; k <= hasta; k++) { vol[k]! += va[k]!; voz += b * vol[k]!; const c = dos * b - a; a = b; b = c; }
    const x = ruido() * (0.6 + 0.4 * Math.sin(fase));
    let soplo = 0;
    bocas.forEach((boca, j) => { soplo += boca(x) * g.garganta[j]![2]; });
    s[i] = (voz * (1 - g.ronca * (0.5 + 0.5 * Math.sin(fase / 2))) + soplo * g.aire * 6) * g.volumen(t);
  }
  return s;
}

/** Una cabra ofendida: arranca con la boca cerrada, la abre y la voz le tiembla hasta quedarse sin aire. */
export function balido(hz: number): Float32Array {
  const dura = 1.05, temblor = (t: number) => Math.sin(VUELTA * (8.2 * t + 0.9 * t * t));
  return rematar(gritar({
    dura, ronca: 0.3, aire: 0.13,
    altura: t => 318 * (1 + 0.16 * suave(t / 0.16) - 0.24 * (t / dura) ** 2) * (1 + 0.045 * temblor(t) * suave(t / 0.2)),
    volumen: t => suave(t / 0.05) * suave((dura - t) / 0.4) * (1 - 0.6 * suave(t / 0.2) * (0.5 - 0.5 * temblor(t))),
    abre: t => suave((t - 0.05) / 0.11),
    garganta: [[690, 190, 1], [1650, 260, 0.62], [2550, 380, 0.34], [3700, 600, 0.13]],
  }, hz, 7), hz, 0.05);
}

/** Un corral espantado: dos gallinas que se atropellan y mucho aleteo. */
export function cacareo(hz: number): Float32Array {
  const s = new Float32Array(Math.round(hz * 1.35)), garganta = [[980, 320, 1], [2050, 520, 0.5], [3300, 800, 0.2]] as const;
  const poner = (que: Float32Array, cuando: number, vol: number) => { const de = Math.round(cuando * hz); for (let i = 0; i < que.length && de + i < s.length; i++) s[de + i]! += que[i]! * vol; };
  const coc = (f: number, n: number) => gritar({
    dura: 0.085, ronca: 0.25, aire: 0.28, garganta, abre: t => suave(t / 0.02),
    altura: t => f * (0.84 + 0.3 * Math.sin(Math.PI * t / 0.085)), volumen: t => suave(t / 0.008) * suave((0.085 - t) / 0.055),
  }, hz, n);
  const grito = (f: number, dura: number, n: number) => gritar({
    dura, ronca: 0.42, aire: 0.25, garganta, abre: t => suave(t / 0.07),
    altura: t => f * (0.66 + 0.42 * suave(t / 0.09) - 0.3 * suave((t - dura * 0.45) / (dura * 0.55))), volumen: t => suave(t / 0.03) * suave((dura - t) / 0.16),
  }, hz, n);
  [0, 0.14, 0.27, 0.39].forEach((t, i) => poner(coc(470 + i * 32, i + 1), t, 0.75 + i * 0.08));
  poner(grito(860, 0.36, 5), 0.51, 1);
  [0.07, 0.21, 0.33, 0.74].forEach((t, i) => poner(coc(610 + i * 26, i + 11), t, 0.42));
  poner(grito(1010, 0.3, 15), 0.85, 0.55);
  // Alas: golpes de aire blandos, cada vez más seguidos.
  const ruido = crearRuido(3), ala = resonar(520, 700, hz);
  for (let i = 0; i < s.length; i++) { const t = i / hz, bate = Math.max(0, Math.sin(VUELTA * (9 * t + 2.5 * t * t))) ** 3; s[i]! += ala(ruido()) * bate * 1.5 * suave((t - 0.05) / 0.1) * suave((1.3 - t) / 0.5); }
  return rematar(s, hz, 0.08);
}
