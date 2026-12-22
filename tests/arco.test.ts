import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ALTURA, ALZA_MAXIMA, DIANA, FLECHA, FUERZA_BUENA, GIRO_MAXIMO, GRAVEDAD, PASO, PATA, PUNTOS_MAXIMOS, TIRADAS, VELOCIDAD,
  anotar, corregir, crearCondiciones, desvio, mira, mover, pata, pulso, puntuar, simular, valorar, vientoA, volar, type Condiciones, type Cuerpo, type Jugada,
} from '../src/minijuegos/arco/reglas.ts';

const CALMA: Condiciones = { distancia: 40, viento: 0 };

/** Busca el centro como lo haría una persona: mira cuánto se desvía y corrige. */
function centrar(t: Condiciones, tirar: (giro: number, alza: number) => ReturnType<typeof volar>): [number, number] {
  let giro = 0, alza = 6;
  for (let i = 0; i < 60; i++) {
    const { x, y, corta } = desvio(tirar(giro, alza), t.distancia), grados = 180 / Math.PI / t.distancia;
    if (corta) { alza += 0.8; continue; }
    giro -= x * grados * 0.8;
    alza -= y * grados * 0.8;
  }
  return [giro, alza];
}
const apuntar = (t: Condiciones, tension = 0.85, aguante = 1.5): Jugada =>
  anotar(...centrar(t, (g, a) => simular(t, anotar(g, a, tension, aguante))), tension, aguante);

test('sin aire la flecha sigue la parábola de los libros, y el aire de verdad le quita un sexto a 40 m', () => {
  const vacio = { ...FLECHA, freno: 0, empuje: 1e-12, endereza: 0 }, a = 10 * Math.PI / 180, d = { x: 0, y: Math.sin(a), z: Math.cos(a) };
  let e: Cuerpo = { c: { x: 0, y: 0, z: 0 }, v: { x: 0, y: d.y * 40, z: d.z * 40 }, d, w: { x: 0, y: 0, z: 0 } };
  for (let i = 0; i < 240; i++) e = mover(e, PASO, () => 0, vacio);
  assert.ok(Math.abs(e.c.z - d.z * 40) < 1e-6 && Math.abs(e.c.y - (d.y * 40 - GRAVEDAD / 2)) < 1e-6);
  const v = volar(...centrar(CALMA, (g, n) => volar(g, n, 1, CALMA)), 1, CALMA).camino.at(-1)!.v, queda = Math.hypot(v.x, v.y, v.z) / VELOCIDAD;
  assert.ok(queda > 0.82 && queda < 0.9, `${queda}`);
});

test('reproduce la deriva publicada: flecha de Ortiz (2020), 70 m con 3 m/s de costado, unos 35 cm', () => {
  const f = { masa: 0.0142, largo: 0.625, radio: 0.00262, inercia: 6.98e-4, freno: 2.69, empuje: 40.2, endereza: 16.2 }, a = 4.4 * Math.PI / 180, d = { x: 0, y: Math.sin(a), z: Math.cos(a) };
  let e: Cuerpo = { c: { x: 0, y: 1.5, z: 0 }, v: { x: 0, y: d.y * 57.3, z: d.z * 57.3 }, d, w: { x: 0, y: 0, z: 0 } };
  while (e.c.z < 70) e = mover(e, PASO, () => 3, f);
  assert.ok(Math.abs(e.c.x - 0.35) < 0.04, `${e.c.x}`);
});

test('partir el paso no mueve el golpe ni un milímetro', () => {
  const t = { distancia: 50, viento: 4 }, [g, a] = centrar(t, (x, y) => volar(x, y, 0.8, t)), uno = volar(g, a, 0.8, t), fino = volar(g, a, 0.8, t, PASO / 8);
  assert.ok(Math.hypot(uno.dx - fino.dx, uno.dy - fino.dy) < 1e-3);
});

test('la flecha mira hacia donde va: sube, y al caer baja la punta', () => {
  const { camino } = volar(0, 12, 0.9, { distancia: 200, viento: 0 }), fin = camino.at(-1)!;
  assert.ok(camino[0]!.d.y > 0.2 && fin.d.y < -0.1);
  assert.ok(Math.abs(fin.d.y - fin.v.y / Math.hypot(fin.v.x, fin.v.y, fin.v.z)) < 0.05);
});

test('más lejos, o con menos fuerza, hay que apuntar más arriba', () => {
  const alza = (distancia: number, tension: number) => apuntar({ distancia, viento: 0 }, tension)[1];
  assert.ok(alza(50, 0.85) > alza(40, 0.85) + 150 && alza(40, 0.85) > alza(30, 0.85) + 150);
  assert.ok(alza(40, 0.7) > alza(40, 0.85) + 300);
});

test('el viento arrastra hacia su lado, más cuanto más sopla, y más a la flecha lenta', () => {
  const x = (viento: number, tension = 0.9) => { const [g, a] = centrar(CALMA, (n, m) => volar(n, m, tension, CALMA)); return volar(g, a, tension, { distancia: 40, viento }).dx; };
  assert.ok(x(1) > DIANA.anillo && x(2) > x(1) * 1.8 && Math.abs(x(2) + x(-2)) < 1e-6);
  assert.ok(x(1, 0.7) > x(1) * 1.3);
  assert.ok(vientoA(4, 3) > vientoA(2, 3) && vientoA(2, 3) === 3 && vientoA(0.2, 3) < 2);
});

test('el golpe se cuenta donde toca, no donde acaba el paso: subir un pelo la puntería sube un pelo el golpe', () => {
  const [g, a] = centrar(CALMA, (n, m) => volar(n, m, 0.85, CALMA)), tiros = Array.from({ length: 80 }, (_, i) => volar(g, a - 0.4 + i * 0.01, 0.85, CALMA));
  for (const [i, v] of tiros.entries()) {
    const { p } = v.camino.at(-1)!;
    assert.equal(v.donde, 'diana');
    // El último punto del camino, que es el que se dibuja, es el que puntúa: está en el plano del papel y a esa distancia del centro.
    assert.ok(Math.abs(p.z - 40 - (p.y - DIANA.y) * Math.tan(DIANA.inclina)) < 1e-9 && Math.abs((p.y - DIANA.y) / Math.cos(DIANA.inclina) - v.dy) < 1e-9 && p.x === v.dx);
    assert.equal(v.puntos, valorar(Math.hypot(v.dx, v.dy)));
    // Una centésima de grado son siete milímetros a cuarenta metros.
    if (i) assert.ok(v.dy > tiros[i - 1]!.dy && v.dy - tiros[i - 1]!.dy < 0.01);
  }
});

test('cada anillo vale cien y dentro se afina; la flecha que toca la raya se lleva el mejor', () => {
  assert.equal(valorar(0), PUNTOS_MAXIMOS);
  for (let n = 1; n <= 9; n++) {
    const raya = n * DIANA.anillo;
    assert.equal(Math.floor(valorar(raya + FLECHA.radio - 1e-6) / 100), 11 - n);
    assert.equal(Math.floor(valorar(raya + FLECHA.radio + 1e-6) / 100), 10 - n);
  }
  assert.equal(valorar(DIANA.radio + FLECHA.radio - 1e-6), 100);
  assert.equal(valorar(DIANA.radio + FLECHA.radio + 1e-6), 0);
  const todos = Array.from({ length: 500 }, (_, i) => valorar(i * 0.0012));
  assert.ok(todos.every((n, i) => !i || n <= todos[i - 1]!) && new Set(todos).size > 490);
});

test('fuera del papel están la paja y las patas del caballete, que no puntúan', () => {
  const [g, a] = centrar(CALMA, (n, m) => volar(n, m, 0.9, CALMA)), a0 = (x: number, y: number) => volar(g + x / 40 * 57.3, a + y / 40 * 57.3, 0.9, CALMA);
  assert.deepEqual([a0(0.65, 0).donde, a0(0.65, 0).puntos], ['paja', 0]);
  const v = a0(pata(0.45), -0.85);
  assert.ok(v.donde === 'madera' && Math.abs(Math.abs(v.dx) - pata(v.camino.at(-1)!.p.y)) < PATA + FLECHA.radio);
  assert.deepEqual([a0(0, -0.74).donde, a0(0.4, -0.74).donde], ['madera', 'madera']);
  assert.deepEqual([a0(pata(2.02), 0.735).donde, a0(0, 0.735).donde], ['madera', 'suelo']);
  assert.equal(a0(0, -0.95).donde, 'suelo');
  assert.equal(a0(2, 0).donde, 'suelo');
});

test('la mira es la línea del ojo a la punta: a 40 m casi coincide con el golpe; más cerca se apunta por debajo y más lejos por encima', () => {
  const y = (distancia: number) => { const t = { distancia, viento: 0 }, [g, a] = centrar(t, (n, m) => volar(n, m, 0.9, t)); return mira(g, a, distancia).y - DIANA.y; };
  assert.ok(Math.abs(y(40)) < 0.4 && y(30) < -1 && y(50) > 1.5, `${y(30)} ${y(40)} ${y(50)}`);
  // Un grado de mando mueve la mira un grado.
  assert.ok(Math.abs(mira(1, 5, 40).x - (40 + 0.7) * Math.tan(Math.PI / 180)) < 0.02);
  assert.ok(mira(0, 0, 0).y < ALTURA + 0.115);
});

test('el pulso se asienta en el primer segundo, y tiembla más a tope y al cansarse', () => {
  const vaiven = (de: number, a: number, tension: number) => { const n = Array.from({ length: 400 }, (_, i) => pulso(de + (a - de) * i / 400, tension).giro); return Math.max(...n) - Math.min(...n); };
  assert.ok(Math.abs(pulso(0, 0.85).giro) > Math.abs(pulso(3.5, 0.85).giro));
  assert.ok(vaiven(1, 4, 1) > vaiven(1, 4, 0.85) * 1.5 && vaiven(1, 4, 0.85) > vaiven(1, 4, 0.6) * 1.4);
  assert.ok(vaiven(8, 11, 0.85) > vaiven(1, 4, 0.85) * 1.4);
});

test('ninguna fuerza es siempre la mejor: con buen pulso conviene guardarse algo, y la floja se paga', () => {
  // El mismo error de dedo en todas: décima de grado y medio punto de fuerza, soltando entre 1 y 2,5 s.
  const media = (distancia: number, tension: number) => {
    const t = { distancia, viento: 2 }, [g, a] = centrar(t, (n, m) => volar(n, m, tension, t));
    let suma = 0;
    for (let i = 0; i < 300; i++) {
      const e = Math.sqrt(-2 * Math.log((i + 0.5) / 300)) * 0.1, f = i * 2.4;
      suma += simular(t, anotar(g + e * Math.cos(f), a + e * Math.sin(f), Math.min(1, tension + (i % 3 - 1) * 0.006), 1 + (i * 0.618 % 1) * 1.5)).puntos;
    }
    return suma / 300;
  };
  assert.ok(media(30, 0.8) > media(30, 1) + 10 && media(30, 0.8) > media(30, 0.55) + 40);
  assert.ok(media(50, 0.88) > media(50, 1) + 10 && media(50, 0.88) > media(50, 0.7) + 40);
});

test('el desvío dice cuánto y hacia dónde, también cuando no llega', () => {
  const [giro, alza, ...resto] = apuntar(CALMA), a = (dg: number, da: number) => desvio(simular(CALMA, [giro + dg * 100, alza + da * 100, ...resto]), 40);
  assert.ok(Math.abs(a(1, 0).x - 0.7) < 0.06 && Math.abs(a(1, 0).y) < 0.02);
  assert.ok(Math.abs(a(0, 0.5).y - 0.34) < 0.05 && Math.abs(a(0, 0.5).x) < 0.02);
  assert.ok(a(2.5, 0).x > 1.6 && a(2.5, 0).corta === 0);
  assert.ok(desvio(simular(CALMA, anotar(0, 5, 0.4, 0)), 40).corta > 10);
});

test('con cualquier semilla se llega casi al centro con los pasos del mando, con varias fuerzas y sin apurar los límites', () => {
  const vistas = new Set<string>();
  for (let semilla = 0; semilla < 300; semilla++) {
    const t = crearCondiciones(semilla), clave = JSON.stringify(t);
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    for (const tension of [0.75, 0.85, 1]) {
      const j = apuntar(t, tension), pares = [0, 1].flatMap(x => [0, 1].map(y => puntuar(semilla, [[Math.floor(j[0] / 2) * 2 + x * 2, Math.floor(j[1] / 2) * 2 + y * 2, j[2], j[3]]])));
      assert.ok(Math.max(...pares) >= PUNTOS_MAXIMOS - 25, `${clave} ${tension} ${pares}`);
      assert.ok(Math.abs(j[0]) < GIRO_MAXIMO * 60 && j[1] < ALZA_MAXIMA * 90, JSON.stringify(j));
    }
  }
  assert.equal(vistas.size, 42);
});

test('la misma semilla da siempre la misma distancia y el mismo viento', () => {
  assert.deepEqual(crearCondiciones(7), crearCondiciones(7));
  for (let s = 0; s < 400; s++) {
    const { distancia, viento } = crearCondiciones(s);
    assert.ok([30, 40, 50].includes(distancia) && Math.abs(viento) >= 1 && Math.abs(viento) <= 4 && Number.isInteger(viento * 2));
  }
});

test('vale la mejor de las tres tiradas, y se recalcula con la semilla', () => {
  const buena = apuntar(crearCondiciones(99)), mala = anotar(5, 0, 1, 0), floja: Jugada = [buena[0] + 30, ...buena.slice(1)] as Jugada, uno = (j: Jugada) => puntuar(99, [j]);
  assert.ok(uno(buena) > uno(floja) && uno(floja) > uno(mala) && uno(mala) === 0);
  for (const orden of [[buena, mala, floja], [floja, buena, mala], [mala, floja, buena]]) assert.equal(puntuar(99, orden), uno(buena));
  assert.equal(puntuar(99, []), 0);
  // Una cuarta no cuenta.
  assert.equal(puntuar(99, [...Array.from({ length: TIRADAS }, () => mala), buena]), 0);
  assert.equal(puntuar(99, JSON.parse(JSON.stringify([buena]))), uno(buena));
  assert.deepEqual(anotar(buena[0] / 100, buena[1] / 100, buena[2] / 1000, buena[3] / 1000), buena);
});

test('una jugada trucada no pasa de los límites ni rompe el recuento', () => {
  assert.deepEqual(anotar(999, -999, 50, -3), [300, -200, 1000, 0]);
  const puntos = puntuar(3, [[], [NaN, NaN, NaN, NaN], [1e9, 1e9, 1e9, 1e9, 1e9], [-1e9, 0, 0, Infinity]]);
  assert.ok(Number.isInteger(puntos) && puntos >= 0 && puntos <= PUNTOS_MAXIMOS);
  assert.ok(puntuar(3, Array(50).fill(apuntar(crearCondiciones(3)))) <= PUNTOS_MAXIMOS);
});

test('lo que dice que hay que mover cada mando lleva la flecha al centro', () => {
  for (const distancia of [30, 40, 50]) for (const [g, a] of [[0.5, 0.3], [-1.2, -0.4], [1.8, 1.5], [0, -1]] as const) {
    const t = { distancia, viento: 3 }, bien = apuntar(t), mal: Jugada = [bien[0] + g * 100, bien[1] + a * 100, bien[2], bien[3]], j = corregir(t, mal);
    assert.equal(j[2], mal[2]);
    assert.ok(simular(t, j).puntos >= 1080, `${distancia} ${g} ${a}: ${simular(t, j).puntos}`);
  }
  // Desde cualquier tiro, por corto o desviado que sea. Si con esa fuerza no se llega, propone la buena.
  for (const distancia of [30, 40, 50]) for (const viento of [-4, 4]) for (const g of [-300, 0, 300]) for (const a of [-200, 600, 2000]) for (const f of [400, 700, 1000]) {
    const t = { distancia, viento }, j = corregir(t, [g, a, f, 1500]);
    assert.ok(simular(t, j).puntos >= 1080 && (j[2] === f || (j[2] === FUERZA_BUENA * 1000 && f < 1000)), `${distancia} ${viento} ${g} ${a} ${f}: ${j}`);
  }
});

test('un tirón rápido no es repetible: 20 ms de más o de menos lo sacan del oro', () => {
  const [g, a] = centrar(CALMA, (x, y) => simular(CALMA, anotar(x, y, 1, 0.13))), rapido = [0.11, 0.15].map(s => simular(CALMA, anotar(g, a, 1, s)).puntos);
  const [gc, ac] = centrar(CALMA, (x, y) => simular(CALMA, anotar(x, y, 0.8, 1.5))), sereno = [1.48, 1.52].map(s => simular(CALMA, anotar(gc, ac, 0.8, s)).puntos);
  assert.ok(Math.max(...rapido) < 900 && Math.min(...sereno) > 1050, `${rapido} ${sereno}`);
});
