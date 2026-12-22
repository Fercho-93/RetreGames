import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ALZA_MAXIMA, CARAMBOLA, CHINA, CUERDAS, GARRUCHA, GIRO_MAXIMO, GLOBOS, GOMA, GRAVEDAD, HORQUETA, PASO, PUNTOS_MAXIMOS, TIRADAS, TRIGO,
  anclaEn, anotar, bordes, corregir, crearCondiciones, globoEn, ladeoDe, lanzar, pulso, puntuar, simular, velocidadDe,
  type Condiciones, type Globo, type Jugada, type Tela,
} from '../src/minijuegos/tirachinas/reglas.ts';

const quieto = (clase: Globo['clase'], fila: number, x: number): Globo => ({ clase, fila, x, hilo: 0.3, vaiven: 0, fase: 0 });
const VACIA: Condiciones = { viento: 0, globos: [], telas: [], paseo: { ancho: 0, ritmo: 1, fase: 1 } };
/** Fuera de todo: cae sin tocar nada. */
const nada = (t = 0) => anotar(-16, 32, 0.2, 0, t);

/** Apunta al centro descontando el pulso. Prueba varias fuerzas, por si una tela tapa, y varios momentos. */
function acertar(c: Condiciones, n: number, desde = 0, gastados = new Set<number>()): Jugada | null {
  for (const cuando of [0, 0.7, 1.6, 2.7, 3.9, 5.2]) for (const fuerza of [0.8, 1, 0.6, 0.45, 0.35]) {
    const bien = corregir(c, n, 0, 8, fuerza, desde + cuando), p = pulso(0.2, fuerza);
    if (!bien || bien.alza - p.alza > ALZA_MAXIMA) continue;
    const j = anotar(bien.giro - p.giro, bien.alza - p.alza, fuerza, 0.2, desde + cuando);
    if (simular(c, j, gastados).reventados.includes(n)) return j;
  }
  return null;
}

test('la goma es un muelle: la velocidad va con el estirón y tarda siempre lo mismo', () => {
  assert.ok(Math.abs(velocidadDe(1) - 27.2) < 0.05 && Math.abs(velocidadDe(0.5) * 2 - velocidadDe(1)) < 1e-9);
  assert.ok(Math.abs(GOMA - 0.0173) < 0.0002);
});

test('sin viento cae como dicen los libros, con algo de freno del aire', () => {
  const { camino } = lanzar(0, 5, 0.6, 0, VACIA), v = velocidadDe(0.6), a = 5 * Math.PI / 180, i = 100, t = i * PASO, p = camino[i]!;
  const y = HORQUETA.y + v * Math.sin(a) * t - GRAVEDAD * t * t / 2, z = HORQUETA.z + v * Math.cos(a) * t;
  assert.ok(Math.abs(p.y - y) < 0.06 && p.z < z && z - p.z < 0.35, `${p.y - y} ${z - p.z}`);
  assert.equal(p.x, 0);
});

test('el paso de tiempo no se nota: coincide al milímetro con una cuenta más fina', () => {
  const { camino } = lanzar(0, 20, 0.4, 0, VACIA), v = velocidadDe(0.4), paso = 0.001, a = 20 * Math.PI / 180;
  const cd = (r: number) => { const re = r * 0.016 / 1.5e-5; return 24 / re * (1 + 0.15 * re ** 0.687) + 0.42 / (1 + 42500 / re ** 1.16); };
  const k = (r: number) => 0.6 * cd(r) * Math.PI * CHINA ** 2 / 0.0045;
  let y = HORQUETA.y, z = HORQUETA.z, vy = v * Math.sin(a), vz = v * Math.cos(a);
  for (let i = 0; i < 700; i++) {
    const r = Math.hypot(vy, vz), my = vy - (GRAVEDAD + k(r) * r * vy) * paso / 2, mz = vz - k(r) * r * vz * paso / 2, m = Math.hypot(my, mz);
    y += my * paso; z += mz * paso; vy -= (GRAVEDAD + k(m) * m * my) * paso; vz -= k(m) * m * mz * paso;
  }
  const p = camino[0.7 / PASO]!;
  assert.ok(Math.abs(p.y - y) < 0.001 && Math.abs(p.z - z) < 0.001, `${p.y - y} ${p.z - z}`);
});

test('cada mando hace lo suyo y el viento empuja más a la china lenta', () => {
  const en = (giro: number, alza: number, fuerza: number, viento = 0) => lanzar(giro, alza, fuerza, 0, { ...VACIA, viento }).camino.find(p => p.z >= 8)!;
  assert.ok(en(0, 12, 0.6).y > en(0, 8, 0.6).y + 0.4 && en(0, 8, 0.9).y > en(0, 8, 0.6).y + 0.1);
  assert.ok(en(5, 8, 0.6).x > 0.5 && en(-5, 8, 0.6).x < -0.5);
  assert.ok(en(0, 14, 0.45, 3).x > en(0, 14, 1, 3).x * 1.6 && en(0, 14, 1, 3).x > 0.01);
  assert.ok(Math.abs(en(0, 14, 0.5, 3).x + en(0, 14, 0.5, -3).x) < 1e-9);
});

test('un globo cuelga como un péndulo de su largo y el viento lo ladea', () => {
  const c = { ...VACIA, globos: [{ ...quieto('mediano', 1, 0), vaiven: 0.1 }] }, a = (t: number) => ladeoDe(c, c.globos[0]!, t);
  let cruces = 0;
  for (let i = 1; i <= 60 * 240; i++) if (a((i - 1) / 240) < 0 && a(i / 240) >= 0) cruces++;
  // El centro del agua queda entre el centro del globo y su fondo.
  const periodo = 60 / cruces, segun = (l: number) => 2 * Math.PI * Math.sqrt(l / GRAVEDAD);
  assert.ok(periodo > segun(0.43) && periodo < segun(0.56), `${periodo}`);
  const ladea = (viento: number) => ladeoDe({ ...VACIA, viento }, quieto('mediano', 1, 0), 0);
  assert.ok(ladea(4) > 0.02 && ladea(4) < 0.2 && Math.abs(ladea(4) + ladea(-4)) < 1e-9);
});

test('ningún globo se escapa entre dos pasos y el roce cuenta como se ve', () => {
  const c = { ...VACIA, globos: [quieto('dorado', 2, 0)] }, q = globoEn(c, c.globos[0]!, 0), suma = GLOBOS.dorado.radio + CHINA;
  for (let f = 0.6; f <= 1; f += 0.02) {
    const { giro, alza } = corregir(c, 0, 0, 8, f, 0)!, lejos = (q.z - HORQUETA.z) * Math.PI / 180;
    for (const [parte, da] of [[0, true], [0.97, true], [-0.97, true], [1.03, false], [-1.03, false]] as const)
      assert.equal(lanzar(giro + parte * suma / lejos, alza, f, 0, c).reventados.length > 0, da, `${f} ${parte}`);
  }
});

test('la tela para la china en su borde, que se mece, y se puede pasar por encima', () => {
  const tela: Tela = { fila: 1, x: 0, ancho: 0.56, alto: 0.62, fase: 0 }, c: Condiciones = { ...VACIA, telas: [tela] }, fin = (giro: number, alza: number) => lanzar(giro, alza, 0.8, 0, c).sucesos.at(-1)!;
  assert.equal(fin(0, 9).tipo, 'tela');
  assert.equal(fin(0, 9).p.z, CUERDAS[1].z);
  assert.notEqual(fin(0, 14).tipo, 'tela');
  // Justo dentro y justo fuera de cada lado.
  const y = 2.2, [, , izquierda, derecha] = bordes(tela, 0, 0, 0, y);
  assert.ok(bordes(tela, 0, 0, derecha - 0.001, y).every(n => n > 0) && bordes(tela, 0, 0, derecha + 0.001, y)[3] < 0 && bordes(tela, 0, 0, -izquierda - 0.001, y)[2] < 0);
  assert.ok(Math.abs(izquierda + derecha - 0.56 - 2 * CHINA) < 1e-9);
  const xs = Array.from({ length: 100 }, (_, i) => bordes(tela, 3, i / 20, 0, y)[3]);
  assert.ok(Math.max(...xs) - Math.min(...xs) > 0.01);
});

test('lo que pasa de largo cae en el trigo', () => {
  const { tipo, p } = lanzar(0, 3, 0.9, 0, VACIA).sucesos[0]!;
  assert.equal(tipo, 'trigo');
  assert.ok(p.z >= TRIGO.z && p.y < TRIGO.alto);
});

test('una china puede con varios: suma la propina y pierde fuelle', () => {
  const uno = quieto('mediano', 1, 0), c: Condiciones = { ...VACIA, globos: [uno, { ...uno }] }, { alza } = corregir(c, 0, 0, 8, 0.8, 0)!;
  const { puntos, reventados, camino, sucesos } = lanzar(0, alza, 0.8, 0, c), libre = lanzar(0, alza, 0.8, 0, VACIA).camino, i = sucesos[0]!.i + 5;
  assert.deepEqual([...reventados].sort(), [0, 1]);
  assert.equal(puntos, 2 * GLOBOS.mediano.puntos + CARAMBOLA);
  assert.ok(camino[i + 1]!.z - camino[i]!.z < (libre[i + 1]!.z - libre[i]!.z) * 0.6);
});

test('los de la garrucha van y vienen sin salirse de los postes', () => {
  for (let semilla = 0; semilla < 60; semilla++) {
    const c = crearCondiciones(semilla);
    for (const g of c.globos.filter(o => o.fila === GARRUCHA)) {
      const xs = Array.from({ length: 200 }, (_, i) => globoEn(c, g, i / 10).x);
      assert.ok(Math.max(...xs) - Math.min(...xs) > 1.8);
      for (let t = 0; t < 20; t += 0.1) assert.ok(Math.abs(anclaEn(c, g, t)) + GLOBOS.movil.radio < CUERDAS[GARRUCHA].poste);
    }
  }
});

test('el pulso empeora con la goma y con la espera, y no hay truco: ni soltar de golpe ni aguantar un minuto lo quitan', () => {
  const vaiven = (fuerza: number, de: number) => { const a = Array.from({ length: 400 }, (_, i) => pulso(de + i / 200, fuerza).alza); return Math.max(...a) - Math.min(...a); };
  assert.ok(vaiven(0.3, 1) < vaiven(1, 1) * 0.4);
  assert.ok(vaiven(0.7, 6) > vaiven(0.7, 1) * 1.5 && vaiven(0.7, 300) > vaiven(0.7, 1) * 1.5);
  assert.deepEqual([anotar(0, 8, 1, 61, 0)[3], anotar(0, 8, 1, 300, 0)[3]], [61000, 300000]);
  // Un tirón de una décima no sale siempre igual; medio segundo después ya se ha asentado.
  const cambia = (s: number) => Math.max(...[0.03, 0.06].map(d => Math.hypot(pulso(s + d, 0.8).giro - pulso(s, 0.8).giro, pulso(s + d, 0.8).alza - pulso(s, 0.8).alza)));
  assert.ok(cambia(0.1) > 0.7 && cambia(0.7) < 0.12, `${cambia(0.1)} ${cambia(0.7)}`);
});

test('con cualquier semilla se puede dar a todos los globos y nada se pisa, se meza como se meza', () => {
  for (let semilla = 0; semilla < 150; semilla++) {
    const c = crearCondiciones(semilla), radio = (g: Globo) => GLOBOS[g.clase].radio;
    assert.equal(c.globos.length, 9);
    c.globos.forEach((g, n) => {
      const j = acertar(c, n);
      assert.ok(j, `${semilla} ${g.clase} ${n}`);
      assert.ok(Math.abs(j[0]) < GIRO_MAXIMO * 100 && j[1] < ALZA_MAXIMA * 100);
    });
    for (let t = 0; t < 12; t += 0.37) {
      const sitios = c.globos.map(g => globoEn(c, g, t));
      c.globos.forEach((a, i) => {
        const p = sitios[i]!;
        c.globos.forEach((b, j) => { if (j > i && a.fila === b.fila) assert.ok(Math.hypot(p.x - sitios[j]!.x, p.y - sitios[j]!.y) > radio(a) + radio(b), `${semilla} ${i} ${j}`); });
        for (const tela of c.telas) if (tela.fila === a.fila) { const [, , izquierda, derecha] = bordes(tela, c.viento, t, p.x, p.y); assert.ok(Math.min(izquierda, derecha) < -radio(a), `${semilla} tela ${i}`); }
      });
    }
  }
});

test('las cinco se suman, lo reventado no vuelve y la última vale el doble', () => {
  const c = crearCondiciones(8), por = (clase: Globo['clase']) => c.globos.findIndex(g => g.clase === clase), uno = (j: Jugada) => simular(c, j).puntos;
  const dorado = acertar(c, por('dorado'))!, luego = dorado[4] / 1000 + 4, grande = acertar(c, por('grande'), luego)!, otra = acertar(c, por('dorado'), luego)!, alFinal = acertar(c, por('dorado'), 20)!;
  assert.equal(uno(nada()), 0);
  assert.equal(puntuar(8, [dorado, grande]), uno(dorado) + uno(grande));
  assert.equal(puntuar(8, [dorado, otra]), uno(dorado));
  assert.equal(puntuar(8, [...[0, 4, 8, 12].map(nada), alFinal]), 2 * uno(alFinal));
  assert.equal(puntuar(8, [...[0, 4, 8, 12, 16].map(nada), alFinal]), 0);
  assert.equal(puntuar(8, []), 0);
});

test('no sale una china mientras vuela la anterior', () => {
  const c = crearCondiciones(8), n = c.globos.findIndex(g => g.clase === 'grande'), vuela = (simular(c, nada()).camino.length - 1) * PASO, tarde = acertar(c, n, vuela + 0.01)!;
  assert.ok(vuela > 0.5);
  assert.equal(puntuar(8, [nada(), tarde]), simular(c, tarde).puntos);
  const antes = acertar(c, n, 1)!;
  assert.equal(puntuar(8, [nada(antes[4] / 1000 - 0.1), antes]), 0);
});

test('el techo se alcanza: dos carambolas con la garrucha, los pequeños y el dorado', () => {
  for (const semilla of [1, 2, 3]) {
    const c = crearCondiciones(semilla);
    /** Espera a que ese mediano y ese de la garrucha queden en línea. */
    const carambola = (n: number, movil: number, t: number, gastados: Set<number>): Jugada | null => {
      for (let cuando = t; cuando < t + 25; cuando += 0.1) for (const fuerza of [0.85, 1, 0.7]) {
        const p = pulso(0.2, fuerza), m = corregir(c, n, 0, 8, fuerza, cuando)!;
        for (const mas of [0, 0.7, -0.7]) { const j = anotar(m.giro - p.giro, m.alza + mas - p.alza, fuerza, 0.2, cuando), v = simular(c, j, gastados); if (v.puntos === 80 && v.reventados.includes(movil)) return j; }
      }
      return null;
    };
    const total = [[7, 8], [8, 7]].map(([uno, otro]) => {
      const gastados = new Set<number>(), jugadas: Jugada[] = [], luego = () => jugadas.length ? jugadas.at(-1)![4] / 1000 + 4 : 0;
      for (const cual of [() => carambola(2, uno!, 0, gastados), ...[4, 5, 6].map(n => () => acertar(c, n, luego(), gastados)), () => carambola(3, otro!, luego(), gastados)]) {
        const j = cual();
        if (!j) return 0;
        for (const n of simular(c, j, gastados).reventados) gastados.add(n);
        jugadas.push(j);
      }
      return puntuar(semilla, jugadas);
    });
    assert.equal(Math.max(...total), PUNTOS_MAXIMOS, `${semilla} ${total}`);
  }
});

test('una jugada trucada no pasa de los límites ni rompe el recuento', () => {
  const puntos = puntuar(3, [[], [NaN, NaN, NaN], [1e9, 1e9, 1e9, 1e9, 1e9], [-1e9, 0, 0, Infinity, NaN]]);
  assert.ok(Number.isInteger(puntos) && puntos >= 0 && puntos <= PUNTOS_MAXIMOS);
  assert.deepEqual(crearCondiciones(7), crearCondiciones(7));
  assert.equal(TIRADAS, 5);
});
