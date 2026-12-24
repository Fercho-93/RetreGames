import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras: lo que cabe en cada vidrio y el agua que va del caño a la teja, de la teja al aire y del aire al recipiente.
// En metros, segundos y mililitros. En el tuyo, `x` se cuenta desde el eje y crece hacia el caño, y las alturas, desde la roca.

export const RONDAS = 5, PUNTOS_MAXIMOS = RONDAS * 100;
/** El paso de la cuenta. El dedo se apunta en el mismo paso, así que se puede repetir la ronda exacta. */
export const PASO = 1 / 120;
export const GRAVEDAD = 9.81;
/** Segundos desde el primer toque hasta que se corta el agua, y los que hay que pasar sin tocar para dar la ronda por buena. */
export const TIEMPO = 15, QUIETO = 2.5;

// ---- Los vidrios ----

/** Por dentro: `[altura, radio]` en milímetros, del suelo a la boca. `pie`: del suelo de dentro a la roca. `pico`: el del porrón, un cono torcido que también se llena. */
interface Perfil { pie: number; corte: [number, number][]; pico?: { de: [number, number]; a: [number, number]; r: [number, number] } }
export const PERFILES = {
  tubo: { pie: 6, corte: [[0, 33], [270, 37]] },
  barreño: { pie: 5, corte: [[0, 60], [9, 70], [50, 87], [92, 99]] },
  damajuana: { pie: 5, corte: [[0, 52], [10, 71], [55, 88], [100, 87], [145, 67], [180, 38], [205, 26], [240, 25], [262, 33]] },
  florero: { pie: 9, corte: [[0, 26], [50, 28], [120, 38], [190, 55], [245, 77]] },
  frasca: { pie: 6, corte: [[0, 49], [7, 54], [118, 54], [148, 43], [176, 26], [216, 25], [238, 32]] },
  copa: { pie: 104, corte: [[0, 4], [8, 34], [30, 62], [62, 76], [92, 74], [128, 60]] },
  tarro: { pie: 6, corte: [[0, 52], [8, 61], [138, 61], [156, 51], [178, 51]] },
  porrón: { pie: 5, corte: [[0, 66], [6, 72], [40, 66], [110, 42], [160, 26], [212, 24], [236, 32]], pico: { de: [54, 34], a: [104, 196], r: [17, 3.5] } },
} satisfies Record<string, Perfil>;
export type Vidrio = keyof typeof PERFILES;
export const VIDRIOS = Object.keys(PERFILES) as Vidrio[];

const LONCHAS = 240;
export interface Hueco {
  pie: number; alto: number;
  /** Radio a cada altura y mililitros que caben por debajo, en `LONCHAS + 1` cortes iguales. */
  r: number[]; v: number[];
}
/** Curva que pasa por todos los puntos sin hacer panzas entre ellos (Fritsch-Carlson). */
function curva(corte: [number, number][], z: number): number {
  const n = corte.length - 1, paso = (i: number) => (corte[i + 1]![1] - corte[i]![1]) / (corte[i + 1]![0] - corte[i]![0]);
  const cuesta = (i: number) => { if (!i) return paso(0); if (i === n) return paso(n - 1); const a = paso(i - 1), b = paso(i); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  let i = 0;
  while (i < n - 1 && z > corte[i + 1]![0]) i++;
  const [z0, r0] = corte[i]!, [z1, r1] = corte[i + 1]!, d = z1 - z0, u = (z - z0) / d;
  return r0 * (1 + 2 * u) * (1 - u) ** 2 + r1 * u * u * (3 - 2 * u) + d * (cuesta(i) * u * (1 - u) ** 2 - cuesta(i + 1) * u * u * (1 - u));
}
export const HUECOS = Object.fromEntries(VIDRIOS.map(nombre => {
  const { pie, corte, pico }: Perfil = PERFILES[nombre], alto = corte.at(-1)![0], dz = alto / LONCHAS;
  const r = Array.from({ length: LONCHAS + 1 }, (_, i) => curva(corte, i * dz)), v = [0];
  /** El corte llano de un cono torcido es el recto entre el seno de lo que sube. */
  const delPico = (z: number) => {
    if (!pico) return 0;
    const { de, a, r: [gordo, fino] } = pico, sube = a[1] - de[1], u = (z - de[1]) / sube;
    return u < 0 || u > 1 ? 0 : Math.PI * (gordo + (fino - gordo) * u) ** 2 * Math.hypot(a[0] - de[0], sube) / sube;
  };
  // Cada loncha es un tronco de cono: π·h·(r² + r·s + s²)/3.
  for (let i = 0; i < LONCHAS; i++) { const a = r[i]!, b = r[i + 1]!; v.push(v[i]! + (Math.PI * (a * a + a * b + b * b) / 3 + delPico((i + 0.5) * dz)) * dz / 1000); }
  return [nombre, { pie: pie / 1000, alto: alto / 1000, r: r.map(n => n / 1000), v }];
})) as Record<Vidrio, Hueco>;

const entre = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const leer = (l: number[], u: number) => { const i = Math.min(LONCHAS - 1, Math.floor(u)); return l[i]! + (l[i + 1]! - l[i]!) * (u - i); };
export const radio = ({ r, alto }: Hueco, z: number) => leer(r, entre(z / alto, 0, 1) * LONCHAS);
export const volumen = ({ v, alto }: Hueco, z: number) => leer(v, entre(z / alto, 0, 1) * LONCHAS);
/** Hasta dónde llega esa agua, desde el suelo de dentro. */
export function nivel({ v, alto }: Hueco, ml: number): number {
  let a = 0, b = LONCHAS;
  if (ml >= v[LONCHAS]!) return alto;
  while (b - a > 1) { const m = (a + b) >> 1; if (v[m]! > ml) b = m; else a = m; }
  return (a + Math.max(0, ml - v[a]!) / (v[b]! - v[a]!)) * alto / LONCHAS;
}
/** En el porrón manda el pico: por ahí se sale antes que por la boca. */
export const TOPE = Object.fromEntries(VIDRIOS.map(n => { const { pico }: Perfil = PERFILES[n]; return [n, pico ? volumen(HUECOS[n], pico.a[1] / 1000) : HUECOS[n].v[LONCHAS]!]; })) as Record<Vidrio, number>;

/**
 * La nota del aire que queda encima del agua, en hercios: la primera resonancia de una columna cerrada por abajo y abierta por arriba, con el ancho
 * cambiando a cada altura (ecuación de Webster). Da c/4L en un tubo y la botella que silba cuando hay cuello.
 */
export function resonancia(h: Hueco, z: number): number {
  const N = 60, de = Math.min(z, h.alto - 0.004), boca = radio(h, h.alto), largo = h.alto - de, dx = largo / N, a = Array.from({ length: N }, (_, i) => radio(h, de + (i + 0.5) * dx) ** 2);
  /** Presión en la boca, con lo que el aire de fuera alarga la columna: pasa por cero en la resonancia. */
  const fuera = (f: number) => {
    const k2 = (2 * Math.PI * f / 343) ** 2;
    let p = 1, u = 0;
    for (const s of a) { u -= k2 * s * p * dx; p += u / s * dx; }
    return p + u / (boca * boca) * 0.61 * boca;
  };
  let f = 40;
  while (fuera(f * 1.08) > 0 && f < 6000) f *= 1.08;
  let g = f * 1.08;
  for (let i = 0; i < 10; i++) { const m = (f + g) / 2; if (fuera(m) > 0) f = m; else g = m; }
  return f;
}

// ---- El agua ----

/** La cortina del caño, de lado, y lo que se aparta la teja de ella al soltarla. */
export const CORTINA = 0.02;
const APARTE = 0.004;
/** Al poner el dedo, la teja llega enseguida al chorrito; manteniéndolo, tarda un segundo en meterse del todo, y al soltar se aparta. En metros por segundo. */
const CHORRITO = CORTINA * 0.15, LLEGA = 0.12, METE = CORTINA - CHORRITO, APARTA = 0.6;
/** La teja: lo que corre el agua por ella, su ancho, la cuesta y lo áspera que está del musgo (el coeficiente de Manning). */
export const TEJA = { largo: 0.1, ancho: 0.04, cuesta: 0.06, musgo: 0.03 };
/** El labio de la teja retirada: su altura sobre la roca y lo que se pasa del eje del recipiente. */
export const LABIO = { alto: 0.32, x: 0.009 };
/** El musgo que cuelga del labio frena el agua: sale con esta parte de la velocidad que trae. */
export const FRENO = 0.35;
const TRAMOS = 10, TRAMO = TEJA.largo / TRAMOS, CORRE = Math.sqrt(TEJA.cuesta) / TEJA.musgo;
/** Caudal de un canal ancho con esos mililitros en un tramo: Manning, en ml/s. Y lo rápido que va. */
export function corre(ml: number, tramo = TRAMO): { caudal: number; rapidez: number } {
  const hondo = ml * 1e-6 / (TEJA.ancho * tramo), rapidez = CORRE * Math.cbrt(hondo * hondo);
  return { caudal: rapidez * hondo * TEJA.ancho * 1e6, rapidez };
}

export interface Ronda { modelo: Vidrio; tuyo: Vidrio; ml: number; caudal: number }
/** La de prueba y las cinco que cuentan: parejas que engañan, unas a lo ancho y otras a lo alto. */
export function crearRondas(semilla: number): Ronda[] {
  const azar = crearAzar(semilla), uno = () => VIDRIOS[Math.floor(azar() * VIDRIOS.length)]!;
  for (;;) {
    const rondas: Ronda[] = [];
    let anchas = 0;
    for (let i = 0; i < 400 && rondas.length <= RONDAS; i++) {
      const modelo = uno(), tuyo = uno(), ml = Math.round(450 + azar() * 1050), segundos = 4.5 + azar() * 3;
      const a = nivel(HUECOS[modelo], ml), b = nivel(HUECOS[tuyo], ml), sube = b / a, antes = rondas.at(-1);
      if (modelo === tuyo || rondas.some(r => r.tuyo === tuyo) || antes?.modelo === modelo) continue;
      // Que quepa con holgura, que se vea por dónde va y que las dos alturas no se parezcan.
      if (ml * 1.3 > TOPE[tuyo] || ml * 1.05 > TOPE[modelo] || a < 0.035 || b < 0.035 || Math.abs(Math.log(sube)) < 0.26) continue;
      if (rondas.length && sube < 1) anchas++;
      rondas.push({ modelo, tuyo, ml, caudal: Math.round(ml / segundos) });
    }
    if (rondas.length > RONDAS && anchas >= 2 && anchas <= 3) return rondas;
  }
}

/** Una porción de agua en el aire: la que se suelta en el paso `i`. */
export interface Gota { i: number; x: number; y: number; vx: number; vy: number; ml: number }
export interface Echada {
  i: number;
  /** Lo metida que está la teja en la cortina, en metros; en negativo, apartada. */
  teja: number;
  /** Mililitros en cada tramo de la teja, del caño al labio. */
  tramos: number[]; gotas: Gota[];
  /** Mililitros por segundo que salen del labio, los que han salido y los que ya han caído, cuenten o rebosen. */
  caudal: number; sale: number; echado: number;
  /** Pasos que lleva el dedo levantado. */
  suelto: number;
  /** Si ya no se echa más. */
  fin: boolean;
}
export const empezar = (): Echada => ({ i: 0, teja: -APARTE, tramos: Array<number>(TRAMOS).fill(0), gotas: [], caudal: 0, sale: 0, echado: 0, suelto: 0, fin: false });
/** Por dónde va el labio: con la teja a dentro, se acerca al caño. */
export const labioEn = (teja: number) => LABIO.x + teja;

/** Un paso, con el dedo puesto o sin él. */
export function avanzar(e: Echada, ronda: Ronda, toca: boolean): void {
  const echa = toca && !e.fin;
  e.teja = entre(e.teja + (echa ? e.teja < CHORRITO ? LLEGA : METE : -APARTA) * PASO, -APARTE, CORTINA);
  e.suelto = echa ? 0 : e.suelto + 1;
  // El agua que coge la teja y la que corre por ella, de tramo en tramo: lo que entra menos lo que sale.
  let entra = ronda.caudal * Math.max(0, e.teja) / CORTINA, rapidez = 0;
  e.tramos = e.tramos.map(ml => {
    const va = corre(ml), sale = Math.min(ml / PASO, va.caudal), queda = ml + (entra - sale) * PASO;
    entra = sale;
    rapidez = va.rapidez;
    return queda;
  });
  e.caudal = entra;
  if (entra > 0) { e.gotas.push({ i: e.i, x: labioEn(e.teja), y: LABIO.alto, vx: -rapidez * FRENO, vy: 0, ml: entra * PASO }); e.sale += entra * PASO; }
  const hueco = HUECOS[ronda.tuyo], agua = hueco.pie + nivel(hueco, e.echado);
  e.gotas = e.gotas.filter(g => {
    g.x += g.vx * PASO;
    g.y -= g.vy * PASO + GRAVEDAD * PASO * PASO / 2;
    g.vy += GRAVEDAD * PASO;
    if (g.y > agua) return true;
    e.echado += g.ml;
    return false;
  });
  if (++e.i * PASO >= TIEMPO || e.suelto * PASO >= QUIETO) e.fin = true;
}
/** Por debajo de esto ya no corre: es lo que se queda mojando el musgo. */
const GOTEO = 4;
export const acabada = (e: Echada) => e.fin && e.caudal < GOTEO && !e.tramos.some(ml => corre(ml).caudal >= GOTEO);

/** Continuo: pleno hasta el 1 % de error; al 5 %, 75; al 10 %, 52; al 20 %, 25. Lo que rebosa cuenta como echado. */
export function valorar(echado: number, { ml }: Ronda): { error: number; puntos: number } {
  const error = echado / ml - 1;
  return { error, puntos: Math.round(100 * Math.min(1, Math.exp((0.01 - Math.abs(error)) / 0.139))) };
}

/** Una ronda apuntada: a cuántos pasos del anterior cae cada cambio del dedo. Empieza levantado, así que el primero siempre es un cero: el toque que la abre. */
export type Jugada = number[];
/** Ninguna ronda dura tantos pasos: por si la jugada viene trucada. */
const LARGA = 3000;
const entero = (n: unknown, a: number, b: number) => entre(Math.round(Number(n)) || 0, a, b);
/** Lo que aún va por el aire al acabarse cae igual. */
const total = (e: Echada) => e.echado + e.gotas.reduce((s, g) => s + g.ml, 0);
export function repetir(ronda: Ronda, jugada: Jugada): number {
  const e = empezar(), l = Array.isArray(jugada) ? jugada : [];
  let toca = false, n = 0, cambio = 0;
  while (!acabada(e) && e.i < LARGA) {
    for (; n < l.length && cambio + entero(l[n], 0, LARGA) <= e.i; n++) { cambio += entero(l[n], 0, LARGA); toca = !toca; }
    avanzar(e, ronda, toca);
  }
  return total(e);
}
/** Echa en vivo y lo va apuntando: al repetirlo sale exactamente lo mismo. */
export function echar(ronda: Ronda) {
  const e = empezar(), jugada: Jugada = [];
  let ultimo = 0, antes = false;
  return {
    e, jugada, total: () => total(e),
    andar(toca: boolean): void {
      // Hasta el primer toque, y ya acabada, no hay nada que apuntar.
      if (acabada(e) || !jugada.length && !toca) return;
      if (toca !== antes) { jugada.push(e.i - ultimo); ultimo = e.i; antes = toca; }
      avanzar(e, ronda, toca);
    },
  };
}

/** Puntos de la partida, que se suman. La de prueba no viene en `jugadas`. */
export const puntuar = (semilla: number, jugadas: number[][]): number =>
  crearRondas(semilla).slice(1).reduce((suma, ronda, i) => suma + valorar(repetir(ronda, jugadas[i] ?? []), ronda).puntos, 0);
