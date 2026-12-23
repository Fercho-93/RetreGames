import { lamina } from '../sonidos/modelos.ts';
import urlAcero from '../sonidos/acero.mp3';
import urlAgua from '../sonidos/agua.mp3';
import urlArena from '../sonidos/arena.mp3';
import urlBrazo from '../sonidos/brazo.mp3';
import urlCoger from '../sonidos/coger.mp3';
import urlCorcho from '../sonidos/corcho.mp3';
import urlCrujido from '../sonidos/crujido.mp3';
import urlDisparo from '../sonidos/disparo.mp3';
import urlFallo from '../sonidos/fallo.mp3';
import urlGlobo from '../sonidos/globo.mp3';
import urlGoma from '../sonidos/goma.mp3';
import urlGomazo from '../sonidos/gomazo.mp3';
import urlGravilla from '../sonidos/gravilla.mp3';
import urlLona from '../sonidos/lona.mp3';
import urlPalmada from '../sonidos/palmada.mp3';
import urlRodar from '../sonidos/rodar.mp3';
import urlSeco from '../sonidos/seco.mp3';
import urlSilbido from '../sonidos/silbido.mp3';
import urlTabla from '../sonidos/tabla.mp3';
import urlTierra from '../sonidos/tierra.mp3';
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
  if (!activo) return;
  try {
    if (!ctx) { ctx = new AudioContext(); preparar(ctx); }
    reanudar();
  } catch { /* sin audio */ }
}

/** Una llamada, Siri o salir de la app lo dejan parado (`interrupted`): se reanuda al volver y, si el iPhone pide un toque, en el siguiente. */
function reanudar(): void {
  if (activo && ctx && ctx.state !== 'running') ctx.resume().catch(() => { /* al próximo toque */ });
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) reanudar(); });
document.addEventListener('pointerup', reanudar, true);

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
export function tono(tipo: OscillatorType, de: number, a: number, dura: number, volumen: number, retraso = 0): void {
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
export function ruido(filtro: BiquadFilterType, de: number, a: number, dura: number, volumen: number, retraso = 0, q = 1, entra = 0.001): void {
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

/** Varias tomas del mismo ruido, también de verdad y de dominio público: van seguidas en un archivo, una cada `cada` segundos. */
export interface Tomas { url: string; cada: number; datos?: AudioBuffer; desde: number[]; ultima: number }
const TODAS: Tomas[] = [];
/** Un minijuego puede traer las suyas: las declara en su propio `sonidos.ts` y las toca con `toma`. */
export function tomar(url: string, cuantas: number, cada: number): Tomas {
  const g: Tomas = { url, cada, desde: Array.from({ length: cuantas }, (_, i) => i * cada), ultima: -1 };
  TODAS.push(g);
  if (ctx) traerTomas(ctx, g);
  return g;
}
const TOMAS = {
  crujido: tomar(urlCrujido, 5, 0.2), disparo: tomar(urlDisparo, 3, 0.4), silbido: tomar(urlSilbido, 5, 0.5),
  palmada: tomar(urlPalmada, 2, 0.45), corcho: tomar(urlCorcho, 3, 0.2), seco: tomar(urlSeco, 2, 0.4),
  coger: tomar(urlCoger, 2, 0.5), tierra: tomar(urlTierra, 3, 0.45), gravilla: tomar(urlGravilla, 3, 0.45),
  arena: tomar(urlArena, 2, 0.45), rodar: tomar(urlRodar, 6, 0.3), acero: tomar(urlAcero, 5, 0.25),
  tabla: tomar(urlTabla, 4, 0.35), brazo: tomar(urlBrazo, 3, 0.3), goma: tomar(urlGoma, 3, 0.3),
  gomazo: tomar(urlGomazo, 4, 0.35), globo: tomar(urlGlobo, 4, 0.35), agua: tomar(urlAgua, 1, 1.1),
  lona: tomar(urlLona, 2, 0.3), fallo: tomar(urlFallo, 1, 1.1),
};

/** Trae las grabaciones. Mientras llegan, o si no llegan, suenan las calculadas. */
function traer(c: AudioContext, url: string, lista: (datos: AudioBuffer, golpe: (desde: number) => number) => void): void {
  fetch(url).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)).then(datos => {
    // Cada navegador deja un silencio distinto al abrir un mp3: se salta, para que el golpe suene con el dedo.
    const s = datos.getChannelData(0), hz = datos.sampleRate;
    lista(datos, desde => { let i = Math.round(desde * hz); while (i < s.length && Math.abs(s[i]!) <= 0.02) i++; return Math.max(0, i / hz - 0.002); });
  }).catch(() => { /* se queda la calculada */ });
}
function traerTomas(c: AudioContext, g: Tomas): void { traer(c, g.url, (datos, golpe) => { g.desde = g.desde.map(golpe); g.datos = datos; }); }
function preparar(c: AudioContext): void {
  for (const g of XILOFONO) traer(c, g.url, (datos, golpe) => { g.desde = golpe(0); g.datos = datos; });
  for (const g of TODAS) traerTomas(c, g);
}

/** Suena en el segundo `t` del reloj de sonido. `brillo`: hasta qué frecuencia pasa. Devuelve su volumen, para poder pararlo. */
function muestra(c: AudioContext, datos: AudioBuffer, volumen: number, t: number, ritmo: number, brillo: number, desde = 0, dura?: number): GainNode {
  const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
  s.buffer = datos;
  s.playbackRate.value = ritmo;
  g.gain.value = volumen;
  f.type = 'lowpass';
  f.Q.value = 0;
  f.frequency.value = brillo;
  s.connect(f).connect(g).connect(salidas(c).sala);
  s.start(t, desde, dura);
  return g;
}

/** Una toma al azar, nunca la de antes, y un poco distinta cada vez. Devuelve si suena: si aún no ha llegado, toca calcularla. */
export function toma(cual: keyof typeof TOMAS | Tomas, volumen: number, ritmo = 1, brillo = 20000, retraso = 0): boolean {
  const g = typeof cual === 'string' ? TOMAS[cual] : cual;
  if (!activo || !ctx || ctx.state !== 'running' || !g.datos) return false;
  const n = g.desde.length, i = g.ultima < 0 ? Math.floor(Math.random() * n) : (g.ultima + 1 + Math.floor(Math.random() * (n - 1))) % n;
  g.ultima = i;
  muestra(ctx, g.datos, volumen * (0.88 + Math.random() * 0.2), ctx.currentTime + retraso, ritmo * (0.95 + Math.random() * 0.1), brillo, g.desde[i], g.cada - 0.03);
  return true;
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
  /** Una nota suelta, o dos a la vez, con la misma voz. */
  notas(notas: number[], dura: number): void;
  /** Corta las notas sueltas. */
  cortar(): void;
  cerrar(): void;
}

interface Voz { ondas: { o: OscillatorNode; g: GainNode }[]; corte: GainNode; nota: number }

/**
 * Una sola voz para la nota que se escucha y para la de quien juega: lo único que cambia entre las dos es la altura. Es casi un seno, con un poco de octava
 * y de doceava que crecen en las graves, para que un altavoz de móvil las dé con cuerpo. No lleva vaivén, ni sala, ni nada que no sea múltiplo de la nota:
 * moverían la altura que se oye, y al sonar dos notas juntas temblarían aunque casaran.
 */
export function crearCoro(): Coro {
  let voz: Voz | null = null;
  const sueltas = new Set<Voz>();
  /** El oído pierde graves y agudos: se compensa según la curva de igual sonoridad (ISO 226, a 60 fonios), para que la altura no se adivine por el volumen. */
  const fuerza = (nota: number, i: number) => 0.22 * 10 ** (0.13 * Math.log2(nota / 900) ** 2) * [1, 0.16 * 440 / nota, 0.05 * 440 / nota][i]!;
  function encender(c: AudioContext, nota: number, t: number, volumen = 1): Voz {
    // Uno solo sube y el otro solo baja: así ninguno pisa lo que el otro tenga a medias, que es lo que chasca.
    const entra = c.createGain(), corte = c.createGain();
    entra.gain.setValueAtTime(0, t);
    entra.gain.linearRampToValueAtTime(volumen, t + 0.05);
    entra.connect(corte).connect(salidas(c).seca);
    const ondas = [1, 2, 3].map((veces, i) => {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = nota * veces;
      g.gain.value = fuerza(nota, i);
      o.connect(g).connect(entra);
      o.start(t);
      return { o, g };
    });
    const una = { ondas, corte, nota };
    ondas[0]!.o.onended = () => { corte.disconnect(); sueltas.delete(una); };
    return una;
  }
  const apagar = (v: Voz, t = ctx!.currentTime) => {
    v.corte.gain.setTargetAtTime(0, t, 0.05);
    for (const { o } of v.ondas) o.stop(t + 0.5);
  };
  const coro: Coro = {
    sonar(nota) {
      if (!activo || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      voz ??= encender(ctx, nota, t);
      if (voz.nota === nota) return;
      voz.nota = nota;
      voz.ondas.forEach(({ o, g }, i) => { o.frequency.setTargetAtTime(nota * (i + 1), t, 0.012); g.gain.setTargetAtTime(fuerza(nota, i), t, 0.03); });
    },
    callar() { if (voz) { apagar(voz); voz = null; } },
    notas(notas, dura) {
      if (!activo || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      for (const nota of notas) {
        const una = encender(ctx, nota, t, notas.length > 1 ? 0.6 : 1);
        apagar(una, t + dura);
        sueltas.add(una);
      }
    },
    cortar() { sueltas.forEach(v => apagar(v)); sueltas.clear(); },
    cerrar() { coro.callar(); coro.cortar(); },
  };
  return coro;
}

/** Un ruido que sigue mientras dure la acción: un chorro, un roce. Hasta que llega la grabación suena un siseo parecido. */
export interface Bucle {
  /** Se puede llamar en cada fotograma. A volumen cero calla sin pararse. `brillo`: hasta qué frecuencia pasa. */
  poner(volumen: number, ritmo?: number, brillo?: number): void;
  cerrar(): void;
}
/** `url`: una grabación pareja, que se pueda repetir sin que se note el empalme. Se cruza consigo misma en la junta. */
export function crearBucle(url: string): Bucle {
  let s: AudioBufferSourceNode | null = null, g: GainNode | null = null, f: BiquadFilterNode | null = null, grabado: AudioBuffer | null = null, pedido = false, cerrado = false, es: AudioBuffer | null = null;
  const empezar = (c: AudioContext) => {
    if (!g) {
      g = c.createGain(); f = c.createBiquadFilter();
      g.gain.value = 0; f.type = 'lowpass'; f.Q.value = 0;
      f.connect(g).connect(salidas(c).sala);
    }
    s?.stop();
    s = c.createBufferSource();
    s.buffer = es = grabado ?? calcular(c, 'siseo', hz => { const azar = crearAzar(3); let b = 0; return Float32Array.from({ length: hz * 2 }, () => (b += (azar() * 2 - 1 - b) * 0.2) * 0.5); });
    s.loop = true;
    s.connect(f!);
    s.start(c.currentTime, Math.random() * es.duration);
  };
  return {
    poner(volumen, ritmo = 1, brillo = 20000) {
      if (cerrado || !ctx) return;
      const c = ctx;
      if (!pedido) { pedido = true; traer(c, url, datos => { grabado = empalmar(c, datos); }); }
      if (!s || (grabado && es !== grabado)) { if (c.state !== 'running' || (!s && !volumen)) return; empezar(c); }
      g!.gain.setTargetAtTime(activo ? volumen : 0, c.currentTime, 0.02);
      s!.playbackRate.setTargetAtTime(ritmo, c.currentTime, 0.03);
      f!.frequency.setTargetAtTime(Math.min(brillo, c.sampleRate / 2), c.currentTime, 0.03);
    },
    cerrar() {
      cerrado = true;
      if (!s || !g || !ctx) return;
      g.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      s.stop(ctx.currentTime + 0.2);
    },
  };
}
/** Quita los silencios del mp3 y funde el final con el principio. */
function empalmar(c: AudioContext, datos: AudioBuffer): AudioBuffer {
  const x = datos.getChannelData(0), hz = datos.sampleRate;
  let a = 0, b = x.length;
  while (a < b && Math.abs(x[a]!) < 0.01) a++;
  while (b > a && Math.abs(x[b - 1]!) < 0.01) b--;
  const junta = Math.min(Math.round(hz * 0.08), (b - a) >> 2), n = Math.max(1, b - a - junta), sale = c.createBuffer(1, n, hz), y = sale.getChannelData(0);
  for (let i = 0; i < n; i++) {
    const k = i < junta ? i / junta : 1;
    y[i] = x[a + i]! * Math.sqrt(k) + (k < 1 ? x[a + n + i]! * Math.sqrt(1 - k) : 0);
  }
  return sale;
}

/** Cada uno prueba con las grabaciones y, si aún no están, se calcula. Los golpes flojos, además de sonar menos, suenan más apagados. */
export const sonidos = {
  /** Crujido de la madera al doblarse: más agudo cuanto más tensa. */
  crujido: (tension: number) => {
    if (toma('crujido', 0.03 + 0.09 * tension, 0.6 + 0.35 * tension)) return;
    ruido('bandpass', 260 + 520 * tension, 180 + 380 * tension, 0.045, 0.25 + 0.3 * tension, 0, 9);
    tono('sawtooth', 70 + 60 * tension, 55 + 40 * tension, 0.03, 0.035);
  },
  /** Latigazo de la cuerda y zumbido que queda en ella. */
  disparo: (tension: number) => {
    if (toma('disparo', 0.42 * tension, 0.85 + 0.2 * tension)) return;
    ruido('bandpass', 3200, 500, 0.09, 0.9 * tension, 0, 0.8);
    tono('triangle', 210, 120, 0.3, 0.32 * tension);
    tono('sawtooth', 105, 92, 0.22, 0.09 * tension, 0.01);
  },
  silbido: (segundos: number, tension: number) => {
    if (toma('silbido', 0.08 * tension, Math.min(1.1, Math.max(0.6, 0.42 / segundos)), 20000, 0.04)) return;
    ruido('bandpass', 1500, 650, segundos, 0.16 * tension, 0.04, 3, segundos * 0.35);
  },
  /** Palmada en la barriga: chasquido de piel y masa que retumba. */
  carne: (fuerza: number) => {
    if (toma('palmada', 0.55 + 0.65 * fuerza, 1.05 - 0.15 * fuerza, 3000 + 9000 * fuerza)) return;
    ruido('lowpass', 2600, 160, 0.13, 0.35 + 0.6 * fuerza);
    tono('sine', 135, 42, 0.32, 0.45 + 0.4 * fuerza);
    tono('sine', 88, 60, 0.3, 0.14, 0.12);
  },
  ventosa: () => {
    if (toma('corcho', 0.11, 0.75, 20000, 0.03)) return;
    tono('sine', 190, 60, 0.2, 0.4);
    tono('sine', 700, 240, 0.07, 0.15, 0.02);
  },
  /** Golpe seco contra el suelo. */
  seco: () => {
    if (toma('seco', 0.5)) return;
    ruido('bandpass', 1900, 700, 0.06, 0.8, 0, 2);
    tono('triangle', 340, 160, 0.09, 0.3);
  },
  fallo: () => { if (!toma('fallo', 0.14, 1, 20000, 0.18)) tono('sine', 420, 110, 0.4, 0.12, 0.18); },
  recargar: () => {
    if (toma('coger', 0.12)) return;
    ruido('bandpass', 1400, 2600, 0.12, 0.1, 0, 2, 0.05);
    ruido('bandpass', 2400, 1800, 0.03, 0.35, 0.3, 5);
  },
  /** La bola contra el suelo: masa que retumba y chinas que saltan. */
  bote: (golpe: number, blando: number) => {
    const f = Math.min(1, golpe / 6);
    if (toma(blando > 0.7 ? 'arena' : blando > 0.2 ? 'gravilla' : 'tierra', (0.1 + 0.7 * f) * (blando > 0.7 ? 0.5 : blando > 0.2 ? 1.25 : 1), 1.1 - 0.2 * f, 1800 + 10000 * f)) return;
    tono('sine', 150 - 50 * blando, 48, 0.12 + 0.1 * f, 0.15 + 0.55 * f);
    ruido('bandpass', 2600 - 1500 * blando, 500, 0.07 + 0.1 * f, 0.1 + 0.55 * f, 0, 0.9);
  },
  /** Un granito del rodar: suenan muchos seguidos. */
  china: (rapidez: number) => {
    if (toma('rodar', Math.min(0.12, 0.02 + 0.028 * rapidez), 0.75 + Math.min(0.35, 0.1 * rapidez), 2500 + 2500 * rapidez)) return;
    ruido('bandpass', 700 + 500 * Math.random() + 250 * rapidez, 420, 0.05, Math.min(0.22, 0.05 + 0.06 * rapidez), 0, 2.5);
  },
  /** Acero contra madera. */
  toque: (golpe: number) => {
    const f = Math.min(1, 0.35 + golpe / 3);
    if (toma('acero', 0.62 * f, 1, 4000 + 12000 * f)) return;
    tono('triangle', 2350, 2200, 0.16, 0.16 * f);
    tono('sine', 3900, 3750, 0.1, 0.07 * f);
    ruido('bandpass', 3000, 1500, 0.03, 0.5 * f, 0, 2);
  },
  tabla: (golpe: number) => {
    if (toma('tabla', Math.min(0.48, 0.12 + golpe * 0.072), 0.85, 3000 + 2500 * golpe)) return;
    tono('triangle', 260, 120, 0.12, Math.min(0.45, 0.12 + golpe * 0.08));
    ruido('bandpass', 1100, 500, 0.06, Math.min(0.6, 0.15 + golpe * 0.1), 0, 2);
  },
  /** El brazo que pasa. */
  brazo: (fuerza: number) => { if (!toma('brazo', 0.05 + 0.09 * fuerza, 0.65 + 0.25 * fuerza)) ruido('bandpass', 500, 1300, 0.22, 0.12 + 0.2 * fuerza, 0, 1.2, 0.1); },
  /** La goma que cede y, al soltarla, restalla. */
  goma: (tension: number) => {
    if (toma('goma', 0.03 + 0.025 * tension, 0.8 + 0.6 * tension)) return;
    tono('sawtooth', 120 + 260 * tension, 135 + 300 * tension, 0.05, 0.03);
    ruido('bandpass', 500 + 900 * tension, 700 + 900 * tension, 0.05, 0.12, 0, 6);
  },
  gomazo: (tension: number) => {
    if (toma('gomazo', 0.15 + 0.16 * tension, 0.85 + 0.25 * tension)) return;
    ruido('bandpass', 2600, 700, 0.06, 0.4 + 0.5 * tension, 0, 1.2);
    tono('triangle', 320 + 160 * tension, 110, 0.16, 0.3);
    tono('sawtooth', 190, 150, 0.12, 0.05, 0.02);
  },
  /** Un globo de agua: el estallido y lo que cae después. */
  reventon: (grande: number) => {
    if (toma('globo', 0.48, 1.15 - 0.25 * grande)) { toma('agua', 0.17 + 0.13 * grande, 1.25 - 0.3 * grande, 20000, 0.03); return; }
    ruido('highpass', 1800, 900, 0.035, 0.9);
    tono('sine', 620 - 260 * grande, 130, 0.11, 0.4);
    ruido('bandpass', 2600, 500, 0.28 + 0.2 * grande, 0.55, 0.02, 0.8);
    for (let i = 0; i < 5; i++) tono('sine', 700 + Math.random() * 900, 1100 + Math.random() * 900, 0.04, 0.07, 0.18 + i * 0.07 + Math.random() * 0.04);
  },
  trapo: () => {
    if (toma('lona', 0.43)) return;
    ruido('lowpass', 900, 200, 0.14, 0.7);
    ruido('bandpass', 420, 260, 0.2, 0.25, 0.05, 1.5, 0.05);
  },
  /** Una lámina del xilófono, con su golpe de maza. */
  lamina: (nota: number) => { golpear(nota, 0.7); },
  /** Carrerilla por las láminas y, al llegar arriba, el acorde. */
  fanfarria: () => {
    [523.25, 659.26, 783.99, 1046.5].forEach((f, i) => golpear(f, 0.2 + i * 0.025, 0.12 + i * 0.085));
    [659.26, 783.99, 1046.5].forEach(f => golpear(f, 0.18, 0.6));
  },
};
