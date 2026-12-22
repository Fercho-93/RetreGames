// Muestra para decidir el tacto y el aspecto. Si gusta, sustituye a las reglas del Barrigón.
// Metros, segundos y grados. x: derecha · y: arriba · z: hacia el fondo, con el arco en 0.

export interface Punto { x: number; y: number; z: number }
/** `d`: hacia dónde apunta la flecha, que no siempre es hacia donde va. */
export interface Estado { p: Punto; v: Punto; d: Punto }
export interface Tanda { distancia: number; viento: number }
export type Donde = 'ombligo' | 'barriga' | 'cuerpo' | 'cara' | 'suelo';
export interface Vuelo { camino: Estado[]; donde: Donde; puntos: number; dx: number; dy: number }

export const PASO = 1 / 240;
export const GRAVEDAD = 9.81;
/** Arco de madera ligero. Uno de competición pasa de 60, pero no daría tiempo a ver la curva. */
export const VELOCIDAD = 26;
export const RECORRIDO = 0.42;
/** La cuerda empuja como un muelle: un cuarto de oscilación, 25 ms. */
export const SUELTA = ((Math.PI / 2) * RECORRIDO) / VELOCIDAD;
export const LARGO = 0.85;
export const ARCO: Punto = { x: 0, y: 1.35, z: 0 };

/** Freno por metro: de punta el aire apenas nota la flecha; de lado, las plumas la empujan más. */
const FRENO = 0.006, FRENO_LADO = 0.02;
/** Las plumas la enderezan como a una veleta, con un cabeceo que se apaga. */
const VELETA = 22, AMORTIGUA = 7;

export const BARRIGA = { y: 1.75, radio: 1.3 };
export const DIANA = 0.95;
export const OMBLIGO = 0.17;

const RAD = Math.PI / 180;
export const direccion = (giro: number, alza: number): Punto => ({
  x: Math.sin(giro * RAD) * Math.cos(alza * RAD), y: Math.sin(alza * RAD), z: Math.cos(giro * RAD) * Math.cos(alza * RAD),
});

/** Pulso de verdad: el brazo deriva despacio, respira y, si aguantas mucho, tiembla. */
export function pulso(s: number, tension: number): { giro: number; alza: number } {
  const deriva = 0.22 * tension, cansancio = 0.02 + 0.13 * Math.min(1, Math.max(0, s - 2.5) / 3);
  return {
    giro: deriva * (Math.sin(s * 1.9) * 0.6 + Math.sin(s * 3.1 + 1) * 0.4) + cansancio * tension * Math.sin(s * 47) * Math.sin(s * 5.3),
    alza: deriva * (Math.sin(s * 1.5 + 2) * 0.7 + Math.sin(s * 3.7) * 0.3) + cansancio * tension * Math.sin(s * 53 + 1) * Math.sin(s * 4.1),
  };
}

export function volar(giro: number, alza: number, tension: number, { distancia, viento }: Tanda): Vuelo {
  const d = direccion(giro, alza), k = tension * VELOCIDAD;
  let e: Estado = { p: { ...ARCO }, v: { x: d.x * k, y: d.y * k, z: d.z * k }, d };
  let w = { x: 0, y: 0 };
  const camino = [e];
  for (let i = 0; i < 5 / PASO; i++) {
    const { p, v } = e, ux = v.x - viento, rapidez = Math.hypot(ux, v.y, v.z);
    const nv = {
      x: v.x - FRENO_LADO * rapidez * ux * PASO,
      y: v.y - (GRAVEDAD + FRENO * rapidez * v.y) * PASO,
      z: v.z - FRENO * rapidez * v.z * PASO,
    };
    // La punta busca el aire que le viene de frente: cae con la curva y se tuerce contra el viento.
    w = {
      x: w.x + (((ux / rapidez - e.d.x) * VELETA ** 2) - 2 * AMORTIGUA * w.x) * PASO,
      y: w.y + (((v.y / rapidez - e.d.y) * VELETA ** 2) - 2 * AMORTIGUA * w.y) * PASO,
    };
    const dx = e.d.x + w.x * PASO, dy = e.d.y + w.y * PASO;
    const np = { x: p.x + (v.x + nv.x) / 2 * PASO, y: p.y + (v.y + nv.y) / 2 * PASO, z: p.z + (v.z + nv.z) / 2 * PASO };
    e = { p: np, v: nv, d: { x: dx, y: dy, z: Math.sqrt(Math.max(0.01, 1 - dx * dx - dy * dy)) } };
    camino.push(e);

    const x = np.x, y = np.y - BARRIGA.y, lejos = Math.hypot(x, y);
    if (np.y <= 0.02) return { camino, donde: 'suelo', puntos: 0, dx: x, dy: y };
    // Barriga redonda: el borde queda más al fondo que el ombligo.
    if (lejos < BARRIGA.radio && np.z >= distancia + BARRIGA.radio * 0.6 * (1 - Math.sqrt(1 - (lejos / BARRIGA.radio) ** 2))) {
      const r = lejos / DIANA;
      if (lejos <= OMBLIGO) return { camino, donde: 'ombligo', puntos: 150, dx: x, dy: y };
      if (r <= 1) return { camino, donde: 'barriga', puntos: Math.max(10, Math.round(100 * (1 - r))), dx: x, dy: y };
      return { camino, donde: 'cuerpo', puntos: 0, dx: x, dy: y };
    }
    if (np.z >= distancia + 0.4 && np.z < distancia + 0.9 && Math.hypot(x, np.y - 3.1) < 0.5) return { camino, donde: 'cara', puntos: 0, dx: x, dy: y };
  }
  return { camino, donde: 'suelo', puntos: 0, dx: 0, dy: 0 };
}
