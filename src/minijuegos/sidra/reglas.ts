import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras: lo que sale de la botella, cómo cae y dónde da. En metros, segundos y mililitros, vistas de lado:
// `x` crece hacia la derecha y `y` hacia abajo, las dos desde la boca de la botella.

export const CULINES = 6, CULIN = 100;
/** Mililitros de más o de menos con los que la cantidad ya no vale nada. En el Mundial se mide igual, de 50 a 150. */
export const MARGEN = 50;
export const POR_CANTIDAD = 60, POR_BORDE = 40, PUNTOS_MAXIMOS = CULINES * (POR_CANTIDAD + POR_BORDE);
/** El paso de la cuenta. Los mandos se apuntan en el mismo paso, así que se puede repetir el culín exacto. */
export const PASO = 1 / 120;
export const GRAVEDAD = 9.81;
/** De la boca de la botella al borde del vaso. */
export const ALTURA = 1.4;
/** Segundos para echar un culín, desde la primera gota: pasado eso la sidra pierde la espuma y se corta. */
export const TIEMPO = 7;

/** Una botella de sidra por dentro: cuello, hombro y cuerpo. Los largos, desde la boca. */
export const BOTELLA = { boca: 0.0095, cuello: 0.075, hombro: 0.125, largo: 0.285, cuerpo: 0.0358 };
/** Radio por dentro a esa distancia de la boca. */
export function radioDe(s: number): number {
  const { boca, cuello, hombro, cuerpo } = BOTELLA;
  return s < cuello ? boca : s > hombro ? cuerpo : boca + (cuerpo - boca) * (1 - Math.cos(Math.PI * (s - cuello) / (hombro - cuello))) / 2;
}
/** Un vidrio en lonchas a lo largo de su eje, para medir lo que cabe. */
interface Hueco { gordo: number; lonchas: { s: number; r: number }[] }
const cortar = (largo: number, n: number, radio: (s: number) => number): Hueco => ({ gordo: largo / n, lonchas: Array.from({ length: n }, (_, i) => { const s = (i + 0.5) * largo / n; return { s, r: radio(s) }; }) });
const BOTELLON = cortar(BOTELLA.largo, 38, radioDe);

/** El vaso, inclinado 30 grados hacia la derecha: el borde bajo es el de ese lado. */
export const VASO = { alto: 0.12, boca: 0.044, base: 0.029, ladeo: 30 };
/** Lo que se ve de la boca desde arriba. */
export const HUECO = 2 * VASO.boca * Math.cos(VASO.ladeo * Math.PI / 180);
/** Rompe del todo en los primeros milímetros del borde; más adentro, cada vez menos. */
export const BORDE = 0.005, ADENTRO = 0.018;

/** Grados que se pueden inclinar: cero, tumbada; en positivo, con la boca abajo. */
export const INCLINACION = { menos: -45, mas: 60 };
/** Por dónde anda el borde del vaso. */
export const RECORRIDO = { menos: 0.08, mas: 0.23 };
/** Lo deprisa que gira la botella, en grados por segundo, y lo que se queda de rebosar al enderezarla. */
export const GIRO = 120, GUARDIA = 2;

const RAD = Math.PI / 180, entre = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

/** Mililitros que caben por debajo de un plano que cruza el eje a `z` de altura, con el eje subiendo `grados`, y los que caben de más por cada metro que suba. */
function caben({ gordo, lonchas }: Hueco, grados: number, z: number): { v: number; sube: number } {
  const sen = Math.sin(grados * RAD), cos = Math.cos(grados * RAD);
  let v = 0, sube = 0;
  for (const { s, r } of lonchas) {
    const u = entre((z - s * sen) / cos / r, -1, 1), m = Math.sqrt(1 - u * u);
    v += r * r * (Math.PI / 2 + Math.asin(u) + u * m);
    sube += r * m;
  }
  return { v: v * gordo * 1e6, sube: sube * gordo * 2e6 / cos };
}
const labio = (grados: number) => BOTELLA.boca * Math.cos(grados * RAD);
/** Lo que asoma la sidra por encima del labio; en negativo, lo que le falta para rebosar. Por Newton: `cerca` ahorra vueltas. */
export function asoma(grados: number, queda: number, cerca = 0, vueltas = 14): number {
  const l = labio(grados);
  for (let i = 0; i < vueltas; i++) { const { v, sube } = caben(BOTELLON, grados, cerca - l); cerca += entre((queda - v) / Math.max(sube, 1500), -0.02, 0.02); }
  return cerca;
}
/** La inclinación a la que empieza a caer. */
export function rebosa(queda: number): number {
  let a = INCLINACION.menos, b = INCLINACION.mas;
  for (let i = 0; i < 16; i++) { const m = (a + b) / 2; if (caben(BOTELLON, m, -labio(m)).v > queda) a = m; else b = m; }
  return (a + b) / 2;
}
const VASITO = cortar(VASO.alto, 24, s => VASO.base + (VASO.boca - VASO.base) * s / VASO.alto);
/** Hasta dónde llega la sidra en el vaso inclinado: altura sobre el centro del culo. */
export function nivel(ml: number): number {
  let a = -VASO.base, b = VASO.alto;
  for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (caben(VASITO, 90 - VASO.ladeo, m).v < ml) a = m; else b = m; }
  return (a + b) / 2;
}
/** Con la botella en guardia, a punto de rebosar. */
export const guardia = (queda: number) => Math.round((rebosa(queda) - GUARDIA) * 10) / 10;

/** Lo que sale por una boca redonda a medio llenar: la suma de Torricelli a cada altura. `lleno`: cuánta boca tapa. */
export function salida(grados: number, asoma: number): { caudal: number; rapidez: number; lleno: number } {
  const cos = Math.cos(grados * RAD), r = BOTELLA.boca, hondo = Math.min(2 * r, asoma / cos), N = 10;
  if (hondo <= 0) return { caudal: 0, rapidez: 0, lleno: 0 };
  let area = 0, sale = 0;
  for (let i = 0; i < N; i++) {
    const y = (i + 0.5) / N * hondo, ancho = 2 * Math.sqrt(y * (2 * r - y)) * hondo / N;
    area += ancho;
    sale += ancho * Math.sqrt(2 * GRAVEDAD * (asoma - y * cos));
  }
  return { caudal: 0.6 * sale * 1e6, rapidez: 0.97 * sale / area, lleno: hondo / (2 * r) };
}
/** Con la boca libre el aire entra por encima del chorro. Si se tapa, entra a borbotones: el gluglú. */
export const gluglu = (lleno: number) => { const k = entre((lleno - 0.55) / 0.35, 0, 1); return 0.4 * k * k * (3 - 2 * k); };
const BORBOTONES = 3.2;
/** Lo que empuja el aire de lado a un chorro, como a un alambre: 2 · 1,2 kg/m³ · 1,1 / (π · 1000 kg/m³). Más cuanto más fino. */
const ARRASTRE = 8.4e-4;

export interface Culin { queda: number; brisa: number }
export interface Condiciones { culines: Culin[]; racha: { ritmo: number; fase: number; fuerza: number }[] }
/** El de prueba y los seis que cuentan. */
export function crearCondiciones(semilla: number): Condiciones {
  const azar = crearAzar(semilla), culines: Culin[] = [];
  while (culines.length < 1 + CULINES) {
    const queda = Math.round(220 + azar() * 440), brisa = Math.round((azar() * 2 - 1) * 9) / 10, antes = culines.at(-1);
    // Cada uno, distinto del anterior: no vale repetir los mandos de antes.
    if (!antes || Math.abs(queda - antes.queda) > 110 && Math.abs(brisa - antes.brisa) > 0.3) culines.push({ queda, brisa });
  }
  return { culines, racha: [0.45, 0.8, 1.3].map((r, i) => ({ ritmo: r * (0.85 + 0.3 * azar()), fase: azar() * 6.283, fuerza: [0.2, 0.15, 0.08][i]! })) };
}
/** El aire de lado, en m/s, en el segundo `t` de la partida. */
export const brisaEn = ({ racha }: Condiciones, { brisa }: Culin, t: number) => racha.reduce((v, { ritmo, fase, fuerza }) => v + fuerza * Math.sin(ritmo * t + fase), brisa);

/** Una porción de chorro: la que sale en el paso `i`. */
export interface Gota { i: number; x: number; y: number; vx: number; vy: number; ml: number; caudal: number }
/** Grueso del chorro: por continuidad, adelgaza al coger velocidad. Más fino que eso ya son gotas. */
export const grueso = (g: Gota) => Math.max(0.0011, Math.sqrt(4e-6 * g.caudal / Math.PI / Math.hypot(g.vx, g.vy)));

export interface Echada {
  i: number; grados: number; queda: number; asoma: number; caudal: number; lleno: number; fase: number;
  gotas: Gota[];
  /** Mililitros que han salido, los que están en el vaso y los que han roto en su borde. */
  sale: number; dentro: number; roto: number;
  /** Suma de lo que cae por lo adentro que cae, para saber dónde ha dado de media. */
  hondo: number;
  /** Lo último que ha caído: a qué distancia del borde, hacia adentro, y cuánto rompe. */
  cae: { x: number; i: number; ml: number; rompe: number } | null;
  /** Paso de la primera gota. */
  desde: number;
  corta: boolean;
}
export const empezar = ({ queda }: Culin, grados = guardia(queda)): Echada => ({ i: 0, grados, queda, asoma: asoma(grados, queda), caudal: 0, lleno: 0, fase: 0, gotas: [], sale: 0, dentro: 0, roto: 0, hondo: 0, cae: null, desde: -1, corta: false });

/** De lo que cae a esa distancia del borde, qué parte entra y qué parte rompe. */
export function repartir(adentro: number, d: number): { entra: number; rompe: number } {
  const entra = entre(adentro / d + 0.5, 0, 1) * entre((HUECO - adentro) / d + 0.5, 0, 1);
  return { entra, rompe: entra * entre((ADENTRO - adentro) / (ADENTRO - BORDE), 0, 1) };
}

/** Un paso: el vaso con el borde en `vaso`, la botella buscando `grados` (o enderezándose si se ha cortado) y el aire que hace. */
export function avanzar(e: Echada, vaso: number, grados: number, aire: number): void {
  const busca = e.corta ? INCLINACION.menos : entre(grados, INCLINACION.menos, INCLINACION.mas);
  e.grados += entre(busca - e.grados, -GIRO * PASO, GIRO * PASO);
  e.asoma = asoma(e.grados, e.queda, e.asoma, 2);
  const { caudal, rapidez, lleno } = salida(e.grados, e.asoma);
  e.fase += 2 * Math.PI * BORBOTONES * PASO;
  const late = 1 + gluglu(lleno) * Math.sin(e.fase);
  e.lleno = lleno;
  e.caudal = caudal * late;
  const ml = Math.min(e.queda, e.caudal * PASO);
  if (ml > 0) {
    if (e.desde < 0) e.desde = e.i;
    const v = rapidez * Math.sqrt(late), a = Math.max(0, e.grados) * RAD;
    e.gotas.push({ i: e.i, x: 0, y: 0, vx: v * Math.cos(a), vy: v * Math.sin(a), ml, caudal: e.caudal });
    e.queda -= ml;
    e.sale += ml;
  }
  e.gotas = e.gotas.filter(g => {
    const d = grueso(g), va = aire - g.vx, ax = ARRASTRE / d * va * Math.abs(va);
    g.x += g.vx * PASO + ax * PASO * PASO / 2;
    g.y += g.vy * PASO + GRAVEDAD * PASO * PASO / 2;
    g.vx += ax * PASO;
    g.vy += GRAVEDAD * PASO;
    if (g.y < ALTURA) return true;
    const x = g.x - (g.y - ALTURA) * g.vx / g.vy, { entra, rompe } = repartir(vaso - x, d);
    e.dentro += g.ml * entra;
    e.roto += g.ml * rompe;
    e.hondo += g.ml * (vaso - x);
    e.cae = { x, i: e.i, ml: g.ml, rompe };
    return false;
  });
  if (e.desde >= 0 && (e.i - e.desde) * PASO >= TIEMPO) e.corta = true;
  e.i++;
}
export const acabada = (e: Echada) => e.corta && !e.caudal && !e.gotas.length;

/** Continuo: cada mililitro y cada gota que rompe cuentan. */
export function valorar({ sale, dentro, roto }: { sale: number; dentro: number; roto: number }): { cantidad: number; borde: number; puntos: number } {
  const cantidad = POR_CANTIDAD * Math.max(0, 1 - Math.abs(dentro - CULIN) / MARGEN), borde = POR_BORDE * roto / Math.max(CULIN, sale);
  return { cantidad, borde, puntos: Math.round(cantidad + borde) };
}

/** Un culín apuntado, desde la primera gota: en qué paso de la partida cae, con qué inclinación y, de tres en tres, cada cambio: cuántos pasos después, el borde del vaso y lo que pide la botella, o `CORTE`. En décimas de milímetro y centésimas de grado. */
export type Jugada = number[];
export const CORTE = 99999;
/** Ningún culín dura tantos pasos: por si la jugada viene trucada. */
const TOPE = 1200;
const entero = (n: unknown, a: number, b: number) => entre(Math.round(Number(n)) || 0, a, b);
/** Un paso con los mandos ya apuntados. */
const andar = (condiciones: Condiciones, culin: Culin, e: Echada, cero: number, vaso: number, pide: number) => {
  if (pide === CORTE) e.corta = true;
  avanzar(e, vaso / 1e4, pide / 100, brisaEn(condiciones, culin, (cero + e.i) * PASO));
};
export function repetir(condiciones: Condiciones, cual: number, jugada: Jugada): Echada {
  const culin = condiciones.culines[cual]!;
  if (!Array.isArray(jugada) || jugada.length < 5) return empezar(culin);
  const cero = entero(jugada[0], 0, 1e7), e = empezar(culin, entero(jugada[1], -4500, 6000) / 100);
  let vaso = 0, pide = 0, n = 2, toca = 0;
  while (!acabada(e) && e.i < TOPE) {
    for (; n + 2 < jugada.length && (toca + entero(jugada[n], 0, TOPE)) <= e.i; n += 3) {
      toca += entero(jugada[n], 0, TOPE);
      vaso = entero(jugada[n + 1], 0, 5000);
      pide = jugada[n + 2] === CORTE ? CORTE : entero(jugada[n + 2], -4500, 6000);
    }
    andar(condiciones, culin, e, cero, vaso, pide);
  }
  return e;
}
/** Echa un culín en vivo y lo va apuntando ya redondeado: al repetirlo sale exactamente lo mismo. */
export function echar(condiciones: Condiciones, cual: number) {
  const culin = condiciones.culines[cual]!;
  let jugada: Jugada = [], ultimo = 0;
  const yo = {
    e: empezar(culin),
    jugada: () => jugada,
    /** `paso`: el de la partida. */
    andar(paso: number, vaso: number, grados: number): void {
      // Hasta la primera gota no hay nada que apuntar.
      if (!yo.e.sale) { const de = Math.round(yo.e.grados * 100), { corta } = yo.e; yo.e = empezar(culin, de / 100); yo.e.corta = corta; jugada = [paso, de]; ultimo = 0; }
      const { e } = yo, v = entero(vaso * 1e4, 0, 5000), pide = e.corta ? CORTE : entero(grados * 100, -4500, 6000);
      if (jugada.length < 5 || jugada.at(-2) !== v || jugada.at(-1) !== pide) { jugada.push(e.i - ultimo, v, pide); ultimo = e.i; }
      andar(condiciones, culin, e, jugada[0]!, v, pide);
    },
  };
  return yo;
}

/** Puntos de la partida, que se suman. El de prueba no viene en `jugadas`. */
export const puntuar = (semilla: number, jugadas: number[][]): number => {
  const condiciones = crearCondiciones(semilla);
  return Array.from({ length: CULINES }, (_, i) => valorar(repetir(condiciones, i + 1, jugadas[i]!)).puntos).reduce((a, b) => a + b, 0);
};
