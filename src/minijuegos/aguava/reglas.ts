import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras y deterministas: con la semilla y el recorrido del dedo se recalculan los puntos en cualquier sitio.
// Metros y segundos, vistos desde arriba. x: derecha, con el cero en el centro · y: hacia arriba en la pantalla.

export interface Punto { x: number; y: number }
/** Un punto del eje del sendero, cada centímetro: hacia dónde va, cuánto tuerce y la mitad de su ancho. */
export interface Hito extends Punto { tx: number; ty: number; curva: number; medio: number }
/** Lo que toca en un reto: es igual para todos. `libre`: del líquido al borde. `ideal`: segundos de quien lo hace muy bien. */
export interface Condiciones { eje: Hito[]; baches: Punto[]; libre: number; ideal: number }
export type Causa = 'arranque' | 'frenazo' | 'curva' | 'bache' | 'hierba';
/** Un arranque o un frenazo: lo más fuerte que ha sido, de cuándo a cuándo y la velocidad que ha cambiado. */
export interface Tiron { a: number; desde: number; hasta: number; dv: number }
/** `lado`: por dónde salió, en radianes. `tirones`: los que hubo mientras se salía. `v`: a cuánto iba, y `tope` a cuánto no se habría salido en esa curva. */
export interface Derrame extends Punto { t: number; lado: number; parte: number; causa: Causa; tiron: Tiron; tirones: number; v: number; tope: number }

export const TIRADAS = 3;
export const PUNTOS_MAXIMOS = 300;
export const PASO = 1 / 240;
/** El dedo se apunta 60 veces por segundo, en medios milímetros. */
export const POR_MUESTRA = 4, MILI = 2000;
/** Lo más que dura una carrera. */
export const LIMITE = 25;
export const MUESTRAS = LIMITE / PASO / POR_MUESTRA;
/** Un par de la jugada que dice que el dedo no está. */
export const SIN_DEDO = 9999;

export const MUNDO = { ancho: 1.15, alto: 1.42 };
export const GRAVEDAD = 9.81;
/** El orinal por dentro, y lo que levanta el líquido. */
export const RADIO = 0.1, HONDO = 0.09;
/** El vaivén del líquido: primer modo de un cilindro (arxiv.org/pdf/1608.06358). */
export const ONDA = Math.sqrt(1.849 * GRAVEDAD / RADIO * Math.tanh(1.84 * HONDO / RADIO));
export const PERIODO = 2 * Math.PI / ONDA;
/** El agua sola tardaría en calmarse; esto lleva su espuma. Y una ola grande rompe y se gasta antes. */
const CALMA = 0.06, ROMPE = 1.2;
/** Vertedero de pared delgada: caudal = 1,7 · ancho · altura^1,5. El 1,666 es la integral a lo largo del borde. */
const VERTEDERO = 1.7 * 1.666 * RADIO;
export const VOLUMEN = Math.PI * RADIO ** 2 * HONDO;
/** La mano: 140 N/m para 4,7 kg de orinal lleno, amortiguada para que no se pase: mitad contra el dedo, mitad de aplomo. Y no da más de `TOPE`. */
export const MUELLE = 30, FRENO = 0.85;
const AMORTIGUA = 2 * FRENO * Math.sqrt(MUELLE), TOPE = 8;
/** Al levantar el dedo se para solo, a este ritmo. */
export const SOLTAR = 1.5;
/** La hierba frena hasta dejar andar así de despacio, y empuja hacia el sendero más cuanto más adentro. */
const HIERBA = 0.12, AGARRE = 5, MATA = 160;
/** El bache: lo ancho que es y la cuesta que tiene. */
export const BACHE = 0.065;
const CUESTA = 0.1;
/** La losa de llegada, lo quieto que hay que estar y lo que se tarda en posarlo. */
export const LOSA = 0.13, QUIETO = 0.08;
const POSAR = 0.25;
export const REPOSO = 1.2;
/** Lo que se sube el borde con una aceleración sostenida. */
export const subida = (a: number) => RADIO * a / GRAVEDAD;

const clava = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

/** El eje, a partir de los puntos que lo estiran: una B-spline cúbica, repasada cada centímetro. */
function trazar(guia: Punto[]): Hito[] {
  const p = [guia[0]!, guia[0]!, ...guia, guia.at(-1)!, guia.at(-1)!], fino: Punto[] = [];
  for (let i = 0; i + 3 < p.length; i++) for (let k = 0; k < 60; k++) {
    const u = k / 60, b = [(1 - u) ** 3 / 6, (3 * u ** 3 - 6 * u * u + 4) / 6, (-3 * u ** 3 + 3 * u * u + 3 * u + 1) / 6, u ** 3 / 6];
    fino.push({ x: b.reduce((s, w, j) => s + w * p[i + j]!.x, 0), y: b.reduce((s, w, j) => s + w * p[i + j]!.y, 0) });
  }
  const eje: Hito[] = [];
  let falta = 0;
  for (let i = 1; i < fino.length; i++) {
    const a = fino[i - 1]!, b = fino[i]!, d = Math.hypot(b.x - a.x, b.y - a.y);
    for (; falta < d; falta += 0.01) eje.push({ x: a.x + (b.x - a.x) * falta / d, y: a.y + (b.y - a.y) * falta / d, tx: 0, ty: 0, curva: 0, medio: 0.14 });
    falta -= d;
  }
  const en = (i: number) => eje[clava(i, 0, eje.length - 1)]!;
  for (let i = 0; i < eje.length; i++) {
    const a = en(i - 2), b = en(i + 2), d = Math.hypot(b.x - a.x, b.y - a.y);
    eje[i]!.tx = (b.x - a.x) / d; eje[i]!.ty = (b.y - a.y) / d;
  }
  for (let i = 0; i < eje.length; i++) {
    const a = en(i - 3), b = en(i + 3);
    eje[i]!.curva = (a.tx * b.ty - a.ty * b.tx) / 0.06;
  }
  return eje;
}

/** La aceleración que aguanta sin salirse quien la coge poco a poco: de golpe subiría casi el doble. */
const aguanta = (libre: number) => 0.62 * GRAVEDAD * libre / RADIO;
/** Lo que había que tardar en ese tirón. */
export const debido = (c: Condiciones, t: Tiron) => Math.abs(t.dv) / aguanta(c.libre);

/** Los segundos de quien arranca, tuerce y para sin que la ola pase del borde. */
function tardar(eje: Hito[], libre: number): number {
  const a = aguanta(libre), v = eje.map(h => Math.min(0.6, Math.sqrt(1.25 * a / Math.max(0.01, Math.abs(h.curva)))));
  v[0] = v[v.length - 1] = 0.02;
  for (let i = 1; i < v.length; i++) v[i] = Math.min(v[i]!, Math.sqrt(v[i - 1]! ** 2 + 0.02 * a));
  for (let i = v.length - 2; i >= 0; i--) v[i] = Math.min(v[i]!, Math.sqrt(v[i + 1]! ** 2 + 0.02 * a));
  return v.reduce((s, n) => s + 0.01 / n, 0);
}

export function crearCondiciones(semilla: number): Condiciones {
  const azar = crearAzar(semilla), entre = (a: number, b: number) => a + (b - a) * azar();
  const libre = entre(0.006, 0.0075);
  // Se tira hasta que sale un sendero que no se pisa, sin codos imposibles y que cuesta lo mismo que los demás.
  for (;;) {
    const m = azar() < 0.5 ? -1 : 1, guia: Punto[] = [{ x: 0.36 * m, y: 0.15 }];
    for (let fila = 0; fila < 3; fila++) {
      const l = fila % 2 ? -m : m, y = 0.16 + 0.53 * fila;
      guia.push({ x: 0.13 * l, y: y + entre(-0.06, 0.08) }, { x: -0.13 * l, y: y + entre(-0.06, 0.08) });
      if (fila < 2) for (const [k, u] of [0.07, 0.265, 0.46].entries()) guia.push({ x: -l * (entre(0.3, 0.37) + (k === 1 ? 0.09 : 0)), y: y + u + entre(-0.02, 0.02) });
    }
    guia.push({ x: -0.36 * m, y: 1.23 + entre(-0.04, 0.03) });
    const eje = trazar(guia), n = eje.length;
    if (eje.some(h => Math.abs(h.curva) > 7 || Math.abs(h.x) > 0.415 || h.y < 0.14 || h.y > 1.28)) continue;
    const ideal = tardar(eje, libre);
    if (Math.abs(tardar(eje, 0.0115) - 7) > 0.2) continue;
    // Dos estrechos y dos baches a un lado, cada uno en su tramo.
    const tramos = [0.2, 0.4, 0.6, 0.8].map(t => Math.round(n * (t + entre(-0.05, 0.05)))), baches: Punto[] = [];
    const primero = azar() < 0.5 ? 0 : 1;
    tramos.forEach((c, i) => {
      const h = eje[c]!;
      if (i % 2 === primero) for (let k = 0; k < n; k++) eje[k]!.medio -= 0.055 * Math.exp(-(((k - c) / 13) ** 2));
      else { const d = azar() < 0.5 ? -0.06 : 0.06; baches.push({ x: h.x - h.ty * d, y: h.y + h.tx * d }); }
    });
    if (eje.some((h, i) => eje.some((o, j) => j > i + 90 && Math.hypot(h.x - o.x, h.y - o.y) < h.medio + o.medio + 0.07))) continue;
    return { eje, baches, libre, ideal };
  }
}

/** Una carrera en marcha. `ola`: lo que sube el borde, hacia donde sube. `agua`: la parte que queda. */
export interface Carrera {
  x: number; y: number; vx: number; vy: number; ola: Punto; sube: Punto; agua: number;
  t: number; hito: number; fuera: boolean; llega: number; fin: boolean; derrames: Derrame[];
  /** Lo último que ha pasado, para decir por qué se ha derramado. */
  tiron: Tiron; bache: number; hierba: number; dedo: Punto | null;
}

export const salir = (c: Condiciones): Carrera => ({
  x: c.eje[0]!.x, y: c.eje[0]!.y, vx: 0, vy: 0, ola: { x: 0, y: 0 }, sube: { x: 0, y: 0 }, agua: 1,
  t: 0, hito: 0, fuera: false, llega: 0, fin: false, derrames: [], tiron: { a: 0, desde: 0, hasta: 0, dv: 0 }, bache: -9, hierba: -9, dedo: null,
});

export const libreDe = (c: Condiciones, g: Carrera) => c.libre + (1 - g.agua) * HONDO;

/** Un paso de `PASO`. `f`: dónde tira el dedo y con qué velocidad, o nada si se ha soltado. */
export function paso(c: Condiciones, g: Carrera, f: { x: number; y: number; vx: number; vy: number } | null, dt = PASO): void {
  if (g.fin) return;
  g.t += dt;
  // El hito más cercano, sin saltar a otro tramo del sendero.
  const lejos = (i: number) => { const h = c.eje[i]; return h ? (g.x - h.x) ** 2 + (g.y - h.y) ** 2 : Infinity; };
  while (lejos(g.hito + 1) < lejos(g.hito)) g.hito++;
  while (lejos(g.hito - 1) < lejos(g.hito)) g.hito--;
  const h = c.eje[g.hito]!, v = Math.hypot(g.vx, g.vy), d = Math.hypot(g.x - h.x, g.y - h.y);
  let ax = 0, ay = 0;
  if (g.llega) { ax = -g.vx / POSAR; ay = -g.vy / POSAR; }
  else if (f) {
    ax = MUELLE * (f.x - g.x) + AMORTIGUA * (f.vx / 2 - g.vx); ay = MUELLE * (f.y - g.y) + AMORTIGUA * (f.vy / 2 - g.vy);
    const a = Math.hypot(ax, ay);
    if (a > TOPE) { ax *= TOPE / a; ay *= TOPE / a; }
  } else if (v) { const a = Math.min(SOLTAR, v / dt); ax = -a * g.vx / v; ay = -a * g.vy / v; }
  const largo = ax * h.tx + ay * h.ty, ancho = ay * h.tx - ax * h.ty;
  g.fuera = d > h.medio && !g.llega;
  if (g.fuera) {
    g.hierba = g.t;
    const roza = AGARRE * Math.max(0, 1 - HIERBA / (v || 1)), empuja = MATA * (d - h.medio) / d;
    ax -= roza * g.vx + empuja * (g.x - h.x); ay -= roza * g.vy + empuja * (g.y - h.y);
  }
  g.vx += ax * dt; g.vy += ay * dt; g.x += g.vx * dt; g.y += g.vy * dt;
  // El bache ladea el orinal hacia su centro.
  let bx = 0, by = 0;
  if (!g.llega) for (const b of c.baches) {
    const r = Math.hypot(b.x - g.x, b.y - g.y);
    if (r < BACHE && r) { const k = GRAVEDAD * CUESTA * Math.sin(Math.PI * r / BACHE) / r; bx += k * (b.x - g.x); by += k * (b.y - g.y); g.bache = g.t; }
  }
  // Un tirón dura mientras se acelera o se frena de verdad en el mismo sentido.
  const nuevo = Math.abs(largo) > 0.15 && (largo * g.tiron.a <= 0 || g.t - g.tiron.hasta > 0.15);
  if (Math.abs(largo) > 0.15) {
    if (nuevo) g.tiron = { a: largo, desde: g.t, hasta: g.t, dv: 0 };
    if (Math.abs(largo) > Math.abs(g.tiron.a)) g.tiron.a = largo;
    g.tiron.hasta = g.t; g.tiron.dv += largo * dt;
  }

  const alto = Math.hypot(g.ola.x, g.ola.y), roce = 2 * CALMA * ONDA * (1 + ROMPE * (alto / 0.02) ** 2);
  const w = ONDA ** 2, k = RADIO / GRAVEDAD;
  g.sube.x += (-w * (g.ola.x + k * (ax - bx)) - roce * g.sube.x) * dt; g.sube.y += (-w * (g.ola.y + k * (ay - by)) - roce * g.sube.y) * dt;
  g.ola.x += g.sube.x * dt; g.ola.y += g.sube.y * dt;
  const sale = Math.hypot(g.ola.x, g.ola.y), pasa = sale - libreDe(c, g);
  if (pasa > 0) {
    const parte = Math.min(g.agua, VERTEDERO * pasa ** 2 / Math.sqrt(sale) * dt / VOLUMEN), lado = Math.atan2(g.ola.y, g.ola.x);
    g.agua -= parte;
    let u = g.derrames.at(-1);
    if (!u || g.t - u.t > PERIODO * 0.6) {
      const curva = Math.abs(ancho) > Math.abs(g.tiron.a);
      const causa: Causa = g.t - g.hierba < 0.4 ? 'hierba' : g.t - g.bache < 0.3 ? 'bache' : curva ? 'curva' : g.tiron.a < 0 ? 'frenazo' : 'arranque';
      g.derrames.push(u = { t: g.t, x: g.x + Math.cos(lado) * RADIO * 1.25, y: g.y + Math.sin(lado) * RADIO * 1.25, lado, parte: 0, causa, tiron: g.tiron, tirones: 1, v, tope: v * Math.sqrt(Math.min(0.9, libreDe(c, g) / subida(Math.abs(ancho)))) });
    }
    if (nuevo) u.tirones++;
    // Si la ola la hacen crecer varios tirones, la culpa es del más gordo.
    if ((u.causa === 'arranque' || u.causa === 'frenazo') && Math.abs(g.tiron.dv) > Math.abs(u.tiron.dv)) { u.tiron = g.tiron; u.causa = g.tiron.a < 0 ? 'frenazo' : 'arranque'; }
    u.t = g.t; u.parte += parte;
  }
  const meta = c.eje.at(-1)!;
  if (!g.llega && g.hito > c.eje.length - 30 && v < QUIETO && Math.hypot(g.x - meta.x, g.y - meta.y) < LOSA) g.llega = g.t;
  if (g.llega ? g.t > g.llega + REPOSO : g.t >= LIMITE - 1e-9) g.fin = true;
}

/** Una muestra del dedo: `POR_MUESTRA` pasos entre el punto anterior y este. */
export function seguir(c: Condiciones, g: Carrera, x: number, y: number): void {
  const b = x === SIN_DEDO || y === SIN_DEDO ? null : { x: x / MILI, y: y / MILI }, a = g.dedo ?? b, T = POR_MUESTRA * PASO;
  for (let i = 1; i <= POR_MUESTRA; i++) {
    const u = i / POR_MUESTRA;
    paso(c, g, a && b ? { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, vx: (b.x - a.x) / T, vy: (b.y - a.y) / T } : null);
  }
  g.dedo = b;
}

const sano = (n: unknown) => typeof n === 'number' && Number.isFinite(n) ? clava(Math.round(n), -SIN_DEDO, SIN_DEDO) : SIN_DEDO;

/** La jugada es el recorrido del dedo: x, y, x, y… */
export function correr(c: Condiciones, jugada: number[]): Carrera {
  const g = salir(c), n = Array.isArray(jugada) ? Math.min(MUESTRAS, Math.floor(jugada.length / 2)) : 0;
  for (let i = 0; i < n && !g.fin; i++) seguir(c, g, sano(jugada[2 * i]), sano(jugada[2 * i + 1]));
  // Si la jugada se acaba antes de posarlo del todo, el resto va solo.
  while (n && !g.fin) seguir(c, g, SIN_DEDO, SIN_DEDO);
  return g;
}

/** Cada segundo que sobra suma, y todo se multiplica por lo que llega. */
export function puntosDe(c: Condiciones, g: Carrera): number {
  if (!g.llega) return 0;
  const prisa = (LIMITE - g.llega) / (LIMITE - c.ideal * 0.7), agua = clava((g.agua - 0.6) / 0.4, 0, 1);
  return Math.round(PUNTOS_MAXIMOS * clava(prisa, 0, 1) * agua ** 2);
}

/** Cuenta la mejor. */
export function puntuar(semilla: number, jugadas: number[][]): number {
  const c = crearCondiciones(semilla);
  return Math.max(0, ...(Array.isArray(jugadas) ? jugadas : []).slice(0, TIRADAS).map(j => puntosDe(c, correr(c, j))));
}
