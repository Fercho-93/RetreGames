import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras y deterministas: con la semilla y las jugadas se recalculan los puntos en cualquier sitio.
// Metros, segundos y grados. x: derecha · y: arriba · z: hacia el fondo, con el círculo de lanzamiento en 0.

export interface Punto { x: number; y: number; z: number }
/** Por el suelo. */
export interface Plano { x: number; z: number }
/** `p`, `v`: el centro de la bola. `g`: lo que corre su superficie por el giro; rodando sin patinar es igual que `v`. `b`: el boliche. */
export interface Estado { p: Punto; v: Punto; g: Plano; b: Plano }
export type Suelo = 'tierra' | 'gravilla' | 'arena';
/** Lo que toca en un reto: es igual para todos y en todas sus tiradas. `caida`: lo que baja el terreno hacia la derecha, en %. */
export interface Condiciones { boliche: Plano; suelo: Suelo; caida: number; olas: { x: number; z: number; fase: number; sube: number }[] }
export interface Suceso { i: number; tipo: 'bote' | 'choque' | 'tabla'; p: Punto; golpe: number }
export interface Vuelo { camino: Estado[]; sucesos: Suceso[]; fuera: boolean; distancia: number; puntos: number }

/** Lo que queda de un tiro, en enteros: giro y alza en centésimas de grado, fuerza en milésimas, retroceso en centésimas y aguante en ms. */
export type Jugada = [giro: number, alza: number, fuerza: number, retroceso: number, aguante: number];

/** Las que cuentan. Antes hay una de prueba, que no se anota. */
export const TIRADAS = 3;
export const PUNTOS_MAXIMOS = 100;
/** Pegada es a un centímetro o menos; a dos metros ya no puntúa. */
export const PEGADA = 0.01, LEJOS = 2;
/** Por debajo la bola no sale de la mano. */
export const FUERZA_MINIMA = 0.08;
export const GIRO_MAXIMO = 14, ALZA_MINIMA = 5, ALZA_MAXIMA = 75;

export const PASO = 1 / 240;
export const GRAVEDAD = 9.81;
const VELOCIDAD_MINIMA = 2, VELOCIDAD_MAXIMA = 9;
export const velocidadDe = (fuerza: number) => VELOCIDAD_MINIMA + (VELOCIDAD_MAXIMA - VELOCIDAD_MINIMA) * fuerza;
/** Dónde se abre la mano. */
export const MANO: Punto = { x: 0, y: 0.9, z: 0.35 };
/** Bola de competición: 75 mm, 700 g, hueca. Boliche de madera de 30 mm. */
export const BOLA = 0.0375, BOLICHE = 0.015;
const PESO_BOLA = 0.7, PESO_BOLICHE = 0.012;
/** Momento de inercia de una esfera hueca con algo de grosor, en m·r². */
const INERCIA = 0.57;
/** Pista de 4 por 15 m, cerrada con tablas. */
export const PISTA = { ancho: 2, fondo: 15, tabla: 0.17 };
/** Lo que corre hacia atrás la superficie con todo el golpe de muñeca, en m/s. */
export const RETROCESO = 2.2;
const FRENO_AIRE = 0.0018, REBOTE_TABLA = 0.35, REBOTE_BOLICHE = 0.5;

/** `bota`: lo que devuelve un golpe flojo. `agarre`: rozamiento al patinar. `frena`: lo que cuesta rodar. */
export const SUELOS: Record<Suelo, { nombre: string; bota: number; agarre: number; frena: number }> = {
  tierra: { nombre: 'Tierra dura', bota: 0.42, agarre: 0.35, frena: 0.055 },
  gravilla: { nombre: 'Gravilla', bota: 0.27, agarre: 0.45, frena: 0.09 },
  arena: { nombre: 'Arena', bota: 0.12, agarre: 0.6, frena: 0.15 },
};

const RAD = Math.PI / 180;
export const direccion = (giro: number, alza: number): Punto => ({
  x: Math.sin(giro * RAD) * Math.cos(alza * RAD), y: Math.sin(alza * RAD), z: Math.cos(giro * RAD) * Math.cos(alza * RAD),
});

/** Pulso de verdad: el brazo deriva despacio y, si aguantas mucho, tiembla. Cuanto más fuerte, peor. */
export function pulso(s: number, fuerza: number): { giro: number; alza: number } {
  const deriva = 0.08 + 0.5 * fuerza ** 3, cansancio = (0.04 + 0.4 * fuerza) * Math.min(1, Math.max(0, s - 3.5) / 3);
  return {
    giro: deriva * 0.6 * (Math.sin(s * 1.9) * 0.6 + Math.sin(s * 3.1 + 1) * 0.4) + cansancio * Math.sin(s * 47) * Math.sin(s * 5.3),
    alza: deriva * (Math.sin(s * 1.5 + 2) * 0.7 + Math.sin(s * 3.7) * 0.3) + cansancio * Math.sin(s * 53 + 1) * Math.sin(s * 4.1),
  };
}

/** Lo que sube el terreno por metro en cada dirección: la caída de la pista y sus ondas, que no se ven. */
function cuesta({ caida, olas }: Condiciones, { x, z }: Plano): Plano {
  const c = { x: -caida / 100, z: 0 };
  for (const o of olas) {
    const k = Math.cos(o.x * x + o.z * z + o.fase) * o.sube;
    c.x += o.x * k;
    c.z += o.z * k;
  }
  return c;
}

/** Vuela, bota, patina, rueda y choca hasta que todo se para. */
export function lanzar(giro: number, alza: number, fuerza: number, retroceso: number, t: Condiciones): Vuelo {
  const { bota, agarre, frena } = SUELOS[t.suelo], d = direccion(giro, alza), rapidez = velocidadDe(fuerza);
  const p = { ...MANO }, v = { x: d.x * rapidez, y: d.y * rapidez, z: d.z * rapidez }, atras = -RETROCESO * retroceso;
  const g = { x: Math.sin(giro * RAD) * atras, z: Math.cos(giro * RAD) * atras }, b = { ...t.boliche }, vb = { x: 0, z: 0 };
  const camino: Estado[] = [], sucesos: Suceso[] = [];
  const foto = () => camino.push({ p: { ...p }, v: { ...v }, g: { ...g }, b: { ...b } });
  const suceso = (tipo: Suceso['tipo'], golpe: number) => sucesos.push({ i: camino.length, tipo, p: { ...p }, golpe });
  /** El suelo tira de la bola en contra de lo que patina: cambia su marcha y su giro a la vez. Nunca más de lo que hace falta para que ruede. */
  const rozar = (impulso: number) => {
    const sx = v.x - g.x, sz = v.z - g.z, patina = Math.hypot(sx, sz);
    if (patina < 1e-9) return;
    const j = Math.min(impulso, patina / (1 + 1 / INERCIA)) / patina;
    v.x -= sx * j; v.z -= sz * j;
    g.x += sx * j / INERCIA; g.z += sz * j / INERCIA;
  };
  let rueda = false, fuera = false;
  foto();
  for (let i = 0; i < 16 / PASO; i++) {
    if (rueda) {
      const c = cuesta(t, p);
      v.x -= GRAVEDAD * c.x * PASO; v.z -= GRAVEDAD * c.z * PASO;
      rozar(agarre * GRAVEDAD * PASO);
      const va = Math.hypot(v.x, v.z), cede = frena * GRAVEDAD * PASO, queda = va > cede ? 1 - cede / va : 0;
      v.x *= queda; v.z *= queda;
      g.x *= queda; g.z *= queda;
    } else {
      const aire = FRENO_AIRE * Math.hypot(v.x, v.y, v.z) * PASO;
      v.x -= v.x * aire; v.y -= v.y * aire + GRAVEDAD * PASO; v.z -= v.z * aire;
    }
    p.x += v.x * PASO; p.y += v.y * PASO; p.z += v.z * PASO;

    if (!rueda && p.y <= BOLA && v.y < 0) {
      const cae = -v.y, c = cuesta(t, p), e = bota / (1 + cae * 0.15);
      p.y = BOLA;
      suceso('bote', cae);
      v.x -= c.x * cae * (1 + e); v.z -= c.z * cae * (1 + e);
      rozar(agarre * (1 + e) * cae);
      v.y = cae * e;
      if (v.y < 0.22) { v.y = 0; rueda = true; }
      if (fuera) { foto(); break; }
    }

    // Tablas: por debajo de su canto rebota; por encima se marcha.
    if (!fuera) {
      const pega = (eje: 'x' | 'z', tope: number, hacia: number) => {
        if ((p[eje] - tope) * hacia <= -BOLA || v[eje] * hacia <= 0) return;
        if (p.y - BOLA / 2 > PISTA.tabla) { fuera ||= (p[eje] - tope) * hacia > BOLA; return; }
        suceso('tabla', Math.abs(v[eje]));
        p[eje] = tope - hacia * BOLA;
        v[eje] *= -REBOTE_TABLA;
        g[eje] *= 0.4;
      };
      pega('x', PISTA.ancho, 1); pega('x', -PISTA.ancho, -1); pega('z', PISTA.fondo, 1);
    }

    // Boliche: pesa sesenta veces menos, así que sale despedido y la bola ni se entera.
    const nx = b.x - p.x, ny = BOLICHE - p.y, nz = b.z - p.z, n = Math.hypot(nx, ny, nz);
    if (n < BOLA + BOLICHE && n > 0) {
      const choca = ((v.x - vb.x) * nx + v.y * ny + (v.z - vb.z) * nz) / n;
      if (choca > 0) {
        const j = (1 + REBOTE_BOLICHE) * choca / (1 / PESO_BOLA + 1 / PESO_BOLICHE) / n;
        v.x -= nx * j / PESO_BOLA; v.z -= nz * j / PESO_BOLA;
        vb.x += nx * j / PESO_BOLICHE; vb.z += nz * j / PESO_BOLICHE;
        if (choca > 0.08) suceso('choque', choca);
      }
      const llano = Math.hypot(nx, nz) || 1, sobra = Math.max(0, Math.sqrt((BOLA + BOLICHE) ** 2 - ny * ny) - llano);
      b.x += nx / llano * sobra; b.z += nz / llano * sobra;
    }
    // Tan pequeño, cada china le cuesta algo más que a la bola. Poco: si frenara mucho, ella lo alcanzaría y se lo llevaría
    // pegado, y pasarse de fuerza en línea recta daría siempre 100.
    const vm = Math.hypot(vb.x, vb.z), cede = (frena * 1.1 + 0.01) * GRAVEDAD * PASO, queda = vm > cede ? 1 - cede / vm : 0;
    vb.x *= queda; vb.z *= queda;
    b.x += vb.x * PASO; b.z += vb.z * PASO;
    if (Math.abs(b.x) > PISTA.ancho - BOLICHE) { b.x = Math.sign(b.x) * (PISTA.ancho - BOLICHE); vb.x *= -REBOTE_TABLA; }
    if (b.z > PISTA.fondo - BOLICHE) { b.z = PISTA.fondo - BOLICHE; vb.z *= -REBOTE_TABLA; }

    foto();
    if (rueda && !v.x && !v.z && !vb.x && !vb.z && Math.hypot(g.x, g.z) < 0.02) break;
  }
  // De borde a borde: tocándose, los centros quedan a 2·√(R·r) vistos desde arriba.
  const distancia = Math.max(0, Math.hypot(p.x - b.x, p.z - b.z) - 2 * Math.sqrt(BOLA * BOLICHE));
  const puntos = fuera ? 0 : distancia <= PEGADA ? PUNTOS_MAXIMOS : Math.round(PUNTOS_MAXIMOS * Math.max(0, 1 - distancia / LEJOS) ** 2);
  return { camino, sucesos, fuera, distancia, puntos };
}

/** Las mismas en la prueba y en las tres tiradas: así se corrige, y gana la puntería. */
export function crearCondiciones(semilla: number): Condiciones {
  const azar = crearAzar(semilla), pasos = (de: number, a: number, por: number) => Math.round(de * por + Math.floor(azar() * ((a - de) * por + 1))) / por;
  const boliche = { x: pasos(-0.6, 0.6, 10), z: pasos(6, 9.5, 10) }, suelo = (['tierra', 'gravilla', 'arena'] as const)[Math.floor(azar() * 3)]!;
  const caida = pasos(0.5, 2, 2) * (azar() < 0.5 ? -1 : 1);
  const olas = Array.from({ length: 4 }, () => {
    const a = azar() * Math.PI, k = 2 + azar() * 4;
    return { x: Math.cos(a) * k, z: Math.sin(a) * k, fase: azar() * Math.PI * 2, sube: 0.006 / k };
  });
  return { boliche, suelo, caida, olas };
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

/** Vale la mejor tirada. */
export function puntuar(semilla: number, jugadas: readonly (readonly number[])[]): number {
  const condiciones = crearCondiciones(semilla);
  return Math.max(0, ...jugadas.slice(0, TIRADAS).map(j => simular(condiciones, j).puntos));
}
