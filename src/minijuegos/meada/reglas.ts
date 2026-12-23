import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras: el chorro, lo que tarda en caer y la nieve que funde. En metros, segundos y mililitros.
// El suelo se ve desde arriba: `x` crece hacia la derecha e `y` hacia lo lejos, desde donde sale el chorro; `z`, la altura.

export const TIRADAS = 3, PUNTOS_MAXIMOS = TIRADAS * 100;
/** El paso de la cuenta. Los mandos se apuntan en estos mismos pasos, así que se puede repetir la meada exacta. */
export const PASO = 1 / 120;
export const GRAVEDAD = 9.81;
/** De dónde sale, los grados que mira hacia arriba y los milímetros de grueso. */
export const ALTURA = 0.85, ELEVA = 20, GRUESO = 2.7;
/** Una vejiga con ganas. Los mililitros que quedan cuando empieza a perder presión de verdad. */
export const VEJIGA = 300, APURO = 45;
/** Lo que da el mando de apretar, de nada a todo, en metros por segundo con la vejiga llena. */
export const SALIDA = { menos: 1.9, mas: 4.1 };
/** Grados a cada lado. */
export const GIRO = 26;
/** Segundos que se puede cortar, sumando todos los cortes: pasado eso, se acaba. */
export const AGUANTE = 6;
/** Lo que tardan los músculos en cambiar la presión y en abrir o cerrar. */
const TARDA = 0.1, GRIFO = 0.05;

const RAD = Math.PI / 180, entre = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n)), suave = (k: number) => { k = entre(k, 0, 1); return k * k * (3 - 2 * k); };

// ---- El chorro ----

/** Velocidad de salida con esa presión del mando y lo que queda dentro: la vejiga empuja menos según se vacía y al final se rinde. */
export const salida = (aprieta: number, queda: number): number =>
  (SALIDA.menos + (SALIDA.mas - SALIDA.menos) * aprieta) * Math.sqrt((0.8 + 0.2 * queda / VEJIGA) * (0.25 + 0.75 * Math.min(1, queda / APURO)));
/** Mililitros por segundo a esa velocidad, con el grifo abierto del todo. */
export const caudal = (rapidez: number) => rapidez * Math.PI * GRUESO * GRUESO / 4;
/** Segundos que tarda un chorro así de grueso (en mm) en romperse en gotas: Rayleigh y Plateau, 12·√(ρ·d³/σ). */
export const rompe = (grueso: number) => 12 * Math.sqrt(1000 * (grueso / 1000) ** 3 / 0.06);
const ARRASTRE_COLUMNA = 2 * 1.2 * 1.1 / Math.PI / 1000, ARRASTRE_GOTA = 0.75 * 0.5 * 1.2 / 1000;

export interface Gota { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; ml: number; grueso: number; rota: number; i: number }
/** Un paso de una gota. Mientras es chorro solo la empuja el aire de lado; rota en gotas de 1,89 veces su grueso, la frena por todas partes. */
export function volar(g: Gota, aire: number, dt = PASO): void {
  const d = g.grueso / 1000, va = aire - g.vx;
  let ax = 0, ay = 0, az = -GRAVEDAD;
  if (g.t < g.rota) ax = ARRASTRE_COLUMNA / d * va * Math.abs(va);
  else { const k = ARRASTRE_GOTA / (1.89 * d) * Math.hypot(va, g.vy, g.vz); ax = k * va; ay = -k * g.vy; az -= k * g.vz; }
  g.x += g.vx * dt + ax * dt * dt / 2; g.y += g.vy * dt + ay * dt * dt / 2; g.z += g.vz * dt + az * dt * dt / 2;
  g.vx += ax * dt; g.vy += ay * dt; g.vz += az * dt;
  g.t += dt;
}
export function soltar(giro: number, rapidez: number, grueso = GRUESO, ml = 0, i = 0): Gota {
  const llano = rapidez * Math.cos(ELEVA * RAD), a = giro * RAD;
  return { x: 0, y: 0, z: ALTURA, vx: llano * Math.sin(a), vy: llano * Math.cos(a), vz: rapidez * Math.sin(ELEVA * RAD), t: 0, ml, grueso, rota: rompe(grueso), i };
}
/** Lleva una gota hasta la nieve. */
function caer(g: Gota, aire: number): boolean {
  volar(g, aire);
  if (g.z > 0) return false;
  const atras = g.z / g.vz;
  g.x -= g.vx * atras; g.y -= g.vy * atras;
  return true;
}
/** Dónde caería, sin aire, lo que saliera con los mandos así. */
export function caeria(giro: number, aprieta: number, queda: number, aire = 0): Gota {
  const g = soltar(giro, salida(aprieta, queda));
  while (!caer(g, aire));
  return g;
}

// ---- La nieve ----

/** Centímetros cúbicos de nieve en polvo que se lleva cada mililitro, a unos 35 grados: 4,18·35/334 g fundidos, a 0,15 g/cm³. */
export const FUNDE = 2.9;
/** La cuadrícula, en centímetros: dónde empieza y cuántas casillas de `CASILLA`. */
export const CASILLA = 1, NIEVE = { x: -115, y: 40, ancho: 230, alto: 220 };
/** Lo que se desparrama, en cm: más cuanto más cae. */
export const desparrama = (ml_s: number) => 0.9 + 0.035 * ml_s;
/** Con estos centímetros de hondo el surco ya cuenta entero. */
export const HONDO = 0.3;
/** Un montoncito de calor en `x`, `y` (cm): suma en la cuadrícula los centímetros que hunde. */
export function fundir(nieve: Float32Array, x: number, y: number, ml: number, s: number, casilla = CASILLA, { x: x0, y: y0, ancho, alto } = NIEVE): void {
  const nx = Math.round(ancho / casilla), ny = Math.round(alto / casilla), r = 3.2 * s, a = ml * FUNDE / (2 * Math.PI * s * s), k = -1 / (2 * s * s);
  const i0 = Math.max(0, Math.ceil((x - r - x0) / casilla - 0.5)), i1 = Math.min(nx - 1, Math.floor((x + r - x0) / casilla - 0.5)), j1 = Math.min(ny - 1, Math.floor((y + r - y0) / casilla - 0.5));
  const fila: number[] = [];
  for (let i = i0; i <= i1; i++) fila.push(Math.exp(k * (x0 + (i + 0.5) * casilla - x) ** 2));
  for (let j = Math.max(0, Math.ceil((y - r - y0) / casilla - 0.5)); j <= j1; j++) {
    const b = a * Math.exp(k * (y0 + (j + 0.5) * casilla - y) ** 2);
    for (let i = i0; i <= i1; i++) nieve[j * nx + i]! += b * fila[i - i0]!;
  }
}

// ---- Los dibujos ----

type Punto = [number, number];
const vuelta = (n: number, f: (a: number, k: number) => Punto): Punto[] => Array.from({ length: n + 1 }, (_, i) => f(i / n * 2 * Math.PI, i / n));
const { sin, cos, PI } = Math;
/** Une los puntos con una curva suave que pasa por todos. */
function curva(p: Punto[], cerrada: boolean): Punto[] {
  const n = p.length, en = (i: number) => cerrada ? p[(i + n) % n]! : p[entre(i, 0, n - 1)]!, sale: Punto[] = [];
  for (let i = 0; i < (cerrada ? n : n - 1); i++) for (let k = 0; k < 8; k++) {
    const t = k / 8, [a, b, c, d] = [en(i - 1), en(i), en(i + 1), en(i + 2)], q = (j: 0 | 1) => (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) / 2;
    sale.push([q(0), q(1)]);
  }
  sale.push(en(cerrada ? 0 : n - 1));
  return sale;
}
/** De un trazo, por rondas: el de prueba, los fáciles, los de esquinas y los que se cruzan o se enredan. */
const DIBUJOS: Record<string, () => Punto[]>[] = [
  { 'Una rosquilla': () => vuelta(48, a => [sin(a), cos(a)]) },
  {
    'Un corazón': () => vuelta(60, a => [16 * sin(a) ** 3, 13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a)]),
    'Una gota': () => vuelta(60, a => [0.86 * sin(a) * sin(a / 2) ** 1.6, 1.15 * cos(a)]),
    'Una luna': () => [...vuelta(40, (_, k) => { const a = (0.2 + 1.6 * k) * PI; return [cos(a), sin(a)] as Punto; }), ...vuelta(30, (_, k) => { const a = (1.69 - 1.38 * k) * PI; return [0.37 + 0.72 * cos(a), 0.72 * sin(a)] as Punto; }).slice(1, -1), [cos(0.2 * PI), sin(0.2 * PI)]],
    'Una pera': () => curva([[0, 1], [0.3, 0.85], [0.36, 0.4], [0.68, -0.1], [0.72, -0.6], [0.4, -0.95], [0, -0.95], [-0.4, -0.95], [-0.72, -0.6], [-0.68, -0.1], [-0.36, 0.4], [-0.3, 0.85]], true),
  },
  {
    'Una estrella': () => Array.from({ length: 11 }, (_, i): Punto => { const r = i % 2 ? 0.48 : 1, a = i * PI / 5; return [r * sin(a), r * cos(a)]; }),
    'Una nube': () => curva([[-0.95, -0.45], [-1.15, -0.1], [-0.85, 0.2], [-0.62, 0.18], [-0.5, 0.58], [-0.05, 0.75], [0.35, 0.5], [0.42, 0.28], [0.8, 0.35], [1.12, 0.02], [0.98, -0.42], [0.5, -0.5], [0, -0.5], [-0.5, -0.5]], true),
    'Un rayo': () => [[0.15, 1], [-0.6, -0.12], [-0.08, -0.12], [-0.32, -1], [0.6, 0.28], [0.1, 0.28], [0.52, 1], [0.15, 1]],
    'Una seta': () => [...vuelta(30, (_, k) => [-cos(PI * k), 0.05 + 0.85 * sin(PI * k)]), [0.32, -0.05], [0.4, -0.85], [-0.4, -0.85], [-0.32, -0.05], [-1, 0.05]],
  },
  {
    'Un lazo': () => vuelta(72, a => [1.15 * sin(a), 0.78 * sin(2 * a)]),
    'Un trébol': () => vuelta(96, a => { const r = 0.32 + 0.68 * cos(2 * a) ** 2; return [r * sin(a + PI / 4), r * cos(a + PI / 4)]; }),
    'Una bota': () => curva([[-0.5, 1], [0.12, 1], [0.14, 0.3], [0.3, -0.2], [0.85, -0.38], [0.98, -0.7], [0.75, -0.9], [0.1, -0.86], [-0.5, -0.9], [-0.58, -0.4], [-0.5, 0.2]], true),
    'Una caracola': () => vuelta(80, (_, k) => { const a = 4.6 * PI * k, r = 0.12 + 0.88 * k; return [r * sin(a), r * cos(a)]; }),
    'Una rúbrica': () => curva([[-1, 0.1], [-0.7, 0.75], [-0.35, 0.55], [-0.6, -0.3], [-0.2, -0.35], [0.1, 0.6], [0.4, 0.45], [0.15, -0.2], [0.5, -0.3], [0.95, 0.25], [0.7, -0.75], [-0.1, -0.72], [-0.85, -0.6]], false),
  },
];
/** Los metros de trazo de cada ronda, y el centro y el hueco donde caben. */
const LARGOS = [1.75, 1.95, 2.15, 2.3];
export const MARCO = { x: 0, y: 1.5, ancho: 0.8, alto: 0.88 };

export interface Dibujo { nombre: string; trazo: Punto[]; largo: number; viento: number }
export interface Condiciones { dibujos: Dibujo[]; racha: { ritmo: number; fase: number; fuerza: number }[] }
const medir = (t: Punto[]) => t.reduce((s, p, i) => i ? s + Math.hypot(p[0] - t[i - 1]![0], p[1] - t[i - 1]![1]) : 0, 0);
const caja = (t: Punto[], j: 0 | 1) => { const l = t.map(p => p[j]); return [Math.min(...l), Math.max(...l)] as const; };

/** El de prueba y los tres que cuentan: qué dibujo, cómo sale de torcido y qué viento hace. */
export function crearCondiciones(semilla: number): Condiciones {
  const azar = crearAzar(semilla), signo = () => azar() < 0.5 ? -1 : 1;
  const dibujos = DIBUJOS.map((ronda, n): Dibujo => {
    const nombres = Object.keys(ronda), nombre = nombres[Math.floor(azar() * nombres.length)]!;
    const gira = (azar() * 2 - 1) * 13 * RAD, estira = 1 + (azar() * 2 - 1) * 0.1, ladea = (azar() * 2 - 1) * 0.12, espejo = signo(), c = cos(gira), s = sin(gira);
    let trazo = ronda[nombre]!().map(([x, y]): Punto => { x = espejo * x * estira + ladea * y; y /= estira; return [x * c - y * s, x * s + y * c]; });
    const [x0, x1] = caja(trazo, 0), [y0, y1] = caja(trazo, 1), k = Math.min(LARGOS[n]! / medir(trazo), MARCO.ancho / (x1 - x0), MARCO.alto / (y1 - y0));
    const dx = MARCO.x + (azar() * 2 - 1) * (MARCO.ancho - (x1 - x0) * k) / 2, dy = MARCO.y + (azar() * 2 - 1) * (MARCO.alto - (y1 - y0) * k) / 2;
    trazo = trazo.map(([x, y]) => [(x - (x0 + x1) / 2) * k + dx, (y - (y0 + y1) / 2) * k + dy]);
    return { nombre, trazo, largo: medir(trazo), viento: Math.round(signo() * (n ? 0.4 + 0.7 * azar() : 0.3) * 10) / 10 };
  });
  return { dibujos, racha: [0.5, 0.9, 1.4].map((r, i) => ({ ritmo: r * (0.85 + 0.3 * azar()), fase: azar() * 2 * PI, fuerza: [0.18, 0.14, 0.08][i]! })) };
}
/** El aire de lado, en m/s, en el segundo `t` desde la primera gota. */
export const vientoEn = ({ racha }: Condiciones, { viento }: Dibujo, t: number) => racha.reduce((v, { ritmo, fase, fuerza }) => v + fuerza * sin(ritmo * t + fase), viento);

// ---- La cuenta ----

/** Centímetros a cada lado del trazo que hay que fundir, los que se perdonan y desde dónde es ya fuera del todo. */
export const TRAZO = 1.2, PERDONA = 4, FUERA = 11;
/** Distancia de cada casilla al trazo, en cm; lejos, sin calcular. */
export function distancias({ trazo }: Dibujo): Float32Array {
  const { x: x0, y: y0, ancho, alto } = NIEVE, d = new Float32Array(ancho * alto).fill(99);
  for (let n = 1; n < trazo.length; n++) {
    const [ax, ay, bx, by] = [trazo[n - 1]![0] * 100, trazo[n - 1]![1] * 100, trazo[n]![0] * 100, trazo[n]![1] * 100], ux = bx - ax, uy = by - ay, l = ux * ux + uy * uy || 1e-9;
    for (let j = Math.max(0, Math.floor(Math.min(ay, by) - FUERA - y0)); j < Math.min(alto, Math.max(ay, by) + FUERA - y0 + 1); j++)
      for (let i = Math.max(0, Math.floor(Math.min(ax, bx) - FUERA - x0)); i < Math.min(ancho, Math.max(ax, bx) + FUERA - x0 + 1); i++) {
        const x = x0 + i + 0.5 - ax, y = y0 + j + 0.5 - ay, k = entre((x * ux + y * uy) / l, 0, 1), m = j * ancho + i;
        d[m] = Math.min(d[m]!, Math.hypot(x - k * ux, y - k * uy));
      }
  }
  return d;
}
/** Partes, sobre lo que mide el dibujo: lo fundido del trazo y lo que se ha ido fuera. Los puntos, continuos: lo cubierto entre el dibujo y lo de fuera. */
export function valorar(nieve: Float32Array, lejos: Float32Array): { cubre: number; fuera: number; puntos: number } {
  let dibujo = 0, cubre = 0, fuera = 0;
  for (let n = 0; n < nieve.length; n++) {
    const d = lejos[n]!, en = 1 - entre(d - TRAZO + 0.5, 0, 1), m = Math.min(1, nieve[n]! / HONDO);
    dibujo += en;
    if (m) { cubre += en * m; fuera += m * suave((d - PERDONA) / (FUERA - PERDONA)); }
  }
  return { cubre: cubre / dibujo, fuera: fuera / dibujo, puntos: Math.round(100 * cubre / (dibujo + fuera)) };
}

// ---- Una meada ----

export interface Meada {
  i: number; giro: number; aprieta: number; rapidez: number; grifo: number; queda: number; aguanta: number;
  gotas: Gota[]; nieve: Float32Array;
  /** Lo último que ha caído. */
  cae: Gota | null;
  /** Ha empezado; está cortado; ya no sale más. */
  suelta: boolean; cortada: boolean; vacia: boolean;
}
export const empezar = (): Meada => ({ i: 0, giro: 0, aprieta: 0, rapidez: 0, grifo: 0, queda: VEJIGA, aguanta: AGUANTE, gotas: [], nieve: new Float32Array(NIEVE.ancho * NIEVE.alto), cae: null, suelta: false, cortada: true, vacia: false });

/** Un paso: hacia dónde mira, cuánto aprieta y si está abierto. `alCaer`: cada gota que da en la nieve. */
export function avanzar(m: Meada, giro: number, aprieta: number, abre: boolean, aire: number, alCaer?: (g: Gota, ancho: number) => void): void {
  m.giro = giro;
  // Al abrir ya sale con la presión del mando; luego los músculos la siguen con un poco de retraso.
  m.aprieta = m.suelta ? m.aprieta + (aprieta - m.aprieta) * (1 - Math.exp(-PASO / TARDA)) : aprieta;
  m.cortada = !abre;
  if (abre) m.suelta = true;
  else if (m.suelta && (m.aguanta -= PASO) <= 0) m.vacia = true;
  m.grifo = m.vacia ? 0 : entre(m.grifo + (abre ? 1 : -1) * PASO / GRIFO, 0, 1);
  m.rapidez = salida(m.aprieta, m.queda);
  // Cerrado del todo, ni la gota de los decimales.
  const ml = m.grifo < 0.01 ? 0 : Math.min(m.queda, m.grifo * caudal(m.rapidez) * PASO);
  if (ml > 0) {
    m.queda -= ml;
    m.gotas.push(soltar(giro, m.rapidez, GRUESO * Math.sqrt(m.grifo), ml, m.i));
    if (m.queda <= 0) m.vacia = true;
  }
  m.cae = null;
  m.gotas = m.gotas.filter(g => {
    if (!caer(g, aire)) return true;
    const s = desparrama(g.ml / PASO);
    fundir(m.nieve, g.x * 100, g.y * 100, g.ml, s);
    m.cae = g;
    alCaer?.(g, s);
    return false;
  });
  m.i++;
}
export const acabada = (m: Meada) => m.vacia && !m.gotas.length;

/** Una meada apuntada, de tres en tres: cuántos pasos después cambian los mandos, el giro y lo que aprieta, o `CORTE` y `FIN`. En centésimas de grado y milésimas. */
export type Jugada = number[];
export const CORTE = -1, FIN = -2;
const TOPE = Math.ceil((AGUANTE + 60) / PASO);
const entero = (n: unknown, a: number, b: number) => entre(Math.round(Number(n)) || 0, a, b);
const orden = (giro: number, aprieta: number): [number, number] => [entero(giro * 100, -GIRO * 100, GIRO * 100), entero(aprieta * 1000, 0, 1000)];
const andar = (c: Condiciones, d: Dibujo, m: Meada, giro: number, pide: number, alCaer?: (g: Gota, ancho: number) => void) => {
  if (pide === FIN) m.vacia = true;
  avanzar(m, giro / 100, pide < 0 ? m.aprieta : pide / 1000, pide >= 0 && !m.vacia, vientoEn(c, d, m.i * PASO), alCaer);
};
export function repetir(c: Condiciones, cual: number, jugada: Jugada): Meada {
  const d = c.dibujos[cual]!, m = empezar();
  if (!Array.isArray(jugada) || jugada.length < 3) return m;
  let giro = 0, pide = CORTE, n = 0, toca = 0;
  while (!acabada(m) && m.i < TOPE) {
    for (; n + 2 < jugada.length && toca + entero(jugada[n], 0, TOPE) <= m.i; n += 3) {
      toca += entero(jugada[n], 0, TOPE);
      giro = entero(jugada[n + 1], -GIRO * 100, GIRO * 100);
      pide = entero(jugada[n + 2], FIN, 1000);
    }
    // Sin soltar nada no corre el aguante: una jugada vacía no puede dar vueltas para siempre.
    if (!m.suelta && pide < 0) return m;
    andar(c, d, m, giro, pide);
  }
  return m;
}
/** Mea en vivo y lo va apuntando ya redondeado: al repetirlo sale exactamente lo mismo. Hasta la primera gota no corre nada. */
export function mear(c: Condiciones, cual: number) {
  const d = c.dibujos[cual]!, m = empezar(), jugada: Jugada = [];
  let ultimo = 0, antes: [number, number] = [NaN, NaN];
  return {
    m, jugada,
    andar(giro: number, aprieta: number, abre: boolean, alCaer?: (g: Gota, ancho: number) => void): void {
      if (!abre && !m.suelta) return;
      const [g, a] = orden(giro, aprieta), pide = abre ? a : CORTE;
      // Cortado, da igual hacia dónde mire: no se apunta.
      if (!m.vacia && (antes[1] !== pide || (abre && antes[0] !== g))) { jugada.push(m.i - ultimo, g, pide); ultimo = m.i; antes = [g, pide]; }
      andar(c, d, m, g, pide, alCaer);
    },
    /** Se da por acabada. */
    dejar(): void { if (!m.vacia && m.suelta) { jugada.push(m.i - ultimo, 0, FIN); m.vacia = true; } },
  };
}

/** Puntos de la partida, que se suman. La de prueba no viene en `jugadas`. */
export const puntuar = (semilla: number, jugadas: number[][]): number => {
  const c = crearCondiciones(semilla);
  return Array.from({ length: TIRADAS }, (_, i) => Array.isArray(jugadas?.[i]) ? valorar(repetir(c, i + 1, jugadas[i]!).nieve, distancias(c.dibujos[i + 1]!)).puntos : 0).reduce((a, b) => a + b, 0);
};
