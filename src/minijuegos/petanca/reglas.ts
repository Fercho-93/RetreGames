import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras y deterministas: con la semilla y las jugadas se recalculan los puntos en cualquier sitio.
// Metros, segundos y grados. x: derecha · y: arriba · z: hacia el fondo, con el círculo de lanzamiento en 0.

export interface Punto { x: number; y: number; z: number }
/** Por el suelo. */
export interface Plano { x: number; z: number }
/** `p`, `v`: el centro de la bola. `g`: lo que corre su superficie por el giro; rodando sin patinar es igual que `v`. `b`: el boliche. */
export interface Estado { p: Punto; v: Punto; g: Plano; b: Plano }
/** Clavada en el suelo: asoma media, de radio `r`. */
export interface Piedra extends Plano { r: number }
export type Suelo = 'tierra' | 'gravilla' | 'arena';
/** Lo que toca en un reto: es igual para todos y en todas sus tiradas. `caida`: lo que baja el terreno hacia la derecha, en %. */
export interface Condiciones { boliche: Plano; suelo: Suelo; caida: number; piedras: Piedra[] }
export interface Suceso { i: number; tipo: 'bote' | 'choque' | 'tabla' | 'piedra'; p: Punto; golpe: number }
export interface Vuelo { camino: Estado[]; sucesos: Suceso[]; fuera: boolean; distancia: number; puntos: number }

/** Lo que queda de un tiro, en enteros: giro y alza en centésimas de grado, fuerza en milésimas, retroceso en centésimas y aguante en ms. */
export type Jugada = [giro: number, alza: number, fuerza: number, retroceso: number, aguante: number];

/** Las que cuentan. Antes hay una de prueba, que no se anota. */
export const TIRADAS = 3;
export const PUNTOS_MAXIMOS = 100;
/** Pegada es a dos milímetros o menos; a dos metros ya no puntúa. */
export const PEGADA = 0.002, LEJOS = 2;
/** Por debajo la bola no sale de la mano. */
export const FUERZA_MINIMA = 0.08;
export const GIRO_MAXIMO = 14, ALZA_MINIMA = 5, ALZA_MAXIMA = 75;

export const PASO = 1 / 240;
export const GRAVEDAD = 9.81;
const VELOCIDAD_MINIMA = 2.5, VELOCIDAD_MAXIMA = 11;
/** Cada punto de fuerza añade el mismo tanto por ciento: mueve los mismos centímetros de pista al rodar flojo que al bombear fuerte. */
export const velocidadDe = (fuerza: number) => VELOCIDAD_MINIMA * (VELOCIDAD_MAXIMA / VELOCIDAD_MINIMA) ** fuerza;
/** Dónde se abre la mano. */
export const MANO: Punto = { x: 0, y: 0.9, z: 0.35 };
/** Bola de competición: 75 mm, 700 g, hueca. Boliche de madera de 30 mm. */
export const BOLA = 0.0375, BOLICHE = 0.015;
const PESO_BOLA = 0.7, PESO_BOLICHE = 0.012;
/** Momento de inercia, en m·r². La bola, hueca con 6 mm de pared: la que da 700 g de acero en 75 mm. El boliche, macizo. */
const INERCIA = 0.57, INERCIA_BOLICHE = 0.4;
/** Pista de 4 por 15 m, cerrada con tablas. */
export const PISTA = { ancho: 2, fondo: 15, tabla: 0.17 };
/** Lo que corre hacia atrás la superficie con todo el golpe de muñeca, en m/s. */
export const RETROCESO = 2.2;
const FRENO_AIRE = 0.0018, REBOTE_TABLA = 0.35, REBOTE_BOLICHE = 0.5, REBOTE_PIEDRA = 0.3, RAS = 0.22;

/** `bota`: lo que devuelve un golpe flojo. `agarre`: rozamiento al patinar. `frena`: resistencia a rodar, que es la cuesta donde ya no se pararía. */
export const SUELOS: Record<Suelo, { nombre: string; bota: number; agarre: number; frena: number; piedras: number }> = {
  tierra: { nombre: 'Tierra dura', bota: 0.42, agarre: 0.35, frena: 0.08, piedras: 0 },
  gravilla: { nombre: 'Gravilla', bota: 0.27, agarre: 0.45, frena: 0.15, piedras: 18 },
  arena: { nombre: 'Arena', bota: 0.12, agarre: 0.6, frena: 0.35, piedras: 6 },
};

/** El boliche se hunde menos: es de madera, y lo que se clava una esfera va con su densidad elevada a tres cuartos. Por eso corre más que la bola. */
const delBoliche = ({ agarre, frena }: { agarre: number; frena: number }) => ({ agarre, frena: 0.05 + 0.37 * (frena - 0.05) });

const RAD = Math.PI / 180, limitar = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n));
export const direccion = (giro: number, alza: number): Punto => ({
  x: Math.sin(giro * RAD) * Math.cos(alza * RAD), y: Math.sin(alza * RAD), z: Math.cos(giro * RAD) * Math.cos(alza * RAD),
});

/** Pulso de verdad: el brazo deriva despacio y, si aguantas mucho, tiembla. Cuanto más fuerte, peor. */
export function pulso(s: number, fuerza: number): { giro: number; alza: number } {
  const deriva = 0.04 + 0.8 * fuerza ** 2, cansancio = (0.06 + 0.6 * fuerza) * Math.min(1, Math.max(0, s - 3.5) / 3);
  return {
    giro: deriva * 0.6 * (Math.sin(s * 1.9) * 0.6 + Math.sin(s * 3.1 + 1) * 0.4) + cansancio * Math.sin(s * 47) * Math.sin(s * 5.3),
    alza: deriva * (Math.sin(s * 1.5 + 2) * 0.7 + Math.sin(s * 3.7) * 0.3) + cansancio * Math.sin(s * 53 + 1) * Math.sin(s * 4.1),
  };
}

/** El suelo empuja con `n`: cuesta rodar, y tira en contra de lo que patina. Cambia la marcha y el giro a la vez, y nunca más de lo que hace falta para que ruede. */
function pisar(v: Plano, g: Plano, inercia: number, n: number, { agarre, frena }: { agarre: number; frena: number }): void {
  const va = Math.hypot(v.x, v.z), queda = va > frena * n ? 1 - frena * n / va : 0;
  v.x *= queda; v.z *= queda;
  const sx = v.x - g.x, sz = v.z - g.z, patina = Math.hypot(sx, sz);
  if (patina < 1e-9) return;
  const j = Math.min(agarre * n, patina / (1 + 1 / inercia)) / patina;
  v.x -= sx * j; v.z -= sz * j;
  g.x += sx * j / inercia; g.z += sz * j / inercia;
}

/** Vuela, bota, patina, rueda y choca hasta que todo se para. */
export function lanzar(giro: number, alza: number, fuerza: number, retroceso: number, t: Condiciones, paso = PASO): Vuelo {
  const terreno = SUELOS[t.suelo], suyo = delBoliche(terreno), d = direccion(giro, alza), rapidez = velocidadDe(fuerza), ladea = t.caida / 100;
  const p = { ...MANO }, v = { x: d.x * rapidez, y: d.y * rapidez, z: d.z * rapidez }, atras = -RETROCESO * retroceso;
  const g = { x: Math.sin(giro * RAD) * atras, z: Math.cos(giro * RAD) * atras };
  const b = { ...t.boliche }, vb = { x: 0, z: 0 }, gb = { x: 0, z: 0 }, camino: Estado[] = [], sucesos: Suceso[] = [];
  const foto = () => camino.push({ p: { ...p }, v: { ...v }, g: { ...g }, b: { ...b } });
  const suceso = (tipo: Suceso['tipo'], golpe: number) => sucesos.push({ i: camino.length, tipo, p: { ...p }, golpe });
  let rueda = false, fuera = false;
  foto();
  for (let i = 0; i < 16 / paso; i++) {
    const { x, y, z } = v;
    if (rueda) {
      v.x += GRAVEDAD * ladea * paso;
      pisar(v, g, INERCIA, GRAVEDAD * paso, terreno);
      p.x += (x + v.x) / 2 * paso; p.z += (z + v.z) / 2 * paso;
    } else {
      const aire = FRENO_AIRE * Math.sqrt(x * x + y * y + z * z) * paso;
      v.x -= x * aire; v.y -= y * aire + GRAVEDAD * paso; v.z -= z * aire;
      const cae = (y + v.y) / 2;
      p.x += (x + v.x) / 2 * paso; p.y += cae * paso; p.z += (z + v.z) / 2 * paso;
      if (p.y <= BOLA && cae < 0) {
        // Toca a mitad de paso: vuelve a ese instante, bota y sigue con lo que quedaba.
        const resto = limitar((p.y - BOLA) / cae, 0, paso), golpe = Math.max(0, -v.y - GRAVEDAD * resto), e = terreno.bota / (1 + golpe * 0.15);
        p.x -= v.x * resto; p.y = BOLA; p.z -= v.z * resto;
        suceso('bote', golpe);
        rueda = golpe * e < RAS;
        v.y = rueda ? 0 : golpe * e;
        v.x += ladea * (golpe + v.y);
        pisar(v, g, INERCIA, golpe + v.y, terreno);
        if (rueda) { pisar(v, g, INERCIA, GRAVEDAD * resto, terreno); } else { p.y += v.y * resto; v.y -= GRAVEDAD * resto; }
        p.x += v.x * resto; p.z += v.z * resto;
        if (fuera) { foto(); break; }
      }
    }

    // Tablas: por debajo de su canto rebota, y como venía rodando trepa un poco; por encima se marcha.
    if (!fuera) {
      const pega = (eje: 'x' | 'z', tope: number, hacia: number) => {
        if ((p[eje] - tope) * hacia <= -BOLA || v[eje] * hacia <= 0) return;
        if (p.y - BOLA / 2 > PISTA.tabla) { fuera ||= (p[eje] - tope) * hacia > BOLA; return; }
        if (Math.abs(v[eje]) > 0.08) suceso('tabla', Math.abs(v[eje]));
        p[eje] = tope - hacia * BOLA;
        v[eje] *= -REBOTE_TABLA;
        const trepa = (g[eje] * hacia - v.y) / (1 + 1 / INERCIA);
        g[eje] -= hacia * trepa / INERCIA;
        v.y += trepa;
        rueda &&= v.y < RAS;
        if (rueda) v.y = 0;
      };
      pega('x', PISTA.ancho, 1); pega('x', -PISTA.ancho, -1); pega('z', PISTA.fondo, 1);
    }

    // Boliche: pesa sesenta veces menos, así que sale despedido y la bola ni se entera. El suelo no lo deja hundirse: se va por lo llano.
    const nx = b.x - p.x, ny = BOLICHE - p.y, nz = b.z - p.z, junto = BOLA + BOLICHE, n = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (n < junto && n > 0) {
      // Se tocaron a mitad de paso: la dirección del golpe es la de ese instante, que de refilón cambia mucho.
      const ux = v.x - vb.x, uz = v.z - vb.z, u = ux * ux + v.y * v.y + uz * uz || 1e-9, va = ux * nx + v.y * ny + uz * nz;
      const hace = limitar((Math.sqrt(va * va + u * (junto * junto - n * n)) - va) / u, 0, paso), dx = (nx + ux * hace) / junto, dy = (ny + v.y * hace) / junto, dz = (nz + uz * hace) / junto;
      const choca = ux * dx + v.y * dy + uz * dz, llano = Math.hypot(nx, nz) || 1e-9;
      if (choca > 0) {
        const j = (1 + REBOTE_BOLICHE) * choca / (1 / PESO_BOLA + (dx * dx + dz * dz) / PESO_BOLICHE);
        v.x -= dx * j / PESO_BOLA; v.z -= dz * j / PESO_BOLA;
        if (!rueda) v.y -= dy * j / PESO_BOLA;
        // Si le cae encima, casi todo se lo queda el suelo: no sale como una pepita apretada.
        const sale = Math.min(j / PESO_BOLICHE, 2 * (1 + REBOTE_BOLICHE) * choca);
        vb.x += dx * sale; vb.z += dz * sale;
        if (choca > 0.08) suceso('choque', choca);
      }
      const sobra = Math.max(0, Math.sqrt(junto * junto - ny * ny) - llano);
      b.x += nx / llano * sobra; b.z += nz / llano * sobra;
    }
    if (vb.x || vb.z) {
      vb.x += GRAVEDAD * ladea * paso;
      pisar(vb, gb, INERCIA_BOLICHE, GRAVEDAD * paso, suyo);
      b.x += vb.x * paso; b.z += vb.z * paso;
      if (Math.abs(b.x) > PISTA.ancho - BOLICHE) { b.x = Math.sign(b.x) * (PISTA.ancho - BOLICHE); vb.x *= -REBOTE_TABLA; gb.x = 0; }
      if (b.z < 0 || b.z > PISTA.fondo - BOLICHE) { b.z = limitar(b.z, 0, PISTA.fondo - BOLICHE); vb.z *= -REBOTE_TABLA; gb.z = 0; }
    }

    // Piedras clavadas: medias esferas a ras de tierra. La bola tropieza, salta y se desvía; el boliche rebota.
    for (const s of t.piedras) {
      const ox = p.x - s.x, oz = p.z - s.z, o = Math.sqrt(ox * ox + p.y * p.y + oz * oz);
      if (o < BOLA + s.r) {
        const choca = -(v.x * ox + v.y * p.y + v.z * oz) / o;
        if (choca > 0) {
          const j = (1 + REBOTE_PIEDRA) * choca / o;
          v.x += ox * j; v.y += p.y * j; v.z += oz * j;
          rueda &&= v.y < RAS;
          if (rueda) v.y = 0;
          if (choca > 0.08) suceso('piedra', choca);
        }
        const llano = Math.hypot(ox, oz) || 1e-9, sobra = Math.sqrt(Math.max(0, (BOLA + s.r) ** 2 - p.y ** 2)) - llano;
        if (sobra > 0) { p.x += ox / llano * sobra; p.z += oz / llano * sobra; }
      }
      if (!vb.x && !vb.z) continue;
      const bx = b.x - s.x, bz = b.z - s.z, bl = Math.hypot(bx, bz) || 1e-9, da = (vb.x * bx + vb.z * bz) / bl;
      if (da < 0 && bl < Math.sqrt((BOLICHE + s.r) ** 2 - BOLICHE ** 2)) { vb.x -= bx / bl * da * (1 + REBOTE_PIEDRA); vb.z -= bz / bl * da * (1 + REBOTE_PIEDRA); }
    }

    foto();
    if (rueda && !v.x && !v.z && !vb.x && !vb.z && Math.hypot(g.x, g.z) < 0.02) break;
  }
  const distancia = hueco(p, b);
  return { camino, sucesos, fuera, distancia, puntos: fuera ? 0 : puntosDe(distancia) };
}

/** De borde a borde: el hilo más corto entre las dos esferas. Cero, tocándose. */
export const hueco = (p: Plano, b: Plano) => Math.max(0, Math.hypot(p.x - b.x, p.z - b.z, BOLA - BOLICHE) - BOLA - BOLICHE);
/** La potencia abre las distancias cortas, que es donde se decide: 1 cm, 89; 3 cm, 82; 10 cm, 70; medio metro, 43. */
export const puntosDe = (distancia: number) => Math.round(PUNTOS_MAXIMOS * (1 - limitar((distancia - PEGADA) / (LEJOS - PEGADA)) ** 0.4));

/** Las mismas en la prueba y en las tres tiradas: así se corrige, y gana la puntería. */
export function crearCondiciones(semilla: number): Condiciones {
  const azar = crearAzar(semilla), pasos = (de: number, a: number, por: number) => Math.round(de * por + Math.floor(azar() * ((a - de) * por + 1))) / por;
  const boliche = { x: pasos(-0.6, 0.6, 10), z: pasos(6, 9.5, 10) }, suelo = (['tierra', 'gravilla', 'arena'] as const)[Math.floor(azar() * 3)]!;
  const caida = pasos(0.5, 2, 2) * (azar() < 0.5 ? -1 : 1), piedras: Piedra[] = [];
  for (let i = 0; i < SUELOS[suelo].piedras * 5; i++) {
    const s = { x: pasos(-1.1, 1.1, 50), z: pasos(3, boliche.z + 0.5, 50), r: pasos(0.018, 0.028, 1000) };
    // Ni pegadas al boliche ni unas a otras: siempre queda por dónde.
    if (piedras.length < SUELOS[suelo].piedras && [boliche, ...piedras].every(o => Math.hypot(o.x - s.x, o.z - s.z) > 0.4)) piedras.push(s);
  }
  return { boliche, suelo, caida, piedras };
}

/** Redondea y mete en los límites: ni el dibujo ni un enlace trucado pueden salirse de ellos. */
export function anotar(giro: number, alza: number, fuerza: number, retroceso: number, aguante: number): Jugada {
  const entero = (n: number, a: number, b: number) => Math.max(a, Math.min(b, Math.round(Number(n) || 0)));
  return [
    entero(giro * 100, -GIRO_MAXIMO * 100, GIRO_MAXIMO * 100), entero(alza * 100, ALZA_MINIMA * 100, ALZA_MAXIMA * 100),
    entero(fuerza * 1000, FUERZA_MINIMA * 1000, 1000), entero(retroceso * 100, 0, 100), entero(aguante * 1000, 0, 60_000),
  ];
}

export function simular(condiciones: Condiciones, jugada: readonly number[]): Vuelo {
  const [giro, alza, fuerza, retroceso, aguante] = anotar(jugada[0]! / 100, jugada[1]! / 100, jugada[2]! / 1000, jugada[3]! / 100, jugada[4]! / 1000);
  const p = pulso(aguante / 1000, fuerza / 1000);
  return lanzar(giro / 100 + p.giro, alza / 100 + p.alza, fuerza / 1000, retroceso / 100, condiciones);
}

/** Cuánto se ha pasado y cuánto se ha ido a la derecha respecto al sitio del boliche, mirado desde el círculo. */
export function desvio({ camino }: Vuelo, { boliche }: Condiciones): { largo: number; lado: number } {
  const { p } = camino.at(-1)!, lejos = Math.hypot(boliche.x, boliche.z), ux = boliche.x / lejos, uz = boliche.z / lejos;
  return { largo: p.x * ux + p.z * uz - lejos, lado: p.x * uz - p.z * ux };
}

/**
 * La tirada que la arrimaría, al medio punto: lleva cerca, y los últimos centímetros los pone la mano. Lo que ya está casi bien no lo toca.
 * Si estorba una piedra, prueba a pasarla más alta. Nada, si no gana al menos un centímetro.
 */
export function aconsejar(t: Condiciones, jugada: Jugada): Jugada | null {
  const [giro, alza, fuerza, retroceso, aguante] = jugada, libre = { ...t, piedras: [], boliche: { x: t.boliche.x, z: -9 } }, p = pulso(aguante / 1000, fuerza / 1000);
  const junto = 2 * Math.sqrt(BOLA * BOLICHE), cerca = (n: number, era: number, medio: number) => Math.abs(n - era) < medio / 2 ? era : Math.round(n / medio) * medio;
  const ahora = simular(t, jugada);
  let mejor: Jugada | null = null, deja = (ahora.fuera ? Infinity : ahora.distancia) - 0.01;
  for (const sube of [0, 1500, 3000, 4500]) {
    const alta = sube ? Math.min(ALZA_MAXIMA * 100, Math.round((alza + sube) / 500) * 500) : alza;
    let g = giro / 100, f = 0;
    const mira = () => desvio(lanzar(g + p.giro, alta / 100 + p.alza, f, retroceso / 100, libre), t);
    for (let vez = 0; vez < 2; vez++) {
      let a = 0, b = 1;
      for (let i = 0; i < 11; i++) { f = (a + b) / 2; if (mira().largo > -junto) b = f; else a = f; }
      g -= mira().lado / t.boliche.z / RAD;
    }
    const otra = anotar(cerca(g * 100, giro, 50) / 100, alta / 100, cerca(f * 1000, fuerza, 5) / 1000, retroceso / 100, aguante / 1000), v = simular(t, otra);
    if (!v.fuera && v.distancia < deja) { mejor = otra; deja = v.distancia; }
    if (deja < 0.3) break;
  }
  return mejor;
}

/** Vale la mejor tirada. */
export function puntuar(semilla: number, jugadas: readonly (readonly number[])[]): number {
  const condiciones = crearCondiciones(semilla);
  return Math.max(0, ...jugadas.slice(0, TIRADAS).map(j => simular(condiciones, j).puntos));
}
