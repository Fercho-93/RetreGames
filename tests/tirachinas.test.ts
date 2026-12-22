import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ALZA_MAXIMA, CARAMBOLA, CUERDAS, GIRO_MAXIMO, GLOBOS, GRAVEDAD, HORQUETA, PASO, PUNTOS_MAXIMOS, TELAS, TIRADAS,
  anotar, crearCondiciones, globoEn, lanzar, pulso, puntuar, simular, velocidadDe, type Condiciones, type Globo, type Jugada,
} from '../src/minijuegos/tirachinas/reglas.ts';

const quieto = (clase: Globo['clase'], fila: number, x: number): Globo => ({ clase, fila, x, hilo: 0.3, vaiven: 0, fase: 0, lado: 0 });
const VACIA: Condiciones = { viento: 0, globos: [], ropa: [], paseo: { ancho: 0, ritmo: 1, fase: 1 } };

/** Apunta como una persona: mira por dónde ha pasado y corrige. Prueba varias fuerzas, por si la ropa tapa, y varios momentos. */
function acertar(c: Condiciones, n: number, desde = 0, gastados = new Set<number>()): Jugada | null {
  const otros = new Set([...gastados, ...c.globos.keys()].filter(i => i !== n)), sinRopa = { ...c, ropa: [] };
  for (const cuando of [0, 0.7, 1.6, 2.7, 3.9, 5.2]) for (const fuerza of [0.8, 1, 0.6, 0.45, 0.35]) {
    const t = desde + cuando, q = globoEn(c, c.globos[n]!, t), lejos = q.z - HORQUETA.z;
    let giro = Math.atan2(q.x, lejos) * 57.3, alza = 8;
    for (let i = 0; i < 12; i++) {
      const v = lanzar(giro, alza, fuerza, t, sinRopa, otros), j = anotar(giro, alza, fuerza, 0.2, t);
      if (simular(c, j, gastados).reventados.includes(n)) return j;
      if (!v.roce) break;
      giro -= v.roce.x / lejos * 57.3; alza -= v.roce.y / lejos * 57.3;
    }
  }
  return null;
}

test('sin viento cae como dicen los libros, con algo de freno del aire', () => {
  const { camino } = lanzar(0, 5, 0.5, 0, VACIA), v = velocidadDe(0.5), a = 5 * Math.PI / 180, i = 100, t = i * PASO, p = camino[i]!;
  const y = HORQUETA.y + v * Math.sin(a) * t - GRAVEDAD * t * t / 2, z = HORQUETA.z + v * Math.cos(a) * t;
  assert.ok(Math.abs(p.y - y) < 0.06 && p.z < z && z - p.z < 0.3, `${p.y - y} ${z - p.z}`);
  assert.equal(p.x, 0);
});

test('el paso de tiempo no se nota: coincide al milímetro con una cuenta más fina', () => {
  const { camino } = lanzar(0, 20, 0.3, 0, VACIA), v = velocidadDe(0.3), paso = 0.001, a = 20 * Math.PI / 180, k = 0.5 * 1.2 * 0.47 * Math.PI * 0.008 ** 2 / 0.0045;
  // Con un paso cuatro veces menor y el punto medio.
  let y = HORQUETA.y, z = HORQUETA.z, vy = v * Math.sin(a), vz = v * Math.cos(a);
  for (let i = 0; i < 600; i++) {
    const r = Math.hypot(vy, vz), my = vy - (GRAVEDAD + k * r * vy) * paso / 2, mz = vz - k * r * vz * paso / 2, m = Math.hypot(my, mz);
    y += my * paso; z += mz * paso; vy -= (GRAVEDAD + k * m * my) * paso; vz -= k * m * mz * paso;
  }
  const p = camino[0.6 / PASO]!;
  assert.ok(Math.abs(p.y - y) < 0.001 && Math.abs(p.z - z) < 0.001, `${p.y - y} ${p.z - z}`);
});

test('cada mando hace lo suyo y el viento empuja más a la china lenta', () => {
  const en = (giro: number, alza: number, fuerza: number, viento = 0) => lanzar(giro, alza, fuerza, 0, { ...VACIA, viento }).camino.find(p => p.z >= 8)!;
  assert.ok(en(0, 12, 0.6).y > en(0, 8, 0.6).y + 0.4 && en(0, 8, 0.9).y > en(0, 8, 0.6).y + 0.1);
  assert.ok(en(5, 8, 0.6).x > 0.5 && en(-5, 8, 0.6).x < -0.5);
  assert.ok(en(0, 14, 0.35, 3).x > en(0, 14, 1, 3).x * 1.6 && en(0, 14, 1, 3).x > 0.01);
  assert.ok(Math.abs(en(0, 14, 0.5, 3).x + en(0, 14, 0.5, -3).x) < 1e-9);
});

test('ningún globo se escapa entre dos pasos, ni con toda la goma', () => {
  const c = { ...VACIA, globos: [quieto('dorado', 2, 0)] }, q = globoEn(c, c.globos[0]!, 0);
  for (let f = 0.8; f <= 1; f += 0.01) {
    const alza = [...Array(400)].map((_, i) => i / 20).find(a => Math.abs(lanzar(0, a, f, 0, VACIA).camino.find(p => p.z >= q.z)!.y - q.y) < 0.03)!;
    assert.deepEqual(lanzar(0, alza, f, 0, c).reventados, [0], `${f}`);
  }
});

test('la ropa para la china, y se puede pasar por encima', () => {
  const c: Condiciones = { ...VACIA, ropa: [{ tela: 'camiseta', fila: 1, x: 0 }] }, fin = (alza: number) => lanzar(0, alza, 0.8, 0, c).sucesos.at(-1)!;
  assert.equal(fin(10).tipo, 'ropa');
  assert.equal(fin(10).p.z, CUERDAS[1].z);
  assert.notEqual(fin(16).tipo, 'ropa');
});

test('una china puede con varios: suma la propina y pierde fuelle', () => {
  const uno = quieto('mediano', 1, 0), c: Condiciones = { ...VACIA, globos: [uno, { ...uno }] };
  const { puntos, reventados, camino, sucesos } = lanzar(0, 9.5, 0.8, 0, c), libre = lanzar(0, 9.5, 0.8, 0, VACIA).camino, i = sucesos[0]!.i + 5;
  assert.deepEqual([...reventados].sort(), [0, 1]);
  assert.equal(puntos, 2 * GLOBOS.mediano.puntos + CARAMBOLA);
  assert.ok(camino[i + 1]!.z - camino[i]!.z < (libre[i + 1]!.z - libre[i]!.z) * 0.6);
});

test('el vecino pasea y sus globos van con él; darle a él no puntúa', () => {
  const c = crearCondiciones(3), g = c.globos.find(o => o.clase === 'rival')!, xs = Array.from({ length: 200 }, (_, i) => globoEn(c, g, i / 10).x);
  assert.ok(Math.max(...xs) - Math.min(...xs) > 1.5);
  const vecino = [...Array(60)].map((_, i) => lanzar(0, 4 + i / 10, 0.9, 0, { ...VACIA, paseo: { ancho: 0, ritmo: 1, fase: 0 } })).filter(v => v.sucesos.at(-1)!.tipo === 'vecino');
  assert.ok(vecino.length > 5 && vecino.every(v => v.puntos === 0));
});

test('el pulso empeora con la goma y con la espera', () => {
  const vaiven = (fuerza: number, de: number) => { const a = Array.from({ length: 400 }, (_, i) => pulso(de + i / 200, fuerza).alza); return Math.max(...a) - Math.min(...a); };
  assert.ok(vaiven(0.3, 0) < vaiven(1, 0) * 0.4);
  assert.ok(vaiven(0.7, 6) > vaiven(0.7, 0) * 1.5);
});

test('con cualquier semilla se puede dar a todos los globos y nada se pisa', () => {
  for (let semilla = 0; semilla < 150; semilla++) {
    const c = crearCondiciones(semilla);
    assert.equal(c.globos.length, 9);
    c.globos.forEach((g, n) => {
      const j = acertar(c, n);
      assert.ok(j, `${semilla} ${g.clase} ${n}`);
      assert.ok(Math.abs(j[0]) < GIRO_MAXIMO * 100 && j[1] < ALZA_MAXIMA * 100);
    });
    const tendidos = [...c.globos.filter(g => g.fila >= 0).map(g => ({ fila: g.fila, x: g.x, r: GLOBOS[g.clase].radio })), ...c.ropa.map(r => ({ fila: r.fila, x: r.x, r: TELAS[r.tela].ancho / 2 }))];
    for (const a of tendidos) for (const b of tendidos) if (a !== b && a.fila === b.fila) assert.ok(Math.abs(a.x - b.x) > a.r + b.r, JSON.stringify({ semilla, a, b }));
  }
});

test('las cinco se suman, lo reventado no vuelve y la última vale el doble', () => {
  const c = crearCondiciones(8), por = (clase: Globo['clase']) => c.globos.findIndex(g => g.clase === clase);
  const dorado = acertar(c, por('dorado'))!, luego = dorado[4] / 1000 + 4, grande = acertar(c, por('grande'), luego)!, otra = acertar(c, por('dorado'), luego)!, nada = anotar(-16, 32, 0.1, 0, 0);
  const alFinal = acertar(c, por('dorado'), 20)!, fallos = [0, 4, 8, 12].map(t => anotar(-16, 32, 0.1, 0, t));
  const uno = (j: Jugada) => simular(c, j).puntos;
  assert.equal(uno(nada), 0);
  assert.equal(puntuar(8, [dorado, grande]), uno(dorado) + uno(grande));
  assert.equal(puntuar(8, [dorado, otra]), uno(dorado));
  assert.equal(puntuar(8, [...fallos, alFinal]), 2 * uno(alFinal));
  assert.equal(puntuar(8, [...Array<Jugada>(TIRADAS).fill(nada), dorado]), 0);
  assert.equal(puntuar(8, []), 0);
});

test('no sale una china mientras vuela la anterior', () => {
  const c = crearCondiciones(8), n = c.globos.findIndex(g => g.clase === 'grande'), lenta = anotar(-16, 32, 0.1, 0, 0);
  const vuela = (simular(c, lenta).camino.length - 1) * PASO, tarde = acertar(c, n, vuela + 0.01)!, pronto: Jugada = [tarde[0], tarde[1], tarde[2], tarde[3], 0];
  assert.equal(puntuar(8, [lenta, tarde]), simular(c, tarde).puntos);
  assert.ok(vuela > 0.5 && puntuar(8, [tarde, tarde]) === simular(c, tarde).puntos);
  assert.equal(puntuar(8, [tarde, pronto]), puntuar(8, [tarde]));
  // Con otra china en el aire no vale ni acertando.
  const antes = acertar(c, n, 0)!, encima = anotar(-16, 32, 0.1, 0, Math.max(0, antes[4] / 1000 - 0.1));
  assert.equal(puntuar(8, [encima, antes]), 0);
});

test('bien jugada ronda los doscientos: los del vecino, los pequeños y el dorado al final', () => {
  for (let semilla = 0; semilla < 40; semilla++) {
    const c = crearCondiciones(semilla), gastados = new Set<number>(), jugadas: Jugada[] = [];
    let t = 0;
    for (const clase of ['rival', 'rival', 'pequeno', 'pequeno', 'dorado'] as const) {
      const n = c.globos.findIndex((g, i) => g.clase === clase && !gastados.has(i));
      const j = n < 0 ? anotar(0, 0, 0, 0, t) : acertar(c, n, t, gastados)!;
      for (const r of simular(c, j, gastados).reventados) gastados.add(r);
      jugadas.push(j);
      t = j[4] / 1000 + 4;
    }
    assert.ok(puntuar(semilla, jugadas) >= 190, `${semilla} ${puntuar(semilla, jugadas)}`);
  }
});

test('una jugada trucada no pasa de los límites ni rompe el recuento', () => {
  const puntos = puntuar(3, [[], [NaN, NaN, NaN], [1e9, 1e9, 1e9, 1e9, 1e9], [-1e9, 0, 0, Infinity, NaN]]);
  assert.ok(Number.isInteger(puntos) && puntos >= 0 && puntos <= PUNTOS_MAXIMOS);
  assert.deepEqual(crearCondiciones(7), crearCondiciones(7));
});
