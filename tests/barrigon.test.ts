import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ALTURA_MAXIMA, ALTURA_MINIMA, ALZA_MAXIMA, DISPAROS, GIRO_MAXIMO, GRAVEDAD, PASO, PUNTOS_MAXIMOS, PUNTOS_OMBLIGO, TIROS_POR_TANDA, VELOCIDAD,
  anotar, crearTandas, desvio, direccion, pulso, puntuar, simular, tandaDe, vientoA, volar, type Jugada, type Tanda,
} from '../src/minijuegos/barrigon/reglas.ts';

const CALMA: Tanda = { distancia: 8, viento: 0 };

/** Dónde pasa la flecha por el plano del barrigón: también sirve cuando no le da. */
function cruce(t: Tanda, j: Jugada): { x: number; y: number } {
  const p = simular(t, j).camino.find(e => e.p.z >= t.distancia)?.p;
  return p ? { x: p.x, y: p.y - 1.634 } : { x: 0, y: -1 };
}

/** Busca el ombligo como lo haría una persona: mira cuánto se desvía y corrige. */
function apuntar(t: Tanda, tension = 1, aguante = 0.5, altura = 1.6): Jugada {
  let giro = 0, alza = 10;
  for (let i = 0; i < 60; i++) {
    const { x, y } = cruce(t, anotar(giro, alza, tension, aguante, altura)), grados = 180 / Math.PI / t.distancia;
    giro -= x * grados * 0.7;
    alza -= y * grados * 0.7;
  }
  return anotar(giro, alza, tension, aguante, altura);
}

test('la flecha sigue la parábola de los libros, y el aire solo la frena un poco', () => {
  const { camino } = volar(0, 20, 1, 1.6, { distancia: 100, viento: 0 }), t = 0.6, e = camino[Math.round(t / PASO)]!, a = camino[0]!;
  const z = a.p.z + VELOCIDAD * Math.cos(Math.PI / 9) * t, y = a.p.y + VELOCIDAD * Math.sin(Math.PI / 9) * t - (GRAVEDAD * t * t) / 2;
  assert.ok(e.p.z < z && z - e.p.z < 0.35, `${z - e.p.z}`);
  assert.ok(Math.abs(e.p.y - y) < 0.15, `${e.p.y - y}`);
  assert.equal(e.p.x, 0);
});

test('la flecha mira hacia donde va: sube, y al caer baja la punta', () => {
  const { camino } = volar(0, 20, 1, 1.6, { distancia: 100, viento: 0 });
  assert.ok(camino[0]!.d.y > 0.3);
  const fin = camino.at(-1)!;
  assert.ok(fin.d.y < 0);
  assert.ok(Math.abs(fin.d.y - fin.v.y / Math.hypot(fin.v.x, fin.v.y, fin.v.z)) < 0.15);
});

test('más lejos, o con menos fuerza, hay que apuntar más arriba', () => {
  const alza = (t: Tanda, tension?: number) => apuntar(t, tension)[1];
  assert.ok(alza({ distancia: 12, viento: 0 }) > alza(CALMA) + 200);
  assert.ok(alza(CALMA, 0.8) > alza(CALMA) + 200);
});

test('el viento arrastra la flecha hacia su lado, y más cuanto más sopla', () => {
  const j = anotar(0, 12, 1, 0.5, 1.6), x = (viento: number) => cruce({ distancia: 10, viento }, j).x - cruce({ distancia: 10, viento: 0 }, j).x;
  assert.ok(x(2) > 0.05);
  assert.ok(x(3.5) > x(2));
  assert.ok(Math.abs(x(2) + x(-2)) < 0.02);
});

test('la altura del arco cuenta por su lado: sube el tiro lo mismo que sube el arco', () => {
  const y = (altura: number) => { const { camino } = volar(0, 9, 1, altura, { distancia: 100, viento: 0 }); return camino.find(e => e.p.z >= 8)!.p.y; };
  assert.ok(Math.abs(y(1.9) - y(1.3) - 0.6) < 0.01);
  assert.ok(apuntar(CALMA, 1, 0.5, ALTURA_MINIMA)[1] > apuntar(CALMA, 1, 0.5, ALTURA_MAXIMA)[1] + 200);
});

test('una flecha lenta y alta sufre más el viento que una rápida y tensa', () => {
  assert.ok(vientoA(4, 3) > vientoA(1.6, 3) && vientoA(1.6, 3) === 3 && vientoA(0.2, 3) < 3);
  const t = { distancia: 10, viento: 3 };
  assert.ok(Math.abs(apuntar(t, 0.8)[0]) > Math.abs(apuntar(t, 1)[0]) * 1.2);
});

test('tiembla menos quien se agacha y quien no tensa a tope', () => {
  const vaiven = (tension: number, altura: number) => { const a = Array.from({ length: 400 }, (_, i) => pulso(i / 200, tension, altura).alza); return Math.max(...a) - Math.min(...a); };
  assert.ok(vaiven(1, ALTURA_MINIMA) < vaiven(1, ALTURA_MAXIMA) * 0.7);
  assert.ok(vaiven(0.75, 1.6) < vaiven(1, 1.6) * 0.75);
});

test('el desvío dice cuánto y hacia dónde, también cuando no llega', () => {
  const [giro, alza, ...resto] = apuntar(CALMA), a = (dg: number, da: number) => desvio(simular(CALMA, [giro + dg * 100, alza + da * 100, ...resto]), 8);
  assert.ok(a(1, 0).x > 0.1 && Math.abs(a(1, 0).y) < 0.05);
  assert.ok(a(0, 2).y > 0.15 && Math.abs(a(0, 2).x) < 0.05);
  assert.ok(a(12, 0).x > 1.2 && a(12, 0).corta === 0);
  assert.ok(desvio(simular(CALMA, anotar(0, 5, 0.4, 0, 1.6)), 8).corta > 1);
});

test('aguantar demasiado cansa: el mismo tiro se dispersa más', () => {
  const dispersa = (de: number) => {
    const y = Array.from({ length: 60 }, (_, i) => direccion(0, simular(CALMA, anotar(0, 9, 1, de + i * 0.011, 1.6)).camino[0]!.d.y).y);
    return y.slice(1).reduce((n, v, i) => n + Math.abs(v - y[i]!), 0);
  };
  assert.ok(dispersa(6) > dispersa(0.5) * 2);
});

test('con cualquier semilla el ombligo está al alcance, sin apurar los límites', () => {
  for (let semilla = 0; semilla < 60; semilla++) for (const t of crearTandas(semilla)) {
    const j = apuntar(t), v = simular(t, j);
    assert.equal(v.donde, 'ombligo', JSON.stringify({ semilla, t, j }));
    assert.equal(v.puntos, PUNTOS_OMBLIGO);
    assert.ok(Math.abs(j[0]) < GIRO_MAXIMO * 50 && j[1] < ALZA_MAXIMA * 75, JSON.stringify(j));
    // Hay más de una manera de acertar: agachado, de pie o con menos fuerza.
    for (const otra of [apuntar(t, 1, 0.5, ALTURA_MINIMA), apuntar(t, 1, 0.5, ALTURA_MAXIMA), apuntar(t, 0.88)]) assert.equal(simular(t, otra).donde, 'ombligo', JSON.stringify({ t, otra }));
  }
});

test('la misma semilla da siempre las mismas tandas, cada una más difícil', () => {
  assert.deepEqual(crearTandas(7), crearTandas(7));
  assert.notDeepEqual(crearTandas(7), crearTandas(8));
  const lados = new Set<number>();
  for (let s = 0; s < 200; s++) {
    const [a, b, c] = crearTandas(s) as [Tanda, Tanda, Tanda];
    assert.ok(a.distancia < b.distancia && b.distancia < c.distancia);
    assert.ok(Math.abs(a.viento) >= 1 && Math.abs(b.viento) > Math.abs(a.viento) && Math.abs(c.viento) > Math.abs(b.viento) && Math.abs(c.viento) <= 4);
    for (const t of [a, b, c]) assert.ok(Number.isInteger(t.distancia * 2) && Number.isInteger(t.viento * 2));
    lados.add(Math.sign(b.viento));
  }
  assert.equal(lados.size, 2);
});

test('acercarse al ombligo puntúa más, y fuera de la diana no hay nada', () => {
  const [giro, alza] = apuntar(CALMA), a = (grados: number) => simular(CALMA, [giro + grados * 100, alza, 1000, 500, 160]);
  const puntos = [0, 1, 1.8, 2.6].map(g => a(g).puntos);
  assert.deepEqual(puntos, [...puntos].sort((x, y) => y - x));
  assert.ok(puntos.at(-1)! >= 10);
  assert.equal(a(12).puntos, 0);
  assert.equal(a(12).donde, 'suelo');
});

test('los puntos se recalculan con la semilla y las jugadas', () => {
  const tandas = crearTandas(99), jugadas = Array.from({ length: DISPAROS }, (_, i) => apuntar(tandas[tandaDe(i)]!, 1, 0.3 + i / 10));
  assert.equal(puntuar(99, jugadas), PUNTOS_MAXIMOS);
  assert.equal(puntuar(99, JSON.parse(JSON.stringify(jugadas))), PUNTOS_MAXIMOS);
  assert.deepEqual(jugadas.map(j => anotar(j[0] / 100, j[1] / 100, j[2] / 1000, j[3] / 1000, j[4] / 100)), jugadas);
  assert.deepEqual([0, TIROS_POR_TANDA - 1, TIROS_POR_TANDA, DISPAROS - 1, DISPAROS].map(tandaDe), [0, 0, 1, 2, 2]);
});

test('una jugada trucada no pasa de los límites ni rompe el recuento', () => {
  assert.deepEqual(anotar(999, -999, 50, -3, 40), [1400, -300, 1000, 0, 190]);
  const locas = [[], [NaN, NaN, NaN, NaN], [1e9, 1e9, 1e9, 1e9, 1e9], [-1e9, 0, 0, Infinity, NaN]];
  const puntos = puntuar(3, locas);
  assert.ok(Number.isInteger(puntos) && puntos >= 0 && puntos <= PUNTOS_MAXIMOS);
  const buena = apuntar(crearTandas(3)[0]!);
  assert.ok(puntuar(3, Array.from({ length: 50 }, () => buena)) <= PUNTOS_MAXIMOS);
});
