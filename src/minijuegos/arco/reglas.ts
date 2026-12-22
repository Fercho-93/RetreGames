import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras y deterministas: con la semilla y las jugadas se recalculan los puntos en cualquier sitio.
// Metros, segundos, kilos y grados. x: derecha · y: arriba · z: hacia la diana, con el arco en 0.

export interface Punto { x: number; y: number; z: number }
/** `p`: la punta. `d`: hacia dónde apunta la flecha, que no siempre es hacia donde va. */
export interface Estado { p: Punto; v: Punto; d: Punto }
/** Lo que toca en un reto: es igual para todos y en todas sus tiradas. */
export interface Condiciones { distancia: number; viento: number }
export type Donde = 'diana' | 'paja' | 'madera' | 'suelo';
/** `dx` y `dy`: del centro de la diana al del astil, sobre el papel. `cruza`: el paso en que llega al plano de la diana, o −1. */
export interface Vuelo { camino: Estado[]; donde: Donde; puntos: number; dx: number; dy: number; cruza: number }

/** Lo que queda de un tiro, en enteros: giro e inclinación en centésimas de grado, tensión en milésimas y aguante en ms. */
export type Jugada = [giro: number, alza: number, tension: number, aguante: number];

/** Las que cuentan. Antes hay una de prueba, que no se anota. */
export const TIRADAS = 3;
export const PASO = 1 / 240;
export const GRAVEDAD = 9.81;

/** Arco de madera de iniciación, de unas 24 libras: guarda 27 J y le da a la flecha 20. */
export const VELOCIDAD = 42;
/** De la empuñadura a la cuerda en reposo, y lo que se abre de ahí a la cara. */
export const CUERDA = 0.18, RECORRIDO = 0.52;
/** La cuerda empuja como un muelle: un cuarto de oscilación, 19 ms. */
export const SUELTA = ((Math.PI / 2) * RECORRIDO) / VELOCIDAD;
/** Altura de la flecha en el arco. */
export const ALTURA = 1.5;
/** Por debajo de esta tensión la flecha no sale. */
export const TENSION_MINIMA = 0.4;
/** Con el peor viento basta con grado y medio de giro. */
export const GIRO_MAXIMO = 3, ALZA_MINIMA = -2, ALZA_MAXIMA = 20;

export interface Flecha { masa: number; largo: number; radio: number; inercia: number; freno: number; empuje: number; endereza: number }
/**
 * Cedro de 5/16 con plumas naturales. Los tres coeficientes, medidos en túnel de viento y referidos a la sección del astil:
 * freno de una flecha de madera con pluma (Sawada, 2012), y empuje de lado y enderezado por radián (Ortiz, 2020).
 */
export const FLECHA: Flecha = { masa: 0.023, largo: 0.75, radio: 0.004, inercia: 0.126 * 0.023 * 0.75 ** 2, freno: 3.5, empuje: 62.1, endereza: 33.9 };
/** El peso va delante, por la punta: el centro de gravedad queda a esta distancia de ella. */
const DELANTE = 0.38 * FLECHA.largo;

/** El viento se mide a dos metros. Sobre hierba crece con el logaritmo de la altura. */
const ALTURA_VIENTO = 2, HIERBA = 0.01;
export const vientoA = (y: number, viento: number) => viento * Math.log(Math.max(0.02, y) / HIERBA) / Math.log(ALTURA_VIENTO / HIERBA);

/** Diana de reglamento: papel de 122 cm con diez anillos, centro a 1,30 m y echada 12 grados hacia atrás, sobre un disco de paja. */
export const DIANA = { y: 1.3, radio: 0.61, anillo: 0.061, paja: 0.68, inclina: 12 * Math.PI / 180 };
/** Dónde está la pata delantera del caballete a cada altura, y su medio grueso. Asoma por encima de la paja, y un travesaño une las dos. */
export const pata = (y: number) => 0.62 - 0.27 * y, PATA = 0.03;
const enMadera = ({ x, y }: Punto, r = FLECHA.radio) => (y > 0 && y < 2.06 && Math.abs(Math.abs(x) - pata(y)) < PATA + r) || (Math.abs(y - 0.575) < 0.034 + r && Math.abs(x) < 0.53 + r);
/** Cada anillo son cien puntos y dentro se afina de uno en uno: 870 es un ocho a punto de ser nueve. */
export const PUNTOS_MAXIMOS = 1100;
/** Manda el borde del astil más cercano al centro: así, la flecha que toca la raya se lleva el anillo mejor, como en el reglamento. */
export function valorar(lejos: number): number {
  const borde = Math.max(0, lejos - FLECHA.radio) / DIANA.anillo;
  return borde > 10 ? 0 : Math.floor(PUNTOS_MAXIMOS - borde * 100 + 1e-9);
}

const RAD = Math.PI / 180;
export const direccion = (giro: number, alza: number): Punto => ({
  x: Math.sin(giro * RAD) * Math.cos(alza * RAD), y: Math.sin(alza * RAD), z: Math.cos(giro * RAD) * Math.cos(alza * RAD),
});

/** El ojo queda 11,5 cm por encima de la flecha: la cuerda se abre hasta debajo de la barbilla. */
const OJO = 0.115;
/** Dónde corta el plano de la diana la línea que va del ojo a la punta con el arco abierto: ahí se apunta, y no es donde da. */
export function mira(giro: number, alza: number, distancia: number): Punto {
  const d = direccion(giro, alza), abre = CUERDA + RECORRIDO, k = (distancia + d.z * abre) / (d.z * FLECHA.largo);
  return { x: d.x * (FLECHA.largo * k - abre), y: ALTURA - d.y * abre + OJO + (d.y * FLECHA.largo - OJO) * k, z: distancia };
}

/**
 * El tirón sacude el arco, el brazo se asienta en un segundo, deriva despacio y acaba cansándose. Cerca del tope tiembla.
 * La mano de la cuerda tampoco está quieta: cede o tira medio punto, y con poca fuerza eso pesa más en la caída.
 */
export function pulso(s: number, tension: number): { giro: number; alza: number; fuerza: number } {
  const asienta = 1 + 1.5 * Math.exp(-s / 0.5), cansa = Math.max(0, Math.min(1, (s - 6 + 2.5 * tension) / 3));
  const sacude = 0.7 * tension * Math.exp(-s / 0.28), deriva = (0.03 + 0.2 * tension ** 4) * asienta, temblor = 0.1 * tension ** 6 + 0.12 * tension * cansa;
  return {
    giro: deriva * (Math.sin(s * 1.9) * 0.6 + Math.sin(s * 3.1 + 1) * 0.4) + temblor * Math.sin(s * 57) * Math.cos(s * 5.3) + sacude * Math.sin(s * 41 + 2),
    alza: deriva * (Math.sin(s * 1.5 + 2) * 0.7 + Math.sin(s * 3.7) * 0.3) + temblor * Math.sin(s * 53 + 1) * Math.cos(s * 4.1) + sacude * Math.cos(s * 37),
    fuerza: 0.006 * asienta * (Math.sin(s * 2.3 + 0.5) * 0.6 + Math.sin(s * 4.3) * 0.4) - 0.012 * cansa,
  };
}

const mas = (a: Punto, b: Punto, k: number): Punto => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
const por = (a: Punto, b: Punto) => a.x * b.x + a.y * b.y + a.z * b.z;
const CERO: Punto = { x: 0, y: 0, z: 0 };

/** `c`: centro de gravedad. `w`: lo que cambia `d` por segundo. */
export interface Cuerpo { c: Punto; v: Punto; d: Punto; w: Punto }

/** Una varilla en el aire: el freno va contra la corriente; el empuje y el enderezado, según lo que se cruce con ella. */
function empujar({ c, v, d, w }: Cuerpo, aire: (y: number) => number, f: Flecha): Cuerpo {
  const u = { ...v, x: v.x - aire(c.y) }, rapidez = Math.hypot(u.x, u.y, u.z), q = 0.6 * Math.PI * f.radio ** 2 * rapidez;
  // Lo que `d` tiene de través en la corriente, y lo que la corriente tiene de través en la flecha.
  const cruza = mas(d, u, -por(d, u) / rapidez ** 2), lado = mas(u, d, -por(u, d)), cola = f.endereza * f.largo / f.empuje;
  const a = mas(mas({ x: 0, y: -GRAVEDAD, z: 0 }, u, -q * f.freno / f.masa), cruza, q * rapidez * f.empuje / f.masa);
  const gira = mas(mas(mas(CERO, lado, q * f.endereza * f.largo / f.inercia), w, -q * f.empuje * cola ** 2 / f.inercia), d, -por(w, w));
  return { c: v, v: a, d: w, w: gira };
}
const avanzar = (e: Cuerpo, k: Cuerpo, dt: number): Cuerpo => ({ c: mas(e.c, k.c, dt), v: mas(e.v, k.v, dt), d: mas(e.d, k.d, dt), w: mas(e.w, k.w, dt) });
/** Un paso, por el punto medio. */
export function mover(e: Cuerpo, dt: number, aire: (y: number) => number, f = FLECHA): Cuerpo {
  const n = avanzar(e, empujar(avanzar(e, empujar(e, aire, f), dt / 2), aire, f), dt);
  return { ...n, d: mas(CERO, n.d, 1 / Math.hypot(n.d.x, n.d.y, n.d.z)) };
}

/** Lo que le falta para el plano de la diana, y su altura sobre él desde el centro. */
const falta = (p: Punto, distancia: number) => distancia + (p.y - DIANA.y) * Math.tan(DIANA.inclina) - p.z;
const enPapel = (p: Punto) => (p.y - DIANA.y) / Math.cos(DIANA.inclina);

export function volar(giro: number, alza: number, tension: number, { distancia, viento }: Condiciones, paso = PASO): Vuelo {
  const d = direccion(giro, alza), aire = (y: number) => vientoA(y, viento);
  let e: Cuerpo = { c: mas({ x: 0, y: ALTURA, z: 0 }, d, FLECHA.largo - CUERDA - DELANTE), v: mas(CERO, d, tension * VELOCIDAD), d, w: CERO }, cruza = -1;
  const ver = ({ c, v, d }: Cuerpo): Estado => ({ p: mas(c, d, DELANTE), v, d }), camino = [ver(e)];
  for (;;) {
    e = mover(e, paso, aire);
    const antes = camino.at(-1)!.p, ahora = ver(e), a = falta(antes, distancia), b = falta(ahora.p, distancia);
    camino.push(ahora);
    // En un paso avanza 17 cm: el golpe se cuenta donde toca, no donde acaba el paso.
    const acabar = (f: number, donde: Donde): Vuelo => {
      const p = mas(antes, mas(ahora.p, antes, -1), f), dx = p.x, dy = enPapel(p);
      camino[camino.length - 1] = { ...ahora, p };
      return { camino, donde, puntos: donde === 'diana' ? valorar(Math.hypot(dx, dy)) : 0, dx, dy, cruza };
    };
    if (cruza < 0 && b <= 0) {
      const f = a / (a - b), q = mas(antes, mas(ahora.p, antes, -1), f), lejos = Math.hypot(q.x, enPapel(q));
      cruza = camino.length - 1;
      if (valorar(lejos)) return acabar(f, 'diana');
      if (lejos <= DIANA.paja) return acabar(f, 'paja');
      if (enMadera(q)) return acabar(f, 'madera');
    }
    if (ahora.p.y <= 0) return acabar(antes.y / (antes.y - ahora.p.y), 'suelo');
  }
}

/** Las mismas en la prueba y en las tres tiradas: así se corrige, y gana la puntería. */
export function crearCondiciones(semilla: number): Condiciones {
  const azar = crearAzar(semilla), distancia = 30 + 10 * Math.floor(azar() * 3);
  return { distancia, viento: (2 + Math.floor(azar() * 7)) / 2 * (azar() < 0.5 ? -1 : 1) };
}

/** Redondea y mete en los límites: ni el dibujo ni un enlace trucado pueden salirse de ellos. */
export function anotar(giro: number, alza: number, tension: number, aguante: number): Jugada {
  const entero = (n: number, a: number, b: number) => Math.max(a, Math.min(b, Math.round(Number(n) || 0)));
  return [
    entero(giro * 100, -GIRO_MAXIMO * 100, GIRO_MAXIMO * 100), entero(alza * 100, ALZA_MINIMA * 100, ALZA_MAXIMA * 100),
    entero(tension * 1000, TENSION_MINIMA * 1000, 1000), entero(aguante * 1000, 0, 60_000),
  ];
}

export function simular(condiciones: Condiciones, jugada: readonly number[]): Vuelo {
  const [giro, alza, tension, aguante] = anotar(jugada[0]! / 100, jugada[1]! / 100, jugada[2]! / 1000, jugada[3]! / 1000), p = pulso(aguante / 1000, tension / 1000);
  return volar(giro / 100 + p.giro, alza / 100 + p.alza, tension / 1000 * (1 + p.fuerza), condiciones);
}

/** Por dónde ha pasado respecto al centro, sobre el plano del papel, o cuántos metros le han faltado para llegar. */
export function desvio({ camino, donde, dx, dy, cruza }: Vuelo, distancia: number): { x: number; y: number; corta: number } {
  if (donde !== 'suelo') return { x: dx, y: dy, corta: 0 };
  if (cruza < 0 || cruza === camino.length - 1) return { x: dx, y: dy, corta: Math.max(0.01, distancia - camino.at(-1)!.p.z) };
  const a = camino[cruza - 1]!.p, b = camino[cruza]!.p, f = falta(a, distancia), p = mas(a, mas(b, a, -1), f / (f - falta(b, distancia)));
  return { x: p.x, y: enPapel(p), corta: 0 };
}

/** Llega a cualquier distancia sin que la mira se salga por arriba. */
export const FUERZA_BUENA = 0.9;
/** La misma jugada, movida hasta dar en el centro. Si con esa fuerza no se llega, con la buena. */
export function corregir(condiciones: Condiciones, [giro, alza, tension, aguante]: Jugada): Jugada {
  const { distancia } = condiciones, grados = 100 / RAD / distancia;
  for (const fuerza of [tension, FUERZA_BUENA * 1000]) {
    let j: Jugada = [giro, alza, fuerza, aguante];
    for (let i = 0; i < 20; i++) {
      const { x, y, corta } = desvio(simular(condiciones, j), distancia);
      if (!corta && Math.hypot(x, y) < 0.01) return j;
      if (corta && j[1] === ALZA_MAXIMA * 100) break;
      j = anotar((corta ? giro : j[0] - x * grados) / 100, (corta ? j[1] + 200 : j[1] - y * grados) / 100, fuerza / 1000, aguante / 1000);
    }
  }
  return [giro, alza, tension, aguante];
}

/** Vale la mejor tirada. */
export function puntuar(semilla: number, jugadas: readonly (readonly number[])[]): number {
  const condiciones = crearCondiciones(semilla);
  return Math.max(0, ...jugadas.slice(0, TIRADAS).map(j => simular(condiciones, j).puntos));
}
