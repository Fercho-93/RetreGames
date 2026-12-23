import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crearAzar } from '../src/nucleo/azar.ts';
import {
  AGUANTE, ALTURA, APURO, CORTE, ELEVA, FIN, FUNDE, GIRO, GRAVEDAD, HONDO, MARCO, NIEVE, PASO, PUNTOS_MAXIMOS, TIRADAS, TRAZO, VEJIGA,
  acabada, caeria, caudal, crearCondiciones, distancias, empezar, fundir, mear, puntuar, repetir, rompe, salida, soltar, valorar, vientoEn, volar,
  type Condiciones, type Dibujo,
} from '../src/minijuegos/meada/reglas.ts';

const cerca = (a: number, b: number, margen: number, que = '') => assert.ok(Math.abs(a - b) <= margen, `${que} ${a} ${b}`);
const RAD = Math.PI / 180, VACIA = () => new Float32Array(NIEVE.ancho * NIEVE.alto);
/** Qué apretar para llegar a esos metros con lo que queda. */
const inversa = (r: number, queda: number) => { let a = 0, b = 1; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (caeria(0, m, queda).y < r) a = m; else b = m; } return (a + b) / 2; };

/** Alguien que sigue el trazo mirando dónde cae: `lead`, lo que se adelanta al retraso; `tino`, lo que le tiembla el dedo. */
function jugador(c: Condiciones, cual: number, { vel = 0.16, lead = 1, tino = 1.2, corta = true, gira = true, aprieta = true } = {}) {
  const mano = mear(c, cual), { m } = mano, z = crearAzar(cual + 7), camino: [number, number][] = [], t = c.dibujos[cual]!.trazo;
  let resto = 0;
  for (let i = 1; i < t.length; i++) { const a = t[i - 1]!, b = t[i]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; resto < l; resto += 0.01) camino.push([a[0] + (b[0] - a[0]) * resto / l, a[1] + (b[1] - a[1]) * resto / l]); resto -= l; }
  const en = (s: number) => camino[Math.max(0, Math.min(camino.length - 1, Math.round(s)))]!, visto: { x: number; y: number }[] = [];
  let [px, py] = camino[0]!, s = 0, tx = 0, ty = 0, u = 0.5;
  for (let i = 0; i < 4500 && !acabada(m); i++) {
    if (m.cae) visto.push(m.cae);
    const v = visto.at(-23);
    if (v) {
      let cual = s, mejor = 9;
      for (let j = s; j < s + 9 && j < camino.length; j++) { const e = Math.hypot(camino[j]![0] - v.x, camino[j]![1] - v.y); if (e < mejor) { mejor = e; cual = j; } }
      s = cual;
      const mira = s + 100 * vel * (0.18 + 0.52 * lead), p = en(mira), q = en(mira + 1.5), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      px += PASO * (vel * (q[0] - p[0]) / l + 1.2 * (en(s)[0] - v.x));
      py += PASO * (vel * (q[1] - p[1]) / l + 1.2 * (en(s)[1] - v.y));
      if (corta && s >= camino.length - 5) mano.dejar();
    }
    tx += (z() - 0.5) * tino * 0.3 - tx * 0.01; ty += (z() - 0.5) * tino * 0.3 - ty * 0.01;
    if (i % 4 === 0) u = inversa(Math.hypot(px, py), m.queda) + ty / 140;
    mano.andar(gira ? Math.atan2(px, py) / RAD + tx * 0.35 : 0, aprieta ? u : 0.5, !m.vacia);
  }
  return mano;
}
const puntosDe = (c: Condiciones, i: number, nieve: Float32Array) => valorar(nieve, distancias(c.dibujos[i]!)).puntos;
const partida = (op: object, semillas = 4) => { let s = 0; for (let n = 1; n <= semillas; n++) { const c = crearCondiciones(n); for (let i = 1; i <= TIRADAS; i++) s += puntosDe(c, i, jugador(c, i, op).m.nieve); } return s / semillas; };

test('el chorro vuela como en los libros y se rompe en gotas a medio camino', () => {
  const v = 3, z = v * Math.sin(ELEVA * RAD), T = (z + Math.sqrt(z * z + 2 * GRAVEDAD * ALTURA)) / GRAVEDAD, g = soltar(0, v);
  g.rota = 9;
  while (g.z > 0) volar(g, 0);
  cerca(g.t, T, PASO, 'tiempo');
  cerca(g.y, v * Math.cos(ELEVA * RAD) * T, 0.03, 'alcance');
  // Rota en gotas, el aire la frena algo, pero no la para.
  const rota = caeria(0, 0.5, VEJIGA);
  assert.ok(rota.t > 0.4 && rota.t < 0.65 && rompe(2.7) > 0.18 && rompe(2.7) < rota.t, `${rota.t} ${rompe(2.7)}`);
  // Con la mitad de paso cae en el mismo sitio.
  const cae = (dt: number) => { const g = soltar(10, 3.4); while (g.z > 0) volar(g, 1, dt); const k = g.z / g.vz; return [g.x - g.vx * k, g.y - g.vy * k] as const; }, [a, b] = [cae(PASO), cae(PASO / 2)];
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.003);
  // Una brisa de 1 m/s se lleva el chorro unos centímetros.
  const lleva = caeria(0, 0.5, VEJIGA, 1).x * 100;
  assert.ok(lleva > 2 && lleva < 12, `${lleva}`);
});

test('apretar llega más lejos y gasta más; al vaciarse, el chorro se acorta', () => {
  let antes = 0;
  for (let u = 0; u <= 1; u += 0.1) { const { y } = caeria(0, u, VEJIGA); assert.ok(y > antes + 0.02); antes = y; }
  const medio = caudal(salida(0.5, VEJIGA));
  assert.ok(medio > 12 && medio < 23, `${medio}`);
  assert.ok(caeria(0, 0.5, APURO).y < caeria(0, 0.5, VEJIGA).y - 0.05);
  assert.ok(caeria(0, 1, 5).y < caeria(0, 0.5, VEJIGA).y);
  // Los mandos llegan a todo el papel, también con la vejiga a medias.
  for (const q of [VEJIGA, 90]) assert.ok(caeria(0, 0, q).y < MARCO.y - MARCO.alto / 2 && caeria(0, 1, q).y > MARCO.y + MARCO.alto / 2, `${q}`);
  assert.ok(Math.atan2(MARCO.ancho / 2, MARCO.y - MARCO.alto / 2) / RAD < GIRO);
});

test('la nieve fundida es la que toca, con cualquier cuadrícula', () => {
  for (const casilla of [1, 0.5, 0.25]) {
    const nieve = new Float32Array(NIEVE.ancho * NIEVE.alto / casilla ** 2);
    fundir(nieve, 3.3, 150.7, 10, 1.4, casilla);
    cerca(nieve.reduce((a, b) => a + b, 0) * casilla ** 2, 10 * FUNDE, 0.4, `${casilla}`);
  }
  // Fuera de la cuadrícula ni pinta ni rompe.
  const lejos = VACIA();
  for (const [x, y] of [[-900, 100], [900, 100], [0, -900], [0, 900]] as const) fundir(lejos, x, y, 5, 1.4);
  assert.ok(lejos.every(n => n === 0));
});

test('los puntos van seguidos: clavarlo es 100, y cada churrete quita', () => {
  const d: Dibujo = { nombre: '', trazo: [[-0.3, 1.5], [0.3, 1.5]], largo: 0.6, viento: 0 }, lejos = distancias(d);
  const raya = (hasta: number, sube = 0) => { const n = VACIA(); for (let x = -30; x <= hasta; x += 0.25) fundir(n, x, 150 + sube, 0.3, 1.4); return n; };
  assert.equal(valorar(VACIA(), lejos).puntos, 0);
  assert.ok(valorar(raya(30), lejos).puntos >= 98);
  cerca(valorar(raya(0), lejos).puntos, 50, 4);
  let antes = 100;
  for (let sube = 0; sube <= 16; sube += 0.25) { const { puntos } = valorar(raya(30, sube), lejos); assert.ok(puntos <= antes && antes - puntos < 14, `${sube} ${puntos} ${antes}`); antes = puntos; }
  assert.equal(antes, 0);
  // Regar todo no vale.
  assert.ok(valorar(VACIA().fill(HONDO), lejos).puntos < 5);
  assert.ok(TRAZO < 1.4);
});

test('la vejiga se gasta entera, se puede cortar y el aguante se acaba', () => {
  const c = crearCondiciones(1), sigue = mear(c, 1), corta = mear(c, 1), espera = mear(c, 1);
  // Antes de la primera gota no corre nada.
  for (let i = 0; i < 500; i++) espera.andar(0, 0.5, false);
  assert.deepEqual([espera.m.i, espera.jugada], [0, []]);
  while (!acabada(sigue.m)) sigue.andar(0, 0.5, true);
  const dura = sigue.m.i * PASO;
  assert.ok(dura > 15 && dura < 21 && sigue.m.queda === 0, `${dura}`);
  cerca(sigue.m.nieve.reduce((a, b) => a + b, 0), VEJIGA * FUNDE, VEJIGA * FUNDE * 0.03);
  for (let i = 0; i < 120; i++) corta.andar(0, 0.5, true);
  const queda = () => corta.m.queda;
  let antes = queda();
  for (let i = 0; i < 75; i++) corta.andar(0, 0.5, false);
  assert.ok(antes - queda() < 1.5 && !corta.m.gotas.length);
  antes = queda();
  for (let i = 0; i < 60; i++) corta.andar(0, 0.5, true);
  assert.ok(queda() < antes - 5);
  while (!acabada(corta.m)) corta.andar(0, 0.5, false);
  assert.ok(corta.m.i * PASO < 2 + AGUANTE + 0.1);
});

test('repetir lo apuntado da exactamente lo mismo que se vio', () => {
  for (let semilla = 1; semilla <= 3; semilla++) {
    const c = crearCondiciones(semilla), todas = [1, 2, 3].map(i => jugador(c, i));
    todas.forEach(({ jugada, m }, i) => {
      const otra = repetir(c, i + 1, jugada);
      assert.deepEqual([otra.i, otra.queda], [m.i, m.queda]);
      assert.deepEqual(otra.nieve, m.nieve);
    });
    assert.equal(puntuar(semilla, todas.map(j => j.jugada)), todas.reduce((s, { m }, i) => s + puntosDe(c, i + 1, m.nieve), 0));
  }
});

test('los dos mandos, adelantarse, el ritmo y cortar a tiempo cuentan', () => {
  const fino = partida({}), tarde = partida({ lead: 0.3 }), tiembla = partida({ tino: 6 }), gira = partida({ aprieta: false }), alarga = partida({ gira: false }), corre = partida({ vel: 0.3 }), lento = partida({ vel: 0.09 }), agota = partida({ corta: false });
  const visto = [fino, tarde, tiembla, gira, alarga, corre, lento, agota].map(Math.round).join(' ');
  assert.ok(fino > 215 && fino < 290, visto);
  assert.ok(tarde < fino - 20 && tiembla < fino - 40 && corre < fino - 40 && lento < fino - 40 && agota < fino - 10, visto);
  assert.ok(gira < 60 && alarga < 60, visto);
});

test('al cortar y abrir ninguna gota sale disparada', () => {
  const mano = mear(crearCondiciones(5), 1);
  let lejos = 0, corto = 9;
  for (let i = 0; i < 1500 && !acabada(mano.m); i++) mano.andar(10, 0.5, i % 80 < 50, g => { const r = Math.hypot(g.x, g.y); lejos = Math.max(lejos, r); corto = Math.min(corto, r); });
  assert.ok(lejos < 2.6 && corto > 0.3, `${corto} ${lejos}`);
});

test('las jugadas trucadas ni rompen nada ni pasan del máximo', () => {
  const c = crearCondiciones(3), buena = jugador(c, 1).jugada;
  assert.equal(puntuar(3, []), 0);
  assert.equal(puntuar(3, [[], [NaN], [0, 0, CORTE]]), 0);
  assert.equal(puntuar(3, [null, 'x', {}] as never), 0);
  assert.equal(puntuar(3, null as never), 0);
  const raras = [[NaN, NaN, NaN], [Infinity, Infinity, Infinity], [-1e9, 9e9, 5e5, -5, 9e9, 0, 1e300, 0, 1000], [0, 0, FIN, 0, 0, 500], Array.from({ length: 60000 }, (_, i) => i * 7919 % 4001), [...buena.slice(0, 5), -40, 1500, 200], buena.map(String) as never];
  for (const rara of raras) {
    const n = puntuar(3, Array.from({ length: 40 }, () => rara));
    assert.ok(Number.isInteger(n) && n >= 0 && n <= PUNTOS_MAXIMOS, `${n}`);
  }
  // Abrir y cerrar sin parar no estira nada.
  const m = repetir(c, 1, [0, 0, 0, ...Array.from({ length: 30000 }, (_, i) => i % 3 === 0 ? 3 : i % 3 === 1 ? 0 : i % 2 ? 0 : CORTE)]);
  assert.ok(acabada(m) && m.i * PASO < 60);
  assert.equal(empezar().queda, VEJIGA);
});

test('con cualquier semilla el dibujo cabe, da la vejiga para él y sale otro distinto', () => {
  const vistos = new Set<string>();
  for (let semilla = 0; semilla < 60; semilla++) {
    const c = crearCondiciones(semilla);
    assert.deepEqual(c, crearCondiciones(semilla));
    assert.equal(c.dibujos.length, 1 + TIRADAS);
    c.dibujos.forEach((d, i) => {
      if (i) vistos.add(d.nombre);
      assert.ok(d.largo > 1.3 && d.largo < 2.5, `${d.nombre} ${d.largo}`);
      for (const [x, y] of d.trazo) assert.ok(Math.abs(x - MARCO.x) <= MARCO.ancho / 2 + 1e-9 && Math.abs(y - MARCO.y) <= MARCO.alto / 2 + 1e-9);
      for (let t = 0; t < 30; t += 0.5) assert.ok(Math.abs(vientoEn(c, d, t)) < 1.6);
    });
  }
  assert.equal(vistos.size, 13);
  // Sin temblar, siempre se puede hacer un buen dibujo.
  for (let semilla = 0; semilla < 6; semilla++) { const c = crearCondiciones(semilla); for (let i = 1; i <= TIRADAS; i++) { const p = puntosDe(c, i, jugador(c, i, { tino: 0 }).m.nieve); assert.ok(p > 60, `${semilla} ${c.dibujos[i]!.nombre} ${p}`); } }
});
