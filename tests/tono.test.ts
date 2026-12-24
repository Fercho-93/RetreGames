import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALTURAS, CLAVADA, COSTE, PERDIDA, PUNTOS_MAXIMOS, crearPrograma, frecuencia, ganancia, puntosDe, puntuar, valorar, type Nota } from '../src/minijuegos/tono/reglas.ts';

test('las alturas están afinadas y donde un móvil las da bien', () => {
  assert.ok(Math.abs(frecuencia(500) - 440) < 1e-9);
  assert.ok(Math.abs(frecuencia(ALTURAS) / frecuencia(0) - 4) < 1e-12);
  assert.ok(frecuencia(0) > 300);
});

test('la misma semilla da las mismas notas, dentro de lo que se puede afinar y lejos de la salida', () => {
  for (let s = 0; s < 2000; s++) {
    const p = crearPrograma(s);
    assert.equal(p.length, 4);
    if (s < 50) assert.deepEqual(p, crearPrograma(s));
    p.forEach((n, i) => {
      for (const a of [n.altura, n.salida]) assert.ok(Number.isInteger(a) && a >= 0 && a <= ALTURAS);
      // Quien no toca nada no se lleva nada.
      assert.equal(valorar(n, [n.salida, 0]), 0);
      if (i) assert.ok(Math.abs(n.altura - p[i - 1]!.altura) >= 300);
    });
  }
});

test('cuanto más cerca, más puntos, e igual por arriba que por abajo', () => {
  for (let e = 1; e <= PERDIDA; e++) {
    assert.ok(puntosDe(e) <= puntosDe(e - 1));
    assert.equal(puntosDe(e), puntosDe(-e));
  }
  assert.deepEqual([0, 10, 25, 50, 100, 200, PERDIDA].map(e => puntosDe(e)), [100, 90, 77, 59, 32, 6, 0]);
  // Los oídos finos no empatan todos a cien: cada centésima de las primeras cuesta un punto.
  for (let e = 1; e <= CLAVADA; e++) assert.equal(puntosDe(e), PUNTOS_MAXIMOS - e);
});

test('volver a oírla cuesta: compensa solo si te habías perdido', () => {
  assert.equal(puntosDe(0, 1), PUNTOS_MAXIMOS - COSTE);
  assert.ok(puntosDe(15, 1) < puntosDe(24) && puntosDe(30, 1) > puntosDe(60));
  assert.equal(puntosDe(300, 1), 0);
});

test('con cualquier semilla se puede clavar, vale la mejor y una jugada trucada no cuela', () => {
  for (let s = 0; s < 300; s++) {
    const [, a, b, c] = crearPrograma(s) as [Nota, Nota, Nota, Nota];
    assert.equal(puntuar(s, [[a.salida, 0], [b.altura, 0], [c.altura, 1]]), PUNTOS_MAXIMOS);
    assert.equal(puntuar(s, [[a.salida, 0], [b.salida, 0], [c.altura, 1]]), PUNTOS_MAXIMOS - COSTE);
    assert.equal(puntuar(s, [[a.altura, -5], [b.altura, 2], [c.altura + 0.5, 0]]), 0);
    assert.equal(puntuar(s, [[], [NaN, 0], [-1, 0]]), 0);
    assert.equal(puntuar(s, []), 0);
  }
});

test('sin escuchar no se gana: saber de dónde sale tu tono no dice dónde está la nota', () => {
  // Quien juega siempre a lo mejor que se puede sin oír: el centro, o el hueco grande que deja la salida.
  const media = (elige: (n: Nota) => number) => { let suma = 0; for (let s = 0; s < 3000; s++) suma += puntuar(s, crearPrograma(s).slice(1).map(n => [elige(n), 0])); return suma / 3000; };
  assert.ok(media(() => ALTURAS / 2) < 30);
  assert.ok(media(n => n.salida > ALTURAS / 2 ? n.salida / 2 : (n.salida + ALTURAS) / 2) < 30);
  assert.ok(media(n => n.salida + (n.salida > ALTURAS / 2 ? -350 : 350)) < 30);
});

test('deprisa, media pantalla cruza las dos octavas; despacio, cada centésima pide dos puntos', () => {
  assert.ok(ALTURAS / ganancia(800) <= 480);
  assert.equal(1 / ganancia(40), 2);
  for (let v = 1; v < 1000; v++) assert.ok(ganancia(v) >= ganancia(v - 1));
});
