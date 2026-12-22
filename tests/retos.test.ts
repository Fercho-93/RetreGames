import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Minijuego } from '../src/nucleo/contrato.ts';
import { aEnlace, desdeEnlace, diaDeHoy, epoca, juntarMarcas, puestoDe, vencido, type Reto } from '../src/nucleo/retos.ts';

const juegos = [{ id: 'petanca', version: 2, puntosMaximos: 1200 }] as Minijuego[];
const marca = (n: number, puntos: number, nombre = `J${n}`) => ({ id: n.toString(16).padStart(16, '0'), nombre, puntos });
const reto = (marcas = [marca(1, 640, 'Iñaki Peña')]): Reto =>
  ({ id: 'a'.repeat(16), juego: 'petanca', version: 2, semilla: 4294967295, creado: 1_000_000, marcas });

test('un reto va y vuelve por el enlace, también dentro de un mensaje', () => {
  const enlace = aEnlace(reto(), 'https://ejemplo.es/');
  assert.deepEqual(desdeEnlace(`¡Supérame! ${enlace} vamos`, juegos, 2_000_000), reto());
});

test('se rechazan enlaces rotos o con puntos imposibles', () => {
  const leer = (r: Reto) => desdeEnlace(aEnlace(r, ''), juegos, 2_000_000);
  assert.equal(desdeEnlace('#reto=basura', juegos), null);
  assert.equal(desdeEnlace('hola', juegos), null);
  assert.equal(leer(reto([marca(1, 1201)])), null);
  assert.equal(leer(reto(Array.from({ length: 11 }, (_, i) => marca(i, 1)))), null);
  assert.equal(leer({ ...reto(), creado: 99_000_000 }), null);
});

test('de los retos de otra versión se dice de cuál, aunque entonces se puntuara más alto', () => {
  const leer = (r: Reto) => desdeEnlace(aEnlace(r, ''), juegos, 2_000_000);
  assert.equal(leer({ ...reto([marca(1, 1201)]), version: 1 }), 'antiguo');
  assert.equal(leer({ ...reto(), juego: 'arco', version: 2 }), 'antiguo');
  assert.equal(leer({ ...reto(), version: 3 }), 'futuro');
  assert.equal(epoca(reto(), juegos), 'vale');
});

test('al juntar marcas vale la primera de cada persona y caben diez', () => {
  assert.deepEqual(juntarMarcas([marca(1, 10)], [marca(1, 999), marca(2, 5)]), [marca(1, 10), marca(2, 5)]);
  assert.equal(juntarMarcas([], Array.from({ length: 12 }, (_, i) => marca(i, i))).length, 10);
});

test('los empates comparten puesto y el reto vence a las 48 horas', () => {
  const m = [marca(1, 50), marca(2, 50), marca(3, 20)];
  assert.deepEqual(m.map(x => puestoDe(m, x.puntos)), [1, 1, 3]);
  const h = 3_600_000;
  assert.equal(vencido(reto(), 1_000_000 + 48 * h - 1), false);
  assert.equal(vencido(reto(), 1_000_000 + 48 * h), true);
});

test('el día cambia a medianoche de Madrid', () => {
  assert.equal(diaDeHoy(new Date('2026-12-22T22:59:00Z')), '2026-12-22');
  assert.equal(diaDeHoy(new Date('2026-12-22T23:00:00Z')), '2026-12-23');
});
