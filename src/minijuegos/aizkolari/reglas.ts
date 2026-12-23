import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras: cómo entra un hacha en la madera, cuándo salta la astilla, cuánto cansa y cuánto vale cada tronco.
// El tronco se ve aserrado a lo largo: `x` va con el tronco, `y` hacia abajo desde la corteza. Centímetros, julios y segundos; grados desde la vertical.

export const TRONCOS_QUE_CUENTAN = 3;
/** Kilos del hacha y metros por segundo del hachazo más fuerte. */
export const MASA = 2.6, RAPIDEZ = 14;
/** Julios por cm² al cortar la fibra de través, y cuántas veces menos cuesta ir a favor de la veta. */
export const DURA = 9.4, FAVOR = 5;
/** Lo que cuesta, frente a madera sana, abrirse paso por un tajo cerrado y por un nudo. */
export const TAJO = 0.85, NUDO = 2.6;
/** Centímetros que se raja la madera por la veta para que salte la astilla. */
export const RAJA = 3;
/** Con menos madera que esta, el tronco se parte solo. */
export const PARTE = 1;
/** Hasta dónde se puede pegar, a cada lado, y la inclinación mayor. */
export const ANCHO = 12, INCLINADA = 60;
/** Aliento que se va en un hachazo a tope, segundos en recobrar dos tercios y parte de la energía que da quien no tiene ninguno. */
export const GASTO = 0.35, RECOBRA = 6, AGOTADO = 0.4;
/** Segundos entre hachazos y los que cuesta sacar el hacha por centímetro clavado al cuadrado: el doble de honda, cuatro veces más. */
export const COMPAS = 0.6, SACAR = 0.035;
/** Segundos por tronco. */
export const TIEMPO = 40;
/** El paso con que avanza el filo. */
const PASO = 0.1;

export type Punto = [number, number];
export interface Nudo { x: number; y: number; r: number }
/** `veta`: grados que la fibra se aparta del eje; positivos si baja hacia la derecha. `bueno`: hachazos de un buen jugador; `listo`: hachazos y tiempo que valen la nota entera. */
export interface Tronco { grueso: number; veta: number; nudos: Nudo[]; bueno: number; listo: number }
/** `perfil`: la superficie, de izquierda a derecha. `tajos`: cortes cerrados que siguen en la madera. */
export interface Corte { perfil: Punto[]; tajos: [Punto, Punto][] }
/** `entra` y `punta`: lo que recorre el filo. `clavada`: centímetros que el hacha se queda dentro. */
export interface Golpe { entra: Punto; punta: Punto; largo: number; astilla: Punto[] | null; clavada: number; nudo: boolean; falta: number; partido: boolean; corte: Corte }

const RAD = Math.PI / 180, LEJOS = 60;
export const nuevo = (): Corte => ({ perfil: [[-LEJOS, 0], [LEJOS, 0]], tajos: [] });
export const energia = (fuerza: number): number => MASA * (RAPIDEZ * fuerza) ** 2 / 2;

/** Cuánto se ha cavado en `x`. */
export function hondo(perfil: Punto[], x: number): number {
  let y = 0;
  for (let i = 1; i < perfil.length; i++) {
    const [x0, y0] = perfil[i - 1]!, [x1, y1] = perfil[i]!;
    if (x >= x0 && x <= x1) y = Math.max(y, x1 - x0 < 1e-9 ? Math.max(y0, y1) : y0 + (y1 - y0) * (x - x0) / (x1 - x0));
  }
  return y;
}

/** Parte de `a`-`b` en que lo corta `c`-`d`, de 0 a 1; si no lo corta, infinito. */
function cruce([ax, ay]: Punto, [bx, by]: Punto, [cx, cy]: Punto, [dx, dy]: Punto): number {
  const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy, det = rx * sy - ry * sx;
  if (Math.abs(det) < 1e-12) return Infinity;
  const k = ((cx - ax) * sy - (cy - ay) * sx) / det, q = ((cx - ax) * ry - (cy - ay) * rx) / det;
  return k >= -1e-9 && k <= 1 + 1e-9 && q >= -1e-9 && q <= 1 + 1e-9 ? Math.max(0, k) : Infinity;
}

/** En qué tramo de la superficie cae un punto suyo. */
function tramo(perfil: Punto[], [x, y]: Punto): number {
  let cual = 1, menor = Infinity;
  for (let i = 1; i < perfil.length; i++) {
    const [ax, ay] = perfil[i - 1]!, dx = perfil[i]![0] - ax, dy = perfil[i]![1] - ay, k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(ax + dx * k - x, ay + dy * k - y);
    if (d < menor - 1e-9) { menor = d; cual = i; }
  }
  return cual;
}

/** Hankinson: lo que cuesta un cm² según el ángulo entre el filo y la fibra. */
export function resistencia(angulo: number, veta: number): number {
  const favor = Math.sin((angulo + veta) * RAD) ** 2;
  return DURA / (1 + (FAVOR - 1) * favor);
}
/** Lo ancho que es el tronco a cada hondura. */
export const cuerda = (y: number, grueso: number): number => 2 * Math.sqrt(Math.max(1, y * (grueso - y)));
const enNudo = (t: Tronco, x: number, y: number) => t.nudos.some(n => Math.hypot(x - n.x, y - n.y) < n.r);

/** Primera madera que encuentra el filo si se apunta a `x` con esa inclinación. */
export function entrada(perfil: Punto[], x: number, angulo: number): Punto {
  const y = hondo(perfil, x), a: Punto = [x - (y + 1) * Math.tan(angulo * RAD), -1], b: Punto = [x, y + 1e-6];
  let k = 1;
  for (let i = 1; i < perfil.length; i++) k = Math.min(k, cruce(a, b, perfil[i - 1]!, perfil[i]!));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

/** Lo que hay por delante del filo: julios gastados al llegar a cada paso y lo que falta ahí, por la veta, hasta el hueco o hasta un tajo contrario. `sale`: dónde asoma el filo al aire, si asoma. */
export interface Trazado { corte: Corte; entra: Punto; sen: number; cos: number; paso: number; julios: number[]; sale: number; hueco: (s: number) => { d: number; tajo: number } }

export function trazar(t: Tronco, corte: Corte, x: number, angulo: number, paso = PASO): Trazado {
  const { perfil, tajos } = corte, entra = entrada(perfil, x, angulo), sen = Math.sin(angulo * RAD), cos = Math.cos(angulo * RAD), lado = angulo < 0 ? -1 : 1;
  const cuesta = resistencia(angulo, t.veta), vx = Math.cos(t.veta * RAD) * lado, vy = Math.sin(t.veta * RAD) * lado;
  function hueco(s: number): { d: number; tajo: number } {
    if (s >= sale - 1e-9) return { d: 0, tajo: -1 };
    const p: Punto = [entra[0] + sen * s, entra[1] + cos * s], q: Punto = [p[0] + vx * LEJOS, p[1] + vy * LEJOS];
    let d = Infinity, tajo = -1;
    for (let i = 1; i < perfil.length; i++) d = Math.min(d, cruce(p, q, perfil[i - 1]!, perfil[i]!) * LEJOS);
    tajos.forEach(([a, b], i) => { const k = (b[0] - a[0]) * lado < 0 ? cruce(p, q, a, b) * LEJOS : Infinity; if (k < d) { d = k; tajo = i; } });
    // La veta rodea los nudos: por ahí no se raja.
    for (const n of t.nudos) {
      const a = (n.x - p[0]) * vx + (n.y - p[1]) * vy;
      if (a > 0 && a < d && Math.hypot(p[0] + vx * a - n.x, p[1] + vy * a - n.y) < n.r) d = Infinity;
    }
    return { d, tajo };
  }
  /** Si por aquí ya pasó un tajo con casi la misma inclinación. */
  const usado = (px: number, py: number) => tajos.some(([a, b]) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), u = ((px - a[0]) * dx + (py - a[1]) * dy) / l;
    return u >= 0 && u <= l && Math.abs((px - a[0]) * dy - (py - a[1]) * dx) / l < 0.35 && Math.abs(dx / l - sen) < 0.12;
  });
  const julios = [0];
  let sale = Infinity;
  // Hasta que sale: por debajo del tronco o al hueco.
  for (let i = 0; i * paso < 40; i++) {
    const s = (i + 0.5) * paso, px = entra[0] + sen * s, py = entra[1] + cos * s;
    if (py >= t.grueso) break;
    if (i && py < hondo(perfil, px)) {
      sale = s * perfil.reduce((k, v, j) => j ? Math.min(k, cruce([entra[0] + sen * 1e-4, entra[1] + cos * 1e-4], [px, py], perfil[j - 1]!, v)) : k, 1);
      break;
    }
    julios.push(julios[i]! + cuesta * cuerda(py, t.grueso) * (enNudo(t, px, py) ? NUDO : 1) * (usado(px, py) ? TAJO : 1) * paso);
  }
  return { corte, entra, sen, cos, paso, julios, sale, hueco };
}

/** Un hachazo de `julios` por ese trazado. No cambia el corte: devuelve otro. */
export function pegar(t: Tronco, r: Trazado, julios: number): Golpe {
  const { corte: { perfil, tajos }, entra, sen, cos, paso } = r, en = (s: number): Punto => [entra[0] + sen * s, entra[1] + cos * s];
  let n = 0;
  while (n + 1 < r.julios.length && r.julios[n + 1]! <= julios) n++;
  const mas = r.julios[n + 1] === undefined ? 0 : (julios - r.julios[n]!) / (r.julios[n + 1]! - r.julios[n]!);
  const asoma = r.sale < Infinity && n + 1 === r.julios.length, largo = asoma ? r.sale : (n + mas) * paso, punta = en(largo);
  // La astilla salta desde lo más hondo que se pueda rajar.
  let salta = -1, corre = 0, por = -1, falta = Infinity;
  for (let i = n + 1; salta < 0 && (i > 2 || asoma && i > n); i--) {
    const s = i > n ? largo : i * paso, h = r.hueco(s);
    falta = Math.min(falta, h.d);
    if (h.d <= RAJA) { salta = s; corre = h.d; por = h.tajo; }
  }
  let nuevoPerfil = perfil, astilla: Punto[] | null = null;
  if (salta >= 0) {
    const p = en(salta), lado = sen < 0 ? -1 : 1, v = t.veta * RAD, q: Punto = [p[0] + Math.cos(v) * lado * corre, p[1] + Math.sin(v) * lado * corre];
    /** El suelo nuevo: el corte, la raja y, si la hay, la otra cara. */
    const suelo: Punto[] = [entra, p, q];
    if (por >= 0) suelo.push(tajos[por]![0]);
    if (lado < 0) suelo.reverse();
    const de = tramo(perfil, suelo[0]!), a = tramo(perfil, suelo.at(-1)!);
    astilla = [...suelo, ...perfil.slice(de, a).reverse()];
    nuevoPerfil = [...perfil.slice(0, de), ...suelo, ...perfil.slice(a)];
  }
  /** De cada tajo queda lo que sigue bajo la superficie. */
  const quedan: [Punto, Punto][] = [];
  for (const [a, b] of [...tajos, [en(Math.max(0, salta)), punta] as [Punto, Punto]]) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(l / 0.1), por = (i: number): Punto => [a[0] + (b[0] - a[0]) * i / m, a[1] + (b[1] - a[1]) * i / m];
    let i = m;
    while (i && por(i - 1)[1] >= hondo(nuevoPerfil, por(i - 1)[0]) - 0.02) i--;
    // Arranca justo en la superficie.
    let desde = por(i);
    if (i) {
      const aire = por(i - 1);
      let k = 1;
      for (let j = 1; j < nuevoPerfil.length; j++) k = Math.min(k, cruce(aire, desde, nuevoPerfil[j - 1]!, nuevoPerfil[j]!));
      desde = [aire[0] + (desde[0] - aire[0]) * k, aire[1] + (desde[1] - aire[1]) * k];
    }
    if (l * (1 - i / m) > 0.3) quedan.push([desde, b]);
  }
  const partido = Math.max(punta[1], ...nuevoPerfil.map(v => v[1])) >= t.grueso - PARTE;
  return { entra, punta, largo, astilla, clavada: largo - Math.max(0, salta), nudo: enNudo(t, ...en(largo + 0.2)), falta: salta >= 0 ? 0 : falta, partido, corte: { perfil: nuevoPerfil, tajos: quedan } };
}

// ---- La faena ----

/** `libre` y `reloj`, en milisegundos: cuándo sale el hacha y de cuándo es el aliento. */
export interface Faena { corte: Corte; golpes: number; reloj: number; aliento: number; libre: number; partido: boolean }
export const empezar = (): Faena => ({ corte: nuevo(), golpes: 0, reloj: 0, aliento: 1, libre: 0, partido: false });
export const alientoEn = (f: Faena, ms: number): number => 1 - (1 - f.aliento) * Math.exp(-Math.max(0, ms - f.reloj) / 1000 / RECOBRA);
/** Los julios que llegan a la madera. */
export const empuje = (fuerza: number, aliento: number): number => energia(fuerza) * mezcla(AGOTADO, 1, aliento);
const mezcla = (a: number, b: number, k: number) => a + (b - a) * k;

/** Milímetros, grados, tanto por ciento y milisegundos desde que se empezó el tronco. */
export type Hachazo = [x: number, angulo: number, fuerza: number, ms: number];
/** Un hachazo a esa faena. Si el hacha seguía clavada, cae en cuanto sale. */
export function hachazo(t: Tronco, f: Faena, [x, angulo, fuerza, ms]: Hachazo): { faena: Faena; golpe: Golpe } {
  const cuando = Math.max(ms, f.libre), aliento = alientoEn(f, cuando), golpe = pegar(t, trazar(t, f.corte, x / 10, angulo), empuje(fuerza / 100, aliento));
  return {
    golpe,
    faena: {
      corte: golpe.corte, golpes: f.golpes + 1, reloj: cuando, aliento: Math.max(0, aliento - GASTO * (fuerza / 100) ** 3),
      libre: Math.round(cuando + (COMPAS + SACAR * golpe.clavada ** 2) * 1000), partido: golpe.partido,
    },
  };
}

// ---- Los puntos ----

/** Un hachazo se paga como estos segundos. */
export const CARO = 2.5;
export const PUNTOS_TRONCO = 100, PUNTOS_MAXIMOS = PUNTOS_TRONCO * TRONCOS_QUE_CUENTAN;
/** Lo que vale, como mucho, dejarlo a medias. */
const A_MEDIAS = 20, CAE = 1.3;
export const avance = (t: Tronco, f: Faena): number => f.partido ? 1 : Math.min(1, Math.max(...f.corte.perfil.map(v => v[1])) / (t.grueso - PARTE));
export function valorar(t: Tronco, f: Faena): number {
  if (!f.partido) return Math.round(A_MEDIAS * avance(t, f));
  return Math.round(A_MEDIAS + (PUNTOS_TRONCO - A_MEDIAS) * Math.min(1, t.listo / (f.golpes + f.reloj / 1000 / CARO)) ** CAE);
}

const entero = (n: unknown, a: number, b: number) => Number.isInteger(n) && (n as number) >= a && (n as number) <= b;
/** Repite los hachazos de un tronco, que vienen seguidos de cuatro en cuatro. Se corta en el primero imposible o fuera de hora. */
export function repetir(t: Tronco, lista: number[]): Faena {
  let f = empezar();
  for (let i = 0; i + 4 <= lista.length && !f.partido; i += 4) {
    const [x, angulo, fuerza, ms] = lista.slice(i, i + 4) as Hachazo;
    if (!entero(x, -ANCHO * 10, ANCHO * 10) || !entero(angulo, -INCLINADA, INCLINADA) || !entero(fuerza, 1, 100) || !entero(ms, 0, TIEMPO * 1000) || f.libre > TIEMPO * 1000) break;
    f = hachazo(t, f, [x, angulo, fuerza, ms]).faena;
  }
  return f;
}

/** Puntos de la partida: la suma de los tres troncos. El de prueba no viene en `jugadas`. */
export const puntuar = (semilla: number, jugadas: number[][]): number =>
  crearPrograma(semilla).slice(1).reduce((s, t, i) => s + (Array.isArray(jugadas[i]) ? valorar(t, repetir(t, jugadas[i])) : 0), 0);

// ---- Los troncos ----

const GRUESOS = [10, 11, 12, 12.7], BUENOS = [3, 4, 7, 11], LISTOS = [5, 5.3, 9, 15.5];
/** El de prueba, sano y con la veta derecha; los otros engordan, se tuercen y crían nudos. */
export function crearPrograma(semilla: number): Tronco[] {
  const azar = crearAzar(semilla), entre = (a: number, b: number) => a + (b - a) * azar();
  let lado = azar() < 0.5 ? -1 : 1;
  return GRUESOS.map((grueso, i): Tronco => {
    const nudos: Nudo[] = [];
    lado = -lado;
    if (i) for (let k = 0; k < (i > 2 ? 2 : 1); k++) nudos.push({ x: (k ? -1 : 1) * lado * entre(1.5, 7), y: entre(0.3, 0.75) * grueso, r: entre(0.8, 1.3) });
    return { grueso, veta: i ? lado * Math.round(entre(4, 6 + 2 * i)) : 0, nudos, bueno: BUENOS[i]!, listo: LISTOS[i]! };
  });
}
