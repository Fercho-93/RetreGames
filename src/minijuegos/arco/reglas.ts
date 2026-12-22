import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras y deterministas: con la semilla y las jugadas se recalculan los puntos en cualquier sitio.
// Metros, segundos y grados. x: derecha · y: arriba · z: hacia el fondo, con el arco en 0.

export interface Punto { x: number; y: number; z: number }
/** `p`: la punta. `d`: hacia dónde apunta la flecha, que no siempre es hacia donde va. */
export interface Estado { p: Punto; v: Punto; d: Punto }
/** Lo que toca en un reto: es igual para todos y en todas sus tiradas. */
export interface Condiciones { distancia: number; viento: number }
export type Donde = 'ombligo' | 'barriga' | 'cuerpo' | 'cara' | 'suelo';
export interface Vuelo { camino: Estado[]; donde: Donde; puntos: number; dx: number; dy: number }

/** Lo que queda de un tiro, en enteros: giro y alza en centésimas de grado, tensión en milésimas, aguante en ms y altura en cm. */
export type Jugada = [giro: number, alza: number, tension: number, aguante: number, altura: number];

/** Las que cuentan. Antes hay una de prueba, que no se anota. */
export const TIRADAS = 3;
/** El ombligo va de 100 en el borde a 150 en el mismo centro. */
export const PUNTOS_OMBLIGO = 100, PUNTOS_MAXIMOS = 150;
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

/** El punto que queda a `f` del camino entre dos. */
const entre = (a: Punto, b: Punto, f: number): Punto => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f });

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

export function volar(giro: number, alza: number, tension: number, altura: number, { distancia, viento }: Condiciones): Vuelo {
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

    // En un paso avanza seis centímetros: el golpe se cuenta donde toca, no donde acaba el paso.
    const x = np.x, hondo = np.z - distancia;
    const fin = (falta: number, sobra: number, mira: (lejos: number) => [Donde, number?]): Vuelo => {
      const q = falta > 0 ? entre(p, np, falta / (falta + sobra)) : np, dx = q.x, dy = q.y - BARRIGA.y, [donde, puntos = 0] = mira(Math.hypot(dx, dy));
      camino[camino.length - 1] = { ...e, p: q };
      return { camino, donde, puntos, dx, dy };
    };
    if (np.y <= 0.02) return fin(p.y - 0.02, 0.02 - np.y, () => ['suelo']);
    // Barriga redonda: el borde queda más al fondo que el ombligo.
    const dentro = (q: Punto) => q.z - distancia - 0.3 * (1 - Math.sqrt(Math.max(0, 1 - ((q.x - TRIPA.x) ** 2 + (q.y - TRIPA.y) ** 2) / TRIPA.r ** 2)));
    if (Math.hypot(x - TRIPA.x, np.y - TRIPA.y) < TRIPA.r && hondo < 0.5 && dentro(np) >= 0) return fin(-dentro(p), dentro(np), lejos => {
      if (lejos <= OMBLIGO) return ['ombligo', PUNTOS_MAXIMOS - Math.round((PUNTOS_MAXIMOS - PUNTOS_OMBLIGO) * lejos / OMBLIGO)];
      return lejos <= DIANA ? ['barriga', Math.max(10, Math.round(100 * (1 - lejos / DIANA)))] : ['cuerpo'];
    });
    if (hondo >= 0.2 && hondo < 0.45) {
      const falta = distancia + 0.2 - p.z;
      if (Math.hypot(x - CARA.x, np.y - CARA.y) < CARA.r) return fin(falta, hondo - 0.2, () => ['cara']);
      if (toca(x, np.y)) return fin(falta, hondo - 0.2, () => ['cuerpo']);
    }
  }
  return { camino, donde: 'suelo', puntos: 0, dx: 0, dy: 0 };
}

/** Las mismas en la prueba y en las tres tiradas: así se corrige, y gana la puntería. */
export function crearCondiciones(semilla: number): Condiciones {
  const azar = crearAzar(semilla), medios = (de: number, a: number) => de + Math.floor(azar() * ((a - de) * 2 + 1)) / 2;
  return { distancia: medios(7.5, 12), viento: medios(1, 4) * (azar() < 0.5 ? -1 : 1) };
}

/** Redondea y mete en los límites: ni el dibujo ni un enlace trucado pueden salirse de ellos. */
export function anotar(giro: number, alza: number, tension: number, aguante: number, altura: number): Jugada {
  const entero = (n: number, a: number, b: number) => Math.max(a, Math.min(b, Math.round(Number(n) || 0)));
  return [
    entero(giro * 100, -GIRO_MAXIMO * 100, GIRO_MAXIMO * 100), entero(alza * 100, ALZA_MINIMA * 100, ALZA_MAXIMA * 100),
    entero(tension * 1000, TENSION_MINIMA * 1000, 1000), entero(aguante * 1000, 0, 60_000), entero(altura * 100, ALTURA_MINIMA * 100, ALTURA_MAXIMA * 100),
  ];
}

export function simular(condiciones: Condiciones, jugada: readonly number[]): Vuelo {
  const [giro, alza, tension, aguante, altura] = anotar(jugada[0]! / 100, jugada[1]! / 100, jugada[2]! / 1000, jugada[3]! / 1000, jugada[4]! / 100);
  const p = pulso(aguante / 1000, tension / 1000, altura / 100);
  return volar(giro / 100 + p.giro, alza / 100 + p.alza, tension / 1000, altura / 100, condiciones);
}

/** Por dónde ha pasado respecto al ombligo, o cuántos metros le han faltado para llegar. */
export function desvio({ camino, donde, dx, dy }: Vuelo, distancia: number): { x: number; y: number; corta: number } {
  if (donde !== 'suelo') return { x: dx, y: dy, corta: 0 };
  const i = camino.findIndex(e => e.p.z >= distancia);
  if (i < 0) return { x: dx, y: dy, corta: distancia - camino.at(-1)!.p.z };
  const a = camino[i - 1]!.p, b = camino[i]!.p, p = entre(a, b, (distancia - a.z) / (b.z - a.z));
  return { x: p.x, y: p.y - BARRIGA.y, corta: 0 };
}

/** Vale la mejor tirada. */
export function puntuar(semilla: number, jugadas: readonly (readonly number[])[]): number {
  const condiciones = crearCondiciones(semilla);
  return Math.max(0, ...jugadas.slice(0, TIRADAS).map(j => simular(condiciones, j).puntos));
}
