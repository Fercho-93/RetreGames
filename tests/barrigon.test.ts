import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ALTURA_MAXIMA, ALTURA_MINIMA, ALZA_MAXIMA, GIRO_MAXIMO, GRAVEDAD, PASO, PUNTOS_MAXIMOS, PUNTOS_OMBLIGO, TIRADAS, VELOCIDAD,
  anotar, crearCondiciones, desvio, direccion, pulso, puntuar, simular, vientoA, volar, type Condiciones, type Jugada,
} from '../src/minijuegos/barrigon/reglas.ts';

const CALMA: Condiciones = { distancia: 8, viento: 0 };

/** Dónde pasa la flecha por el plano del barrigón: también sirve cuando no le da. */
function cruce(t: Condiciones, j: Jugada): { x: number; y: number } {
  const p = simular(t, j).camino.find(e => e.p.z >= t.distancia)?.p;
  return p ? { x: p.x, y: p.y - 1.634 } : { x: 0, y: -1 };
}

/** Busca el ombligo como lo haría una persona: mira cuánto se desvía y corrige. */
function apuntar(t: Condiciones, tension = 1, aguante = 0.5, altura = 1.6): Jugada {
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
  const alza = (t: Condiciones, tension?: number) => apuntar(t, tension)[1];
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

test('el golpe se cuenta donde toca, no donde acaba el paso: subir un pelo la puntería sube un pelo el golpe', () => {
  const [giro, alza] = apuntar(CALMA), dy = Array.from({ length: 80 }, (_, i) => volar(giro / 100, alza / 100 - 0.6 + i * 0.02, 1, 1.6, CALMA)).map(v => {
    const { p } = v.camino.at(-1)!;
    assert.ok(v.donde !== 'suelo' && Math.abs(p.y - 1.634 - v.dy) < 1e-9 && p.z >= CALMA.distancia - 1e-9);
    if (v.donde === 'ombligo') assert.ok(p.z < CALMA.distancia + 0.012, `${p.z}`);
    return v.dy;
  });
  // Dos centésimas de grado son unos tres milímetros a ocho metros. Antes había saltos de más de un centímetro hacia atrás.
  for (let i = 1; i < dy.length; i++) assert.ok(dy[i]! > dy[i - 1]! && dy[i]! - dy[i - 1]! < 0.006, `${i} ${dy[i]! - dy[i - 1]!}`);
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
  for (let semilla = 0; semilla < 120; semilla++) {
    const t = crearCondiciones(semilla), j = apuntar(t), v = simular(t, j);
    assert.equal(v.donde, 'ombligo', JSON.stringify({ semilla, t, j }));
    // Afinando un poco se llega casi al centro, aun con los mandos de décima en décima.
    const fino = [-2, -1, 0, 1, 2].flatMap(x => [-1, 0, 1, 2, 3].map(y => simular(t, anotar(Math.round(j[0] / 10 + x) / 10, Math.round(j[1] / 10 + y) / 10, 1, 0.5, 1.6)).puntos));
    assert.ok(Math.max(...fino) >= PUNTOS_MAXIMOS - 10, `${Math.max(...fino)}`);
    assert.ok(Math.abs(j[0]) < GIRO_MAXIMO * 50 && j[1] < ALZA_MAXIMA * 75, JSON.stringify(j));
    // Hay más de una manera de acertar: agachado, de pie o con menos fuerza.
    for (const otra of [apuntar(t, 1, 0.5, ALTURA_MINIMA), apuntar(t, 1, 0.5, ALTURA_MAXIMA), apuntar(t, 0.88)]) assert.equal(simular(t, otra).donde, 'ombligo', JSON.stringify({ t, otra }));
  }
});

test('la misma semilla da siempre la misma distancia y el mismo viento', () => {
  assert.deepEqual(crearCondiciones(7), crearCondiciones(7));
  const vistas = new Set<string>(), lados = new Set<number>();
  for (let s = 0; s < 400; s++) {
    const { distancia, viento } = crearCondiciones(s);
    assert.ok(distancia >= 7.5 && distancia <= 12 && Math.abs(viento) >= 1 && Math.abs(viento) <= 4);
    assert.ok(Number.isInteger(distancia * 2) && Number.isInteger(viento * 2));
    vistas.add(`${distancia} ${viento}`);
    lados.add(Math.sign(viento));
  }
  assert.equal(lados.size, 2);
  assert.ok(vistas.size > 100);
});

test('acercarse al ombligo puntúa más, y fuera de la diana no hay nada', () => {
  const [giro, alza] = apuntar(CALMA), a = (grados: number) => simular(CALMA, [giro + grados * 100, alza, 1000, 500, 160]);
  const puntos = [0, 0.2, 0.4, 1, 1.8, 2.6].map(g => a(g).puntos);
  // Dentro del ombligo también se distingue, para que no empaten todos los que aciertan.
  assert.ok(puntos.every((n, i) => !i || n < puntos[i - 1]!), String(puntos));
  assert.ok(puntos[2]! >= PUNTOS_OMBLIGO && puntos[3]! < PUNTOS_OMBLIGO);
  assert.ok(puntos.at(-1)! >= 10);
  assert.equal(a(12).puntos, 0);
  assert.equal(a(12).donde, 'suelo');
});

test('vale la mejor de las tres tiradas, y se recalcula con la semilla', () => {
  const buena = apuntar(crearCondiciones(99)), mala = anotar(14, 0, 1, 0, 1.6), floja = anotar(buena[0] / 100 + 1, buena[1] / 100, 1, 0.5, 1.6);
  const uno = (j: Jugada) => puntuar(99, [j]);
  assert.ok(uno(buena) > uno(floja) && uno(floja) > uno(mala) && uno(mala) === 0);
  for (const orden of [[buena, mala, floja], [floja, buena, mala], [mala, floja, buena]]) assert.equal(puntuar(99, orden), uno(buena));
  assert.equal(puntuar(99, []), 0);
  // Una cuarta no cuenta.
  assert.equal(puntuar(99, [...Array.from({ length: TIRADAS }, () => mala), buena]), 0);
  assert.equal(puntuar(99, JSON.parse(JSON.stringify([buena]))), uno(buena));
  assert.deepEqual(anotar(buena[0] / 100, buena[1] / 100, buena[2] / 1000, buena[3] / 1000, buena[4] / 100), buena);
});

test('una jugada trucada no pasa de los límites ni rompe el recuento', () => {
  assert.deepEqual(anotar(999, -999, 50, -3, 40), [1400, -300, 1000, 0, 190]);
  const locas = [[], [NaN, NaN, NaN, NaN], [1e9, 1e9, 1e9, 1e9, 1e9], [-1e9, 0, 0, Infinity, NaN]];
  const puntos = puntuar(3, locas);
  assert.ok(Number.isInteger(puntos) && puntos >= 0 && puntos <= PUNTOS_MAXIMOS);
  const buena = apuntar(crearCondiciones(3));
  assert.ok(puntuar(3, Array.from({ length: 50 }, () => buena)) <= PUNTOS_MAXIMOS);
});
