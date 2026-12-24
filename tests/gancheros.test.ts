import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  A_LO_LARGO, CAUDAL, DE_LADO, EMPUJE, FUERA, HUECO, LIMITE, MASA, MUESTRAS, PASO, PUNTOS_MAXIMOS, TRONCO,
  andar, cauce, correr, crearRio, empujar, enTronco, mirar, mitad, puntosDe, puntosEn, puntuar, repetir, soltar,
  type Bajada, type Rio,
} from '../src/minijuegos/gancheros/reglas.ts';

const SEMILLAS = Array.from({ length: 30 }, (_, i) => i + 1);
/** Agua parada, o con una corriente pareja río abajo, y sin piedras. */
const llano = (vy = 0): Rio => { const agua = correr([]); agua.fill(0); for (let i = 1; i < agua.length; i += 4) agua[i] = vy; return { pasos: [], piedras: [], agua }; };
const quieto = (): Bajada => ({ ...soltar(), x: 0, y: 5, vy: 0, giro: 0 });
const segundos = (rio: Rio, b: Bajada, s: number, punta = 0, cola = 0, dt = PASO) => { for (let i = 0; i < Math.round(s / dt); i++) andar(rio, b, punta, cola, dt); return b; };
const cerca = (a: number, b: number, e: number, que = '') => assert.ok(Math.abs(a - b) <= e, `${que} ${a} frente a ${b}`);

/** Quien sabe jugar: mira a dónde va a llegar cada extremo y lo corrige. `usa`: qué ganchos toca; con 'uno', el que más falta hace, y tarda en cambiar. */
function pilotar(rio: Rio, usa: 'uno' | 'punta' | 'cola' | 'juntos' = 'uno', ansia = 4): number[] {
  const nudos = [{ x: cauce(-2), y: -2, m: 0 }, ...rio.pasos.map(p => ({ x: p.x, y: p.y, m: p.tx / p.ty })), { x: cauce(22), y: 22, m: 0 }];
  const camino = (y: number) => {
    let i = 0;
    while (i < nudos.length - 2 && y > nudos[i + 1]!.y) i++;
    const a = nudos[i]!, z = nudos[i + 1]!, h = z.y - a.y, t = Math.max(0, Math.min(1, (y - a.y) / h));
    return (2 * t ** 3 - 3 * t * t + 1) * a.x + (t ** 3 - 2 * t * t + t) * h * a.m + (3 * t * t - 2 * t ** 3) * z.x + (t ** 3 - t * t) * h * z.m;
  };
  const b = soltar(), jugada: number[] = [], L = TRONCO.largo / 2;
  let cual = 0, libre = 0;
  while (!b.fin) {
    let [p, q] = [L, -L].map(l => {
      const e = enTronco(b, l), vx = b.vx + b.w * l * Math.cos(b.giro), vy = b.vy - b.w * l * Math.sin(b.giro);
      return ansia * (camino(e.y + vy * 0.45) - e.x - vx * 0.45);
    }) as [number, number];
    if (usa === 'punta') q = 0; else if (usa === 'cola') p = 0; else if (usa === 'juntos') p = q = (p + q) / 2;
    else {
      // Levantar el dedo y ponerlo en el otro cuesta dos décimas, y no se hace a cada momento.
      const pide = [p, q].map(Math.abs);
      if (b.t > libre + 0.6 && pide[1 - cual]! > pide[cual]! * 1.35 + 0.15) { cual = 1 - cual; libre = b.t + 0.2; }
      if (cual || b.t < libre) p = 0;
      if (!cual || b.t < libre) q = 0;
    }
    [p, q] = [p, q].map(n => Math.round(Math.max(-1, Math.min(1, n)) * 100)) as [number, number];
    jugada.push(p, q);
    empujar(rio, b, p, q);
  }
  return jugada;
}
const media = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;

test('el mismo río para la misma semilla, y otro para otra', () => {
  assert.deepEqual(crearRio(7), crearRio(7));
  assert.notDeepEqual(crearRio(7).pasos, crearRio(8).pasos);
});

test('por cualquier corte del río baja el mismo caudal, más deprisa en el centro y en lo estrecho', () => {
  const agua = correr([]), corte = (y: number) => { let q = 0; for (let x = -7; x < 7; x += 0.02) q += mirar(agua, x, y)[1]! * 0.02; return q; };
  for (let y = -3; y < 22; y++) cerca(corte(y), CAUDAL, 0.02 * CAUDAL, `corte ${y}`);
  const v = (y: number, u = 0) => mirar(agua, cauce(y) + u * mitad(y), y)[1]!;
  assert.ok(v(3) > 1.2 * v(3, 0.8) && v(3, 0.8) > 0);
  const ys = Array.from({ length: 200 }, (_, i) => i / 10), estrecho = ys.reduce((a, b) => mitad(b) < mitad(a) ? b : a), ancho = ys.reduce((a, b) => mitad(b) > mitad(a) ? b : a);
  assert.ok(v(estrecho) > v(ancho));
});

test('el agua se para delante de una piedra, corre por su costado y deja un remanso detrás', () => {
  const p = { x: cauce(8), y: 8, r: 0.8 }, con = correr([p]), sin = correr([]), v = (a: Float64Array, x: number, y: number) => mirar(a, p.x + x, p.y + y)[1]!;
  assert.ok(v(con, 0, -1) < 0.5 * v(sin, 0, -1));
  assert.ok(v(con, 1.1, 0) > 1.2 * v(sin, 1.1, 0));
  assert.ok(v(con, 0, 1.6) < 0.7 * v(sin, 0, 1.6));
  assert.ok(v(con, 0, 6) > v(con, 0, 2));
});

test('a la deriva coge la velocidad del agua, al ritmo que da su freno', () => {
  // u' = −k·u·√(u² + a²) se integra a mano: asinh(a/u) crece a ritmo constante. `u`: lo que le falta para ir como el agua.
  const a = 0.3, u = (t: number) => a / Math.sinh(Math.asinh(a / 1.2) + a * A_LO_LARGO * t / (1.05 * MASA)), b = quieto();
  for (const t of [1, 3, 6, 10]) { segundos(llano(1.2), b, t - b.t); cerca(1.2 - b.vy, u(t), 0.004, `a los ${t} s`); }
});
test('de lado corre lo que da la fuerza contra el freno del agua', () => {
  // F = k·L·v·√(v² + 0,3²)
  const b = segundos(llano(), quieto(), 6, 1, 1), k = 2 * EMPUJE / (DE_LADO * TRONCO.largo), teoria = Math.sqrt((Math.sqrt(0.3 ** 4 + 4 * k * k) - 0.3 ** 2) / 2);
  cerca(b.vx, teoria, 0.01);
  cerca(b.giro, 0, 1e-9);
  // Y arranca con el doble de su masa: lleva agua consigo.
  cerca(segundos(llano(), quieto(), PASO, 1, 1).vx / PASO, EMPUJE / MASA, 1e-9);
  assert.ok(A_LO_LARGO < DE_LADO * TRONCO.largo / 10);
});

test('uno contra otro gira sin moverse del sitio, y con los dos cambiados, al revés', () => {
  const a = segundos(llano(), quieto(), 1, 1, -1), z = segundos(llano(), quieto(), 1, -1, 1);
  assert.ok(a.giro > 0.4 && Math.abs(a.x) < 1e-9 && Math.abs(a.y - 5) < 1e-9);
  cerca(a.giro, -z.giro, 1e-12);
});

test('un choque nunca da energía', () => {
  const rio = { ...llano(), piedras: [{ x: 1.6, y: 5.9, r: 0.7 }] }, E = (q: Bajada) => MASA * (q.vx ** 2 + q.vy ** 2 + q.w ** 2 * TRONCO.largo ** 2 / 12);
  const b = { ...quieto(), vx: 1.5 };
  let antes = E(b), golpes = 0;
  for (let i = 0; i < 400; i++) { andar(rio, b, 0, 0); if (b.golpe.t === b.t) golpes++; assert.ok(E(b) <= antes * 1.0001 + 1e-9, `${i}`); antes = E(b); }
  assert.ok(b.golpe.t > 0);
});

test('partir el paso en ocho no cambia por dónde se pasa, mientras no se toque piedra', () => {
  let peor = 0;
  for (const s of SEMILLAS.slice(0, 12)) {
    const rio = crearRio(s), j = pilotar(rio), b = repetir(rio, j), f = soltar();
    for (let i = 0; !f.fin; i += 2) for (let k = 0; k < 16; k++) andar(rio, f, (j[i] ?? 0) / 100, (j[i + 1] ?? 0) / 100, PASO / 8);
    // Tras un golpe cualquier pelo se agranda, como en el río de verdad.
    if (b.golpe.t < 0) b.cruces.forEach((c, i) => c.forEach((q, n) => { peor = Math.max(peor, Math.abs(q!.e - f.cruces[i]![n]!.e)); }));
  }
  assert.ok(peor < 0.03, `${peor} m`);
});

test('ningún tronco atraviesa una piedra ni la orilla, se empuje como se empuje', () => {
  for (const s of SEMILLAS.slice(0, 10)) for (const [p, q] of [[100, 100], [-100, -100], [100, -100], [-100, 100]] as const) {
    const rio = crearRio(s), b = soltar();
    while (!b.fin) {
      empujar(rio, b, p, q);
      for (let l = -1.8; l <= 1.8; l += 0.2) {
        const e = enTronco(b, l);
        for (const r of rio.piedras) assert.ok(Math.hypot(e.x - r.x, e.y - r.y) > r.r + TRONCO.radio - 0.001);
      }
      assert.ok(Math.abs(b.x - cauce(b.y)) < mitad(b.y) && Number.isFinite(b.giro));
    }
    assert.ok(b.t <= LIMITE + PASO);
  }
});

test('cada paso se cruza por el hueco, con sitio entre las piedras y las orillas', () => {
  for (let s = 0; s < 40; s++) {
    const { pasos, piedras } = crearRio(s);
    assert.deepEqual(pasos.map(p => p.niebla), [false, true, true, false]);
    pasos.forEach((p, i) => [0, 1].forEach(k => { const r = piedras[i * 2 + k]!; cerca(Math.hypot(r.x - p.x, r.y - p.y) - r.r, HUECO, 1e-9); }));
  }
  assert.ok(2 * HUECO < TRONCO.largo, 'atravesado no cabe');
});

test('centrado vale todo, rozando la piedra nada, y sin saltos', () => {
  const rio = crearRio(1), en = (e: number, z = e) => puntosEn(rio, { ...soltar(), cruces: [[{ e, t: 1 }, { e: z, t: 2 }], [null, null], [null, null], [null, null]] }, 0);
  assert.equal(en(0), 50);
  assert.equal(en(FUERA), 0);
  assert.equal(en(0, FUERA), 25);
  for (let e = 0; e < 1.3; e += 0.01) { assert.equal(en(e), en(-e)); assert.ok(en(e) >= en(e + 0.01) && en(e) - en(e + 0.01) < 1.1); }
});

test('con un gancho cada vez se llega casi al máximo en cualquier río, y sin tocar nada no se saca nada', () => {
  for (const s of SEMILLAS) {
    const p = puntuar(s, [pilotar(crearRio(s))]);
    assert.ok(p >= 230 && p <= PUNTOS_MAXIMOS, `semilla ${s}: ${p}`);
    assert.ok(puntuar(s, [[0, 0]]) < 25);
  }
});

test('hay que cambiar de extremo: con uno solo, o los dos a la vez, no se llega', () => {
  const saca = (usa: Parameters<typeof pilotar>[1]) => media(SEMILLAS.map(s => puntuar(s, [pilotar(crearRio(s), usa)])));
  const uno = saca('uno'), lista = (['juntos', 'punta', 'cola'] as const).map(saca);
  assert.ok(lista.every(n => n < uno / 2), `${uno} ${lista}`);
});

test('ningún empujón fijo sirve', () => {
  for (const [p, q] of [[100, 100], [-100, -100], [100, -100], [-100, 100], [40, 0], [0, 40]] as const) {
    const m = media(SEMILLAS.map(s => puntuar(s, [Array.from({ length: MUESTRAS }, () => [p, q]).flat()])));
    assert.ok(m < 60, `${p} ${q}: ${m}`);
  }
});

test('cuenta la mejor de tres, y repetir da lo mismo que jugar', () => {
  const rio = crearRio(5), bien = pilotar(rio), mal = pilotar(rio, 'punta'), solo = puntuar(5, [bien]);
  assert.equal(puntosDe(rio, repetir(rio, bien)), solo);
  assert.equal(puntuar(5, [mal, bien, mal]), Math.max(solo, puntuar(5, [mal])));
  assert.equal(puntuar(5, [[0, 0], [0, 0], [0, 0], bien]), puntuar(5, [[0, 0]]));
});

test('una jugada trucada no rompe la cuenta ni pasa del máximo', () => {
  const raras: number[][][] = [
    [], [[]], [[NaN, NaN]], [[Infinity, -Infinity]], [Array(9000).fill(1e99)], [Array(50).fill(-1e99)], Array(40).fill([100, -100]),
    [['a', null, {}] as unknown as number[]], [null as unknown as number[]], null as unknown as number[][],
  ];
  for (const j of raras) for (let s = 0; s < 6; s++) {
    const p = puntuar(s, j);
    assert.ok(Number.isInteger(p) && p >= 0 && p <= PUNTOS_MAXIMOS, `${p}`);
  }
  assert.equal(puntuar(3, []), 0);
  // Pasarse de 100 empuja lo mismo que 100.
  assert.equal(puntuar(3, [[1e6, -1e6]]), puntuar(3, [[100, -100]]));
});
