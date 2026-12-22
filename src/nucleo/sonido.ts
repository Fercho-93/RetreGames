import { guardar, leer } from './almacen.ts';

let ctx: AudioContext | null = null;
let activo = leer('sonido', true);

export const sonidoActivo = () => activo;
export function alternarSonido(): void {
  activo = !activo;
  guardar('sonido', activo);
}

/** iPhone solo deja sonar tras un toque: se llama al empezar cada partida. */
export function despertarSonido(): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state !== 'running') void ctx.resume();
  } catch { /* sin audio */ }
}

function tono(tipo: OscillatorType, de: number, a: number, dura: number, volumen: number, retraso = 0): void {
  if (!activo || !ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + retraso;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = tipo;
  o.frequency.setValueAtTime(de, t);
  o.frequency.exponentialRampToValueAtTime(a, t + dura);
  g.gain.setValueAtTime(volumen, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dura);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dura);
}

export const sonidos = {
  disparo: () => tono('triangle', 520, 130, 0.16, 0.25),
  ventosa: () => { tono('sine', 190, 60, 0.2, 0.5); tono('sine', 700, 240, 0.07, 0.15, 0.02); },
  rebote: () => { tono('sine', 260, 90, 0.12, 0.35); tono('sine', 200, 70, 0.12, 0.2, 0.22); },
  fallo: () => tono('sine', 420, 110, 0.4, 0.15),
  ombligo: () => [523, 659, 784, 1047].forEach((f, i) => tono('triangle', f, f, 0.16, 0.2, i * 0.07)),
  pedo: () => { for (let i = 0; i < 7; i++) tono('sawtooth', 95 - i * 5, 62 - i * 3, 0.06, 0.13, i * 0.045); },
};
