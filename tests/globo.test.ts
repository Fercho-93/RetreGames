import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ABRE, AIRE, AROS, FLOJO, GIRO, GOMA, GRADO, IDEAL, LLENO, MILI, MUESTRAS, MUNDO, PACA, PASO, POR_ARO, PUNTOS_MAXIMOS, RADIO_ARO, VACIO,
  chorro, crearCondiciones, cuentas, flota, masa, paso, peso, presion, puntosDe, puntuar, queda, radio, salir, seguir, volar,
  type Condiciones, type Vuelo,
} from '../src/minijuegos/globo/reglas.ts';

const cerca = (a: number, b: number, margen: number, que = '') => assert.ok(Math.abs(a - b) <= margen, `${que} ${a} no es ${b}`);
const calmo = (c: Condiciones): Condiciones => ({ ...c, viento: 0, aros: [], paca: 9 });

/** Vuela solo: va a la entrada y a la salida de cada aro y luego a la paca. `fallo`: lo que se desvía de cada centro. */
function pilotar(c: Condiciones, prisa: number, fallo = 0, cuantos = AROS): { g: Vuelo; j: number[] } {
  const g = salir(c), j: number[] = [], pasos = c.aros.slice(0, cuantos).flatMap((o, i) => {
    const a = c.aros[i - 1] ?? { x: c.sale, y: 0.14 }, s = Math.sign((o.x - a.x) * o.nx + (o.y - a.y) * o.ny) || 1, f = fallo * (i % 2 ? 1 : -1), x = o.x - o.ny * f, y = o.y + o.nx * f;
    return [[x - o.nx * s * 0.16, y - o.ny * s * 0.16, 0.08], [x + o.nx * s * 0.1, y + o.ny * s * 0.1, 0.07]] as const;
  });
  let i = 0;
  while (!g.fin && j.length < MUESTRAS * 2) {
    const p = pasos[i], alto = PACA.alto + radio(g.v), encima = Math.abs(g.x - c.paca) < 0.08;
    const dx = (p ? p[0] : c.paca) - g.x, dy = (p ? p[1] : encima ? alto - 0.05 : Math.max(alto + 0.2, Math.min(g.y, alto + 0.5))) - g.y, d = Math.hypot(dx, dy) || 1;
    if (p && d < p[2]) { i++; continue; }
    const v = Math.min(prisa, 2.6 * d), ax = (dx / d * v - g.vx) / 0.22, ay = (dy / d * v - g.vy) / 0.22, fx = masa(g.v) * ax, fy = Math.max(0.15 * peso(g.v), masa(g.v) * ay + peso(g.v));
    const giro = Math.max(-GIRO, Math.min(GIRO, Math.atan2(fx, fy) * 180 / Math.PI)), mm = !p && g.posado === 'paca' ? 0 : Math.min(ABRE, Math.sqrt(Math.hypot(fx, fy) / chorro(g.v, 1).empuja || 0));
    j.push(Math.round(giro * GRADO), Math.round(mm * MILI));
    seguir(c, g, j.at(-2)!, j.at(-1)!);
  }
  return { g, j };
}

test('la goma pesa casi 3 g, y la presión sube, cede y vuelve a subir', () => {
  cerca(GOMA, 0.00286, 0.00002);
  assert.equal(presion(VACIO * 0.9), 0);
  const v = (veces: number) => VACIO * veces ** 3;
  // El pico de un globo de goma cae al estirarlo sobre 1,4 veces.
  assert.ok(presion(v(1.4)) > presion(v(1.1)) && presion(v(1.4)) > presion(v(2)));
  assert.ok(presion(v(2.6)) < presion(v(5)));
  for (let n = 0.05; n <= 1; n += 0.05) assert.ok(presion(VACIO + n * (LLENO - VACIO)) > 2000 && presion(VACIO + n * (LLENO - VACIO)) < 3000);
});

test('el chorro empuja lo que da la cantidad de movimiento, y gasta lo que sale', () => {
  const { sale, empuja } = chorro(LLENO, 3), rapido = Math.sqrt(2 * presion(LLENO) / AIRE);
  cerca(empuja, AIRE * sale * rapido, 1e-12);
  cerca(chorro(LLENO, 6).empuja / empuja, 4, 1e-9);
  const c = calmo(crearCondiciones(1)), g = salir(c); g.y = 1;
  for (let i = 0; i < 240; i++) paso(c, g, 0, 3);
  cerca((LLENO - g.v) / sale, 1, 0.01);
});

test('en la raya se queda quieto en el aire, y cayendo no pasa de su velocidad límite', () => {
  const c = calmo(crearCondiciones(1));
  for (const v of [LLENO, 0.006, 0.002]) {
    cerca(chorro(v, flota(v)).empuja, peso(v), 1e-9);
    const g = salir(c); g.x = 0; g.y = 1; g.v = v;
    for (let i = 0; i < 480; i++) paso(c, g, 0, flota(g.v));
    cerca(g.y, 1, 1e-3, 'sube o baja');
    // Con la boca cerrada: peso = roce.
    const limite = Math.sqrt(2 * peso(v) / (AIRE * 0.47 * Math.PI * radio(v) ** 2)), k = salir(c);
    k.y = 1.6; k.v = v; k.vy = -limite;
    for (let i = 0; i < 120; i++) paso(c, k, 0, 0);
    cerca(k.vy, -limite, limite * 1e-6, 'límite');
  }
});

test('el viento se lo lleva hasta ir como él, y más despacio cerca del suelo', () => {
  const c = { ...calmo(crearCondiciones(1)), viento: 0.3 }, g = salir(c); g.x = -0.6; g.y = 1.2; g.vx = 0.3;
  for (let i = 0; i < 480; i++) paso(c, g, 0, flota(g.v));
  cerca(g.vx, 0.3, 0.003);
});

test('partir el paso no cambia el vuelo', () => {
  const c = { ...crearCondiciones(3), aros: [], paca: 9 }, g = salir(c), fino = salir(c);
  for (let i = 0; i < 180; i++) {
    const giro = 25 * Math.sin(i / 20) * -Math.sign(c.sale), mm = 3.2 + 0.4 * Math.sin(i / 13);
    for (let k = 0; k < 4; k++) paso(c, g, giro, mm);
    for (let k = 0; k < 64; k++) paso(c, fino, giro, mm, PASO / 16);
  }
  assert.ok(Math.hypot(g.x - fino.x, g.y - fino.y) < 0.006, `${Math.hypot(g.x - fino.x, g.y - fino.y)}`);
  cerca(g.v, fino.v, LLENO * 1e-4);
});

test('las mismas condiciones para la misma semilla, y siempre se pueden volar', () => {
  assert.deepEqual(crearCondiciones(7), crearCondiciones(7));
  assert.notDeepEqual(crearCondiciones(7), crearCondiciones(8));
  for (let s = 0; s < 1500; s++) {
    const { aros, paca, viento, sale } = crearCondiciones(s);
    assert.equal(aros.length, AROS);
    assert.ok(Math.abs(viento) >= 0.1 && Math.abs(viento) <= 0.35 && Math.abs(paca) + PACA.ancho / 2 < MUNDO.ancho / 2 && Math.abs(paca - sale) > 0.6);
    aros.forEach((o, i) => {
      cerca(Math.hypot(o.nx, o.ny), 1, 1e-9);
      assert.ok(Math.abs(o.x) + RADIO_ARO < MUNDO.ancho / 2 && o.y - RADIO_ARO > PACA.alto && o.y + RADIO_ARO < MUNDO.alto);
      for (const q of aros.slice(0, i)) assert.ok(Math.hypot(o.x - q.x, o.y - q.y) > 2 * RADIO_ARO);
    });
  }
  const t = performance.now(); crearCondiciones(987654321);
  assert.ok(performance.now() - t < 50);
});

test('en cualquier semilla se pasan los cinco aros y se posa; volar mejor da más, y del todo casi no llega nadie', () => {
  const media = (prisa: number, fallo: number, aros?: number) => {
    let s = 0; for (let k = 0; k < 40; k++) s += puntosDe(pilotar(crearCondiciones(k), prisa, fallo, aros).g) / 40; return s;
  };
  for (let k = 0; k < 40; k++) {
    const { g, j } = pilotar(crearCondiciones(k), 0.7), { aros, centro, aire } = cuentas(g);
    assert.ok(aros > 0.93 * AROS * POR_ARO && centro > 0.4 && aire > 0.3, `semilla ${k}: ${aros} ${centro} ${aire}`);
    assert.equal(puntuar(k, [j]), puntosDe(g));
  }
  const fino = media(0.7, 0), torcido = media(0.7, 0.07), lento = media(0.25, 0), dos = media(0.7, 0, 2);
  assert.ok(fino > torcido + 40 && fino > lento + 60 && fino > dos + 300, `${fino} ${torcido} ${lento} ${dos}`);
  assert.ok(fino < PUNTOS_MAXIMOS);
});

test('el aro da más cuanto más al centro, sin saltos y en los dos sentidos', () => {
  const c = { ...calmo(crearCondiciones(1)), aros: [{ x: 0, y: 1, nx: 1, ny: 0 }] };
  const da = (d: number, hacia = 1) => { const g = salir(c); g.x = -0.01 * hacia; g.y = 1 + d; g.vx = hacia; for (let i = 0; i < 8; i++) paso(c, g, 0, flota(g.v)); return g.vale[0]!; };
  cerca(da(0), POR_ARO, 0.01);
  for (let d = 0; d < 0.25; d += 0.005) assert.ok(da(d) >= da(d + 0.005) && da(d) - da(d + 0.005) < 6);
  cerca(da(0.1), 75, 0.5); cerca(da(0.1, -1), 75, 0.5);
  assert.equal(da(0.21), 0);
});

test('la paca multiplica los aros: por el centro, por el aire, y nada si no se posa', () => {
  const g = { ...salir(crearCondiciones(1)), vale: Array<number>(AROS).fill(POR_ARO), fin: true }, con = (centro: number | null, q: number) => puntosDe({ ...g, centro, v: VACIO + q * (LLENO - VACIO) });
  assert.equal(con(null, 1), 500);
  assert.equal(con(0, IDEAL), PUNTOS_MAXIMOS);
  assert.equal(con(0, 1), PUNTOS_MAXIMOS);
  assert.equal(con(0, 0), 750);
  assert.equal(con(PACA.ancho / 2, 0), 500);
});

test('no hacer nada no da nada, y vaciarlo sin mirar casi nada', () => {
  for (let s = 0; s < 60; s++) {
    assert.equal(puntuar(s, []), 0);
    assert.equal(puntuar(s, [[], [], []]), 0);
    assert.equal(puntuar(s, [Array(MUESTRAS * 2).fill(0)]), 0);
  }
  let s = 0; for (let k = 0; k < 200; k++) s += puntuar(k, [Array.from({ length: MUESTRAS * 2 }, (_, i) => i % 2 ? 500 : 0)]) / 200;
  assert.ok(s < 120, `a tope y recto: ${s}`);
});

test('cuenta la mejor de tres, y una jugada trucada no rompe nada', () => {
  const { j, g } = pilotar(crearCondiciones(5), 0.6), bien = puntosDe(g);
  assert.equal(puntuar(5, [[], j, []]), bien);
  assert.equal(puntuar(5, [[], [], [], j]), 0);
  const raras = [[NaN, NaN, Infinity, -Infinity], Array(1e5).fill(1e300), Array(MUESTRAS * 3).fill(-1e9), ['a', null, {}, undefined], null, 7, 'hola', [300]] as unknown as number[][];
  for (const r of raras) { const n = puntuar(5, [r]); assert.ok(Number.isInteger(n) && n >= 0 && n <= PUNTOS_MAXIMOS, `${n}`); }
  assert.equal(puntuar(5, null as unknown as number[][]), 0);
  // Se acaba siempre, y el globo no se sale nunca de su sitio.
  for (let k = 0; k < 60; k++) {
    const c = crearCondiciones(k), v = volar(c, Array.from({ length: MUESTRAS * 2 }, (_, i) => i % 2 ? 260 + 240 * Math.sin(i * k) : 150 * Math.sin(i / 90 + k)));
    assert.ok(v.fin && Math.abs(v.x) < MUNDO.ancho / 2 && v.y > 0 && v.y < MUNDO.alto + 0.1 && queda(v.v) >= 0 && radio(v.v) >= FLOJO - 1e-9);
  }
});
