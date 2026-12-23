import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BACHE, GRAVEDAD, HONDO, LIMITE, LOSA, MILI, MUESTRAS, ONDA, PASO, PERIODO, PUNTOS_MAXIMOS, RADIO, SIN_DEDO, SOLTAR, TIRADAS,
  correr, crearCondiciones, debido, paso, puntosDe, puntuar, salir, subida, type Carrera, type Condiciones,
} from '../src/minijuegos/aguava/reglas.ts';

/** Una recta larga y llana, para mirar solo el orinal. */
const recta = (libre: number): Condiciones => ({ eje: Array.from({ length: 900 }, (_, i) => ({ x: i / 100, y: 0, tx: 1, ty: 0, curva: 0, medio: 0.14 })), baches: [], libre, ideal: 9 });
const HONDA = recta(1);

/** Frena solo desde `v`, con el dedo levantado, y sigue mirando el líquido un rato: lo más que sube mientras y lo que queda después. */
function frenar(v: number, dt = PASO): { g: Carrera; tope: number; queda: number } {
  const g = salir(HONDA);
  g.x = 1; g.vx = v;
  let tope = 0, queda = 0;
  const para = v / SOLTAR;
  while (g.t < para + 2 * PERIODO) {
    paso(HONDA, g, null, dt);
    if (g.t < para) tope = Math.max(tope, g.ola.x); else if (g.t > para + 0.02) queda = Math.max(queda, Math.abs(g.ola.x));
  }
  return { g, tope, queda };
}

/** El dedo de una persona por el eje: arranca y para con `a`, no pasa de `v` y tuerce con `lat`. `suave`: segundos que redondea. `pulso`: metros que se le va. */
function llevar(c: Condiciones, { a = 0.5, v = 0.42, lat = 0.5, suave = 0.5, pulso = 0 } = {}): number[] {
  const n = c.eje.length, tope = c.eje.map(h => Math.min(v, Math.sqrt(lat / Math.max(0.01, Math.abs(h.curva)))));
  tope[n - 1] = 0;
  for (let i = n - 2; i >= 0; i--) tope[i] = Math.min(tope[i]!, Math.sqrt(tope[i + 1]! ** 2 + 0.02 * a));
  const va: number[] = [], jugada: number[] = [], T = 1 / 60, m = Math.round(suave * 60);
  for (let k = 0, s = 0, vel = 0; k < MUESTRAS; k++) {
    va.push(s);
    vel = Math.max(0.012, Math.min(vel + a * T, tope[Math.min(n - 1, Math.floor(s * 100) + 1)]!));
    s = Math.min((n - 1) / 100, s + vel * T);
  }
  for (let k = 0; k < MUESTRAS; k++) {
    let x = 0, y = 0;
    for (let u = 0; u <= m; u++) { const h = c.eje[Math.round(va[Math.max(0, k - u)]! * 100)]!; x += h.x; y += h.y; }
    jugada.push(Math.round((x / (m + 1) + pulso * Math.sin(k * 0.13)) * MILI), Math.round((y / (m + 1) + pulso * Math.cos(k * 0.17)) * MILI));
  }
  return jugada;
}
const media = (n: number[]) => n.reduce((s, v) => s + v, 0) / n.length;
const SEMILLAS = Array.from({ length: 12 }, (_, i) => crearCondiciones(i + 1));

test('el líquido va y viene al ritmo que dice la teoría para un cilindro', () => {
  assert.ok(Math.abs(ONDA - Math.sqrt(1.849 * GRAVEDAD / RADIO * Math.tanh(1.84 * HONDO / RADIO))) < 1e-9);
  const g = salir(HONDA), cortes: number[] = [];
  g.ola.x = 0.002;
  while (g.t < 3) { const antes = g.ola.x; paso(HONDA, g, null); if (antes > 0 && g.ola.x <= 0) cortes.push(g.t); }
  const T = (cortes.at(-1)! - cortes[0]!) / (cortes.length - 1);
  assert.ok(Math.abs(T / PERIODO - 1) < 0.005, `periodo ${T}`);
});

test('de golpe, el borde sube casi el doble que poco a poco', () => {
  const quieto = subida(SOLTAR), { tope } = frenar(SOLTAR * PERIODO * 3);
  assert.ok(Math.abs(quieto - RADIO * SOLTAR / GRAVEDAD) < 1e-12);
  assert.ok(tope / quieto > 1.6 && tope / quieto < 2, `${tope / quieto}`);
});

test('frenar durante una vuelta entera de la ola la deja casi quieta; en media, la dobla', () => {
  const una = frenar(SOLTAR * PERIODO).queda, media = frenar(SOLTAR * PERIODO / 2).queda;
  assert.ok(una < 0.4 * media, `${una} contra ${media}`);
});

test('al soltar se para en lo que dice la cuenta, y afinar el paso no lo cambia', () => {
  for (const v of [0.2, 0.5]) {
    const a = frenar(v), b = frenar(v, PASO / 8);
    assert.ok(Math.abs(a.g.x - 1 - v * v / 2 / SOLTAR) < 0.002);
    assert.ok(Math.abs(a.g.x - b.g.x) < 0.0012);
    assert.ok(Math.abs(a.tope / b.tope - 1) < 0.03, `${a.tope} ${b.tope}`);
  }
});

test('todos los senderos caben, no se pisan y cuestan parecido', () => {
  for (const c of SEMILLAS) {
    assert.ok(c.eje.every(h => Math.abs(h.x) + h.medio < 0.575 && h.y > 0 && h.y < 1.42 && h.medio > 0.08));
    assert.ok(c.baches.length === 2 && c.baches.every(b => c.eje.some(h => Math.hypot(h.x - b.x, h.y - b.y) < h.medio)));
    const meta = c.eje.at(-1)!;
    assert.ok(c.baches.every(b => Math.hypot(b.x - meta.x, b.y - meta.y) > LOSA + BACHE));
  }
  const p = SEMILLAS.map(c => puntosDe(c, correr(c, llevar(c)))), M = media(p);
  assert.ok(p.every(n => Math.abs(n - M) < 0.15 * M), p.join(' '));
});

test('gana quien va suave y ligero: ni el caracol ni el loco', () => {
  const saca = (como: Parameters<typeof llevar>[1]) => media(SEMILLAS.map(c => puntosDe(c, correr(c, llevar(c, como)))));
  const fino = saca({}), caracol = saca({ v: 0.15 }), loco = saca({ a: 4, v: 0.7, lat: 3, suave: 0.05 }), tembloroso = saca({ pulso: 0.02 });
  assert.ok(fino > 200, `fino ${fino}`);
  assert.ok(caracol < fino * 0.65 && caracol > 30, `caracol ${caracol}`);
  assert.ok(loco < fino * 0.6, `loco ${loco}`);
  assert.ok(tembloroso < fino, `tembloroso ${tembloroso}`);
});

test('no hay atajo: por la hierba no se llega, y sin moverse no hay puntos', () => {
  for (const [i, c] of SEMILLAS.entries()) {
    const a = c.eje[0]!, b = c.eje.at(-1)!, derecho: number[] = [];
    for (let k = 0; k < 900; k++) { const u = Math.min(1, k / 300); derecho.push(Math.round((a.x + (b.x - a.x) * u) * MILI), Math.round((a.y + (b.y - a.y) * u) * MILI)); }
    assert.equal(puntuar(i + 1, [derecho]), 0);
    assert.equal(puntuar(i + 1, [Array(900).fill(0).flatMap(() => [Math.round(b.x * MILI), Math.round(b.y * MILI)])]), 0);
    assert.equal(puntuar(i + 1, [Array(900).fill(0).flatMap(() => [Math.round(a.x * MILI), Math.round(a.y * MILI)])]), 0);
  }
});

test('el tiempo que se pide para no derramar es verdad', () => {
  const c = recta(0.0067);
  const frena = (v: number, en: number) => {
    const jugada: number[] = [];
    let x = 0;
    for (let k = 0; k < 900; k++) { const t = k / 60, u = Math.min(1, t / 4), w = Math.min(1, Math.max(0, (t - 6) / en)); x += v * u * u * (3 - 2 * u) * (1 - w * w * (3 - 2 * w)) / 60; jugada.push(Math.round(x * MILI), 0); }
    return correr(c, jugada);
  };
  for (const v of [0.3, 0.45, 0.6]) {
    const mal = frena(v, 0.1), d = mal.derrames.reduce((a, b) => b.parte > a.parte ? b : a), pide = debido(c, d.tiron);
    assert.equal(d.causa, 'frenazo');
    assert.ok(d.tiron.hasta - d.tiron.desde < pide, 'pide más de lo que se ha tardado');
    assert.ok(frena(v, pide * 1.5).agua > 0.998, `con ${pide} s no se sale`);
  }
});

test('la misma jugada da siempre lo mismo y cuenta la mejor', () => {
  const c = SEMILLAS[3]!, buena = llevar(c), mala = llevar(c, { pulso: 0.03 });
  const p = puntuar(4, [buena]);
  assert.equal(puntuar(4, JSON.parse(JSON.stringify([buena]))), p);
  assert.equal(puntuar(4, [mala, buena, mala]), p);
  assert.equal(puntuar(4, [mala, mala, mala, buena]), puntuar(4, [mala]), `solo cuentan ${TIRADAS}`);
});

test('una jugada trucada nunca da un número imposible', () => {
  const buena = llevar(SEMILLAS[0]!), raras: unknown[] = [
    [], [[]], [[NaN, NaN]], [[Infinity, -Infinity]], [['a', null]], [[{}, []]], [null], 'hola', null, 7, [7], [{ length: 1e9 }],
    [Array(200000).fill(1e300)], [Array(4000).fill(-1e9)], [Array(3000).fill(0).map((_, i) => i % 2 ? SIN_DEDO : -SIN_DEDO)],
    [buena.map((n, i) => i % 7 ? n : NaN)], [buena.map((n, i) => i % 40 < 20 ? n : -n)], [buena.slice(0, 101)],
  ];
  for (const j of raras) {
    const p = puntuar(1, j as number[][]);
    assert.ok(Number.isInteger(p) && p >= 0 && p <= PUNTOS_MAXIMOS, `${p}`);
  }
  const g = correr(SEMILLAS[0]!, [0, 0]);
  assert.ok(g.fin && g.t <= LIMITE + 1);
});
