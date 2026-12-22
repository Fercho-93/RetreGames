import { guardar, leer } from './almacen.ts';

let ctx: AudioContext | null = null;
let siseo: AudioBuffer | null = null;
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

/** El sonido está puesto pero el móvil aún no lo deja salir: hace falta un toque. */
export const sonidoDormido = () => activo && ctx !== null && ctx.state !== 'running';

/** Los juegos que van de oído suenan aunque el iPhone esté en silencio, como un vídeo. */
export function sonarEnSilencio(si: boolean): void {
  const sesion = (navigator as { audioSession?: { type: string } }).audioSession;
  if (sesion) sesion.type = si && activo ? 'playback' : 'auto';
}

/** Volumen que sube en `entra` segundos y se apaga del todo en `dura`. */
function envolvente(c: AudioContext, t: number, dura: number, volumen: number, entra: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(entra ? 0.0001 : volumen, t);
  if (entra) g.gain.exponentialRampToValueAtTime(volumen, t + entra);
  g.gain.exponentialRampToValueAtTime(0.0005, t + dura);
  g.connect(c.destination);
  return g;
}

function tono(tipo: OscillatorType, de: number, a: number, dura: number, volumen: number, retraso = 0): void {
  if (!activo || !ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + retraso;
  const o = ctx.createOscillator();
  o.type = tipo;
  o.frequency.setValueAtTime(de, t);
  o.frequency.exponentialRampToValueAtTime(a, t + dura);
  o.connect(envolvente(ctx, t, dura, volumen, 0));
  o.start(t);
  o.stop(t + dura);
}

/** Aire, roces y golpes: ruido por un filtro que se mueve de una frecuencia a otra. */
function ruido(filtro: BiquadFilterType, de: number, a: number, dura: number, volumen: number, retraso = 0, q = 1, entra = 0): void {
  if (!activo || !ctx || ctx.state !== 'running') return;
  if (!siseo) {
    siseo = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const datos = siseo.getChannelData(0);
    for (let i = 0; i < datos.length; i++) datos[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime + retraso;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  s.buffer = siseo;
  s.loop = true;
  f.type = filtro;
  f.Q.value = q;
  f.frequency.setValueAtTime(de, t);
  f.frequency.exponentialRampToValueAtTime(a, t + dura);
  s.connect(f).connect(envolvente(ctx, t, dura, volumen, entra));
  s.start(t, Math.random());
  s.stop(t + dura);
}

export interface Coro {
  /** Un tono que se sostiene hasta `callar`. Si ya suena, se mueve hasta la nota nueva. */
  sonar(nota: number): void;
  callar(): void;
  /** Una nota suelta, con la misma voz. */
  nota(nota: number, retraso: number, dura: number, volumen?: number): void;
  /** Corta las notas sueltas, también las que aún no han entrado. */
  cortar(): void;
  cerrar(): void;
}

/** Una sola voz para el gallo y para quien juega: lo único que cambia entre los dos es la altura. */
export function crearCoro(): Coro {
  let onda: PeriodicWave | null = null, voz: { o: OscillatorNode; g: GainNode } | null = null;
  const sueltas = new Set<{ o: OscillatorNode; g: GainNode }>();
  function cantor(c: AudioContext, nota: number): { o: OscillatorNode; g: GainNode } {
    // Con armónicos, un altavoz pequeño da bien hasta las graves.
    onda ??= c.createPeriodicWave(new Float32Array(7), new Float32Array([0, 1, 0.42, 0.26, 0.12, 0.07, 0.04]));
    const o = c.createOscillator(), g = c.createGain();
    o.setPeriodicWave(onda);
    o.frequency.value = nota;
    g.gain.value = 0;
    o.connect(g).connect(c.destination);
    return { o, g };
  }
  /** Las agudas se oyen más fuertes: se compensa para que la altura no se adivine por el volumen. */
  const fuerza = (nota: number) => 0.3 * (440 / nota) ** 0.35;
  const apagar = ({ o, g }: { o: OscillatorNode; g: GainNode }) => {
    const t = ctx!.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setTargetAtTime(0, t, 0.04);
    o.stop(t + 0.3);
  };
  const coro: Coro = {
    sonar(nota) {
      if (!activo || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      if (!voz) { voz = cantor(ctx, nota); voz.o.start(); }
      voz.o.frequency.setTargetAtTime(nota, t, 0.012);
      voz.g.gain.setTargetAtTime(fuerza(nota), t, 0.02);
    },
    callar() { if (voz) { apagar(voz); voz = null; } },
    nota(nota, retraso, dura, volumen = 1) {
      if (!activo || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime + retraso, uno = cantor(ctx, nota), v = fuerza(nota) * volumen, { gain } = uno.g;
      gain.setValueAtTime(0, t);
      gain.linearRampToValueAtTime(v, t + 0.025);
      gain.setValueAtTime(v, t + Math.max(0.03, dura - 0.08));
      gain.linearRampToValueAtTime(0, t + dura);
      uno.o.start(t);
      uno.o.stop(t + dura + 0.02);
      uno.o.onended = () => sueltas.delete(uno);
      sueltas.add(uno);
    },
    cortar() { sueltas.forEach(apagar); sueltas.clear(); },
    cerrar() { coro.callar(); coro.cortar(); },
  };
  return coro;
}

export const sonidos = {
  /** Crujido de la madera al doblarse: más agudo cuanto más tensa. */
  crujido: (tension: number) => {
    ruido('bandpass', 260 + 520 * tension, 180 + 380 * tension, 0.045, 0.25 + 0.3 * tension, 0, 9);
    tono('sawtooth', 70 + 60 * tension, 55 + 40 * tension, 0.03, 0.035);
  },
  /** Latigazo de la cuerda y zumbido que queda en ella. */
  disparo: (tension: number) => {
    ruido('bandpass', 3200, 500, 0.09, 0.9 * tension, 0, 0.8);
    tono('triangle', 210, 120, 0.3, 0.32 * tension);
    tono('sawtooth', 105, 92, 0.22, 0.09 * tension, 0.01);
  },
  silbido: (segundos: number, tension: number) => ruido('bandpass', 1500, 650, segundos, 0.16 * tension, 0.04, 3, segundos * 0.35),
  /** Palmada en la barriga: chasquido de piel y masa que retumba. */
  carne: (fuerza: number) => {
    ruido('lowpass', 2600, 160, 0.13, 0.35 + 0.6 * fuerza);
    tono('sine', 135, 42, 0.32, 0.45 + 0.4 * fuerza);
    tono('sine', 88, 60, 0.3, 0.14, 0.12);
  },
  ventosa: () => { tono('sine', 190, 60, 0.2, 0.4); tono('sine', 700, 240, 0.07, 0.15, 0.02); },
  /** Golpe seco contra el suelo. */
  seco: () => { ruido('bandpass', 1900, 700, 0.06, 0.8, 0, 2); tono('triangle', 340, 160, 0.09, 0.3); },
  fallo: () => tono('sine', 420, 110, 0.4, 0.12, 0.18),
  recargar: () => { ruido('bandpass', 1400, 2600, 0.12, 0.1, 0, 2, 0.05); ruido('bandpass', 2400, 1800, 0.03, 0.35, 0.3, 5); },
  /** La bola contra el suelo: masa que retumba y chinas que saltan. */
  bote: (golpe: number, blando: number) => {
    const f = Math.min(1, golpe / 6);
    tono('sine', 150 - 50 * blando, 48, 0.12 + 0.1 * f, 0.15 + 0.55 * f);
    ruido('bandpass', 2600 - 1500 * blando, 500, 0.07 + 0.1 * f, 0.1 + 0.55 * f, 0, 0.9);
  },
  /** Un granito del rodar: suenan muchos seguidos. */
  china: (rapidez: number) => ruido('bandpass', 700 + 500 * Math.random() + 250 * rapidez, 420, 0.05, Math.min(0.22, 0.05 + 0.06 * rapidez), 0, 2.5),
  /** Acero contra madera. */
  toque: (golpe: number) => {
    const f = Math.min(1, 0.35 + golpe / 3);
    tono('triangle', 2350, 2200, 0.16, 0.16 * f);
    tono('sine', 3900, 3750, 0.1, 0.07 * f);
    ruido('bandpass', 3000, 1500, 0.03, 0.5 * f, 0, 2);
  },
  tabla: (golpe: number) => { tono('triangle', 260, 120, 0.12, Math.min(0.45, 0.12 + golpe * 0.08)); ruido('bandpass', 1100, 500, 0.06, Math.min(0.6, 0.15 + golpe * 0.1), 0, 2); },
  /** El brazo que pasa. */
  brazo: (fuerza: number) => ruido('bandpass', 500, 1300, 0.22, 0.12 + 0.2 * fuerza, 0, 1.2, 0.1),
  /** La goma que cede y, al soltarla, restalla. */
  goma: (tension: number) => { tono('sawtooth', 120 + 260 * tension, 135 + 300 * tension, 0.05, 0.03); ruido('bandpass', 500 + 900 * tension, 700 + 900 * tension, 0.05, 0.12, 0, 6); },
  gomazo: (tension: number) => { ruido('bandpass', 2600, 700, 0.06, 0.4 + 0.5 * tension, 0, 1.2); tono('triangle', 320 + 160 * tension, 110, 0.16, 0.3); tono('sawtooth', 190, 150, 0.12, 0.05, 0.02); },
  /** Un globo de agua: el estallido y lo que cae después. */
  reventon: (grande: number) => {
    ruido('highpass', 1800, 900, 0.035, 0.9);
    tono('sine', 620 - 260 * grande, 130, 0.11, 0.4);
    ruido('bandpass', 2600, 500, 0.28 + 0.2 * grande, 0.55, 0.02, 0.8);
    for (let i = 0; i < 5; i++) tono('sine', 700 + Math.random() * 900, 1100 + Math.random() * 900, 0.04, 0.07, 0.18 + i * 0.07 + Math.random() * 0.04);
  },
  /** Agua en toda la cara. */
  chapuzon: () => {
    ruido('lowpass', 5200, 260, 0.6, 1);
    tono('sine', 170, 50, 0.22, 0.5);
    for (let i = 0; i < 6; i++) tono('sine', 500 + Math.random() * 700, 900 + Math.random() * 700, 0.05, 0.08, 0.35 + i * 0.12);
  },
  trapo: () => { ruido('lowpass', 900, 200, 0.14, 0.7); ruido('bandpass', 420, 260, 0.2, 0.25, 0.05, 1.5, 0.05); },
  /** Una lámina de madera: la nota, su doceava y un armónico alto que se apagan enseguida, y el toc de la maza. */
  lamina: (nota: number) => {
    tono('sine', nota, nota, 0.95, 0.34);
    tono('sine', nota * 3, nota * 3, 0.22, 0.12);
    tono('sine', nota * 6.3, nota * 6.2, 0.05, 0.05);
    ruido('bandpass', 1500, 900, 0.025, 0.4, 0, 2);
  },
  /** Una cabra ofendida: la voz tiembla. */
  balido: () => { for (let i = 0; i < 9; i++) { const f = 430 - i * 13 + (i % 2) * 34; tono('sawtooth', f, f * 0.93, 0.085, 0.07, 0.1 + i * 0.07); tono('square', f * 2.02, f * 1.9, 0.07, 0.018, 0.1 + i * 0.07); } },
  /** Un corral espantado. */
  cacareo: () => {
    [0, 0.13, 0.25, 0.36].forEach((r, i) => { const f = 520 + i * 40; tono('sawtooth', f, f * 0.7, 0.08, 0.07, r); ruido('bandpass', 1500, 900, 0.06, 0.2, r, 3); });
    tono('sawtooth', 640, 980, 0.2, 0.07, 0.5); tono('sawtooth', 980, 560, 0.24, 0.07, 0.7);
    for (let i = 0; i < 6; i++) ruido('bandpass', 900, 500, 0.06, 0.22, 0.1 + i * 0.11, 1, 0.02);
  },
  fanfarria: () => [523, 659, 784, 1047].forEach((f, i) => tono('triangle', f, f, 0.16, 0.2, 0.12 + i * 0.07)),
};
