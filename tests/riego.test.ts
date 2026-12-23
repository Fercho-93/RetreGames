import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crearAzar } from '../src/nucleo/azar.ts';
import {
  GRACIA, HUERTAS_QUE_CUENTAN, PARTE, PRISA, PUNTOS_MAXIMOS, SUELTAS, VALOR,
  aprovecha, corregir, crearHuertas, deducir, puntuar, repartir, soltar,
  type Jugada,
} from '../src/minijuegos/riego/reglas.ts';

const suma = (l: number[]) => l.reduce((a, b) => a + b, 0);
const perfecta = (semilla: number, tarda = 0): Jugada[] => crearHuertas(semilla).slice(1).map((h, i) => [i + 1, h.solucion, tarda]);

test('las mismas huertas para la misma semilla, y otras para otra', () => {
  assert.deepEqual(crearHuertas(7), crearHuertas(7));
  assert.notDeepEqual(crearHuertas(7), crearHuertas(8));
  assert.equal(crearHuertas(7).length, 1 + HUERTAS_QUE_CUENTAN);
});

test('cada partidor reparte a partes iguales y el agua ni se crea ni se pierde', () => {
  for (let s = 0; s < 25; s++) for (const h of crearHuertas(s)) for (let m = 0; m < 2 ** h.puertas; m++) {
    const { tramos, nudos, llega, fuera } = repartir(h, m);
    assert.equal(suma(llega) + suma(fuera), h.caudal);
    // Nunca sale un decimal, ni siquiera con las compuertas mal puestas.
    assert.ok([...tramos, ...nudos].every(Number.isInteger));
    nudos.slice(0, -llega.length).forEach((q, n) => {
      const salen = h.tramos.flatMap((t, i) => t.de === n && tramos[i] ? [tramos[i]] : []);
      assert.ok(!salen.length ? fuera[n] === q : salen.every(x => x === q / salen.length));
    });
  }
});

test('cada huerta tiene una sola solución, uniones y ninguna acequia que se cruce', () => {
  for (let s = 0; s < 120; s++) for (const [i, h] of crearHuertas(s).entries()) {
    assert.deepEqual(repartir(h, h.solucion).llega, h.pide);
    // En la de prueba valen dos: es para aprender.
    if (!i) continue;
    assert.equal(deducir(h).soluciones, 1);
    assert.ok(h.pide.filter(p => !p).length <= 1);
    // Con las compuertas de los partidores en seco cerradas, tampoco hay otra a la fuerza bruta.
    if (s < 25) {
      const buenas = new Set<number>();
      for (let m = 0; m < 2 ** h.puertas; m++) {
        const r = repartir(h, m);
        if (aprovecha(h, r.llega) === 1) buenas.add(h.tramos.reduce((q, t) => t.puerta < 0 || r.nudos[t.de] ? q : q & ~(1 << t.puerta), m));
      }
      assert.deepEqual([...buenas], [h.solucion]);
    }
    assert.ok(h.puertas >= [3, 6, 8, 9][i]! && h.puertas <= [3, 8, 9, 10][i]!);
    const entran = Array<number>(suma(h.capas)).fill(0);
    for (const t of h.tramos) entran[t.a]!++;
    assert.equal(entran[0], 0);
    assert.ok(entran.slice(1).every(Boolean) && entran.some(n => n > 1));
    for (const a of h.tramos) for (const b of h.tramos) assert.ok(!(a.de < b.de && a.a > b.a), 'se cruzan');
  }
});

test('la dificultad va en banda fija y no se resuelve corrigiendo a tientas', () => {
  for (let s = 0; s < 120; s++) crearHuertas(s).slice(1).forEach((h, i) => {
    const { pasos } = deducir(h), [facil, dificil] = [[20, 38], [39, 65], [70, 130]][i]!;
    assert.ok(pasos >= facil! && pasos <= dificil!, `${s} ${i} ${pasos}`);
    assert.ok(corregir(h) >= SUELTAS);
  });
});

test('el generador no se atasca', () => {
  const antes = performance.now();
  for (let s = 0; s < 400; s++) crearHuertas(s * 7919);
  assert.ok((performance.now() - antes) / 400 < 50);
});

test('el máximo se alcanza con cualquier semilla, a la primera y sin entretenerse', () => {
  for (let s = 0; s < 120; s++) {
    assert.equal(puntuar(s, perfecta(s)), PUNTOS_MAXIMOS);
    assert.equal(puntuar(s, perfecta(s, GRACIA * 1000)), PUNTOS_MAXIMOS);
    assert.equal(puntuar(s, perfecta(s, 1e9)), VALOR[0]! * HUERTAS_QUE_CUENTAN);
  }
});

test('acertar antes y más pronto siempre vale más, y sin acertar se saca poco', () => {
  const h = crearHuertas(3)[2]!;
  for (let van = 0; van < SUELTAS; van++) for (let t = 0; t < h.segundos; t++) {
    const ahora = soltar(h, h.solucion, t, van).puntos;
    assert.ok(ahora >= soltar(h, h.solucion, t + 1, van).puntos);
    if (van) assert.ok(ahora < soltar(h, h.solucion, t, van - 1).puntos);
  }
  assert.ok(PRISA < VALOR[0]!);
  for (let m = 0; m < 2 ** h.puertas; m++) {
    const s = soltar(h, m, 0, 0);
    if (!s.exacta) assert.ok(s.puntos < PARTE && s.puntos < VALOR.at(-1)!);
  }
});

test('fallar no quita lo que ya se tenía, y tras acertar no se sigue', () => {
  const s = 11, h = crearHuertas(s)[1]!, buena = soltar(h, h.solucion, 20, 0).puntos;
  assert.equal(puntuar(s, [[1, h.solucion, 20000], [1, 0, 21000], [1, h.solucion, 0]]), buena);
  assert.equal(puntuar(s, [[1, 0, 1000], [1, h.solucion, 20000]]), soltar(h, h.solucion, 20, 1).puntos);
  assert.equal(puntuar(s, [[1, 0, 0], [1, 0, 0], [1, 0, 0], [1, h.solucion, 0]]), 0);
});

test('sin pensar no se llega a nada', () => {
  const azar = crearAzar(3);
  let total = 0;
  for (let s = 0; s < 150; s++) {
    const hs = crearHuertas(s).slice(1);
    assert.equal(puntuar(s, hs.map((_, i) => [i + 1, 0, 0])), 0);
    assert.ok(puntuar(s, hs.map((h, i) => [i + 1, 2 ** h.puertas - 1, 0])) < 150);
    total += puntuar(s, hs.flatMap((h, i) => [0, 1, 2].map(() => [i + 1, Math.floor(azar() * 2 ** h.puertas), 0])));
  }
  assert.ok(total / 150 < 60, `${total / 150}`);
});

test('una jugada trucada no rompe la cuenta ni pasa del máximo', () => {
  const raras: number[][][] = [
    [], [[]], [[NaN, NaN, NaN]], [[1, Infinity, -Infinity]], [[1, 1e99, -1e99]], [[1, -1, NaN]], Array(50).fill([1, 1023, -1e9]), [[1.5, 3.7, 2]], [[-1, 3, 0], [0, 3, 0], [4, 3, 0]],
    [...perfecta(5), ...perfecta(5)], [['a', null, {}] as unknown as number[]], [[1, 'x', []] as unknown as number[]],
  ];
  for (const j of raras) for (let s = 0; s < 12; s++) {
    const p = puntuar(s, j);
    assert.ok(Number.isInteger(p) && p >= 0 && p <= PUNTOS_MAXIMOS, `${p}`);
  }
  assert.equal(puntuar(5, [...perfecta(5), ...perfecta(5)]), PUNTOS_MAXIMOS);
});
