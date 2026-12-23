import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ADENTRO, ALTURA, BORDE, BOTELLA, CORTE, CULIN, CULINES, GRAVEDAD, GUARDIA, HUECO, PASO, PUNTOS_MAXIMOS, RECORRIDO, TIEMPO, VASO,
  acabada, asoma, avanzar, brisaEn, crearCondiciones, echar, empezar, gluglu, guardia, nivel, puntuar, radioDe, rebosa, repartir, repetir, salida, valorar,
  type Condiciones, type Jugada,
} from '../src/minijuegos/sidra/reglas.ts';

const cerca = (a: number, b: number, margen: number, que = '') => assert.ok(Math.abs(a - b) <= margen, `${que} ${a} ${b}`);
const quieta = (queda = 420, brisa = 0): Condiciones => ({ culines: Array.from({ length: 1 + CULINES }, () => ({ queda, brisa })), racha: [] });

/** Alguien que abre unos grados, sigue el chorro con el vaso y corta cuando ya va lo que falta por el aire. Con su retraso y su tino. */
function jugador(c: Condiciones, cual: number, { abre = 3, vaso = true, resta = 13, retraso = 24, sigue = true } = {}): { jugada: Jugada; e: ReturnType<typeof empezar>; caen: number[] } {
  const mano = echar(c, cual), { queda } = c.culines[cual]!, r0 = rebosa(queda), visto: { x: number | null; dentro: number }[] = [];
  const caen: number[] = [];
  let donde = 0.155, pide = r0 - GUARDIA, r = r0;
  for (let i = 0; i < 1500 && !(mano.e.corta && acabada(mano.e)); i++) {
    const { e } = mano;
    if (sigue && i % 12 === 0) r = rebosa(e.queda);
    visto.push({ x: e.cae?.x ?? null, dentro: e.dentro });
    const v = visto[visto.length - 1 - retraso];
    if (v?.x && vaso) donde += (v.x + 0.006 - donde) * 0.08;
    if (e.cae && !e.corta && e.dentro > 5) caen.push(e.cae.x);
    if (v && v.dentro >= CULIN - resta) e.corta = true;
    pide = Math.min(pide + 0.12, r + abre);
    mano.andar(5000 * cual + i, donde, pide);
  }
  return { jugada: mano.jugada(), e: mano.e, caen };
}

test('la botella y el vaso caben lo que los de verdad', () => {
  let ml = 0;
  for (let s = 0; s < BOTELLA.largo; s += 1e-4) ml += Math.PI * radioDe(s) ** 2 * 1e-4 * 1e6;
  assert.ok(ml > 700 && ml < 850, `${ml}`);
  // A nivel con el labio y tumbada, justo lo que la boca deja dentro.
  cerca(asoma(0, 420), asoma(0, 420, 0.03), 1e-9, 'sale igual se empiece donde se empiece');
  // El vaso sube con lo que se echa y 100 ml quedan muy por debajo del borde.
  const alto = [20, 60, 100, 150].map(nivel);
  assert.ok(alto.every((n, i) => !i || n > alto[i - 1]!));
  assert.ok(alto[3]! < VASO.alto * Math.cos(Math.PI / 6) - VASO.boca * 0.5);
});

test('sale lo que dice Torricelli y al vaciarse la botella hay que inclinar más', () => {
  const r = BOTELLA.boca, h = 0.05, { caudal, rapidez, lleno } = salida(0, h);
  // Boca tapada con 5 cm de sidra encima del labio: caudal de un agujero redondo a la altura de su centro.
  assert.equal(lleno, 1);
  cerca(caudal, 0.6 * Math.PI * r * r * Math.sqrt(2 * GRAVEDAD * (h - r)) * 1e6, caudal * 0.03);
  cerca(rapidez, 0.97 * Math.sqrt(2 * GRAVEDAD * (h - r)), 0.01);
  assert.ok(rebosa(200) > rebosa(400) + 4 && rebosa(400) > rebosa(600) + 2, `${[200, 400, 600].map(rebosa)}`);
  for (const queda of [220, 440, 660]) {
    const q = (n: number) => salida(rebosa(queda) + n, asoma(rebosa(queda) + n, queda)).caudal;
    assert.equal(salida(guardia(queda), asoma(guardia(queda), queda)).caudal, 0);
    assert.ok(q(3) > 15 && q(3) < 28 && q(4) > q(3) + 8 && q(4) < 48, `${queda} ${q(3)} ${q(4)}`);
  }
  assert.ok(gluglu(0.5) === 0 && gluglu(1) === 0.4);
});

test('cae como en los libros: 0,53 s y a 5,2 m/s, y al cortar queda en el aire lo que va por el camino', () => {
  const c = quieta(), e = empezar(c.culines[0]!), pide = rebosa(420) + 3.6;
  while (!e.cae) avanzar(e, 0.15, pide, 0);
  cerca((e.i - e.desde) * PASO, Math.sqrt(2 * ALTURA / GRAVEDAD), 0.012);
  while (e.i < 150) avanzar(e, 0.15, rebosa(e.queda) + 3.6, 0);
  const abajo = e.gotas[0]!;
  cerca(Math.hypot(abajo.vx, abajo.vy), Math.sqrt(2 * GRAVEDAD * ALTURA), 0.12);
  const aire = e.gotas.reduce((s, g) => s + g.ml, 0);
  cerca(aire, e.caudal * Math.sqrt(2 * ALTURA / GRAVEDAD), 1.5);
  // Ni se pierde ni aparece nada.
  cerca(420 - e.queda, e.sale, 1e-9);
  const antes = e.dentro;
  e.corta = true;
  while (!acabada(e)) avanzar(e, 0.15, 0, 0);
  cerca(e.dentro - antes, aire, 3);
});

test('la brisa se lleva el chorro, y más cuanto más fino', () => {
  const cae = (abre: number, brisa: number) => { const e = empezar({ queda: 420, brisa }); while (e.i < 170) avanzar(e, 0.15, rebosa(e.queda) + abre, brisa); return e.cae!.x; };
  const fino = cae(2.4, 1) - cae(2.4, 0), gordo = cae(3.8, 1) - cae(3.8, 0);
  assert.ok(gordo > 0.008 && fino > gordo * 1.2 && fino < 0.05, `${fino} ${gordo}`);
  assert.ok(cae(3, -1) < cae(3, 0) - 0.01);
  // Con más caudal sale más deprisa y cae más lejos.
  assert.ok(cae(3.8, 0) > cae(2.4, 0) + 0.005);
});

test('el borde rompe entero en sus primeros milímetros y luego cada vez menos', () => {
  const d = 0.003;
  assert.deepEqual([repartir(-0.01, d).entra, repartir(HUECO + 0.01, d).entra], [0, 0]);
  assert.deepEqual(repartir(BORDE - 1e-6, d), { entra: 1, rompe: 1 });
  assert.equal(repartir(ADENTRO + 1e-9, d).rompe, 0);
  let antes = repartir(-0.005, d);
  for (let x = -0.005; x < HUECO; x += 1e-5) {
    const a = repartir(x, d);
    assert.ok(Math.abs(a.entra - antes.entra) < 0.005 && Math.abs(a.rompe - antes.rompe) < 0.005 && a.rompe <= a.entra);
    antes = a;
  }
});

test('los puntos van seguidos: cada mililitro y cada gota cuentan', () => {
  const v = (dentro: number, roto: number, sale = dentro) => valorar({ dentro, roto, sale });
  assert.equal(v(100, 100).puntos, 100);
  assert.equal(v(100, 0).puntos, 60);
  assert.equal(v(50, 0).puntos + v(150, 0).puntos + v(0, 0).puntos, 0);
  assert.ok(v(95, 50).puntos === v(105, 50, 100).puntos);
  // Lo que se pierde fuera quita: de lo bien roto cuenta la parte de todo lo que ha salido.
  assert.ok(v(100, 80, 130).puntos < v(100, 80, 100).puntos);
  for (let ml = 50; ml < 150; ml += 0.5) assert.ok(Math.abs(v(ml, 0).cantidad - v(ml + 0.5, 0).cantidad) <= 0.61);
});

test('repetir lo apuntado da exactamente lo mismo que se vio', () => {
  for (let semilla = 1; semilla <= 4; semilla++) {
    const c = crearCondiciones(semilla), todas = Array.from({ length: CULINES }, (_, i) => jugador(c, i + 1));
    todas.forEach(({ jugada, e }, i) => {
      const otra = repetir(c, i + 1, jugada);
      assert.deepEqual([otra.i, otra.sale, otra.dentro, otra.roto], [e.i, e.sale, e.dentro, e.roto]);
    });
    const puntos = puntuar(semilla, todas.map(j => j.jugada));
    assert.equal(puntos, todas.reduce((s, { e }) => s + valorar(e).puntos, 0));
    assert.ok(puntos > 380 && puntos < 600, `${semilla} ${puntos}`);
  }
});

test('los dos mandos y el corte cuentan', () => {
  const media = (op: object) => { let s = 0; for (let semilla = 1; semilla <= 4; semilla++) { const c = crearCondiciones(semilla); for (let i = 1; i <= CULINES; i++) s += valorar(jugador(c, i, op).e).puntos; } return s / 4; };
  const bien = media({}), sinVaso = media({ vaso: false }), sinRestar = media({ resta: 0 }), sinSeguir = media({ sigue: false }), chorrazo = media({ abre: 5.5 });
  assert.ok(sinVaso < bien - 90 && sinRestar < bien - 50 && sinSeguir < bien - 90 && chorrazo < bien - 60, `${[bien, sinVaso, sinRestar, sinSeguir, chorrazo].map(Math.round)}`);
});

test('las jugadas trucadas ni rompen nada ni pasan del máximo', () => {
  const c = crearCondiciones(3), buena = jugador(c, 1).jugada;
  assert.equal(puntuar(3, []), 0);
  assert.equal(puntuar(3, [[], [NaN], [0, 0, 0]]), 0);
  assert.equal(puntuar(3, [null, 'x', {}] as never), 0);
  const raras = [[NaN, NaN, NaN, NaN, NaN], [Infinity, Infinity, 0, Infinity, Infinity], [-1e9, 9e9, 0, -5, 9e9, 0, 1e300, CORTE], Array.from({ length: 50000 }, (_, i) => i * 7919 % 4001), [...buena.slice(0, 5), -40, 1500, 200], buena.map(String) as never];
  for (const rara of raras) {
    const n = puntuar(3, Array.from({ length: 40 }, () => rara));
    assert.ok(Number.isInteger(n) && n >= 0 && n <= PUNTOS_MAXIMOS, `${n}`);
  }
  // Quien no corta se queda sin tiempo.
  const e = repetir(c, 1, [0, Math.round(rebosa(c.culines[1]!.queda) * 100), 0, 1500, Math.round(rebosa(c.culines[1]!.queda) * 100) + 300]);
  assert.ok(acabada(e) && (e.i - e.desde) * PASO < TIEMPO + 1);
});

test('con cualquier semilla se puede bordar, y ningún culín se parece al de antes', () => {
  for (let semilla = 0; semilla < 40; semilla++) {
    const c = crearCondiciones(semilla);
    assert.deepEqual(c, crearCondiciones(semilla));
    assert.equal(c.culines.length, 1 + CULINES);
    c.culines.forEach((k, i) => {
      assert.ok(k.queda >= 220 && k.queda <= 660 && Math.abs(k.brisa) <= 0.9);
      if (i) assert.ok(Math.abs(k.queda - c.culines[i - 1]!.queda) > 110);
      for (let t = 0; t < 40; t += 0.5) assert.ok(Math.abs(brisaEn(c, k, t)) < 1.4);
    });
  }
  // Sin retraso y sabiendo lo que va por el aire casi se llega, y el chorro nunca se sale de donde alcanza el vaso.
  for (let semilla = 0; semilla < 6; semilla++) {
    const c = crearCondiciones(semilla);
    for (let i = 1; i <= CULINES; i++) {
      const { e, caen } = jugador(c, i, { abre: 2.9, retraso: 0, resta: 9.5 });
      assert.ok(valorar(e).puntos > 84, `${semilla} ${i} ${valorar(e).puntos}`);
      assert.ok(Math.min(...caen) > RECORRIDO.menos + 0.005 && Math.max(...caen) < RECORRIDO.mas - 0.008, `${semilla} ${i} ${Math.min(...caen)} ${Math.max(...caen)}`);
    }
  }
});
