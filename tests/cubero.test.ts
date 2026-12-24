import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CORTINA, GRAVEDAD, HUECOS, LABIO, PASO, PUNTOS_MAXIMOS, QUIETO, TIEMPO, TOPE, VIDRIOS, acabada, avanzar, corre, crearRondas, echar, empezar, nivel, puntuar, radio, repetir, resonancia, valorar, volumen, type Ronda } from '../src/minijuegos/cubero/reglas.ts';

const cerca = (a: number, b: number, parte: number, que = '') => assert.ok(Math.abs(a / b - 1) <= parte, `${que} ${a} ≈ ${b}`);
/** Mantiene el dedo hasta que lo que va a haber llega a `quiere`, y remata a toques. */
function echa(ronda: Ronda, quiere = ronda.ml) {
  const l = echar(ronda);
  while (!acabada(l.e)) l.andar(l.e.tramos.reduce((a, b) => a + b, l.total()) < quiere + 1);
  return l;
}

test('El cubero: lo que cabe en cada vidrio es π·r² sumado, y el nivel es su vuelta', () => {
  const h = HUECOS.tubo;
  cerca(volumen(h, h.alto), Math.PI * h.alto * (0.033 ** 2 + 0.033 * 0.037 + 0.037 ** 2) / 3 * 1e6, 1e-3, 'tronco de cono');
  for (const n of VIDRIOS) {
    const h = HUECOS[n];
    let suma = 0;
    for (let i = 0; i < 20000; i++) suma += Math.PI * radio(h, (i + 0.5) / 20000 * h.alto) ** 2 * h.alto / 20000 * 1e6;
    if (n === 'porrón') assert.ok(volumen(h, h.alto) > suma * 1.02 && TOPE[n] < volumen(h, h.alto), 'el pico también se llena'); else cerca(volumen(h, h.alto), suma, 1e-3, n);
    for (const ml of [50, 300, 777, TOPE[n] * 0.99]) cerca(volumen(h, nivel(h, ml)), ml, 1e-6, n);
    assert.equal(nivel(h, 1e9), h.alto);
  }
});

test('El cubero: el aire que queda suena como un tubo o como una botella, y sube al llenarse', () => {
  const h = HUECOS.tubo;
  cerca(resonancia(h, h.alto / 2), 343 / 4 / (h.alto / 2 + 0.61 * 0.037), 0.06, 'c/4L');
  // Helmholtz con cuello corto: del orden, porque el cuello de la damajuana no acaba de golpe.
  const d = HUECOS.damajuana, s = Math.PI * 0.027 ** 2;
  cerca(resonancia(d, 0), 343 / 2 / Math.PI * Math.sqrt(s / (d.v.at(-1)! * 1e-6 * (0.085 + 1.2 * 0.03))), 0.2, 'Helmholtz');
  for (const n of VIDRIOS) for (let k = 0, antes = 0; k < 20; k++) { const f = resonancia(HUECOS[n], HUECOS[n].alto * k / 20); assert.ok(f > antes, n); antes = f; }
});

test('El cubero: el agua ni se crea ni se pierde, y cae lo que manda la gravedad', () => {
  const ronda = crearRondas(3)[0]!, e = empezar();
  let entra = 0;
  for (let i = 0; i < 500; i++) { avanzar(e, ronda, true); entra += ronda.caudal * Math.max(0, e.teja) / CORTINA * PASO; }
  cerca(e.echado + e.gotas.reduce((a, g) => a + g.ml, 0) + e.tramos.reduce((a, b) => a + b, 0), entra, 1e-9, 'masa');
  cerca(e.caudal, ronda.caudal, 1e-3, 'en régimen sale lo que entra');
  const ultima = e.gotas[0]!, seco = (e.i - 1 - ultima.i + 1) * PASO;
  cerca(LABIO.alto - ultima.y, GRAVEDAD * seco * seco / 2, 1e-9, 'caída');
  // Manning en canal ancho: el doble de hondo lleva 2^(5/3) veces más.
  cerca(corre(20).caudal / corre(10).caudal, 2 ** (5 / 3), 1e-9);
});

test('El cubero: el chorro entra por todas las bocas, a cualquier caudal y soltando de golpe', () => {
  for (const tuyo of VIDRIOS) for (const caudal of [70, 160, 260]) {
    const h = HUECOS[tuyo], boca = h.pie + h.alto, e = empezar(), alto = new Map<object, number>();
    for (let i = 0; i < 1200; i++) {
      for (const g of e.gotas) alto.set(g, g.y);
      const vivas = [...e.gotas];
      avanzar(e, { modelo: 'copa', tuyo, ml: 900, caudal }, i % 300 < 150 || i % 300 > 200 && i % 24 < 10);
      for (const g of vivas) if (alto.get(g)! > boca && g.y <= boca) assert.ok(Math.abs(g.x) + Math.sqrt(4e-6 * g.ml / PASO / Math.PI / g.vy) / 2 < h.r.at(-1)!, `${tuyo} ${caudal}: ${g.x}`);
    }
  }
});

test('El cubero: manteniendo cae cada vez más, y la ronda se cierra sola al dejar de tocar', () => {
  const ronda = crearRondas(3)[1]!, l = echar(ronda), anda = (s: number, toca: boolean) => { for (let i = 0; i < s / PASO; i++) l.andar(toca); return l.e.teja / CORTINA; };
  anda(1, false);
  assert.equal(l.e.i, 0, 'el tiempo no corre hasta el primer toque');
  const poco = anda(0.1, true), medio = anda(0.4, true), todo = anda(0.7, true);
  assert.ok(poco > 0.1 && poco < 0.3 && medio > 0.4 && medio < 0.7 && todo === 1, `${poco} ${medio} ${todo}`);
  assert.ok(anda(0.2, false) < 0, 'soltar corta');
  anda(QUIETO - 0.4, false);
  assert.ok(!l.e.fin);
  assert.ok(anda(0.2, true) < 0.5 && !l.e.fin, 'tocar otra vez lo cancela, y vuelve a empezar por poco');
  anda(QUIETO + 0.1, false);
  assert.ok(l.e.fin);
  while (!acabada(l.e)) l.andar(true);
  assert.ok(l.e.teja < 0 && repetir(ronda, l.jugada) === l.total(), 'acabada, ya no echa');
});

test('El cubero: rondas justas y siempre las mismas', () => {
  for (let s = 0; s < 500; s++) {
    const rondas = crearRondas(s * 7919);
    assert.equal(rondas.length, 6);
    assert.deepEqual(rondas, crearRondas(s * 7919));
    assert.equal(new Set(rondas.map(r => r.tuyo)).size, 6);
    for (const r of rondas) assert.ok(r.modelo !== r.tuyo && r.ml * 1.3 <= TOPE[r.tuyo] && r.ml <= TOPE[r.modelo] && r.ml / r.caudal < TIEMPO / 1.9);
  }
});

test('El cubero: los puntos bajan sin saltos y se repiten desde lo apuntado', () => {
  const r = crearRondas(1)[1]!;
  assert.deepEqual([0, 0.01, -0.01, 0.05, -0.1, 0.2, -1].map(e => valorar(r.ml * (1 + e), r).puntos), [100, 100, 100, 75, 52, 25, 0]);
  for (const semilla of [1, 77, 4242]) {
    const rondas = crearRondas(semilla).slice(1), tiros = rondas.map(r => echa(r));
    rondas.forEach((r, i) => assert.equal(repetir(r, tiros[i]!.jugada), tiros[i]!.total()));
    const suma = rondas.reduce((a, r, i) => a + valorar(tiros[i]!.total(), r).puntos, 0);
    assert.equal(puntuar(semilla, tiros.map(t => t.jugada)), suma);
    assert.ok(suma > 470, String(suma));
  }
});

test('El cubero: sin hacer nada, cero; y las jugadas trucadas no rompen la cuenta', () => {
  assert.equal(puntuar(5, []), 0);
  assert.equal(puntuar(5, Array(5).fill([0])), 0, 'dejarla correr hasta el final');
  const raras: unknown[] = [null, 'hola', [NaN, NaN], [Infinity, 1e99], [-5, -1e9, -5], [0, 200, 0, -40, 0, 200], Array(20000).fill(0), Array(20000).fill(1), [{}, []], [1e9, 200]];
  for (const rara of raras) { const p = puntuar(9, Array(9).fill(rara) as number[][]); assert.ok(Number.isInteger(p) && p >= 0 && p <= PUNTOS_MAXIMOS, `${String(rara).slice(0, 20)}: ${p}`); }
});
