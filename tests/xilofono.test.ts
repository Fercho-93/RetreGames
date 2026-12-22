import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CANCIONES, FRECUENCIAS, NOTAS_POR_CANCION, PUNTOS_MAXIMOS, REBOTE, anotar, compasDe, crearPrograma, desliz, laminaDe, puntuar, repasar, type Cancion, type Jugada,
} from '../src/minijuegos/xilofono/reglas.ts';

const de = (nombre: string) => CANCIONES.find(c => c.nombre === nombre)!;
/** Toca `vueltas` enteras y, de la siguiente, las notas que se digan. `rato`: milisegundos hasta esa nota. */
function tocar(c: Cancion, vueltas: number, notas = 0, rato = (i: number) => c.figuras[i - 1]! * c.pulso * 1000): Jugada {
  let j: Jugada = [];
  for (const hasta of [...c.tramos.slice(0, vueltas), notas]) for (let i = 0; i < hasta; i++) j = anotar(j, c.notas[i]!, i ? rato(i) : 0);
  return j;
}
/** Lo justo para llegar a `m` notas seguidas. */
const hasta = (c: Cancion, m: number, rato?: (i: number) => number) => tocar(c, c.tramos.filter(t => t < m).length, m, rato);

test('las láminas están afinadas: La es 880 y de Do a Do hay una octava', () => {
  assert.ok(Math.abs(FRECUENCIAS[5]! - 880) < 1e-9 && Math.abs(FRECUENCIAS[7]! / FRECUENCIAS[0]! - 2) < 1e-12);
  assert.ok(FRECUENCIAS.every((f, i) => !i || f > FRECUENCIAS[i - 1]!));
});

test('todas las canciones caben en las ocho láminas, tienen dieciocho notas y crecen de dos a cinco', () => {
  for (const c of CANCIONES) {
    assert.equal(c.notas.length, NOTAS_POR_CANCION, c.nombre);
    assert.equal(c.figuras.length, NOTAS_POR_CANCION, c.nombre);
    assert.ok(c.notas.every(n => Number.isInteger(n) && n >= 0 && n < 8), c.nombre);
    assert.equal(c.tramos.at(-1), NOTAS_POR_CANCION, c.nombre);
    assert.ok(c.tramos.map((t, i) => t - (c.tramos[i - 1] ?? 0)).every(n => n >= 2 && n <= 5), c.nombre);
    // Ninguna nota tan corta que no dé tiempo a verla ni a tocarla, ni que se confunda con el roce de otro dedo.
    assert.ok(c.figuras.every(f => f * c.pulso >= 0.18 && f * c.pulso <= 1.61 && f * c.pulso * 1000 > 2 * REBOTE), c.nombre);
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

test('entre dos láminas vale la buena; en el resto de la lámina, la que se toca', () => {
  assert.deepEqual([laminaDe(3.5, 0), laminaDe(3.1, 2), laminaDe(3.1, 3), laminaDe(2.9, 3), laminaDe(3.1, 5)], [3, 2, 3, 3, 3]);
  assert.deepEqual([laminaDe(3.2, 2), laminaDe(2.8, 3)], [3, 2]);
  assert.deepEqual([laminaDe(-0.5, 4), laminaDe(8, 0), laminaDe(0, 0)], [0, 7, 0]);
});

test('clavar una canción con su compás da el máximo, a la velocidad que sea', () => {
  for (const c of CANCIONES) for (const k of [0.7, 1, 1.6]) {
    const r = repasar(c, tocar(c, 9, 0, i => c.figuras[i - 1]! * c.pulso * 1000 * k));
    assert.deepEqual([r.notas, r.puntos, r.fallo], [NOTAS_POR_CANCION, PUNTOS_MAXIMOS, null], c.nombre);
  }
});

test('recordar dos notas más siempre vale más que llevar mejor el compás, y una más nunca resta', () => {
  for (const c of CANCIONES) for (let n = 1; n < NOTAS_POR_CANCION; n++) {
    const bien = repasar(c, hasta(c, n)).puntos, peor = (m: number) => repasar(c, hasta(c, m, i => i % 2 ? 90 : 1900)).puntos;
    if (n < NOTAS_POR_CANCION - 1) assert.ok(peor(n + 2) > bien, `${c.nombre} ${n}`);
    assert.ok(repasar(c, hasta(c, n + 1, i => i === n ? 3000 : c.figuras[i - 1]! * c.pulso * 1000)).puntos > bien, `${c.nombre} ${n}`);
  }
});

test('un fallo acaba la canción y se queda la mejor vuelta', () => {
  const c = CANCIONES[0]!, dos = tocar(c, 2), mal = (c.notas[0]! + 1) % 8;
  const r = repasar(c, anotar(anotar(dos, mal, 0), c.notas[0]!, 0));
  assert.deepEqual([r.notas, r.fallo], [c.tramos[1], { sitio: 0, tocada: mal }]);
  assert.equal(r.puntos, repasar(c, dos).puntos);
  assert.equal(repasar(c, anotar([], mal, 0)).puntos, 0);
  assert.equal(repasar(c, tocar(c, 1, 6)).notas, 6);
  // El compás que se enseña es el de la vuelta que puntúa, no el de la que falló.
  assert.equal(r.ratos.length, c.tramos[1]! - 1);
  assert.equal(r.compas, compasDe(c, r.ratos));
});

test('el mismo pulso saca el mismo compás en todas las canciones, y más pulso saca más', () => {
  // Una mano normal: 15 ms de error fijo y un 4,5 % de lo que dura la nota. El azar es siempre el mismo.
  const media = (c: Cancion, mano: number) => {
    let x = 7, suma = 0;
    const azar = () => (x = x * 16807 % 2147483647) / 2147483647, normal = () => Math.sqrt(-2 * Math.log(azar())) * Math.cos(2 * Math.PI * azar());
    for (let i = 0; i < 400; i++) suma += compasDe(c, c.figuras.slice(0, -1).map(f => { const ms = f * c.pulso * 1000; return ms + normal() * mano * Math.hypot(15, 0.045 * ms); }));
    return suma / 400;
  };
  const [fina, normal, torpe] = [0.5, 1, 2].map(mano => CANCIONES.map(c => media(c, mano))) as [number[], number[], number[]];
  for (const l of [fina, normal, torpe]) assert.ok(Math.max(...l) - Math.min(...l) < 0.03, `${l}`);
  assert.ok(Math.min(...fina) > 0.98 && Math.max(...normal) < 0.98 && Math.min(...normal) > 0.93 && Math.max(...torpe) < 0.88, `${fina[0]} ${normal[0]} ${torpe[0]}`);
});

test('tocarlas todas iguales no es llevar el compás', () => {
  const iguales = CANCIONES.map(k => compasDe(k, k.figuras.slice(0, -1).map(() => 400)));
  assert.ok(iguales.every(n => n < 0.8) && iguales.reduce((a, b) => a + b) / iguales.length < 0.55, `${iguales}`);
  assert.equal(compasDe(CANCIONES[0]!, [300]), 0);
  assert.ok(Number.isFinite(compasDe(CANCIONES[0]!, [0, 0, 0])));
});

test('respirar entre trozo y trozo no estropea el compás; entrar antes de tiempo o pararse a pensar, sí', () => {
  for (const c of CANCIONES) {
    const con = (i: number, pulsos: number) => c.figuras.slice(0, -1).map((f, j) => (f + (j === i ? pulsos : 0)) * 400);
    for (const t of c.tramos.slice(0, -1)) {
      assert.ok(compasDe(c, con(t - 1, 0.9)) > 0.999, c.nombre);
      assert.ok(compasDe(c, con(t - 1, 3)) < 0.98 && compasDe(c, con(t - 1, -0.4 * c.figuras[t - 1]!)) < 0.98, c.nombre);
    }
    assert.ok(compasDe(c, con(1, 0.9)) < 0.98, c.nombre);
    // Y si además hay una nota mal, se señala esa.
    if (!c.tramos.includes(2)) assert.equal(desliz(c, con(1, 0.6).map((ms, i) => c.tramos.includes(i + 1) ? ms + 300 : ms)).sitio, 1, c.nombre);
  }
});

test('dice qué nota corregir y si le falta o le sobra', () => {
  const c = de('Himno a la alegría'), bien = c.figuras.slice(0, -1).map(f => f * 400), con = (i: number, k: number) => desliz(c, bien.map((ms, j) => j === i ? ms * k : ms));
  assert.deepEqual(con(12, 0.6), { sitio: 12, corta: true });
  assert.deepEqual(con(4, 1.5), { sitio: 4, corta: false });
});

test('cada frase cuadra con los compases de su partitura', () => {
  // Pulsos de cada compás desde el primero entero, con `desde` notas de entrada, y las rayas que una nota ligada pasa por encima.
  for (const [nombre, desde, por, ligadas] of [
    ['Himno a la alegría', 0, 4, 0], ['Estrellita, ¿dónde estás?', 0, 4, 0], ['Martinillo', 0, 4, 0], ['Jingle Bells', 0, 4, 0], ['La cucaracha', 3, 4, 1], ['El puente de Londres', 0, 4, 0],
    ['¡Oh, Susana!', 2, 4, 0], ['When the Saints', 3, 4, 3], ['Au clair de la lune', 0, 4, 0], ['El cancán', 0, 2, 0], ['Mary tenía un corderito', 0, 4, 0], ['En la granja de Pepito', 0, 4, 0], ['Los pollitos dicen', 0, 2, 0],
  ] as const) {
    const c = de(nombre), caen = new Set([0]);
    let suma = 0;
    for (const f of c.figuras.slice(desde)) caen.add(suma += f);
    const rayas = Array.from({ length: Math.floor(suma / por) }, (_, i) => (i + 1) * por);
    assert.ok(rayas.filter(r => !caen.has(r)).length <= ligadas, `${nombre}: ${rayas.filter(r => !caen.has(r))}`);
  }
});

test('vale la mejor canción y una jugada trucada no pasa de los límites', () => {
  for (const s of [3, 77]) {
    const [, a, b, d] = crearPrograma(s) as [Cancion, Cancion, Cancion, Cancion], js = [tocar(a, 2), tocar(b, 4), tocar(d, 1)];
    assert.equal(puntuar(s, js), repasar(b, js[1]!).puntos);
    assert.equal(puntuar(s, []), 0);
    assert.equal(puntuar(s, [[NaN, 0], [0.5]]), 0);
    assert.equal(puntuar(s, [[...tocar(a, 9), ...tocar(a, 9)]]), PUNTOS_MAXIMOS);
  }
});
