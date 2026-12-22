import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALTURAS, COSTE, PERDIDA, PUNTOS_MAXIMOS, centesimasPorPunto, crearPrograma, frecuencia, nombreDe, puntosDe, puntuar, valorar, type Canto } from '../src/minijuegos/gallo/reglas.ts';

test('las alturas están afinadas: el La es 440 y cada octava dobla', () => {
  assert.ok(Math.abs(frecuencia(900) - 440) < 1e-9);
  assert.ok(Math.abs(frecuencia(ALTURAS) / frecuencia(0) - 4) < 1e-12);
  assert.deepEqual([0, 49, 51, 900, 1180, ALTURAS].map(nombreDe), ['Do', 'Do', 'Do♯', 'La', 'Do', 'Do']);
});

test('la misma semilla da las mismas notas, dentro de lo que se puede afinar y lejos de la salida', () => {
  for (let s = 0; s < 2000; s++) {
    const p = crearPrograma(s);
    assert.equal(p.length, 4);
    if (s < 50) assert.deepEqual(p, crearPrograma(s));
    p.forEach((c, i) => {
      assert.ok(Number.isInteger(c.altura) && c.altura >= 0 && c.altura <= ALTURAS && c.salida >= 0 && c.salida <= ALTURAS);
      // Quien no toca nada no se lleva nada.
      assert.equal(valorar(c, [c.salida, 0]), 0);
      if (i) assert.ok(Math.abs(c.altura - p[i - 1]!.altura) >= 300);
    });
  }
});

test('cuanto más cerca, más puntos, e igual por arriba que por abajo', () => {
  for (let e = 1; e <= PERDIDA; e++) {
    assert.ok(puntosDe(e) <= puntosDe(e - 1));
    assert.equal(puntosDe(e), puntosDe(-e));
  }
  assert.deepEqual([0, 5, 50, 100, 200, PERDIDA].map(e => puntosDe(e)), [100, 100, 82, 65, 37, 0]);
});

test('volver a oírla cuesta: compensa solo si afinas bastante más', () => {
  assert.equal(puntosDe(0, 1), PUNTOS_MAXIMOS - COSTE);
  assert.ok(puntosDe(40, 1) < puntosDe(45) && puntosDe(30, 1) > puntosDe(100));
  assert.equal(puntosDe(500, 2), 0);
});

test('con cualquier semilla se puede clavar, vale la mejor y una jugada trucada no cuela', () => {
  for (let s = 0; s < 300; s++) {
    const [, a, b, c] = crearPrograma(s) as [Canto, Canto, Canto, Canto];
    assert.equal(puntuar(s, [[a.salida, 0], [b.altura, 0], [c.altura, 1]]), PUNTOS_MAXIMOS);
    assert.equal(puntuar(s, [[a.salida, 0], [b.salida, 0], [c.altura, 1]]), PUNTOS_MAXIMOS - COSTE);
    assert.equal(puntuar(s, [[a.altura, -5], [b.altura, 9], [c.altura + 0.5, 0]]), 0);
    assert.equal(puntuar(s, [[], [NaN, 0], [-1, 0]]), 0);
    assert.equal(puntuar(s, []), 0);
  }
});

test('despacio se afina a la centésima y de un tirón se cruzan las dos octavas, sin escalones', () => {
  assert.ok(centesimasPorPunto(0) < 1 && centesimasPorPunto(30) < 1);
  assert.ok(centesimasPorPunto(1500) * 300 > ALTURAS);
  for (let v = 1; v < 2000; v++) {
    const antes = centesimasPorPunto(v - 1), ahora = centesimasPorPunto(v);
    assert.ok(ahora >= antes && ahora - antes < 0.02);
  }
});
