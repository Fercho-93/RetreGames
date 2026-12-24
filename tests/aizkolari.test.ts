import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crearAzar } from '../src/nucleo/azar.ts';
import { buscar } from '../src/minijuegos/aizkolari/diana.ts';
import {
  ANCHO, COMPAS, DURA, FAVOR, INCLINADA, PARTE, PUNTOS_MAXIMOS, PUNTOS_TRONCO, RAJA, RECOBRA, TIEMPO, TRONCOS_QUE_CUENTAN,
  alientoEn, crearPrograma, empezar, empuje, energia, hachazo, hondo, nuevo, pegar, puntuar, repetir, resistencia, trazar, valorar,
  type Corte, type Faena, type Hachazo, type Punto, type Tronco,
} from '../src/minijuegos/aizkolari/reglas.ts';

const sano: Tronco = { grueso: 12, veta: 0, nudos: [], bueno: 7, listo: 9 }, cerca = (a: number, b: number, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const area = (p: Punto[]) => Math.abs(p.reduce((s, [x, y], i) => { const [x1, y1] = p[(i + 1) % p.length]!; return s + x * y1 - x1 * y; }, 0)) / 2;
const cavado = ({ perfil }: Corte) => perfil.slice(1).reduce((s, [x, y], i) => s + (x - perfil[i]![0]) * (y + perfil[i]![1]) / 2, 0);
const azaroso = (azar: () => number, ms: number): Hachazo => [Math.round((azar() * 2 - 1) * ANCHO * 10), Math.round((azar() * 2 - 1) * INCLINADA), 1 + Math.floor(azar() * 100), ms];

test('la misma semilla da los mismos troncos, cada vez más gordos y con los nudos dentro', () => {
  const t0 = performance.now();
  for (let s = 0; s < 2000; s++) {
    const p = crearPrograma(s);
    assert.equal(p.length, 1 + TRONCOS_QUE_CUENTAN);
    assert.deepEqual(p.map(t => t.nudos.length), [0, 1, 1, 2]);
    if (s < 50) assert.deepEqual(p, crearPrograma(s));
    p.forEach((t, i) => {
      assert.ok(!i ? t.veta === 0 : t.grueso > p[i - 1]!.grueso && Math.abs(t.veta) >= 4 && Math.abs(t.veta) <= 12);
      for (const n of t.nudos) assert.ok(Math.abs(n.x) <= 7 && n.y - n.r > 0 && n.y < t.grueso);
    });
  }
  assert.ok((performance.now() - t0) / 2000 < 5);
});

test('la madera: de través cuesta la fibra entera y a favor, cinco veces menos; el doble de rápido, cuatro veces más energía', () => {
  cerca(resistencia(0, 0), DURA);
  cerca(resistencia(60, 30), DURA / FAVOR);
  for (let a = 0; a < 90; a++) assert.ok(resistencia(a + 1, 0) < resistencia(a, 0));
  cerca(energia(1), 4 * energia(0.5));
  // Lo que hunde un hachazo: energía entre resistencia y ancho del corte.
  const r = trazar(sano, nuevo(), 0, 45), { largo } = pegar(sano, r, 100);
  let gasta = 0;
  for (let s = 0.0005; s < largo; s += 0.001) gasta += resistencia(45, 0) * 2 * Math.sqrt(Math.max(1, s * Math.SQRT1_2 * (12 - s * Math.SQRT1_2))) * 0.001;
  cerca(gasta, 100, 1);
});

test('el corte no depende de lo fino que sea el paso', () => {
  for (const f of [0.3, 0.6, 1]) for (const a of [0, 20, 45, 60]) {
    const largo = (paso: number) => pegar(sano, trazar(sano, nuevo(), 0, a, paso), energia(f)).largo;
    cerca(largo(0.1), largo(0.025), 0.01);
  }
});

test('un corte solo no saca nada; dos contrarios que se encuentran, la astilla', () => {
  const uno = pegar(sano, trazar(sano, nuevo(), -3, 45), 200);
  assert.ok(!uno.astilla && uno.falta === Infinity && uno.clavada === uno.largo && uno.corte.tajos.length === 1);
  assert.equal(pegar(sano, trazar(sano, uno.corte, -1, 45), 200).astilla, null);
  const dos = pegar(sano, trazar(sano, uno.corte, 3, -45), 200);
  assert.ok(dos.astilla && dos.corte.perfil.length > 4 && hondo(dos.corte.perfil, 0) > 2.5);
  // Lejos, no salta, y dice cuánto le falta.
  const lejos = pegar(sano, trazar(sano, uno.corte, 9, -45), 120);
  assert.ok(!lejos.astilla && lejos.falta > RAJA && lejos.falta < 9);
});

test('lo que se cava es lo que salta: la muesca solo crece, sin plegarse, y nadie sale del tronco', () => {
  for (let s = 0; s < 60; s++) {
    const azar = crearAzar(s), t = crearPrograma(s)[1 + s % 3]!;
    let c = nuevo();
    for (let i = 0; i < 25; i++) {
      const [x, a, f] = azaroso(azar, 0), g = pegar(t, trazar(t, c, x / 10, a), energia(f / 100));
      assert.ok(g.largo >= 0 && g.clavada >= 0 && g.clavada <= g.largo + 1e-9 && g.punta[1] <= t.grueso + 0.1);
      // Lo que falta es de rozar una cresta: menos de un milímetro.
      cerca(cavado(g.corte) - cavado(c), g.astilla ? area(g.astilla) : 0, 0.1);
      g.corte.perfil.forEach(([px], k, l) => assert.ok(!k || px >= l[k - 1]![0] - 0.1));
      c = g.corte;
      if (g.partido) { assert.ok(Math.max(g.punta[1], ...c.perfil.map(p => p[1])) >= t.grueso - PARTE); break; }
    }
  }
});

test('da igual un lado que otro: el tronco del revés da lo mismo', () => {
  for (let s = 0; s < 30; s++) {
    const azar = crearAzar(s), t = crearPrograma(s)[3]!, reves: Tronco = { ...t, veta: -t.veta, nudos: t.nudos.map(n => ({ ...n, x: -n.x })) };
    let c = nuevo(), d = nuevo();
    for (let i = 0; i < 8; i++) {
      const [x, a, f] = azaroso(azar, 0), g = pegar(t, trazar(t, c, x / 10, a || 1), energia(f / 100)), h = pegar(reves, trazar(reves, d, -x / 10, -(a || 1)), energia(f / 100));
      cerca(g.largo, h.largo, 1e-6); cerca(g.clavada, h.clavada, 1e-6); assert.equal(!!g.astilla, !!h.astilla);
      c = g.corte; d = h.corte;
    }
  }
});

test('el nudo frena, el aliento se va con la fuerza y vuelve, y el hacha hundida tarda en salir', () => {
  const nudo: Tronco = { ...sano, nudos: [{ x: 2, y: 2, r: 1.2 }] };
  assert.ok(pegar(nudo, trazar(nudo, nuevo(), 0, 45), 200).largo < pegar(sano, trazar(sano, nuevo(), 0, 45), 200).largo * 0.8);
  const fuerte = hachazo(sano, empezar(), [0, 45, 100, 0]).faena, flojo = hachazo(sano, empezar(), [0, 45, 50, 0]).faena;
  assert.ok(1 - fuerte.aliento > 7 * (1 - flojo.aliento) && fuerte.libre > flojo.libre + 300 && flojo.libre > COMPAS * 1000);
  cerca(1 - alientoEn(fuerte, RECOBRA * 1000), (1 - fuerte.aliento) / Math.E);
  assert.ok(empuje(1, 0.2) < empuje(1, 1));
  // Quien pega antes de sacarla espera a que salga.
  assert.equal(hachazo(sano, fuerte, [0, -45, 50, 10]).faena.reloj, fuerte.libre);
});

test('de frente o siempre por el mismo lado no cae ninguno', () => {
  for (let s = 0; s < 6; s++) for (const t of crearPrograma(s)) for (const a of [0, 45, -30]) {
    const f = repetir(t, Array.from({ length: 40 }, (_, i) => [((i * 7) % 11 - 5) * 10, a, 100, i * 1000]).flat());
    assert.ok(!f.partido && valorar(t, f) < 20);
  }
});

/** Una partida con mano exacta y 3 segundos entre hachazos, con la semilla 8. */
const BUENA: number[][] = [
  [-42, 45, 100, 1200, 84, -45, 91, 5015, 14, -45, 95, 8015],
  [-56, 45, 80, 1200, 70, -45, 100, 4855, -14, -45, 80, 7855, -112, 45, 100, 10988, -42, 45, 100, 13988],
  [-84, 45, 100, 1200, 28, -45, 75, 4664, -28, 45, 100, 7664, 70, -45, 99, 10903, -112, 45, 98, 13903, 84, -45, 100, 16903, -70, 45, 96, 19903, 98, -45, 83, 22903, -42, 45, 100, 25905, 28, -45, 74, 29011, -28, -45, 100, 32011],
];

test('menos hachazos y menos tiempo, más puntos, y sin escalones', () => {
  const t = sano, vale = (golpes: number, s: number) => valorar(t, { ...empezar(), golpes, reloj: s * 1000, partido: true } as Faena);
  for (let n = 1; n < 30; n++) for (let s = 0; s < TIEMPO; s++) {
    assert.ok(vale(n, s) >= vale(n + 1, s) && vale(n, s) >= vale(n, s + 1) && vale(n, s) - vale(n, s + 1) <= 6);
    assert.ok(vale(n, s) > 20 && vale(n, s) <= PUNTOS_TRONCO);
  }
  assert.equal(valorar(t, empezar()), 0);
  assert.ok(puntuar(8, BUENA) > 200 && puntuar(8, BUENA) < PUNTOS_MAXIMOS);
  assert.ok(crearPrograma(8).slice(1).every((q, i) => repetir(q, BUENA[i]!).partido));
});

test('una jugada trucada no cuela', () => {
  assert.equal(puntuar(8, []), 0);
  assert.equal(puntuar(8, [...BUENA, ...BUENA]), puntuar(8, BUENA));
  assert.equal(puntuar(8, BUENA.map(l => [...l, ...l])), puntuar(8, BUENA));
  for (const mala of [[], [0], [0, 45, 100], [NaN, 45, 100, 0], [0, Infinity, 100, 0], [0, 45, 1e9, 0], [0, 45, 100, -1], [0.5, 45, 100, 0], [0, 45, 100, TIEMPO * 1000 + 1], [ANCHO * 10 + 1, 45, 100, 0]]) assert.equal(puntuar(8, [mala, mala, mala]), 0);
  assert.equal(puntuar(8, [null, 'x', {}] as unknown as number[][]), 0);
  // El reloj no vuelve atrás: con todos los hachazos en el instante cero, cada uno espera al anterior.
  assert.ok(puntuar(8, BUENA.map(l => l.map((v, i) => i % 4 === 3 ? 0 : v))) < PUNTOS_MAXIMOS);
  const t0 = performance.now(), larga = Array.from({ length: 1e5 }, (_, i) => [0, 1, 1, 0][i % 4]!), p = puntuar(8, [larga, larga, larga]);
  assert.ok(p >= 0 && p <= PUNTOS_MAXIMOS && performance.now() - t0 < 1000);
  for (let s = 0; s < 15; s++) {
    const azar = crearAzar(s), l = Array.from({ length: 3 }, () => Array.from({ length: 30 }, (_, i) => azaroso(azar, i * 1300)).flat()), v = puntuar(s, l);
    assert.ok(Number.isInteger(v) && v >= 0 && v <= PUNTOS_MAXIMOS);
  }
});

test('siguiendo la diana con calma se parten la prueba y el primer tronco en pocos golpes', () => {
  for (let s = 0; s < 3; s++) for (const t of crearPrograma(s).slice(0, 2)) {
    let f = empezar();
    for (let i = 0; i < 8 && !f.partido; i++) {
      const ms = i * 2500, b = buscar(t, f.corte, alientoEn(f, ms));
      let q = b.next();
      while (!q.done) q = b.next();
      f = hachazo(t, f, [Math.round(q.value.entra[0] * 10), q.value.angulo, 100, ms]).faena;
    }
    assert.ok(f.partido, `semilla ${s}`);
    assert.ok(valorar(t, f) > 40);
  }
});
