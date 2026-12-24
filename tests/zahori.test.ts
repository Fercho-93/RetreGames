import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crearAzar } from '../src/nucleo/azar.ts';
import {
  ALTO, ANCHO, CAMPOS_QUE_CUENTAN, DE_LLENO, GRACIA, HOYOS, LEJOS, OLLAS, PUNTOS_MAXIMOS, RESTO, SALIDA, VALOR, VARAS,
  anotar, cavar, crearCampos, distancia, leer, parteDe, puntuar, valorEn,
  type Jugada, type Punto,
} from '../src/minijuegos/zahori/reglas.ts';

/** Una azada en cada olla de los campos que cuentan. */
const todas = (semilla: number, tarda = 5): Jugada[] => crearCampos(semilla).slice(1).flatMap(c => c.ollas.map(o => anotar(o, tarda)));

test('los mismos campos para la misma semilla, y otros para otra', () => {
  assert.deepEqual(crearCampos(7), crearCampos(7));
  assert.notDeepEqual(crearCampos(7), crearCampos(8));
  assert.equal(OLLAS.length, VARAS.length);
  assert.equal(CAMPOS_QUE_CUENTAN, 4);
});

test('las ollas quedan lejos del borde, de la salida y unas de otras, y la primera vara no regala nada', () => {
  for (let s = 0; s < 3000; s++) for (const [i, { ollas, vara }] of crearCampos(s).entries()) {
    assert.equal(ollas.length, OLLAS[i]);
    for (const o of ollas) {
      assert.ok(o.x >= 1.2 && o.x <= ANCHO - 1.2 && o.y >= 1.2 && o.y <= ALTO - 1.2);
      assert.equal(parteDe(distancia(o, SALIDA)), 0);
      for (const q of ollas) assert.ok(o === q || distancia(o, q) >= 4.5);
    }
    const dice = leer(ollas, vara);
    assert.ok(dice >= 3.5 && dice <= 8, `${s} ${dice}`);
  }
});

test('la vara dice los pasos hasta la olla más cercana, con un decimal', () => {
  const ollas = [{ x: 2, y: 2 }, { x: 10, y: 14 }];
  assert.equal(leer(ollas, { x: 5, y: 6 }), 5);
  assert.equal(leer(ollas, { x: 10, y: 12 }), 2);
  assert.equal(leer(ollas, { x: 3, y: 3 }), 1.4);
});

test('con tres varas que no estén en fila, solo hay un sitio donde cavar', () => {
  for (let s = 0; s < 60; s++) {
    const { ollas, vara } = crearCampos(s)[1]!, izquierda = vara.x < ANCHO / 2, arriba = vara.y < ALTO / 2;
    const varas: Punto[] = [vara, { x: izquierda ? 10 : 2, y: vara.y }, { x: vara.x, y: arriba ? 14 : 2 }], dicen = varas.map(v => leer(ollas, v));
    let peor = 0;
    for (let x = 0; x <= ANCHO; x += 0.1) for (let y = 0; y <= ALTO; y += 0.1) if (varas.every((v, i) => Math.abs(distancia(v, { x, y }) - dicen[i]!) <= 0.1)) peor = Math.max(peor, distancia({ x, y }, ollas[0]!));
    assert.ok(peor < 0.5, `semilla ${s}: cabría a ${peor}`);
  }
});

test('el máximo se alcanza en cualquier semilla, dando de lleno en todas y sin entretenerse', () => {
  for (let s = 0; s < 500; s++) {
    assert.equal(puntuar(s, todas(s)), PUNTOS_MAXIMOS);
    assert.equal(puntuar(s, todas(s, 1e5)), RESTO * HOYOS);
  }
});

test('más cerca nunca da menos, no hay saltos y lejos no da nada', () => {
  assert.equal(parteDe(DE_LLENO), 1);
  assert.equal(parteDe(LEJOS), 0);
  for (let d = 0; d < 6; d += 0.01) assert.ok(parteDe(d) >= parteDe(d + 0.01) && parteDe(d) - parteDe(d + 0.01) < 0.012);
  assert.deepEqual([0.5, 0.75, 1, 1.5].map(d => Math.round(100 * parteDe(d))), [69, 48, 31, 8]);
});

test('tardar cuesta poco a poco y nunca más de la mitad', () => {
  assert.equal(valorEn(0), VALOR);
  assert.equal(valorEn(GRACIA), VALOR);
  assert.equal(valorEn(GRACIA + 10), VALOR - 10);
  assert.equal(valorEn(1e9), RESTO);
});

test('cada azada se lleva la olla más cercana de las que quedan', () => {
  const a = { x: 3, y: 3 }, b = { x: 9, y: 12 };
  assert.equal(cavar([a, b], anotar({ x: 4, y: 3 }, 0)).olla, a);
  assert.equal(cavar([b], anotar({ x: 4, y: 3 }, 0)).olla, b);
  for (let s = 0; s < 200; s++) {
    // Cavar dos veces en la misma olla no paga dos veces.
    const { ollas } = crearCampos(s)[3]!, bien = todas(s), repe = [...bien];
    repe[3] = bien[2]!;
    assert.ok(puntuar(s, repe) <= PUNTOS_MAXIMOS - VALOR, `${s} ${distancia(ollas[0]!, ollas[1]!)}`);
  }
});

test('sin pensar no se llega a nada', () => {
  const azar = crearAzar(3);
  let suma = 0, mayor = 0;
  for (let s = 0; s < 2000; s++) {
    const p = puntuar(s, Array.from({ length: HOYOS }, () => anotar({ x: azar() * ANCHO, y: azar() * ALTO }, 0)));
    suma += p; mayor = Math.max(mayor, p);
    assert.equal(puntuar(s, Array.from({ length: HOYOS }, () => anotar(SALIDA, 0))), 0);
  }
  assert.ok(suma / 2000 < 20 && mayor < 250, `${suma / 2000} ${mayor}`);
});

test('una jugada trucada no rompe la cuenta ni pasa del máximo', () => {
  const raras: number[][][] = [
    [], [[]], [[NaN, NaN, NaN]], [[Infinity, -Infinity, -Infinity]], [[1e99, -1e99, -1e99]], Array(50).fill([600, 800, -1e9]),
    [...todas(5), ...todas(5)], [['a', null, {}] as unknown as number[]],
  ];
  for (const j of raras) for (let s = 0; s < 40; s++) {
    const p = puntuar(s, j);
    assert.ok(Number.isInteger(p) && p >= 0 && p <= PUNTOS_MAXIMOS, `${p}`);
  }
  assert.equal(puntuar(5, [...todas(5), ...todas(5)]), PUNTOS_MAXIMOS);
});
