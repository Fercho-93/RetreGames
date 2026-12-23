import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CASI, CLAVADA, LEJOS, PESADAS_QUE_CUENTAN, PUNTA, PUNTOS_MAXIMOS, REBOTE, SALIDA, TIEMPO, TOPE, balancear, crearPrograma, desnivel, encajar, puntosDe, puntuar, reposo, valorar, type Balanceo, type Pesada,
} from '../src/minijuegos/romana/reglas.ts';

test('la misma semilla da las mismas pesadas: enteras, dentro del brazo y con solución en medios palmos', () => {
  for (let s = 0; s < 2000; s++) {
    const p = crearPrograma(s);
    assert.equal(p.length, 1 + PESADAS_QUE_CUENTAN);
    if (s < 50) assert.deepEqual(p, crearPrograma(s));
    assert.deepEqual(p.map(q => q.cestas.length), [1, 1, 1, 2, 2, 2, 2, 3, 3]);
    for (const [i, q] of p.entries()) {
      assert.ok(q.pilon >= 2 && q.pilon <= 6 && q.solucion * 2 % 1 === 0 && q.solucion - SALIDA >= LEJOS && q.solucion <= PUNTA);
      for (const c of q.cestas) assert.ok(Number.isInteger(c.lugar) && Math.abs(c.lugar) >= 2 && Math.abs(c.lugar) <= 9 && c.kilos >= 2 && c.kilos <= 9 && c.lugar !== q.solucion);
      assert.equal(q.cestas.some(c => c.lugar > 0), i > 5);
      assert.ok(Math.abs(desnivel(q, q.solucion)) < 1e-9);
      // Quien no toca nada no se lleva nada.
      assert.equal(valorar(q, [SALIDA * 100, 0]), 0);
    }
  }
});

test('ni mirando solo los pesos, ni solo las distancias, ni poniéndolo siempre en el mismo sitio', () => {
  const N = 200, media = (elige: (p: Pesada) => number) => {
    let suma = 0;
    for (let s = 0; s < N; s++) suma += puntuar(s, crearPrograma(s).slice(1).map(p => [Math.round(Math.max(SALIDA, Math.min(PUNTA, elige(p))) * 100), 5000]));
    return suma / N;
  };
  assert.ok(media(p => -p.cestas.reduce((s, c) => s + c.kilos * Math.sign(c.lugar), 0) * 4 / p.pilon) < 80);
  assert.ok(media(p => -p.cestas.reduce((s, c) => s + c.lugar, 0)) < 80);
  for (const d of [4, 6, 7, 8, 10]) assert.ok(media(() => d) < 240);
  // A ojo, sí se saca algo; y calculando, casi todo.
  assert.ok(media(p => p.solucion * 0.9) > 350 && media(p => p.solucion) > 950);
});

test('todas las semillas piden lo mismo: de cada cuarto del brazo salen dos soluciones', () => {
  for (let s = 0; s < 500; s++) {
    const cuartos = crearPrograma(s).slice(1).map(p => Math.floor((p.solucion - 3.5) / 2)).sort();
    assert.deepEqual(cuartos, [0, 0, 1, 1, 2, 2, 3, 3]);
  }
});

test('cuanto más cerca, más puntos, e igual por fuera que por dentro', () => {
  for (let e = 1; e <= LEJOS * 100; e++) {
    assert.ok(puntosDe(e / 100, 5000) <= puntosDe((e - 1) / 100, 5000));
    assert.equal(puntosDe(e / 100, 5000), puntosDe(-e / 100, 5000));
  }
  assert.deepEqual([0, 0.5, 1, 2, LEJOS].map(e => puntosDe(e, 9000 * 2)), [CLAVADA, 61, 33, 5, 0]);
  // La prisa solo se paga a quien casi la clava.
  assert.equal(puntosDe(0, 0), PUNTOS_MAXIMOS / PESADAS_QUE_CUENTAN);
  assert.equal(puntosDe(CASI, 0), puntosDe(CASI, TIEMPO * 1000));
});

test('el pilón cae en la muesca si pasa cerca y, si no, se queda donde lo dejan', () => {
  assert.deepEqual([4.4, 4.5, 4.61, 4.75, 4.63].map(encajar), [4.5, 4.5, 4.5, 4.75, 4.63]);
  assert.deepEqual([-9, 99].map(encajar), [SALIDA, PUNTA]);
});

test('con cualquier semilla se llega al máximo y una jugada trucada no cuela', () => {
  for (let s = 0; s < 300; s++) {
    const p = crearPrograma(s).slice(1), bien = p.map(q => [q.solucion * 100, 3000]);
    assert.equal(puntuar(s, bien), PUNTOS_MAXIMOS);
    assert.equal(puntuar(s, [...bien, ...bien]), PUNTOS_MAXIMOS);
    const a = p[0]!.solucion * 100;
    for (const mala of [[], [a], [a, NaN], [NaN, 0], [a, -1], [a, TIEMPO * 1000 + 1], [a + 0.5, 0], [Infinity, 0], [-a, 0]]) assert.equal(puntuar(s, [mala]), 0);
    assert.equal(puntuar(s, []), 0);
  }
});

/** Suelta el freno y deja caer la romana. */
function soltar(p: Pesada, lugar: number, segundos: number, hz: number, cada?: (b: Balanceo) => void): Balanceo {
  let b: Balanceo = { angulo: 0, giro: 0, choque: 0 };
  for (let i = 0; i < segundos * hz; i++) { b = balancear(p, lugar, b, 1 / hz); cada?.(b); }
  return b;
}

test('la romana es un péndulo: clavada no se mueve, y si no, cae al lado que pesa y se queda en su ángulo', () => {
  for (let s = 0; s < 12; s++) for (const p of crearPrograma(s)) {
    assert.ok(Math.abs(soltar(p, p.solucion, 5, 240).angulo) < 1e-9);
    for (const e of [-2, -0.5, -0.1, 0.1, 0.5]) {
      const lugar = p.solucion + e;
      if (lugar > PUNTA) continue;
      let choca = false;
      const b = soltar(p, lugar, 40, 240, q => { choca ||= q.choque > 0; assert.ok(Math.abs(q.angulo) <= TOPE + 1e-12); });
      assert.ok(Math.abs(b.angulo - reposo(p, lugar)) < 1e-3 && Math.sign(b.angulo) === Math.sign(e));
      // Medio palmo se ve a simple vista: más de grado y medio.
      if (Math.abs(e) === 0.5) assert.ok(Math.abs(b.angulo) > 0.026);
      if (Math.abs(e) === 0.1) assert.ok(!choca);
    }
  }
});

test('la caída no depende de lo fino que sea el paso, y en el tope pierde velocidad', () => {
  const p = crearPrograma(11)[2]!, fina = soltar(p, p.solucion + 0.5, 1.5, 7680).angulo;
  assert.ok(Math.abs(soltar(p, p.solucion + 0.5, 1.5, 240).angulo - fina) < 0.0005);
  const b = balancear(p, p.solucion, { angulo: TOPE, giro: 2, choque: 0 }, 1 / 240);
  assert.equal(b.angulo, TOPE);
  assert.ok(b.choque > 1.8 && b.giro === -b.choque * REBOTE);
});
