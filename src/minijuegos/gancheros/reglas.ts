import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras y deterministas: con la semilla y lo que empuja cada gancho se rehace la bajada entera.
// Metros, segundos, kilos y newtons, visto desde arriba. x: a la derecha · y: río abajo. El cauce es siempre el mismo, porque está pintado; cambian las piedras.

export interface Punto { x: number; y: number }
export interface Piedra extends Punto { r: number }
/** Un paso entre dos piedras: su centro, hacia dónde mira y lo que vale. */
export interface Paso extends Punto { tx: number; ty: number; niebla: boolean }
/** `agua`: velocidad y aceleración de la corriente en cada nudo de la cuadrícula, de cuatro en cuatro. */
export interface Rio { pasos: Paso[]; piedras: Piedra[]; agua: Float64Array }

export const TIRADAS = 3;
/** El paso de la cuenta, y cada cuántos se miran los ganchos: 60 veces por segundo. */
export const PASO = 1 / 120, POR_MUESTRA = 2;
/** Lo más que dura una bajada, y lo que se espera a un tronco atascado. */
export const LIMITE = 30, ATASCO = 4;
export const MUESTRAS = LIMITE / PASO / POR_MUESTRA;
/** Hasta dónde baja el centro del tronco, que sale de cero. */
export const LARGO_RIO = 19.6;
/** El banco de niebla, de lado a lado del río. */
export const NIEBLA = { de: 6.1, a: 14.7 };

/** Un pino de 3,6 metros y 44 cm. Flota medio hundido: `hondo` es lo que moja. */
export const TRONCO = { largo: 3.6, radio: 0.22, hondo: 0.26 };
export const MASA = 600 * Math.PI * TRONCO.radio ** 2 * TRONCO.largo;
/** De lado arrastra consigo tanta agua como desaloja (Morison, C = 1); a lo largo, casi nada. */
const MASA_LADO = 2 * MASA, MASA_LARGO = 1.05 * MASA, INERCIA = MASA_LADO * TRONCO.largo ** 2 / 12;
/** Freno del agua, ½·ρ·C·área: de lado, por metro de tronco, y a lo largo, entero. */
export const DE_LADO = 0.5 * 1000 * 1.1 * TRONCO.hondo, A_LO_LARGO = 0.5 * 1000 * 0.9 * 0.1;
/** Lo que se revuelve el agua, en m/s: hace que hasta una deriva pequeña encuentre freno. */
const REVUELTO = 0.3;
/** Lo que empuja un gancho a tope, y a qué distancia del centro: a un metro mueve su extremo y el otro apenas se va. Se juega con uno cada vez. */
export const EMPUJE = 500, AGARRE = 1;
const REBOTE = 0.2, ROCE = 0.15;

/** Del centro de un paso a la piedra. Atravesado no se cabe. */
export const HUECO = 1.3;
/** Hasta aquí es pleno; con `FUERA` ya no vale nada: el tronco roza la piedra. */
export const CLAVADO = 0.05, FUERA = HUECO - TRONCO.radio;
/** Lo que vale un paso a la vista y en la niebla, mitad por la punta y mitad por la cola. */
export const A_LA_VISTA = 50, EN_NIEBLA = 100;
export const PUNTOS_MAXIMOS = 2 * A_LA_VISTA + 2 * EN_NIEBLA;
export const vale = (p: Paso) => p.niebla ? EN_NIEBLA : A_LA_VISTA;

const entre = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

/** El cauce: dos hoces suaves. La mitad del ancho se mide en horizontal. */
export const cauce = (y: number) => 0.95 * Math.sin((y + 2) * 0.33);
export const mitad = (y: number) => 5.1 + 0.35 * Math.cos((y - 3) * 0.47);
const D = 0.01, cuesta = (f: (y: number) => number, y: number) => (f(y + D) - f(y - D)) / (2 * D);

/** Metros cuadrados por segundo que bajan, y cómo se reparten de orilla a orilla: más deprisa por el centro. */
export const CAUDAL = 8.5;
const corre = (u: number) => (u - 0.2 * u ** 3 - 0.4 / 9 * u ** 9) / 1.5111;

const NUDO = 0.2, X0 = -7, Y0 = -5, COLS = 71, FILAS = 151;

/**
 * Función de corriente: el agua ni sale ni entra por las orillas, se aprieta en los estrechos y rodea cada piedra como un cilindro en flujo ideal.
 * Detrás de cada una queda un remanso, que se va cerrando.
 */
export function correr(piedras: Piedra[]): Float64Array {
  const psi = new Float64Array(COLS * FILAS), agua = new Float64Array(COLS * FILAS * 4);
  const base = (x: number, c: number, m: number) => { const u = (x - c) / m; return CAUDAL * (Math.abs(u) < 1 ? corre(u) : 0.5 * Math.sign(u)); };
  const suya = piedras.map(p => base(p.x, cauce(p.y), mitad(p.y)));
  for (let j = 0; j < FILAS; j++) {
    const y = Y0 + j * NUDO, c = cauce(y), m = mitad(y);
    for (let i = 0; i < COLS; i++) {
      const x = X0 + i * NUDO, antes = base(x, c, m);
      let v = antes;
      piedras.forEach((p, k) => {
        const q = ((x - p.x) ** 2 + (y - p.y) ** 2) / p.r ** 2;
        if (q < 12) v -= (antes - suya[k]!) * (q > 1 ? ((12 - q) / 11) ** 2 / q : 1);
      });
      psi[j * COLS + i] = v;
    }
  }
  const nudos = (borde: number, hacer: (k: number, i: number, j: number) => void) => { for (let j = borde; j < FILAS - borde; j++) for (let i = borde; i < COLS - borde; i++) hacer(j * COLS + i, i, j); };
  nudos(1, (k, i, j) => {
    let queda = 1;
    for (const p of piedras) {
      const x = X0 + i * NUDO - p.x, y = Y0 + j * NUDO - p.y;
      if (y < -2 || y > 9 || Math.abs(x) > 5) continue;
      const s = cuesta(cauce, p.y), l = Math.hypot(1, s) * p.r, a = (x * s + y) / l, b = (x - y * s) / l;
      if (a > 0) queda *= 1 - 0.8 * Math.min(1, a) * Math.exp(-a / 2.5 - (b / (0.9 + 0.12 * a)) ** 2);
    }
    agua[k * 4] = -queda * (psi[k + COLS]! - psi[k - COLS]!) / (2 * NUDO);
    agua[k * 4 + 1] = queda * (psi[k + 1]! - psi[k - 1]!) / (2 * NUDO);
  });
  nudos(2, k => {
    const u = agua[k * 4]! / (2 * NUDO), v = agua[k * 4 + 1]! / (2 * NUDO), de = (n: number, m: number) => agua[(k + n) * 4 + m]! - agua[(k - n) * 4 + m]!;
    agua[k * 4 + 2] = u * de(1, 0) + v * de(COLS, 0);
    agua[k * 4 + 3] = u * de(1, 1) + v * de(COLS, 1);
  });
  return agua;
}
/** La corriente en un punto: velocidad y aceleración. Se deja en `sale`, que se llama miles de veces. */
export function mirar(agua: Float64Array, x: number, y: number, sale: number[] = [0, 0, 0, 0]): number[] {
  const a = entre((x - X0) / NUDO, 0, COLS - 1.001), b = entre((y - Y0) / NUDO, 0, FILAS - 1.001), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, k = (j * COLS + i) * 4, l = k + COLS * 4;
  for (let n = 0; n < 4; n++) sale[n] = (agua[k + n]! * (1 - u) + agua[k + n + 4]! * u) * (1 - v) + (agua[l + n]! * (1 - u) + agua[l + n + 4]! * u) * v;
  return sale;
}

/** Un extremo que cruza un paso: a cuántos metros del centro, a la derecha en positivo, y cuándo. */
export interface Cruce { e: number; t: number }
/** El tronco. `giro`: hacia dónde mira la punta, con el cero río abajo y en positivo hacia la derecha. `cruces`: por cada paso, punta y cola. */
export interface Bajada {
  x: number; y: number; vx: number; vy: number; giro: number; w: number; t: number;
  cruces: [Cruce | null, Cruce | null][];
  /** Lo que ha avanzado y cuándo fue: para saber si está atascado. */
  tope: number; desde: number;
  /** El último golpe: su fuerza, en m/s, dónde y en qué segundo. */
  golpe: { t: number; v: number; x: number; y: number };
  fin: '' | 'llega' | 'atasco';
}
export const soltar = (): Bajada => ({
  x: cauce(0), y: 0, vx: 0, vy: 0.8, giro: 0.15, w: 0, t: 0, cruces: Array.from({ length: 4 }, () => [null, null]), tope: 0, desde: 0, golpe: { t: -9, v: 0, x: 0, y: 0 }, fin: '',
});
/** Un punto del tronco, a `s` metros del centro hacia la punta. */
export const enTronco = (b: Bajada, s: number): Punto => ({ x: b.x + s * Math.sin(b.giro), y: b.y + s * Math.cos(b.giro) });

const TROZOS = 8, a4 = [0, 0, 0, 0];

/** Un paso de `dt`. `punta` y `cola`: lo que empuja cada gancho, de −1 a 1, siempre a través del tronco. */
export function andar(rio: Rio, b: Bajada, punta: number, cola: number, dt = PASO): void {
  if (b.fin) return;
  // Medio paso antes de mirar las fuerzas y medio después: la mitad de error con las mismas cuentas.
  const medio = () => { b.x += b.vx * dt / 2; b.y += b.vy * dt / 2; b.giro += b.w * dt / 2; };
  medio();
  const { largo, radio } = TRONCO, dx = Math.sin(b.giro), dy = Math.cos(b.giro), nx = dy, ny = -dx;
  // Cada trozo nota el agua que tiene debajo: por eso una corriente desigual lo gira.
  let lado = EMPUJE * (punta + cola), eje = 0, par = EMPUJE * AGARRE * (punta - cola);
  for (let i = 0; i < TROZOS; i++) {
    const s = ((i + 0.5) / TROZOS - 0.5) * largo;
    mirar(rio.agua, b.x + s * dx, b.y + s * dy, a4);
    const rx = a4[0]! - b.vx - b.w * s * nx, ry = a4[1]! - b.vy - b.w * s * ny, rn = rx * nx + ry * ny, rd = rx * dx + ry * dy;
    // El freno del agua, y lo que tira de él el agua que acelera (Froude y Krylov).
    const f = (DE_LADO * largo * rn * Math.sqrt(rn * rn + REVUELTO ** 2) + MASA_LADO * (a4[2]! * nx + a4[3]! * ny)) / TROZOS;
    lado += f;
    // El agua que le llega sesgada lo atraviesa (par de Munk).
    par += f * s - (MASA_LADO - MASA_LARGO) * rn * rd / TROZOS;
    eje += (A_LO_LARGO * rd * Math.sqrt(rd * rd + REVUELTO ** 2) + MASA_LARGO * (a4[2]! * dx + a4[3]! * dy)) / TROZOS;
  }
  const an = lado / MASA_LADO, ad = eje / MASA_LARGO;
  b.vx += (an * nx + ad * dx) * dt; b.vy += (an * ny + ad * dy) * dt; b.w += par / INERCIA * dt;
  medio();
  b.t += dt;

  // Acuñado entre dos piedras, sacarlo de una lo mete en la otra: se repasa hasta que cabe.
  for (let toca = true, i = 0; toca && i < 6; i++) {
    toca = false;
    for (const p of rio.piedras) {
      const s = entre((p.x - b.x) * Math.sin(b.giro) + (p.y - b.y) * Math.cos(b.giro), -largo / 2, largo / 2), q = enTronco(b, s), d = Math.hypot(q.x - p.x, q.y - p.y) || 1e-9;
      if (d < p.r + radio) { chocar(b, s, (q.x - p.x) / d, (q.y - p.y) / d, p.r + radio - d); toca = true; }
    }
    for (const s of [-largo / 2, 0, largo / 2]) {
      const q = enTronco(b, s), c = cauce(q.y), l = q.x < c ? -1 : 1, k = cuesta(cauce, q.y) + l * cuesta(mitad, q.y), h = Math.hypot(1, k), mete = ((q.x - c) * l - mitad(q.y)) / h + radio;
      if (mete > 0) { chocar(b, s, -l / h, l * k / h, mete); toca = true; }
    }
  }

  rio.pasos.forEach((p, i) => [largo / 2, -largo / 2].forEach((s, cual) => {
    if (b.cruces[i]![cual]) return;
    const q = enTronco(b, s);
    if ((q.x - p.x) * p.tx + (q.y - p.y) * p.ty >= 0) b.cruces[i]![cual] = { e: (q.x - p.x) * p.ty - (q.y - p.y) * p.tx, t: b.t };
  }));
  if (b.y > b.tope + 0.3) { b.tope = b.y; b.desde = b.t; }
  if (b.y > LARGO_RIO) b.fin = 'llega';
  else if (b.t - b.desde > ATASCO || b.t >= LIMITE - 1e-9) b.fin = 'atasco';
}

/** Choque de un sólido con algo que no se mueve: rebota poco y roza. `cx`, `cy`: hacia dónde lo echa. */
function chocar(b: Bajada, s: number, cx: number, cy: number, mete: number): void {
  const dx = Math.sin(b.giro), dy = Math.cos(b.giro), nx = dy, ny = -dx;
  // Lo que se mueve ese punto por cada N·s en una dirección, contando el brazo.
  const cede = (ux: number, uy: number) => (ux * nx + uy * ny) ** 2 * (1 / MASA_LADO + s * s / INERCIA) + (ux * dx + uy * dy) ** 2 / MASA_LARGO;
  const dar = (ux: number, uy: number, j: number) => {
    const jn = j * (ux * nx + uy * ny) / MASA_LADO, jd = j * (ux * dx + uy * dy) / MASA_LARGO;
    b.vx += jn * nx + jd * dx; b.vy += jn * ny + jd * dy; b.w += jn * MASA_LADO * s / INERCIA;
  };
  const va = (ux: number, uy: number) => (b.vx + b.w * s * nx) * ux + (b.vy + b.w * s * ny) * uy, llega = -va(cx, cy);
  if (llega > 0) {
    if (llega > 0.2 && b.t - b.golpe.t > 0.25) b.golpe = { t: b.t, v: llega, ...enTronco(b, s) };
    const j = llega * (1 + (llega > 0.3 ? REBOTE : 0)) / cede(cx, cy);
    dar(cx, cy, j);
    dar(-cy, cx, entre(-va(-cy, cx) / cede(-cy, cx), -ROCE * j, ROCE * j));
  }
  // Y sale de donde se había metido, girando lo que le toca.
  const j = mete / cede(cx, cy), jn = j * (cx * nx + cy * ny), jd = j * (cx * dx + cy * dy) / MASA_LARGO;
  b.x += jn / MASA_LADO * nx + jd * dx; b.y += jn / MASA_LADO * ny + jd * dy; b.giro += jn * s / INERCIA;
}

/** De 1, clavado, a 0, rozando la piedra. */
const fino = (c: Cruce | null) => c ? entre(1 - (Math.abs(c.e) - CLAVADO) / (FUERA - CLAVADO), 0, 1) ** 2 : 0;
export const puntosEn = (rio: Rio, b: Bajada, i: number) => vale(rio.pasos[i]!) * (fino(b.cruces[i]![0]) + fino(b.cruces[i]![1])) / 2;
export const puntosDe = (rio: Rio, b: Bajada) => Math.round(rio.pasos.reduce((s, _, i) => s + puntosEn(rio, b, i), 0));

/** Dónde caen los cuatro pasos, río abajo. Los dos de en medio quedan en la niebla. */
const ALTURAS = [4.1, 8.4, 12.7, 16.9];

function sembrar(azar: () => number): Rio {
  const al = (a: number, b: number) => a + (b - a) * azar(), cm = (n: number) => Math.round(n * 100) / 100;
  const pasos: Paso[] = [], piedras: Piedra[] = [];
  let antes = 0;
  ALTURAS.forEach((alto, i) => {
    const y = cm(alto + al(-0.25, 0.25)), tope = mitad(y) - HUECO - 1.7;
    let o = 0;
    do o = al(-tope, tope); while (Math.abs(o - antes) < 1.1 || Math.abs(o - antes) > 2.5);
    // Se inclina hacia donde viene el tronco: al revés no habría sitio para enderezarlo.
    const sesgo = Math.atan(cuesta(cauce, y)) * 0.5 + Math.sign(o - antes) * al(-0.12, 0.34);
    antes = o;
    const p: Paso = { x: cm(cauce(y) + o), y, tx: Math.sin(sesgo), ty: Math.cos(sesgo), niebla: i === 1 || i === 2 };
    pasos.push(p);
    for (const lado of [-1, 1]) { const r = cm(al(0.5, 0.8)), d = lado * (HUECO + r); piedras.push({ x: p.x + p.ty * d, y: p.y - p.tx * d, r }); }
  });
  return { pasos, piedras, agua: correr(piedras) };
}

/** Lo que haría el tronco solo no puede valer casi nada: si la corriente lo enfila, se siembra otro río. */
export function crearRio(semilla: number): Rio {
  const azar = crearAzar(semilla);
  for (;;) {
    const rio = sembrar(azar);
    if (puntosDe(rio, repetir(rio, [])) < 0.08 * PUNTOS_MAXIMOS) return rio;
  }
}

const sano = (n: unknown) => typeof n === 'number' && Number.isFinite(n) ? entre(Math.round(n), -100, 100) : 0;
/** Una muestra de los ganchos, en tanto por ciento. */
export function empujar(rio: Rio, b: Bajada, punta: number, cola: number): void {
  for (let k = 0; k < POR_MUESTRA; k++) andar(rio, b, punta / 100, cola / 100);
}
/** La jugada es lo que empuja cada gancho, 60 veces por segundo: punta, cola, punta, cola… */
export function repetir(rio: Rio, jugada: number[]): Bajada {
  const b = soltar(), l = Array.isArray(jugada) ? jugada : [];
  for (let i = 0; !b.fin; i += 2) empujar(rio, b, sano(l[i]), sano(l[i + 1]));
  return b;
}

/** Cuenta la mejor. Una jugada vacía no se ha jugado. */
export function puntuar(semilla: number, jugadas: number[][]): number {
  const rio = crearRio(semilla);
  return Math.max(0, ...(Array.isArray(jugadas) ? jugadas : []).slice(0, TIRADAS).map(j => Array.isArray(j) && j.length ? puntosDe(rio, repetir(rio, j)) : 0));
}
