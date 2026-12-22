import { lamina } from '../sonidos/modelos.ts';
import urlDo5 from '../sonidos/xilofono-do5.mp3';
import urlDo6 from '../sonidos/xilofono-do6.mp3';
import urlSol5 from '../sonidos/xilofono-sol5.mp3';
import { guardar, leer } from './almacen.ts';
import { crearAzar } from './azar.ts';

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
    if (!ctx) { ctx = new AudioContext(); if (activo) preparar(ctx); }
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

/** Por aquí sale todo: `seca`, tal cual, y `sala`, con un poco de aire alrededor. */
let mesa: { de: AudioContext; seca: GainNode; sala: GainNode } | null = null;
function salidas(c: AudioContext): { seca: GainNode; sala: GainNode } {
  if (mesa?.de === c) return mesa;
  // Un techo blando: hasta 0,7 no toca nada y, si se juntan muchos sonidos, los redondea en vez de cortarlos.
  const seca = c.createGain(), sala = c.createGain(), techo = c.createWaveShaper(), eco = c.createConvolver(), vuelve = c.createGain(), N = 4097, curva = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const x = (i / (N - 1) * 2 - 1) * 2.5, m = Math.abs(x);
    curva[i] = Math.sign(x) * (m < 0.7 ? m : 0.7 + 0.28 * Math.tanh((m - 0.7) / 0.28));
  }
  techo.curve = curva;
  seca.gain.value = 1 / 2.5;
  seca.connect(techo).connect(c.destination);
  // La sala: ruido que se apaga, sin graves que embarren ni agudos que silben. Siempre la misma, para que a todos les suene igual.
  const azar = crearAzar(5), aire = c.createBuffer(2, Math.round(c.sampleRate * 0.75), c.sampleRate), corta = (f: number) => 1 - Math.exp(-2 * Math.PI * f / c.sampleRate);
  for (let canal = 0; canal < 2; canal++) {
    const datos = aire.getChannelData(canal), antes = Math.round(c.sampleRate * 0.012), sube = corta(2600), baja = corta(240);
    let bajo = 0, grave = 0;
    for (let i = antes; i < datos.length; i++) {
      bajo += (azar() * 2 - 1 - bajo) * sube;
      grave += (bajo - grave) * baja;
      datos[i] = (bajo - grave) * Math.exp(-6.9 * (i - antes) / (datos.length - antes));
    }
  }
  eco.buffer = aire;
  vuelve.gain.value = 0.11;
  sala.connect(seca);
  sala.connect(eco).connect(vuelve).connect(seca);
  mesa = { de: c, seca, sala };
  return mesa;
}

/** Volumen que sube en `entra` segundos y se apaga del todo en `dura`. */
function envolvente(c: AudioContext, t: number, dura: number, volumen: number, entra: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volumen, t + entra);
  g.gain.exponentialRampToValueAtTime(0.0005, t + dura);
  g.connect(salidas(c).seca);
  return g;
}

/** Una nota que resbala de una frecuencia a otra. Las ondas con filo pasan por un filtro que se lo lima. */
function tono(tipo: OscillatorType, de: number, a: number, dura: number, volumen: number, retraso = 0): void {
  if (!activo || !ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + retraso, o = ctx.createOscillator(), g = envolvente(ctx, t, dura, volumen, 0.004);
  o.type = tipo;
  o.frequency.setValueAtTime(de, t);
  o.frequency.exponentialRampToValueAtTime(a, t + dura);
  if (tipo === 'sine') o.connect(g);
  else {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 0;
    f.frequency.value = Math.min(6000, Math.max(de, a) * 3);
    o.connect(f).connect(g);
  }
  o.start(t);
  o.stop(t + dura);
}

/** Aire, roces y golpes: ruido por un filtro que se mueve de una frecuencia a otra. */
function ruido(filtro: BiquadFilterType, de: number, a: number, dura: number, volumen: number, retraso = 0, q = 1, entra = 0.001): void {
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

/** Los sonidos calculados, que se hacen una sola vez. */
const muestras = new Map<string, AudioBuffer>();
function calcular(c: AudioContext, nombre: string, hacer: (hz: number) => Float32Array): AudioBuffer {
  let datos = muestras.get(nombre);
  if (!datos) {
    const s = hacer(c.sampleRate);
    datos = c.createBuffer(1, s.length, c.sampleRate);
    datos.getChannelData(0).set(s);
    muestras.set(nombre, datos);
  }
  return datos;
}

/** Un xilófono de verdad (VSCO 2 CE), de dominio público. `nota`: la que suena en cada una, medida. */
interface Grabacion { url: string; nota: number; volumen: number; datos?: AudioBuffer; desde: number }
const grabar = (url: string, volumen: number, nota = 1): Grabacion => ({ url, nota, volumen, desde: 0 });
const XILOFONO = [grabar(urlDo5, 1.4, 527), grabar(urlSol5, 1, 790.2), grabar(urlDo6, 1, 1055.8)];

/** Trae las grabaciones. Mientras llegan, o si no llegan, suenan las calculadas. */
function preparar(c: AudioContext): void {
  for (const g of XILOFONO) {
    fetch(g.url).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)).then(datos => {
      // Cada navegador deja un silencio distinto al abrir un mp3: se salta, para que el golpe suene con el dedo.
      const s = datos.getChannelData(0), i = s.findIndex(x => Math.abs(x) > 0.02);
      g.desde = Math.max(0, i / datos.sampleRate - 0.002);
      g.datos = datos;
    }).catch(() => { /* se queda la calculada */ });
  }
}

/** Suena en el segundo `t` del reloj de sonido. `brillo`: hasta qué frecuencia pasa. Devuelve su volumen, para poder pararlo. */
function muestra(c: AudioContext, datos: AudioBuffer, volumen: number, t: number, ritmo: number, brillo: number, desde = 0): GainNode {
  const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
  s.buffer = datos;
  s.playbackRate.value = ritmo;
  g.gain.value = volumen;
  f.type = 'lowpass';
  f.Q.value = 0;
  f.frequency.value = brillo;
  s.connect(f).connect(g).connect(salidas(c).sala);
  s.start(t, desde);
  return g;
}

/** El último golpe de cada lámina: la maza, al volver a dar, para lo que quedaba. */
const vibrando = new Map<number, GainNode>();
/** `cero`: el segundo del que parte `retraso`. Se fija una vez, porque el reloj sigue andando mientras se prepara el golpe. */
function golpear(nota: number, volumen: number, retraso = 0, cero = ctx?.currentTime ?? 0): GainNode | undefined {
  if (!activo || !ctx || ctx.state !== 'running') return;
  // Dos golpes de verdad nunca son iguales.
  const t = cero + retraso, vol = volumen * (0.92 + Math.random() * 0.12), brillo = 5500 + Math.random() * 4500, lejos = (x: Grabacion) => Math.abs(Math.log(nota / x.nota));
  // La grabación más cercana, estirada hasta la nota: nunca más de tres semitonos, para que siga sonando a la misma madera.
  const real = XILOFONO.reduce((a, b) => lejos(b) < lejos(a) ? b : a);
  const g = real.datos ? muestra(ctx, real.datos, vol * real.volumen, t, nota / real.nota, brillo, real.desde) : muestra(ctx, calcular(ctx, `lamina ${Math.round(nota)}`, hz => lamina(nota, hz)), vol, t, 1, brillo);
  vibrando.get(nota)?.gain.setTargetAtTime(0, t, 0.012);
  vibrando.set(nota, g);
  return g;
}

/** En qué instante de `performance.now` se oye lo que toca en el segundo `t` del reloj de sonido: tras el retardo del altavoz o de los cascos. */
function seOye(c: AudioContext, t: number): number {
  const ahora = performance.now(), va = ahora + (t - c.currentTime + (c.outputLatency || c.baseLatency || 0)) * 1000, { contextTime = 0, performanceTime = 0 } = c.getOutputTimestamp?.() ?? {}, fino = performanceTime + (t - contextTime) * 1000;
  // El primero salta de bloque en bloque y el segundo no, pero hay navegadores que al arrancar lo dan mal.
  return contextTime && Math.abs(fino - va) < 100 ? fino : va;
}

export interface Melodia {
  /** El instante de `performance.now` en que se oye el segundo cero: el dibujo va detrás del sonido. */
  cero: number;
  /** Corta lo que suene y lo que falte por sonar. */
  parar(): void;
}
/** Deja puestas de antemano en el reloj de sonido láminas que dan en el segundo `en`: así ningún tirón de la pantalla mueve una nota. */
export function tocarMelodia(notas: { nota: number; en: number }[]): Melodia {
  if (!activo || !ctx || ctx.state !== 'running') return { cero: performance.now(), parar() {} };
  const c = ctx, cero = c.currentTime + 0.02, golpes = notas.map(({ nota, en }) => golpear(nota, 0.7, en, cero));
  return { cero: seOye(c, cero), parar: () => golpes.forEach(g => g?.gain.setTargetAtTime(0, c.currentTime, 0.012)) };
}

export interface Coro {
  /** Un tono que se sostiene hasta `callar`. Si ya suena, se desliza hasta la nota nueva. Se puede llamar en cada fotograma. */
  sonar(nota: number): void;
  callar(): void;
  /** Una nota suelta, con la misma voz. */
  nota(nota: number, retraso: number, dura: number, volumen?: number): void;
  /** Corta las notas sueltas, también las que aún no han entrado. */
  cortar(): void;
  cerrar(): void;
}

/** `corte` solo se usa para acabar: así nunca pisa lo que el volumen tenga a medias, que es lo que chasca. */
interface Voz { ondas: { o: OscillatorNode; g: GainNode }[]; entra: GainNode; corte: GainNode; nota: number }

/**
 * Una sola voz para la nota que se escucha y para la de quien juega: lo único que cambia entre los dos es la altura. Es casi un seno, con un poco de octava
 * y de doceava que crecen en las graves, para que un altavoz de móvil las dé con cuerpo. No lleva nada que no sea múltiplo de la nota
 * ni voces desafinadas: moverían la altura que se oye, y al sonar dos notas juntas temblarían aunque casaran.
 */
export function crearCoro(): Coro {
  let voz: Voz | null = null, vaiven: OscillatorNode | null = null;
  const sueltas = new Set<Voz>();
  /** Las agudas se oyen más fuertes: se compensa para que la altura no se adivine por el volumen. */
  const fuerza = (nota: number, i: number) => 0.3 * (440 / nota) ** 0.5 * [1, 0.16 * 440 / nota, 0.05 * 440 / nota][i]!;
  function cantor(c: AudioContext, nota: number, t: number): Voz {
    // El vaivén es uno para todas: si suenan dos a la vez se mueven juntas, y entre ellas solo se oye lo que se llevan.
    if (!vaiven) { vaiven = c.createOscillator(); vaiven.frequency.value = 4.2; vaiven.start(); }
    const entra = c.createGain(), corte = c.createGain(), hondo = c.createGain();
    entra.gain.value = 0;
    entra.connect(corte).connect(salidas(c).sala);
    hondo.gain.value = 0;
    hondo.gain.setValueAtTime(0, t + 0.35);
    hondo.gain.linearRampToValueAtTime(2.5, t + 1.1);
    vaiven.connect(hondo);
    const ondas = [1, 2, 3].map((veces, i) => {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = nota * veces;
      g.gain.value = fuerza(nota, i);
      hondo.connect(o.detune);
      o.connect(g).connect(entra);
      o.start(t);
      return { o, g };
    });
    ondas[0]!.o.onended = () => { hondo.disconnect(); corte.disconnect(); };
    return { ondas, entra, corte, nota };
  }
  const parar = (v: Voz, t: number) => { for (const { o } of v.ondas) o.stop(t); };
  const apagar = (v: Voz) => {
    const t = ctx!.currentTime;
    v.corte.gain.setTargetAtTime(0, t, 0.06);
    parar(v, t + 0.6);
  };
  const coro: Coro = {
    sonar(nota) {
      if (!activo || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      if (!voz) {
        voz = cantor(ctx, nota, t);
        voz.entra.gain.setValueAtTime(0, t);
        voz.entra.gain.linearRampToValueAtTime(0.55, t + 0.06);
        voz.entra.gain.setTargetAtTime(1, t + 0.06, 0.14);
      }
      if (voz.nota === nota) return;
      voz.nota = nota;
      voz.ondas.forEach(({ o, g }, i) => { o.frequency.setTargetAtTime(nota * (i + 1), t, 0.018); g.gain.setTargetAtTime(fuerza(nota, i), t, 0.03); });
    },
    callar() { if (voz) { apagar(voz); voz = null; } },
    nota(nota, retraso, dura, volumen = 1) {
      if (!activo || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime + retraso, una = cantor(ctx, nota, t), { gain } = una.entra, sube = Math.min(0.08, dura * 0.3), baja = Math.min(0.2, dura * 0.45);
      gain.setValueAtTime(0, t);
      gain.linearRampToValueAtTime(volumen * 0.8, t + sube);
      gain.linearRampToValueAtTime(volumen, t + dura - baja);
      gain.linearRampToValueAtTime(volumen * 0.25, t + dura - baja * 0.4);
      gain.linearRampToValueAtTime(0, t + dura);
      parar(una, t + dura + 0.02);
      una.ondas[2]!.o.onended = () => sueltas.delete(una);
      sueltas.add(una);
    },
    cortar() { sueltas.forEach(apagar); sueltas.clear(); },
    cerrar() { coro.callar(); coro.cortar(); vaiven?.stop(ctx!.currentTime + 0.7); vaiven = null; },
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
  /** Una lámina del xilófono, con su golpe de maza. */
  lamina: (nota: number) => { golpear(nota, 0.7); },
  /** Carrerilla por las láminas y, al llegar arriba, el acorde. */
  fanfarria: () => {
    [523.25, 659.26, 783.99, 1046.5].forEach((f, i) => golpear(f, 0.2 + i * 0.025, 0.12 + i * 0.085));
    [659.26, 783.99, 1046.5].forEach(f => golpear(f, 0.18, 0.6));
  },
};
