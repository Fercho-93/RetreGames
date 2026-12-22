import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ALZA_MAXIMA, BOLA, BOLICHE, GIRO_MAXIMO, GRAVEDAD, MANO, PASO, PISTA, PUNTOS_MAXIMOS, TIRADAS,
  anotar, crearCondiciones, desvio, lanzar, pulso, puntuar, simular, velocidadDe, type Condiciones, type Jugada, type Suelo,
} from '../src/minijuegos/petanca/reglas.ts';

const LLANO: Condiciones = { boliche: { x: 0, z: 8 }, suelo: 'gravilla', caida: 0, olas: [] };
/** La misma pista con el boliche apartado, para mirar solo la bola. */
const SOLA: Condiciones = { ...LLANO, boliche: { x: 1.9, z: 14 } };
const fin = (t: Condiciones, giro: number, alza: number, fuerza: number, retroceso = 0) => lanzar(giro, alza, fuerza, retroceso, t).camino.at(-1)!;

/** Se arrima como lo haría una persona: mira dónde se para y corrige fuerza y giro. */
function arrimar(t: Condiciones, alza = 25, retroceso = 0, aguante = 0.5): Jugada {
  let giro = 0, fuerza = 0.5;
  for (let i = 0; i < 50; i++) {
    const { largo, lado } = desvio(simular(t, anotar(giro, alza, fuerza, retroceso, aguante)), t);
    if (Math.hypot(largo, lado) < 0.02) break;
    fuerza = Math.max(0.05, Math.min(1, fuerza - largo * 0.04));
    giro -= lado * 180 / Math.PI / t.boliche.z * 0.6;
  }
  return anotar(giro, alza, fuerza, retroceso, aguante);
}

test('hasta el primer bote sigue la parábola de los libros', () => {
  const { camino, sucesos } = lanzar(0, 40, 0.6, 0, SOLA), v = velocidadDe(0.6), a = 40 * Math.PI / 180, vy = v * Math.sin(a);
  const t = (vy + Math.sqrt(vy * vy + 2 * GRAVEDAD * (MANO.y - BOLA))) / GRAVEDAD, bote = sucesos[0]!;
  assert.ok(Math.abs(bote.i * PASO - t) < 0.02);
  const teoria = MANO.z + v * Math.cos(a) * t;
  assert.ok(bote.p.z < teoria && teoria - bote.p.z < 0.08, `${teoria - bote.p.z}`);
  assert.equal(camino.at(-1)!.p.x, 0);
});

test('nunca gana energía, no atraviesa el suelo y acaba parada', () => {
  const energia = ({ p, v, g }: ReturnType<typeof fin>) => (v.x ** 2 + v.y ** 2 + v.z ** 2 + 0.57 * (g.x ** 2 + g.z ** 2)) / 2 + GRAVEDAD * p.y;
  for (const suelo of ['tierra', 'gravilla', 'arena'] as Suelo[]) for (const alza of [5, 30, 60, 75]) for (const retro of [0, 1]) {
    const { camino } = lanzar(0, alza, 0.7, retro, { ...SOLA, suelo });
    for (let i = 1; i < camino.length; i++) {
      assert.ok(energia(camino[i]!) <= energia(camino[i - 1]!) + 0.012, `${suelo} ${alza} ${i}`);
      assert.ok(camino[i]!.p.y >= BOLA - 1e-9);
    }
    const { v } = camino.at(-1)!;
    assert.equal(Math.hypot(v.x, v.y, v.z), 0);
  }
});

test('primero patina y luego rueda: la superficie acaba yendo a la par que la bola', () => {
  const { camino, sucesos } = lanzar(0, 30, 0.5, 0, SOLA), tras = camino[sucesos[0]!.i]!, luego = camino.find((_, i) => i > sucesos.at(-1)!.i + 60)!;
  assert.ok(tras.g.z > 0 && tras.g.z <= tras.v.z + 1e-9);
  assert.ok(luego.v.z > 0.2 && Math.abs(luego.v.z - luego.g.z) < 1e-6);
});

test('cada mando hace lo suyo: más fuerza va más lejos, más alta rueda menos y el retroceso la frena', () => {
  assert.ok(fin(SOLA, 0, 30, 0.5).p.z > fin(SOLA, 0, 30, 0.4).p.z + 0.5);
  const rueda = (alza: number, retro = 0) => { const { camino, sucesos } = lanzar(0, alza, 0.7, retro, SOLA); return camino.at(-1)!.p.z - sucesos[0]!.p.z; };
  assert.ok(rueda(70) < rueda(45) && rueda(45) < rueda(20));
  assert.ok(rueda(60, 1) < rueda(60) * 0.75);
  assert.ok(fin(SOLA, 5, 30, 0.5).p.x > 0.4 && fin(SOLA, -5, 30, 0.5).p.x < -0.4);
});

test('la arena se la traga y la tierra dura la deja correr', () => {
  const z = (suelo: Suelo) => fin({ ...SOLA, suelo }, 0, 25, 0.35).p.z;
  assert.ok(z('tierra') > z('gravilla') + 1 && z('gravilla') > z('arena') + 0.6);
});

test('la caída del terreno se la lleva, y más si va rodando que por el aire', () => {
  const t = { ...SOLA, caida: 2 }, x = (alza: number, fuerza: number) => fin(t, 0, alza, fuerza).p.x;
  assert.ok(x(8, 0.388) > 0.3 && x(65, 0.803) > 0.1 && x(65, 0.803) < x(8, 0.388) * 0.8);
  assert.ok(Math.abs(fin({ ...SOLA, caida: -2 }, 0, 8, 0.388).p.x + x(8, 0.388)) < 1e-9);
});

test('si pega al boliche se lo lleva por delante, y se mide donde acaba', () => {
  const v = lanzar(0, 10, 0.5, 0, LLANO), { b } = v.camino.at(-1)!, choque = v.sucesos.find(s => s.tipo === 'choque')!;
  assert.ok(choque && b.z > 8.1);
  assert.ok(v.camino.every(e => Math.hypot(e.p.x - e.b.x, e.p.y - BOLICHE, e.p.z - e.b.z) > BOLA + BOLICHE - 1e-6));
  // Pesa tan poco que la bola apenas lo nota.
  assert.ok(v.camino[choque.i + 1]!.v.z > v.camino[choque.i - 1]!.v.z * 0.9);
});

test('pasarse de fuerza en línea recta no se perdona: el boliche se escapa en vez de ir empujado', () => {
  for (const suelo of ['tierra', 'gravilla', 'arena'] as Suelo[]) {
    // La fuerza que la deja justo tocando, y luego algo más.
    let justa = 0, sobra = 1;
    for (let i = 0; i < 24; i++) { const f = (justa + sobra) / 2; if (fin({ ...SOLA, suelo }, 0, 25, f).p.z < 8 - 2 * Math.sqrt(BOLA * BOLICHE)) justa = f; else sobra = f; }
    const t = { ...LLANO, suelo }, a = (mas: number, giro = 0) => lanzar(giro, 25, justa + mas, 0, t).puntos;
    assert.ok(a(0) >= 99, `${suelo} ${a(0)}`);
    for (const mas of [0.02, 0.03, 0.05, 0.08, 0.12]) assert.ok(a(mas) < 98 && a(mas, 0.2) < 93, `${suelo} ${mas} ${a(mas)} ${a(mas, 0.2)}`);
  }
});

test('las tablas la devuelven si va baja, y por encima se va fuera y no puntúa', () => {
  const baja = lanzar(0, 8, 1, 0, { ...SOLA, suelo: 'tierra' }), alta = lanzar(12, 45, 1, 0, { ...SOLA, boliche: { x: 1.9, z: 9 } });
  assert.ok(baja.sucesos.some(s => s.tipo === 'tabla') && !baja.fuera && baja.camino.at(-1)!.p.z < PISTA.fondo);
  const lejos = lanzar(GIRO_MAXIMO, 35, 1, 0, { ...SOLA, suelo: 'tierra', caida: 3 });
  for (const v of [alta, lejos]) assert.ok(v.fuera ? v.puntos === 0 : Math.abs(v.camino.at(-1)!.p.x) <= PISTA.ancho);
});

test('el pulso empeora con la fuerza y con la espera', () => {
  const vaiven = (fuerza: number, de: number) => { const a = Array.from({ length: 400 }, (_, i) => pulso(de + i / 200, fuerza).alza); return Math.max(...a) - Math.min(...a); };
  assert.ok(vaiven(0.3, 0) < vaiven(1, 0) * 0.4);
  assert.ok(vaiven(0.5, 7) > vaiven(0.5, 0) * 1.5);
});

test('el desvío dice cuánto se pasa y hacia qué lado', () => {
  const [giro, alza, fuerza] = arrimar(LLANO), a = (dg: number, df: number) => desvio(simular(LLANO, [giro + dg * 100, alza, fuerza + df * 1000, 0, 500]), LLANO);
  assert.ok(a(0, 0.05).largo > 0.3 && a(0, -0.05).largo < -0.3);
  assert.ok(a(3, 0).lado > 0.3 && a(-3, 0).lado < -0.3);
});

test('con cualquier semilla se puede arrimar, y hay más de una manera', () => {
  for (let semilla = 0; semilla < 120; semilla++) {
    const t = crearCondiciones(semilla);
    for (const [alza, retro] of [[10, 0], [40, 0.5], [60, 0]] as const) {
      const j = arrimar(t, alza, retro);
      // Lo que se consigue con los pasos que dan los mandos: medio por ciento de fuerza y décimas de grado.
      let mejor = 0;
      for (let f = -4; f <= 4 && mejor < 88; f++) for (let g = -4; g <= 4 && mejor < 88; g++) mejor = Math.max(mejor, simular(t, anotar(Math.round(j[0] / 10 + g) / 10, alza, Math.round(j[2] / 5 + f) / 200, retro, 0.5)).puntos);
      assert.ok(mejor >= 88, JSON.stringify({ semilla, alza, mejor, t, j }));
      assert.ok(Math.abs(j[0]) < GIRO_MAXIMO * 90 && j[2] > 90 && j[2] < 1000, JSON.stringify({ semilla, j }));
    }
  }
});

test('la misma semilla da siempre la misma pista', () => {
  assert.deepEqual(crearCondiciones(7), crearCondiciones(7));
  const suelos = new Set<string>(), sitios = new Set<string>();
  for (let s = 0; s < 400; s++) {
    const { boliche: { x, z }, suelo, caida } = crearCondiciones(s);
    assert.ok(z >= 6 && z <= 9.5 && Math.abs(x) <= 0.6 && Math.abs(caida) >= 0.5 && Math.abs(caida) <= 2);
    suelos.add(suelo);
    sitios.add(`${x} ${z}`);
  }
  assert.equal(suelos.size, 3);
  assert.ok(sitios.size > 150);
});

test('cuanto más cerca, más puntos: cien pegada y nada a dos metros', () => {
  const t: Condiciones = { ...LLANO }, z = fin(SOLA, 0, 25, 0.3).p.z, a = (lejos: number) => lanzar(0, 25, 0.3, 0, { ...t, boliche: { x: 0, z: z + 2 * Math.sqrt(BOLA * BOLICHE) + lejos } });
  assert.deepEqual([0.005, 0.1, 0.25, 0.5, 1, 2.1].map(m => a(m).puntos), [100, 90, 77, 56, 25, 0]);
  assert.ok(Math.abs(a(0.25).distancia - 0.25) < 1e-9);
});

test('vale la mejor de las tres tiradas, y se recalcula con la semilla', () => {
  const buena = arrimar(crearCondiciones(99)), mala = anotar(12, 5, 0.08, 0, 0), floja = anotar(buena[0] / 100 + 3, buena[1] / 100, buena[2] / 1000, 0, 0.5);
  const uno = (j: Jugada) => puntuar(99, [j]);
  assert.ok(uno(buena) > uno(floja) && uno(floja) > uno(mala) && uno(mala) === 0);
  for (const orden of [[buena, mala, floja], [floja, buena, mala], [mala, floja, buena]]) assert.equal(puntuar(99, orden), uno(buena));
  assert.equal(puntuar(99, []), 0);
  // Una cuarta no cuenta.
  assert.equal(puntuar(99, [...Array.from({ length: TIRADAS }, () => mala), buena]), 0);
  assert.equal(puntuar(99, JSON.parse(JSON.stringify([buena]))), uno(buena));
  assert.deepEqual(anotar(buena[0] / 100, buena[1] / 100, buena[2] / 1000, buena[3] / 100, buena[4] / 1000), buena);
});

test('una jugada trucada no pasa de los límites ni rompe el recuento', () => {
  assert.deepEqual(anotar(999, 999, 50, -3, -1), [GIRO_MAXIMO * 100, ALZA_MAXIMA * 100, 1000, 0, 0]);
  const puntos = puntuar(3, [[], [NaN, NaN, NaN, NaN], [1e9, 1e9, 1e9, 1e9, 1e9], [-1e9, 0, 0, Infinity, NaN]]);
  assert.ok(Number.isInteger(puntos) && puntos >= 0 && puntos <= PUNTOS_MAXIMOS);
});
