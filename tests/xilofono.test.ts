import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  FRASES_QUE_CUENTAN, FRECUENCIAS, NOTAS_POR_FRASE, PULSO, PUNTOS_MAXIMOS, PUNTOS_POR_NOTA, REBOTE, RITMOS, anotar, compasDe, crearPrograma, desliz, laminaDe, puntuar, repasar, type Frase, type Jugada,
} from '../src/minijuegos/xilofono/reglas.ts';

const PROGRAMAS = Array.from({ length: 400 }, (_, s) => crearPrograma(s)), FRASES = PROGRAMAS.flat();
/** Una frase por cada ritmo que hay. */
const RITMADAS: Frase[] = Object.values(RITMOS).flat().map(figuras => ({ figuras, notas: figuras.map((_, i) => i % 8) }));
/** Toca las primeras `notas`. `rato`: milisegundos hasta cada una. */
function tocar(f: Frase, notas = f.notas.length, rato = (i: number) => f.figuras[i - 1]! * PULSO * 1000): Jugada {
  let j: Jugada = [];
  for (let i = 0; i < notas; i++) j = anotar(j, f.notas[i]!, i ? rato(i) : 0);
  return j;
}

test('las láminas están afinadas: La es 880 y de Do a Do hay una octava', () => {
  assert.ok(Math.abs(FRECUENCIAS[5]! - 880) < 1e-9 && Math.abs(FRECUENCIAS[7]! / FRECUENCIAS[0]! - 2) < 1e-12);
  assert.ok(FRECUENCIAS.every((f, i) => !i || f > FRECUENCIAS[i - 1]!));
});

test('la misma semilla da el mismo programa, y otra da otro', () => {
  PROGRAMAS.forEach((p, s) => assert.deepEqual(p, crearPrograma(s)));
  assert.equal(new Set(PROGRAMAS.map(p => JSON.stringify(p))).size, PROGRAMAS.length);
});

test('va de menos a más: cada frase trae una nota más que la anterior', () => {
  assert.equal(FRASES_QUE_CUENTAN, 8);
  for (const p of PROGRAMAS) {
    assert.deepEqual(p.map(f => f.notas.length), NOTAS_POR_FRASE);
    p.slice(2).forEach((f, i) => assert.equal(f.notas.length, p[i + 1]!.notas.length + 1));
  }
});

test('las frases se pueden cantar', () => {
  let pasos = 0, todos = 0;
  for (const p of PROGRAMAS) p.forEach(({ notas }, k) => {
    assert.ok(notas.every(n => Number.isInteger(n) && n >= 0 && n < 8), `${notas}`);
    assert.ok([0, 2, 4].includes(notas[0]!) && (k % 2 ? [2, 4] : [0, 7]).includes(notas.at(-1)!), `${notas}`);
    assert.ok(new Set(notas).size >= Math.min(3, notas.length - 1), `${notas}`);
    notas.forEach((n, i) => {
      if (!i) return;
      const d = n - notas[i - 1]!, antes = i > 1 ? notas[i - 1]! - notas[i - 2]! : 0;
      todos++;
      if (Math.abs(d) < 3) pasos++;
      assert.ok(Math.abs(d) <= 4 && !(d === 0 && i > 1 && antes === 0), `${notas}`);
      assert.ok(!(Math.abs(d) === 3 && n + notas[i - 1]! === 9), `De Fa a Si: ${notas}`);
      if (Math.abs(antes) > 2) assert.equal(d, -Math.sign(antes), `Tras un salto se vuelve de paso: ${notas}`);
    });
  });
  assert.ok(pasos / todos > 0.75, `${pasos / todos}`);
});

test('los ritmos llenan compases, acaban en nota larga y dan tiempo a tocar', () => {
  for (const [largo, ritmos] of Object.entries(RITMOS)) for (const r of ritmos) {
    assert.equal(r.length, Number(largo));
    assert.equal(r.reduce((a, b) => a + b) % 4, 0, `${r}`);
    assert.ok(r.at(-1)! >= 2 && r.every(f => f * PULSO * 1000 >= 180 && f * PULSO * 1000 > 2 * REBOTE), `${r}`);
  }
});

test('entre dos láminas vale la buena; en el resto de la lámina, la que se toca', () => {
  assert.deepEqual([laminaDe(3.5, 0), laminaDe(3.1, 2), laminaDe(3.1, 3), laminaDe(2.9, 3), laminaDe(3.1, 5)], [3, 2, 3, 3, 3]);
  assert.deepEqual([laminaDe(3.2, 2), laminaDe(2.8, 3)], [3, 2]);
  assert.deepEqual([laminaDe(-0.5, 4), laminaDe(8, 0), laminaDe(0, 0)], [0, 7, 0]);
});

test('clavarlo todo con su compás da el máximo, a la velocidad que sea', () => {
  PROGRAMAS.slice(0, 60).forEach((p, s) => {
    for (const k of [0.7, 1, 1.6]) assert.equal(puntuar(s, p.slice(1).map(f => tocar(f, undefined, i => f.figuras[i - 1]! * PULSO * 1000 * k))), PUNTOS_MAXIMOS);
  });
  assert.equal(PUNTOS_MAXIMOS, 1144);
});

test('en una frase, recordar una nota más siempre vale más que llevar mejor el compás', () => {
  for (const f of FRASES.slice(0, 300)) for (let n = 1; n < f.notas.length; n++)
    assert.ok(repasar(f, tocar(f, n + 1, i => i % 2 ? 90 : 1900)).puntos > repasar(f, tocar(f, n)).puntos, `${f.notas} ${n}`);
});

test('un fallo cierra la frase y se queda lo acertado; las demás cuentan igual', () => {
  const p = PROGRAMAS[5]!, f = p[4]!, mal = (f.notas[3]! + 1) % 8, r = repasar(f, [...anotar(tocar(f, 3), mal, 400), ...tocar(f)]);
  assert.deepEqual([r.notas, r.fallo], [3, { sitio: 3, tocada: mal }]);
  assert.equal(r.puntos, repasar(f, tocar(f, 3)).puntos);
  assert.ok(r.puntos >= 3 * PUNTOS_POR_NOTA);
  assert.deepEqual([r.ratos.length, r.compas], [2, compasDe(f, r.ratos)]);
  assert.equal(repasar(f, anotar([], (f.notas[0]! + 1) % 8, 0)).puntos, 0);
  const js = p.slice(1).map(x => tocar(x));
  js[3] = anotar(tocar(f, 3), mal, 400);
  assert.equal(puntuar(5, js), PUNTOS_MAXIMOS - repasar(f, tocar(f)).puntos + r.puntos);
});

test('el mismo pulso saca más o menos el mismo compás en todas las frases, y más pulso saca más', () => {
  // Una mano normal: 15 ms de error fijo y un 4,5 % de lo que dura la nota. El azar es siempre el mismo.
  const media = (f: Frase, mano: number) => {
    let x = 7, suma = 0;
    const azar = () => (x = x * 16807 % 2147483647) / 2147483647, normal = () => Math.sqrt(-2 * Math.log(azar())) * Math.cos(2 * Math.PI * azar());
    for (let i = 0; i < 400; i++) suma += compasDe(f, f.figuras.slice(0, -1).map(g => { const ms = g * PULSO * 1000; return ms + normal() * mano * Math.hypot(15, 0.045 * ms); }));
    return suma / 400;
  };
  const [fina, normal, torpe] = [0.5, 1, 2].map(mano => RITMADAS.map(f => media(f, mano))) as [number[], number[], number[]];
  for (const l of [fina, normal, torpe]) assert.ok(Math.max(...l) - Math.min(...l) < 0.08, `${l.map(n => n.toFixed(3))}`);
  assert.ok(Math.min(...fina) > 0.97 && Math.min(...normal) > 0.9 && Math.max(...torpe) < 0.93, `${torpe}`);
  RITMADAS.forEach((_, i) => assert.ok(fina[i]! > normal[i]! && normal[i]! > torpe[i]!));
});

test('tocarlas todas iguales no es llevar el compás', () => {
  for (const f of RITMADAS) if (new Set(f.figuras.slice(0, -1)).size > 1) assert.ok(compasDe(f, f.figuras.slice(0, -1).map(() => 400)) < 0.8, `${f.figuras}`);
  assert.equal(compasDe(RITMADAS[0]!, [300]), 0);
  assert.ok(Number.isFinite(compasDe(RITMADAS[0]!, [0, 0])));
});

test('dice qué nota corregir y si le falta o le sobra', () => {
  const f = RITMADAS.at(-1)!, bien = f.figuras.slice(0, -1).map(x => x * 400), con = (i: number, k: number) => desliz(f, bien.map((ms, j) => j === i ? ms * k : ms));
  assert.deepEqual(con(5, 0.6), { sitio: 5, corta: true });
  assert.deepEqual(con(3, 1.5), { sitio: 3, corta: false });
});

test('una jugada trucada no pasa de los límites', () => {
  for (const s of [3, 77]) {
    const js = PROGRAMAS[s]!.slice(1).map(f => tocar(f));
    assert.equal(puntuar(s, []), 0);
    assert.equal(puntuar(s, [[NaN, 0], [0.5]]), 0);
    assert.equal(puntuar(s, [...js.map(j => [...j, ...j]), ...js]), PUNTOS_MAXIMOS);
    const raro = puntuar(s, js.map(j => j.map((x, i) => i % 2 ? NaN : x)));
    assert.ok(raro >= 0 && raro <= PUNTOS_MAXIMOS, `${raro}`);
  }
});
