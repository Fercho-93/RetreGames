import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ALZA_MAXIMA, BOLA, BOLICHE, GIRO_MAXIMO, GRAVEDAD, MANO, PASO, PISTA, PUNTOS_MAXIMOS, SUELOS, TIRADAS,
  aconsejar, anotar, crearCondiciones, desvio, hueco, lanzar, pulso, puntosDe, puntuar, simular, velocidadDe, type Condiciones, type Jugada, type Suelo,
} from '../src/minijuegos/petanca/reglas.ts';

const LLANO: Condiciones = { boliche: { x: 0, z: 8 }, suelo: 'gravilla', caida: 0, piedras: [] };
/** La misma pista con el boliche apartado, para mirar solo la bola. */
const SOLA: Condiciones = { ...LLANO, boliche: { x: 1.9, z: 14 } };
const fin = (t: Condiciones, giro: number, alza: number, fuerza: number, retroceso = 0) => lanzar(giro, alza, fuerza, retroceso, t).camino.at(-1)!;

const TODOS = Object.keys(SUELOS) as Suelo[];
/** La fuerza que da esa velocidad de salida. */
const con = (v: number) => Math.log(v / velocidadDe(0)) / Math.log(velocidadDe(1) / velocidadDe(0));

/** Se arrima como lo haría una persona: mira dónde se para sin tropezar y corrige fuerza y giro. */
function arrimar(t: Condiciones, alza = 25, retroceso = 0, aguante = 0.5): Jugada {
  const libre = { ...t, piedras: [], boliche: SOLA.boliche };
  let giro = 0, fuerza = 0.5;
  const mira = () => desvio(simular(libre, anotar(giro, alza, fuerza, retroceso, aguante)), t);
  for (let vez = 0; vez < 3; vez++) {
    let a = 0, b = 1;
    for (let i = 0; i < 12; i++) { fuerza = (a + b) / 2; if (mira().largo > -0.05) b = fuerza; else a = fuerza; }
    giro -= mira().lado * 180 / Math.PI / t.boliche.z;
  }
  return anotar(giro, alza, fuerza, retroceso, aguante);
}

test('hasta el primer bote sigue la parábola de los libros, con lo poco que frena el aire', () => {
  const { camino, sucesos } = lanzar(0, 40, con(6), 0, SOLA), v = 6, a = 40 * Math.PI / 180, vy = v * Math.sin(a);
  const t = (vy + Math.sqrt(vy * vy + 2 * GRAVEDAD * (MANO.y - BOLA))) / GRAVEDAD, bote = sucesos[0]!;
  assert.ok(Math.abs(bote.i * PASO - t) < 0.01);
  const teoria = MANO.z + v * Math.cos(a) * t, falta = teoria - bote.p.z, aire = 0.0018 * v * teoria * t / 2;
  assert.ok(falta > 0 && Math.abs(falta - aire) < 0.015, `${falta} ${aire}`);
  assert.equal(camino.at(-1)!.p.x, 0);
});

test('el paso no cambia el resultado: partirlo por ocho mueve la parada menos de un par de milímetros', () => {
  for (const suelo of TODOS) for (const [alza, v, retro] of [[8, 4.5, 0], [30, 5.5, 0], [45, 6, 1], [60, 7, 1]] as const) {
    const t = { ...SOLA, suelo, caida: 1 }, { p } = lanzar(2, alza, con(v), retro, t).camino.at(-1)!, { p: q } = lanzar(2, alza, con(v), retro, t, PASO / 8).camino.at(-1)!;
    assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.002, `${suelo} ${alza} ${Math.hypot(p.x - q.x, p.z - q.z)}`);
  }
});

test('la fuerza responde sin saltos, y un punto añade siempre el mismo tanto por ciento', () => {
  for (const suelo of TODOS) for (const alza of [10, 45, 60]) {
    let antes = 0;
    for (let f = 0.3; f < 0.95; f += 0.001) {
      const { z } = fin({ ...SOLA, suelo }, 0, alza, f).p;
      if (z > 12) break;
      if (antes) assert.ok(z > antes && z - antes < 0.05, `${suelo} ${alza} ${f} ${z - antes}`);
      antes = z;
    }
  }
  const sube = (f: number) => velocidadDe(f + 0.01) / velocidadDe(f);
  assert.ok(Math.abs(sube(0.1) - sube(0.9)) < 1e-12);
});

test('nunca gana energía, no atraviesa el suelo y acaba parada', () => {
  const energia = ({ p, v, g }: ReturnType<typeof fin>) => (v.x ** 2 + v.y ** 2 + v.z ** 2 + 0.57 * (g.x ** 2 + g.z ** 2)) / 2 + GRAVEDAD * p.y;
  for (const suelo of TODOS) for (const alza of [5, 30, 60, 75]) for (const retro of [0, 1]) {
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
  const { camino, sucesos } = lanzar(0, 30, con(5.5), 0, SOLA), tras = camino[sucesos[0]!.i]!, luego = camino.find((_, i) => i > sucesos.at(-1)!.i + 60)!;
  assert.ok(tras.g.z > 0 && tras.g.z <= tras.v.z + 1e-9);
  assert.ok(luego.v.z > 0.2 && Math.abs(luego.v.z - luego.g.z) < 1e-6);
});

test('rodando en llano frena lo que manda la teoría: v² / 2a, con el freno repartido entre marcha y giro', () => {
  for (const suelo of TODOS) {
    const { camino, sucesos } = lanzar(0, 5, con(5), 0, { ...SOLA, suelo }), i = sucesos.at(-1)!.i, de = camino.find((e, k) => k > i && Math.abs(e.v.z - e.g.z) < 1e-9)!;
    const teoria = de.v.z ** 2 / (2 * SUELOS[suelo].frena * GRAVEDAD / 1.57), corre = camino.at(-1)!.p.z - de.p.z;
    assert.ok(Math.abs(corre - teoria) < 0.01, `${suelo} ${corre} ${teoria}`);
  }
});

test('cada mando hace lo suyo: más fuerza va más lejos, más alta rueda menos y el retroceso la frena', () => {
  assert.ok(fin(SOLA, 0, 30, con(5.5)).p.z > fin(SOLA, 0, 30, con(5)).p.z + 0.5);
  const rueda = (alza: number, retro = 0) => { const { camino, sucesos } = lanzar(0, alza, con(6.5), retro, SOLA); return camino.at(-1)!.p.z - sucesos[0]!.p.z; };
  assert.ok(rueda(70) < rueda(45) && rueda(45) < rueda(20));
  assert.ok(rueda(60, 1) < rueda(60) * 0.75);
  assert.ok(fin(SOLA, 5, 30, con(5.5)).p.x > 0.4 && fin(SOLA, -5, 30, con(5.5)).p.x < -0.4);
});

test('la arena se la traga y la tierra dura la deja correr', () => {
  const z = (suelo: Suelo) => fin({ ...SOLA, suelo }, 0, 25, con(4.5)).p.z;
  assert.ok(z('tierra') > z('gravilla') + 1 && z('gravilla') > z('arena') + 0.5);
});

test('la caída del terreno se la lleva, y más si va rodando que por el aire', () => {
  // La misma parada, a ocho metros, rasa y bombeada.
  const t = { ...SOLA, caida: 2 }, x = (alza: number) => {
    let a = 0, b = 1;
    for (let i = 0; i < 20; i++) { const f = (a + b) / 2; if (fin(t, 0, alza, f).p.z > 8) b = f; else a = f; }
    return fin(t, 0, alza, a).p.x;
  };
  assert.ok(x(8) > 0.3 && x(65) > 0.05 && x(65) < x(8) * 0.6, `${x(8)} ${x(65)}`);
  const lado = (caida: number) => fin({ ...SOLA, caida }, 0, 8, con(4.7)).p.x;
  assert.ok(Math.abs(lado(2) + lado(-2)) < 1e-9);
});

test('si pega al boliche se lo lleva por delante, y se mide donde acaba', () => {
  const v = lanzar(0, 10, con(5.5), 0, LLANO), { b } = v.camino.at(-1)!, choque = v.sucesos.find(s => s.tipo === 'choque')!;
  assert.ok(choque && b.z > 8.1);
  assert.ok(v.camino.every(e => Math.hypot(e.p.x - e.b.x, e.p.y - BOLICHE, e.p.z - e.b.z) > BOLA + BOLICHE - 1e-4));
  // Pesa tan poco que la bola apenas lo nota.
  assert.ok(v.camino[choque.i + 1]!.v.z > v.camino[choque.i - 1]!.v.z * 0.9);
});

test('el golpe al boliche no depende del paso, ni de refilón, y si le cae encima no sale como una bala', () => {
  const t = { ...LLANO, suelo: 'tierra' as Suelo };
  for (const x of [0, 0.02, 0.0375, 0.045]) for (const v of [5, 7]) {
    const { b } = lanzar(0, 5, con(v), 0, { ...t, boliche: { x, z: 7 } }).camino.at(-1)!, { b: q } = lanzar(0, 5, con(v), 0, { ...t, boliche: { x, z: 7 } }, PASO / 16).camino.at(-1)!;
    assert.ok(Math.hypot(b.x - q.x, b.z - q.z) < 0.05, `${x} ${v} ${b.z} ${q.z}`);
  }
  for (const suelo of TODOS) for (const alza of [45, 60, 70]) {
    const f = con(7.5), { p } = lanzar(0, alza, f, 0, { ...SOLA, suelo }).sucesos[0]!;
    for (let mas = -0.05; mas < 0.06; mas += 0.004) {
      const { camino } = lanzar(0, alza, f, 0, { ...LLANO, suelo, boliche: { x: 0.004, z: p.z + mas } });
      for (let i = 1; i < camino.length; i++) assert.ok(Math.hypot(camino[i]!.b.x - camino[i - 1]!.b.x, camino[i]!.b.z - camino[i - 1]!.b.z) < 0.12, `${suelo} ${alza} ${mas} ${i}`);
      const { b } = camino.at(-1)!;
      assert.ok(b.z >= 0 && b.z <= PISTA.fondo && Math.abs(b.x) <= PISTA.ancho);
    }
  }
});

test('pasarse de fuerza en línea recta no se perdona: el boliche se escapa en vez de ir empujado', () => {
  for (const suelo of TODOS) {
    // La fuerza que la deja justo tocando, y luego algo más.
    let justa = 0, sobra = 1;
    for (let i = 0; i < 24; i++) { const f = (justa + sobra) / 2; if (fin({ ...SOLA, suelo }, 0, 25, f).p.z < 8 - 2 * Math.sqrt(BOLA * BOLICHE)) justa = f; else sobra = f; }
    const t = { ...LLANO, suelo }, a = (mas: number, giro = 0) => lanzar(giro, 25, justa + mas, 0, t).puntos;
    assert.ok(a(0) >= 95, `${suelo} ${a(0)}`);
    for (const mas of [0.02, 0.03, 0.05, 0.08, 0.12]) assert.ok(a(mas) < 92 && a(mas, 0.2) < 90, `${suelo} ${mas} ${a(mas)} ${a(mas, 0.2)}`);
  }
});

test('las tablas la devuelven si va baja, y por encima se va fuera y no puntúa', () => {
  const baja = lanzar(0, 8, 1, 0, { ...SOLA, suelo: 'tierra' }), alta = lanzar(12, 45, 1, 0, { ...SOLA, boliche: { x: 1.9, z: 9 } });
  assert.ok(baja.sucesos.some(s => s.tipo === 'tabla') && !baja.fuera && baja.camino.at(-1)!.p.z < PISTA.fondo);
  const lejos = lanzar(GIRO_MAXIMO, 35, 1, 0, { ...SOLA, suelo: 'tierra', caida: 3 });
  for (const v of [alta, lejos]) assert.ok(v.fuera ? v.puntos === 0 : Math.abs(v.camino.at(-1)!.p.x) <= PISTA.ancho);
});

test('apoyada en la tabla rueda callada: suena el golpe, no el roce', () => {
  for (let k = 0; k < 40; k++) {
    const { sucesos } = lanzar(14 - k % 5, 5 + k, 0.4 + k / 100, 0, { ...SOLA, suelo: 'tierra', caida: 2 });
    assert.ok(sucesos.filter(s => s.tipo === 'tabla').length < 6, `${k}`);
  }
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

test('quien obedece al papel se arrima, también si estorba una piedra', () => {
  for (const suelo of TODOS) for (const [giro, alza, v] of [[4, 12, 4.4], [-3, 40, 6.5], [2, 60, 6.6], [14, 45, 11]] as const) {
    const t = { ...LLANO, suelo, caida: 1.5 }, j = anotar(giro, alza, con(v), 0, 0.9), otra = aconsejar(t, j)!, luego = simular(t, otra).distancia;
    assert.ok(luego < Math.min(simular(t, j).distancia, 0.2) && otra[1] === j[1], `${suelo} ${alza} ${luego}`);
    // Lo que se lee son medios puntos.
    for (const i of [0, 2] as const) assert.ok(otra[i] === j[i] || otra[i] % (i ? 5 : 50) === 0, JSON.stringify(otra));
    assert.ok((aconsejar(t, otra) ?? otra).every((n, i) => Math.abs(n - otra[i]!) <= (i === 1 ? 0 : 50)));
  }
  let tropiezan = 0, salvadas = 0;
  for (let semilla = 0; semilla < 60; semilla++) {
    const t = crearCondiciones(semilla), rasa = arrimar(t, 15), v = simular(t, rasa);
    if (!v.sucesos.some(s => s.tipo === 'piedra') || v.distancia < 0.3) continue;
    tropiezan++;
    const otra = aconsejar(t, rasa);
    if (otra && simular(t, otra).distancia < 0.3) salvadas++;
  }
  assert.ok(tropiezan >= 5 && salvadas >= tropiezan * 0.75, `${salvadas} de ${tropiezan}`);
  assert.equal(aconsejar(LLANO, arrimar(LLANO)), null);
});

test('las piedras que se ven estorban a ras de suelo y se salvan por alto', () => {
  const piedra = { x: 0, z: 5, r: 0.025 }, t = { ...SOLA, piedras: [piedra] }, rasa = lanzar(0, 8, con(4.6), 0, t), alta = lanzar(0, 60, con(7), 0, t);
  assert.ok(rasa.sucesos.some(s => s.tipo === 'piedra') && !alta.sucesos.some(s => s.tipo === 'piedra'));
  assert.ok(rasa.camino.at(-1)!.p.z < fin(SOLA, 0, 8, con(4.6)).p.z - 0.2);
  assert.deepEqual(alta.camino.at(-1)!.p, fin(SOLA, 0, 60, con(7)).p);
  // De refilón la aparta; si pasa a un dedo, ni la toca.
  assert.ok(Math.abs(fin({ ...SOLA, piedras: [{ ...piedra, x: 0.03 }] }, 0, 8, con(4.6)).p.x) > 0.05);
  assert.deepEqual(fin({ ...SOLA, piedras: [{ ...piedra, x: 0.07 }] }, 0, 8, con(4.6)).p, fin(SOLA, 0, 8, con(4.6)).p);
});

test('cada suelo tiene su manera de arrimar: ninguna gana en todos', () => {
  const media = (suelo: Suelo, alza: number, retro: number) => {
    let suma = 0, cuantas = 0;
    for (let semilla = 0; semilla < 60; semilla++) {
      const t = crearCondiciones(semilla);
      if (t.suelo !== suelo) continue;
      const [giro, , fuerza] = arrimar(t, alza, retro);
      for (const [g, f] of [[-12, -3], [12, 3], [-12, 3], [12, -3], [0, 0]] as const) { suma += simular(t, [giro + g, alza * 100, fuerza + f, retro * 100, 900]).puntos; cuantas++; }
    }
    return suma / cuantas;
  };
  const dice = TODOS.map(s => [[10, 0], [40, 0], [40, 1], [60, 0], [60, 1]].map(([a, r]) => Math.round(media(s, a!, r!)))), [tierra, gravilla, arena] = dice as [number[], number[], number[]];
  // En gravilla hay que volar, y el retroceso salva las últimas piedras; en tierra, rodar; en arena, media altura.
  assert.ok(gravilla[4]! > gravilla[0]! + 12 && gravilla[2]! > gravilla[1]! + 2, JSON.stringify(dice));
  assert.ok(tierra[0]! >= tierra[4]! && arena[1]! > arena[0]! + 2 && arena[1]! > arena[4]! + 2, JSON.stringify(dice));
});

test('con cualquier semilla se puede arrimar, y hay más de una manera', () => {
  for (let semilla = 0; semilla < 45; semilla++) {
    const t = crearCondiciones(semilla);
    const maneras = ([[12, 0], [40, 0.5], [60, 0]] as const).map(([alza, retro]) => {
      const j = arrimar(t, alza, retro);
      let mejor = 0;
      for (let f = -3; f <= 3 && mejor < 82; f++) for (let g = -4; g <= 4 && mejor < 82; g++) mejor = Math.max(mejor, simular(t, [j[0] + g * 12, j[1], j[2] + f * 3, j[3], 500]).puntos);
      assert.ok(Math.abs(j[0]) < GIRO_MAXIMO * 90 && j[2] > 90 && j[2] < 1000, JSON.stringify({ semilla, j }));
      return mejor;
    });
    assert.ok(maneras.filter(m => m >= 82).length >= 2, JSON.stringify({ semilla, maneras, t }));
  }
});

test('la misma semilla da siempre la misma pista', () => {
  assert.deepEqual(crearCondiciones(7), crearCondiciones(7));
  const suelos = new Set<string>(), sitios = new Set<string>();
  for (let s = 0; s < 400; s++) {
    const { boliche: { x, z }, suelo, caida, piedras } = crearCondiciones(s);
    assert.ok(piedras.length === SUELOS[suelo].piedras && piedras.every(p => Math.hypot(p.x - x, p.z - z) > 0.4 && Math.abs(p.x) <= 1.1), `${s} ${piedras.length}`);
    assert.ok(z >= 6 && z <= 9.5 && Math.abs(x) <= 0.6 && Math.abs(caida) >= 0.5 && Math.abs(caida) <= 2);
    suelos.add(suelo);
    sitios.add(`${x} ${z}`);
  }
  assert.equal(suelos.size, 3);
  assert.ok(sitios.size > 150);
});

test('se mide de borde a borde, y los centímetros de cerca valen más que los de lejos', () => {
  // Apoyadas las dos en el suelo, se tocan a menos distancia en planta que la suma de los radios.
  const juntas = 2 * Math.sqrt(BOLA * BOLICHE);
  assert.ok(hueco({ x: 0, z: 5 }, { x: 0, z: 5 + juntas }) < 1e-9 && juntas < BOLA + BOLICHE);
  assert.ok(Math.abs(hueco({ x: 0, z: 0 }, { x: 3, z: 4 }) - (Math.hypot(5, BOLA - BOLICHE) - BOLA - BOLICHE)) < 1e-12);
  assert.deepEqual([0, 0.002, 0.005, 0.01, 0.03, 0.1, 0.2, 0.5, 1, 2, 9].map(puntosDe), [100, 100, 93, 89, 82, 70, 60, 43, 24, 0, 0]);
  const v = lanzar(0, 25, con(4.5), 0, SOLA), { p, b } = v.camino.at(-1)!;
  assert.equal(v.distancia, hueco(p, b));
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
