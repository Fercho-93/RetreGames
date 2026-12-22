import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras y deterministas: con la semilla y las jugadas se recalculan los puntos en cualquier sitio.
// Metros, segundos y grados. x: derecha · y: arriba · z: hacia el fondo, con el arco en 0.

export interface Punto { x: number; y: number; z: number }
/** `p`: la punta. `d`: hacia dónde apunta la flecha, que no siempre es hacia donde va. */
export interface Estado { p: Punto; v: Punto; d: Punto }
export interface Tanda { distancia: number; viento: number }
export type Donde = 'ombligo' | 'barriga' | 'cuerpo' | 'cara' | 'suelo';
export interface Vuelo { camino: Estado[]; donde: Donde; puntos: number; dx: number; dy: number }

/** Lo que queda de un tiro, en enteros: giro y alza en centésimas de grado, tensión en milésimas, aguante en ms y altura en cm. */
export type Jugada = [giro: number, alza: number, tension: number, aguante: number, altura: number];

export const TIROS_POR_TANDA = 3, DISPAROS = 9, PUNTOS_OMBLIGO = 150, PUNTOS_MAXIMOS = DISPAROS * PUNTOS_OMBLIGO;
/** Por debajo de esta tensión la flecha no sale. */
export const TENSION_MINIMA = 0.28;
export const GIRO_MAXIMO = 14, ALZA_MINIMA = -3, ALZA_MAXIMA = 35;
/** Del arco al suelo: rodilla en tierra o de pie, bien estirado. */
export const ALTURA_MINIMA = 1.3, ALTURA_MAXIMA = 1.9;

export const PASO = 1 / 240;
export const GRAVEDAD = 9.81;
/** Una flecha con ventosa pesa: sale a 54 km/h y la curva se aprecia. */
export const VELOCIDAD = 15;
export const RECORRIDO = 0.4;
/** La cuerda empuja como un muelle: un cuarto de oscilación, 42 ms. */
export const SUELTA = ((Math.PI / 2) * RECORRIDO) / VELOCIDAD;
export const LARGO = 0.8;
/** De la empuñadura a la cuerda en reposo. */
export const CUERDA = 0.12;

/** Freno por metro: de punta el aire apenas nota la flecha; de lado, las plumas la empujan más. */
const FRENO = 0.006, FRENO_LADO = 0.02;
/** El viento se mide a 1,6 m. Pegado al suelo lo frena la hierba; arriba sopla más. */
const ALTURA_VIENTO = 1.6, ROCE = 0.2;
export const vientoA = (y: number, viento: number) => viento * (Math.max(0.05, y) / ALTURA_VIENTO) ** ROCE;
/** Las plumas la enderezan como a una veleta, con un cabeceo que se apaga. */
const VELETA = 22, AMORTIGUA = 14;

/** El ombligo es el centro de la diana. */
export const BARRIGA = { y: 1.634, radio: 0.58 };
export const DIANA = 0.4;
export const OMBLIGO = 0.07;

/** Puntos de la ilustración por metro, y dónde caen el ombligo y los pies en ella. */
export const ILUSTRACION = { metro: 178, x: 373, pies: 853 };
const aMetros = (x: number, y: number) => ({ x: (x - ILUSTRACION.x) / ILUSTRACION.metro, y: (ILUSTRACION.pies - y) / ILUSTRACION.metro });
/** Lo que ocupa el cuerpo aparte de la barriga: tramos redondeados, en puntos de la ilustración. */
const CUERPO = ([
  [310, 470, 425, 470, 42], [265, 480, 232, 520, 22], [232, 520, 265, 580, 18], [470, 480, 500, 500, 24], [500, 500, 482, 585, 18],
  [320, 660, 410, 660, 50], [300, 710, 245, 835, 28], [400, 710, 400, 835, 26],
] as const).map(([ax, ay, bx, by, r]) => ({ a: aMetros(ax, ay), b: aMetros(bx, by), r: r / ILUSTRACION.metro }));
const TRIPA = { ...aMetros(373, 550), r: 104 / ILUSTRACION.metro }, CARA = { ...aMetros(353, 385), r: 0.27 };

function toca(x: number, y: number): boolean {
  return CUERPO.some(({ a, b, r }) => {
    const lx = b.x - a.x, ly = b.y - a.y, f = Math.max(0, Math.min(1, ((x - a.x) * lx + (y - a.y) * ly) / (lx * lx + ly * ly)));
    return Math.hypot(x - a.x - lx * f, y - a.y - ly * f) < r;
  });
}

const RAD = Math.PI / 180;
export const direccion = (giro: number, alza: number): Punto => ({
  x: Math.sin(giro * RAD) * Math.cos(alza * RAD), y: Math.sin(alza * RAD), z: Math.cos(giro * RAD) * Math.cos(alza * RAD),
});

/** Pulso de verdad: el brazo deriva despacio, respira y, si aguantas mucho, tiembla. Más con el arco a tope; menos agachado. */
export function pulso(s: number, tension: number, altura: number): { giro: number; alza: number } {
  const firme = 1 - 0.4 * (ALTURA_MAXIMA - altura) / (ALTURA_MAXIMA - ALTURA_MINIMA);
  const deriva = (0.06 + 0.32 * tension ** 2) * firme, cansancio = (0.02 + 0.15 * Math.min(1, Math.max(0, s - 3.5 + 1.5 * tension) / 3)) * firme;
  return {
    giro: deriva * (Math.sin(s * 1.9) * 0.6 + Math.sin(s * 3.1 + 1) * 0.4) + cansancio * tension * Math.sin(s * 47) * Math.sin(s * 5.3),
    alza: deriva * (Math.sin(s * 1.5 + 2) * 0.7 + Math.sin(s * 3.7) * 0.3) + cansancio * tension * Math.sin(s * 53 + 1) * Math.sin(s * 4.1),
  };
}

export function volar(giro: number, alza: number, tension: number, altura: number, { distancia, viento }: Tanda): Vuelo {
  const d = direccion(giro, alza), k = tension * VELOCIDAD, sale = LARGO - CUERDA;
  let e: Estado = { p: { x: d.x * sale, y: altura + d.y * sale, z: d.z * sale }, v: { x: d.x * k, y: d.y * k, z: d.z * k }, d };
  let w = { x: 0, y: 0 };
  const camino = [e];
  for (let i = 0; i < 5 / PASO; i++) {
    const { p, v } = e, sopla = vientoA(p.y, viento), ux = v.x - sopla, rapidez = Math.hypot(ux, v.y, v.z);
    const nv = {
      x: v.x - FRENO_LADO * rapidez * ux * PASO,
      y: v.y - (GRAVEDAD + FRENO * rapidez * v.y) * PASO,
      z: v.z - FRENO * rapidez * v.z * PASO,
    };
    // La punta busca el aire que le viene de frente: cae con la curva y se tuerce contra el viento (la mitad,
    // para que no parezca que vuela de lado).
    w = {
      x: w.x + ((((v.x - sopla / 2) / rapidez - e.d.x) * VELETA ** 2) - 2 * AMORTIGUA * w.x) * PASO,
      y: w.y + (((v.y / rapidez - e.d.y) * VELETA ** 2) - 2 * AMORTIGUA * w.y) * PASO,
    };
    const dx = e.d.x + w.x * PASO, dy = e.d.y + w.y * PASO;
    const np = { x: p.x + (v.x + nv.x) / 2 * PASO, y: p.y + (v.y + nv.y) / 2 * PASO, z: p.z + (v.z + nv.z) / 2 * PASO };
    e = { p: np, v: nv, d: { x: dx, y: dy, z: Math.sqrt(Math.max(0.01, 1 - dx * dx - dy * dy)) } };
    camino.push(e);

    const x = np.x, y = np.y - BARRIGA.y, lejos = Math.hypot(x, y), hondo = np.z - distancia;
    const fin = (donde: Donde, puntos = 0): Vuelo => ({ camino, donde, puntos, dx: x, dy: y });
    if (np.y <= 0.02) return fin('suelo');
    // Barriga redonda: el borde queda más al fondo que el ombligo.
    const rt = Math.hypot(x - TRIPA.x, np.y - TRIPA.y) / TRIPA.r;
    if (rt < 1 && hondo < 0.5 && hondo >= 0.3 * (1 - Math.sqrt(1 - rt * rt))) {
      if (lejos <= OMBLIGO) return fin('ombligo', PUNTOS_OMBLIGO);
      return lejos <= DIANA ? fin('barriga', Math.max(10, Math.round(100 * (1 - lejos / DIANA)))) : fin('cuerpo');
    }
    if (hondo >= 0.2 && hondo < 0.45) {
      if (Math.hypot(x - CARA.x, np.y - CARA.y) < CARA.r) return fin('cara');
      if (toca(x, np.y)) return fin('cuerpo');
    }
  }
  return { camino, donde: 'suelo', puntos: 0, dx: 0, dy: 0 };
}

export const tandaDe = (tiro: number) => Math.min(DISPAROS / TIROS_POR_TANDA - 1, Math.floor(tiro / TIROS_POR_TANDA));

/** Cada tanda se pone más lejos y con más viento. */
export function crearTandas(semilla: number): Tanda[] {
  const azar = crearAzar(semilla), medios = (de: number, a: number) => de + Math.floor(azar() * ((a - de) * 2 + 1)) / 2;
  const lado = azar() < 0.5 ? -1 : 1;
  return [
    { distancia: medios(7.5, 8.5), viento: medios(1, 1.5) * lado },
    { distancia: medios(9.5, 10.5), viento: medios(2, 2.5) * lado },
    // Casi siempre cambia de lado, pero no siempre: hay que mirar.
    { distancia: medios(11, 12), viento: medios(3, 4) * (azar() < 0.7 ? -lado : lado) },
  ];
}

/** Redondea y mete en los límites: ni el dibujo ni un enlace trucado pueden salirse de ellos. */
export function anotar(giro: number, alza: number, tension: number, aguante: number, altura: number): Jugada {
  const entero = (n: number, a: number, b: number) => Math.max(a, Math.min(b, Math.round(Number(n) || 0)));
  return [
    entero(giro * 100, -GIRO_MAXIMO * 100, GIRO_MAXIMO * 100), entero(alza * 100, ALZA_MINIMA * 100, ALZA_MAXIMA * 100),
    entero(tension * 1000, TENSION_MINIMA * 1000, 1000), entero(aguante * 1000, 0, 60_000), entero(altura * 100, ALTURA_MINIMA * 100, ALTURA_MAXIMA * 100),
  ];
}

export function simular(tanda: Tanda, jugada: readonly number[]): Vuelo {
  const [giro, alza, tension, aguante, altura] = anotar(jugada[0]! / 100, jugada[1]! / 100, jugada[2]! / 1000, jugada[3]! / 1000, jugada[4]! / 100);
  const p = pulso(aguante / 1000, tension / 1000, altura / 100);
  return volar(giro / 100 + p.giro, alza / 100 + p.alza, tension / 1000, altura / 100, tanda);
}

/** Por dónde ha pasado respecto al ombligo, o cuántos metros le han faltado para llegar. */
export function desvio({ camino, donde, dx, dy }: Vuelo, distancia: number): { x: number; y: number; corta: number } {
  if (donde !== 'suelo') return { x: dx, y: dy, corta: 0 };
  const p = camino.find(e => e.p.z >= distancia)?.p;
  return p ? { x: p.x, y: p.y - BARRIGA.y, corta: 0 } : { x: dx, y: dy, corta: distancia - camino.at(-1)!.p.z };
}

export function puntuar(semilla: number, jugadas: readonly (readonly number[])[]): number {
  const tandas = crearTandas(semilla);
  return jugadas.slice(0, DISPAROS).reduce((n, j, i) => n + simular(tandas[tandaDe(i)]!, j).puntos, 0);
}
