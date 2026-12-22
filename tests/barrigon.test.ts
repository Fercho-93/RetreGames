import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BARRIGA_ALTO, DISPAROS, GIRO_MAXIMO, GRAVEDAD, INCLINACION_MAXIMA, MS_POR_DISPARO, PASO, PUNTOS_MAXIMOS, SALIDA, TIROS_POR_TANDA,
  avanzar, crearTandas, lanzar, posicionBarriga, puntuar, simular, tandaDe, type Jugada, type Punto, type Tanda,
} from '../src/minijuegos/barrigon/reglas.ts';

const CALMA: Punto = { x: 0, y: 0, z: 0 };
const tanda = (cambios: Partial<Tanda> = {}): Tanda =>
  ({ distancia: 8, viento: CALMA, vaiven: 0, periodo: 4, salto: 0, cadaSalto: 3, pulso: 0, ...cambios });

/** Busca el tiro al ombligo corrigiendo como lo haría una persona: mira cuánto se desvía y ajusta. */
function apuntar(t: Tanda, tension: number, ms = 900): Jugada {
  let giro = 0, inclinacion = 12;
  const hacer = (): Jugada => [ms, Math.round(giro * 100), Math.round(inclinacion * 100), tension, 0];
  for (let i = 0; i < 40; i++) {
    const { dx, dy, corto } = simular(t, hacer()).impacto;
    const grados = 180 / Math.PI / t.distancia;
    giro -= dx * grados * 0.7;
    inclinacion += corto ? 1 : -dy * grados * 0.7;
  }
  return hacer();
}

test('sin aire, la trayectoria es la parábola de los libros', () => {
  let e = lanzar(0, 30, 0.8);
  const v = e.v;
  for (let i = 0; i < 240; i++) e = avanzar(e, CALMA, PASO, 0);
  assert.ok(Math.abs(e.p.z - v.z) < 1e-9);
  assert.ok(Math.abs(e.p.y - (SALIDA.y + v.y - GRAVEDAD / 2)) < 1e-9);
});

test('con aire, afinar el paso ocho veces no mueve el tiro ni un milímetro', () => {
  const vuelo = (dt: number) => {
    let e = lanzar(5, 25, 1);
    for (let i = 0; i < Math.round(1 / dt); i++) e = avanzar(e, { x: 3, y: 0, z: -1 }, dt);
    return e.p;
  };
  const a = vuelo(PASO), b = vuelo(PASO / 8);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.001);
});

test('cada factor empuja hacia donde debe', () => {
  const en1s = (tension: number, inclinacion: number, viento: Punto) => {
    let e = lanzar(0, inclinacion, tension);
    for (let i = 0; i < 240; i++) e = avanzar(e, viento);
    return e.p;
  };
  const base = en1s(0.8, 20, CALMA);
  assert.ok(en1s(1, 20, CALMA).z > base.z, 'más fuerza, más lejos');
  assert.ok(en1s(0.8, 30, CALMA).y > base.y, 'más inclinación, más alto');
  assert.ok(en1s(0.8, 20, { x: 2, y: 0, z: 0 }).x > 0.2, 'el viento de lado arrastra');
  assert.ok(en1s(0.8, 20, { x: 0, y: 0, z: -2 }).z < base.z, 'el viento en contra frena');
});

test('con cualquier semilla se puede clavar el ombligo en los nueve tiros, a tope y al 90 %', () => {
  for (let s = 0; s < 300; s++) {
    const tandas = crearTandas(s);
    for (const tension of [1000, 900]) {
      const jugadas = Array.from({ length: DISPAROS }, (_, i) => apuntar(tandas[tandaDe(i)]!, tension, 900 + i * 300));
      for (const [, giro, inclinacion] of jugadas) {
        assert.ok(Math.abs(giro) < GIRO_MAXIMO * 100 && inclinacion > 0 && inclinacion < INCLINACION_MAXIMA * 100);
      }
      assert.equal(puntuar(s, jugadas), PUNTOS_MAXIMOS, `semilla ${s}, tensión ${tension}`);
    }
  }
});

test('tipos de impacto: barriga, corto, flojo, por encima y tarde', () => {
  const t = tanda();
  const [ms, giro, inclinacion, tension] = apuntar(t, 900);
  const tiro = (g: number, i: number, f: number, m = ms) => simular(t, [m, g, i, f, 0]).impacto;
  assert.equal(tiro(giro, inclinacion, tension).tipo, 'ombligo');
  const cerca = tiro(giro + 100, inclinacion, tension), lejos = tiro(giro + 220, inclinacion, tension);
  assert.equal(cerca.tipo, 'barriga');
  assert.ok(cerca.puntos > lejos.puntos && lejos.puntos > 0);
  const corto = tiro(0, 500, 400);
  assert.equal(corto.tipo, 'suelo');
  assert.ok(corto.corto > 1);
  const alto = tiro(0, 2500, 1000);
  assert.equal(alto.tipo, 'pared');
  assert.ok(alto.dy > 1 && alto.corto === 0);
  assert.equal(tiro(giro, inclinacion, tension, MS_POR_DISPARO).tipo, 'tarde');
});

test('si llega sin fuerza, la ventosa rebota, da la mitad y acaba en el suelo', () => {
  const t = tanda({ distancia: 6 });
  let visto = false;
  for (let i = 2500; i <= 4500 && !visto; i += 10) {
    const v = simular(t, [900, 0, i, 500, 0]);
    if (v.impacto.tipo !== 'rebote') continue;
    visto = true;
    assert.equal(v.pegado, null);
    assert.ok(v.impacto.puntos > 0 && v.impacto.puntos <= 75);
    assert.ok(v.camino.at(-1)!.p.y < 0.05);
  }
  assert.ok(visto);
});

test('nunca atraviesa el cuerpo ni sale de la sala', () => {
  for (let s = 0; s < 60; s++) {
    for (const t of crearTandas(s)) {
      for (const f of [300, 600, 1000]) {
        for (const { p } of simular(t, [1500, (s % 20) * 100 - 1000, (s * 73) % 4500, f, 4000]).camino) {
          assert.ok(p.y > -0.01 && p.z < 15.6 && Math.abs(p.x) < 1.95);
        }
      }
    }
  }
});

test('el salto respeta la gravedad y cada tiro empieza en el centro', () => {
  const t = tanda({ salto: 0.3, vaiven: 0.4 });
  assert.deepEqual(posicionBarriga(t, 0), { x: 0, y: BARRIGA_ALTO, z: 8.545 });
  const alturas = Array.from({ length: 3000 }, (_, ms) => posicionBarriga(t, ms).y - BARRIGA_ALTO);
  assert.ok(Math.abs(Math.max(...alturas) - 0.3) < 0.001);
  assert.ok(Math.min(...alturas) >= 0);
});

test('la misma semilla da las mismas condiciones, y no cambian dentro de la tanda', () => {
  assert.deepEqual(crearTandas(7), crearTandas(7));
  assert.notDeepEqual(crearTandas(7), crearTandas(8));
  assert.equal(tandaDe(0), tandaDe(TIROS_POR_TANDA - 1));
});

test('una jugada trucada no pasa de la fuerza máxima', () => {
  const t = tanda();
  assert.deepEqual(simular(t, [0, 0, 1000, 99999, 0]).impacto, simular(t, [0, 0, 1000, 1000, 0]).impacto);
});
