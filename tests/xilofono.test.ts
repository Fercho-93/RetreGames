import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CANCIONES, FRECUENCIAS, NOTAS_POR_CANCION, POR_TRAMO, PUNTOS_MAXIMOS, TRAMOS, anotar, compasDe, crearPrograma, desliz, puntuar, repasar, type Cancion, type Jugada,
} from '../src/minijuegos/xilofono/reglas.ts';

/** Toca `vueltas` enteras y, de la siguiente, las notas que se digan. `rato`: milisegundos hasta esa nota. */
function tocar(c: Cancion, vueltas: number, notas = 0, rato = (i: number) => c.figuras[i - 1]! * c.pulso * 1000): Jugada {
  let j: Jugada = [];
  for (let v = 1; v <= vueltas + 1; v++) for (let i = 0; i < (v > vueltas ? notas : v * POR_TRAMO); i++) j = anotar(j, c.notas[i]!, i ? rato(i) : 0);
  return j;
}

test('las láminas están afinadas: La es 880 y de Do a Do hay una octava', () => {
  assert.ok(Math.abs(FRECUENCIAS[5]! - 880) < 1e-9 && Math.abs(FRECUENCIAS[7]! / FRECUENCIAS[0]! - 2) < 1e-12);
  assert.ok(FRECUENCIAS.every((f, i) => !i || f > FRECUENCIAS[i - 1]!));
});

test('todas las canciones caben en las ocho láminas y tienen sus dieciocho notas', () => {
  for (const c of CANCIONES) {
    assert.equal(c.notas.length, NOTAS_POR_CANCION, c.nombre);
    assert.equal(c.figuras.length, NOTAS_POR_CANCION, c.nombre);
    assert.ok(c.notas.every(n => Number.isInteger(n) && n >= 0 && n < 8), c.nombre);
    // Ninguna nota tan corta que no dé tiempo a verla ni a tocarla.
    assert.ok(c.figuras.every(f => f * c.pulso >= 0.18 && f * c.pulso <= 1.6), c.nombre);
  }
  assert.equal(new Set(CANCIONES.map(c => c.notas.slice(0, 9).join())).size, CANCIONES.length);
});

test('la misma semilla da el mismo programa, sin repetir canción', () => {
  for (let s = 0; s < 300; s++) {
    const p = crearPrograma(s);
    assert.deepEqual(p, crearPrograma(s));
    assert.equal(new Set(p.map(c => c.nombre)).size, 4);
  }
  assert.equal(new Set(Array.from({ length: 200 }, (_, s) => crearPrograma(s)[1]!.nombre)).size, CANCIONES.length);
});

test('clavar una canción con su compás da el máximo, a la velocidad que sea', () => {
  for (const c of CANCIONES) for (const k of [0.7, 1, 1.6]) {
    const r = repasar(c, tocar(c, TRAMOS, 0, i => c.figuras[i - 1]! * c.pulso * 1000 * k));
    assert.deepEqual([r.notas, r.puntos, r.fallo], [NOTAS_POR_CANCION, PUNTOS_MAXIMOS, null], c.nombre);
  }
});

test('recordar dos notas más siempre vale más que llevar mejor el compás', () => {
  for (const c of CANCIONES) for (let n = 1; n < NOTAS_POR_CANCION - 1; n++) {
    const hasta = (m: number, rato?: (i: number) => number) => repasar(c, tocar(c, Math.floor(m / POR_TRAMO), m % POR_TRAMO ? m : 0, rato)).puntos;
    assert.ok(hasta(n + 2, i => i % 2 ? 90 : 1900) > hasta(n), `${c.nombre} ${n}`);
  }
});

test('un fallo acaba la canción y se queda la mejor vuelta', () => {
  const c = CANCIONES[0]!, dos = tocar(c, 2), mal = (c.notas[0]! + 1) % 8;
  const r = repasar(c, anotar(anotar(dos, mal, 0), c.notas[0]!, 0));
  assert.deepEqual([r.notas, r.fallo], [6, { sitio: 0, tocada: mal }]);
  assert.equal(r.puntos, repasar(c, dos).puntos);
  assert.equal(repasar(c, anotar([], mal, 0)).puntos, 0);
  assert.equal(repasar(c, tocar(c, 1, 5)).notas, 5);
});

test('el compás distingue tocar con ritmo de aporrear', () => {
  const c = CANCIONES.find(x => x.nombre === 'La cucaracha')!, bien = c.figuras.slice(0, 8).map(f => f * 500);
  assert.equal(compasDe(c, bien), 1);
  // Unos milisegundos de error de dedo no se notan; cuarenta, ya sí.
  const mece = (error: number) => compasDe(c, bien.map((ms, i) => ms + (i % 2 ? error : -error)));
  assert.equal(mece(10), 1);
  assert.ok(mece(40) > 0.6 && mece(40) < 0.95, `${mece(40)}`);
  // Tocarlas todas iguales nunca llega a los diez puntos, y de media se deja la tercera parte.
  const iguales = CANCIONES.map(k => compasDe(k, k.figuras.slice(0, -1).map(() => 400)));
  assert.ok(iguales.every(n => n < 0.9) && iguales.reduce((a, b) => a + b) / iguales.length < 0.75, `${iguales}`);
  assert.equal(compasDe(c, [300]), 0);
});

test('dice qué nota corregir y si le falta o le sobra', () => {
  const c = CANCIONES.find(x => x.nombre === 'Himno a la alegría')!, bien = c.figuras.slice(0, -1).map(f => f * 400), con = (i: number, k: number) => desliz(c, bien.map((ms, j) => j === i ? ms * k : ms));
  assert.deepEqual(con(12, 0.6), { sitio: 12, corta: true });
  assert.deepEqual(con(4, 1.5), { sitio: 4, corta: false });
});

test('cada frase cuadra con los compases de su partitura', () => {
  // Pulsos de cada compás desde el primero entero, con `desde` notas de entrada.
  for (const [nombre, desde, por] of [
    ['Himno a la alegría', 0, 4], ['Estrellita, ¿dónde estás?', 0, 4], ['Martinillo', 0, 4], ['Jingle Bells', 0, 4], ['La cucaracha', 3, 4], ['El puente de Londres', 0, 4],
    ['¡Oh, Susana!', 2, 4], ['When the Saints', 3, 4], ['Claro de luna', 0, 4], ['El cancán', 0, 2], ['Mary tenía un corderito', 0, 4], ['En la granja de Pepito', 0, 4], ['Rema en tu barca', 0, 3],
  ] as const) {
    const c = CANCIONES.find(x => x.nombre === nombre)!, caen = new Set([0]);
    let suma = 0;
    for (const f of c.figuras.slice(desde)) caen.add(suma += f);
    // Una nota puede atarse por encima de la raya; las demás rayas caen donde empieza una nota.
    const rayas = Array.from({ length: Math.floor(suma / por) }, (_, i) => (i + 1) * por);
    assert.ok(rayas.filter(r => !caen.has(r)).length <= (nombre === 'When the Saints' ? 3 : 0), `${nombre}: ${rayas.filter(r => !caen.has(r))}`);
  }
});

test('vale la mejor canción y una jugada trucada no pasa de los límites', () => {
  for (const s of [3, 77]) {
    const [, a, b, d] = crearPrograma(s) as [Cancion, Cancion, Cancion, Cancion], js = [tocar(a, 2), tocar(b, 4), tocar(d, 1)];
    assert.equal(puntuar(s, js), repasar(b, js[1]!).puntos);
    assert.equal(puntuar(s, []), 0);
    assert.equal(puntuar(s, [[NaN, 0], [0.5]]), 0);
    assert.equal(puntuar(s, [[...tocar(a, TRAMOS), ...tocar(a, TRAMOS)]]), PUNTOS_MAXIMOS);
  }
});
