import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DISPAROS, MS_POR_DISPARO, MS_VUELO, PUNTOS_MAXIMOS, PUNTOS_OMBLIGO, TENSION_MAXIMA,
  crearRondas, destino, posicionBarriga, puntuar, resolver, tensar, type Jugada, type Ronda,
} from '../src/minijuegos/barrigon/reglas.ts';

/** Tiro que cae en el punto pedido, deducido de `destino`. */
function apuntarA(r: Ronda, x: number, y: number, ms: number): Jugada {
  const cero = destino(0, 0, r.viento), uno = destino(10, 10, r.viento);
  return [ms, Math.round(((x - cero.x) / (uno.x - cero.x)) * 10), Math.round(((y - cero.y) / (uno.y - cero.y)) * 10)];
}

test('la misma semilla da las mismas rondas y otra semilla, otras', () => {
  assert.deepEqual(crearRondas(7), crearRondas(7));
  assert.notDeepEqual(crearRondas(7), crearRondas(8));
  assert.equal(crearRondas(7).length, DISPAROS);
});

test('en cualquier ronda se puede dar en el ombligo sin pasarse de tensión', () => {
  for (let s = 0; s < 300; s++) {
    const jugadas = crearRondas(s).map(r => {
      const b = posicionBarriga(r, 1000 + MS_VUELO);
      const j = apuntarA(r, b.x, b.y, 1000);
      assert.ok(Math.hypot(j[1], j[2]) / 10 <= TENSION_MAXIMA);
      assert.equal(resolver(r, j).puntos, PUNTOS_OMBLIGO);
      return j;
    });
    assert.equal(puntuar(s, jugadas), PUNTOS_MAXIMOS);
  }
});

test('cuanto más lejos del centro, menos puntos; fuera, cero; tarde, cero', () => {
  const r = crearRondas(3)[0]!;
  const b = posicionBarriga(r, MS_VUELO);
  const en = (dx: number) => resolver(r, apuntarA(r, b.x + dx, b.y, 0)).puntos;
  assert.ok(en(15) > en(40) && en(40) > en(70) && en(70) >= 10);
  assert.equal(en(100), 0);
  assert.equal(resolver(r, apuntarA(r, b.x, b.y, MS_POR_DISPARO)).tipo, 'tarde');
  assert.equal(resolver(r, apuntarA(r, b.x, b.y - 122, 0)).tipo, 'cara');
});

test('la tensión se recorta sin cambiar la dirección', () => {
  const [x, y] = tensar(300, 400);
  assert.equal(Math.hypot(x, y) / 10, TENSION_MAXIMA);
  assert.ok(Math.abs(x / y - 0.75) < 0.001);
});
