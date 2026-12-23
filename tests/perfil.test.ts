import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AGUJAS, ANCHO, CLARO, COLUMNAS, PASO, PUNTOS_MAXIMOS, SIERRAS_QUE_CUENTAN, TECHO, completar, crearPrograma, deUnaRaya, distancia, peor, puntuar, valorar, type Sierra,
} from '../src/minijuegos/perfil/reglas.ts';
import { crearAzar } from '../src/nucleo/azar.ts';

const SEMILLAS = Array.from({ length: 40 }, (_, i) => i * 7919), dentro = (y: number) => Math.max(0, Math.min(TECHO, y));
const columnas = (f: (x: number) => number) => Array.from({ length: COLUMNAS }, (_, i) => dentro(f(i * PASO)));
/** Quien recuerda cada aguja y cada collado con `error` metros de más o de menos, y olvida las que no le caben. */
function recuerda({ linea, agujas, collados }: Sierra, azar: () => number, error: number, caben: number): number[] {
  const yerra = () => (azar() + azar() - 1) * 2 * error, puntos = [{ x: 0, y: linea[0]! }, ...agujas.slice(0, caben).flatMap((a, i) => collados[i] ? [a, collados[i]!] : [a]).map(p => ({ x: p.x + yerra() * 0.7, y: p.y + yerra() })), { x: ANCHO, y: linea.at(-1)! }].sort((a, b) => a.x - b.x);
  return columnas(x => { const i = Math.max(1, puntos.findIndex(p => p.x >= x)), a = puntos[i - 1]!, b = puntos[i]!; return a.y + (b.y - a.y) * Math.max(0, Math.min(1, (x - a.x) / Math.max(1, b.x - a.x))); });
}

test('la misma semilla da las mismas sierras, con sus agujas bien separadas', () => {
  for (const s of SEMILLAS) {
    const p = crearPrograma(s);
    assert.deepEqual(p, crearPrograma(s));
    assert.deepEqual(p.map(x => x.agujas.length), AGUJAS);
    for (const { linea, agujas, collados } of p) {
      assert.equal(linea.length, COLUMNAS);
      assert.ok(linea.every(y => y >= 0 && y <= TECHO));
      assert.equal(collados.length, agujas.length - 1);
      agujas.forEach((a, i) => {
        if (!i) return;
        assert.ok(a.x > collados[i - 1]!.x && collados[i - 1]!.x > agujas[i - 1]!.x);
        assert.ok(a.y > collados[i - 1]!.y);
        assert.ok(Math.abs(a.y - agujas[i - 1]!.y) >= 55);
      });
    }
  }
  assert.ok(CLARO < ANCHO / 2);
});

test('clavarla da cien y lo que se dibuja sin haberla visto, casi nada', () => {
  for (const s of SEMILLAS) {
    const p = crearPrograma(s), calco = p.slice(1).map(x => x.linea);
    assert.equal(puntuar(s, calco), PUNTOS_MAXIMOS);
    for (const { linea } of p) {
      const medio = [...linea].sort((a, b) => a - b)[COLUMNAS >> 1]!;
      assert.equal(valorar(linea, columnas(() => medio)), 0);
      assert.equal(valorar(linea, columnas(() => 300)), 0);
      assert.ok(valorar(linea, columnas(x => 90 + 380 * Math.sin(x / ANCHO * Math.PI) ** 0.7)) <= 26);
      // Un garabato que pasa por todas partes.
      assert.ok(valorar(linea, columnas(x => x / PASO % 2 * TECHO)) <= 30);
      assert.ok(deUnaRaya(linea) > 40);
    }
  }
});

test('cuanto más lejos, menos puntos, y da igual de una a otra que al revés', () => {
  for (const s of SEMILLAS) for (const { linea } of crearPrograma(s)) {
    const corrida = (d: number) => valorar(linea, columnas(x => linea[Math.max(0, Math.min(COLUMNAS - 1, x / PASO + d))]!));
    assert.equal(corrida(0), 100);
    assert.ok(corrida(2) > corrida(6) && corrida(6) > corrida(14) && corrida(-2) > corrida(-14));
    const otra = columnas(x => linea[COLUMNAS - 1 - x / PASO]!);
    assert.equal(distancia(linea, otra), distancia(otra, linea));
  }
});

test('hay sitio para mejorar: cada jugador le saca una buena ventaja al anterior', () => {
  const media = (error: number, caben: number) => { const azar = crearAzar(5); return SEMILLAS.reduce((t, s) => t + puntuar(s, crearPrograma(s).slice(1).map(x => recuerda(x, azar, error, caben))), 0) / SEMILLAS.length; };
  const escalera = [media(120, 3), media(80, 4), media(45, 5), media(20, 7)];
  escalera.forEach((m, i) => assert.ok(!i || m > escalera[i - 1]! + 45, escalera.map(Math.round).join(' ')));
  assert.ok(escalera[0]! < PUNTOS_MAXIMOS * 0.35 && escalera[3]! < PUNTOS_MAXIMOS * 0.95, escalera.map(Math.round).join(' '));
});

test('una jugada trucada o a medias no cuela ni rompe nada', () => {
  for (const s of SEMILLAS) {
    const [, a, b] = crearPrograma(s) as [Sierra, Sierra, Sierra], mala = (y: number) => a.linea.map((z, i) => i === 90 ? y : z);
    for (const y of [NaN, Infinity, -Infinity, -1, TECHO + 1]) assert.equal(puntuar(s, [mala(y)]), 0);
    assert.equal(puntuar(s, []), 0);
    assert.equal(puntuar(s, [[], b.linea]), 100);
    assert.equal(puntuar(s, [a.linea.slice(1), [...b.linea, 0]]), 0);
    // Las de más no suman.
    assert.equal(puntuar(s, [...Array(SIERRAS_QUE_CUENTAN).fill([]), a.linea, b.linea]), 0);
  }
});

test('lo que falta por dibujar se une en línea recta', () => {
  const d: (number | null)[] = Array(COLUMNAS).fill(null);
  assert.deepEqual(completar(d), []);
  d[50] = 100; d[60] = 200;
  const l = completar(d);
  assert.equal(l.length, COLUMNAS);
  assert.deepEqual([l[0], l[50], l[55], l[60], l[200]], [100, 100, 150, 200, 200]);
});

test('dice qué aguja falla, cuánto y hacia dónde', () => {
  for (const s of SEMILLAS) for (const sierra of crearPrograma(s)) {
    const { linea, agujas } = sierra, tapa = (i: number, y: (x: number) => number) => { const a = i ? sierra.collados[i - 1]!.x : 0, b = sierra.collados[i]?.x ?? ANCHO; return columnas(x => x > a && x < b ? y(x) : linea[x / PASO]!); };
    assert.ok(Math.abs(peor(sierra, linea).metros) < 1);
    const ultima = agujas.length - 1, baja = peor(sierra, tapa(ultima, x => linea[x / PASO]! * 0.75));
    assert.equal(baja.aguja, ultima + 1);
    assert.ok(baja.metros < 0 && ['alta', 'falta'].includes(baja.tipo));
    // Un dibujo cualquiera también tiene su explicación, dentro de la sierra.
    for (const f of [peor(sierra, columnas(() => 0)), peor(sierra, columnas(x => x / PASO % 2 * TECHO)), peor(sierra, [...linea].reverse())]) for (const p of [f.era, f.es]) assert.ok(p.x >= 0 && p.x <= ANCHO && p.y >= 0 && p.y <= TECHO);
  }
});
