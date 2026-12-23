import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras: qué sierras salen y cuánto se parece a cada una la que se dibuja. Todo en metros.
// Una línea es la altura en cada columna, de izquierda a derecha: en cada sitio solo hay una.

/** La sierra mide un kilómetro de ancho y no pasa de `TECHO`. */
export const ANCHO = 1000, TECHO = 600, PASO = 5, COLUMNAS = ANCHO / PASO + 1;
/** Agujas de cada sierra. La primera es la de prueba. */
export const AGUJAS = [2, 3, 4, 5, 7], SIERRAS_QUE_CUENTAN = AGUJAS.length - 1;
/** Segundos que tarda el claro en cruzar la sierra, y los que hay para dibujarla. */
export const PASE = 6, TIEMPO = 18;
/** Lo ancho que es el claro. Nunca deja ver la sierra entera. */
export const CLARO = 380;
export const PUNTOS_POR_SIERRA = 100, PUNTOS_MAXIMOS = PUNTOS_POR_SIERRA * SIERRAS_QUE_CUENTAN;

export interface Punto { x: number; y: number }
/** `agujas` y `collados`, por orden. Cada collado está a la derecha de su aguja; el pie izquierdo y el derecho no cuentan. */
export interface Sierra { linea: number[]; agujas: Punto[]; collados: Punto[] }

function crearSierra(azar: () => number, n: number): Sierra {
  // Cimas y collados caen en una columna: si no, la línea no llegaría a su punta.
  const entre = (a: number, b: number) => a + azar() * (b - a), enColumna = (x: number) => Math.round(x / PASO) * PASO;
  for (;;) {
    // Los huecos entre agujas son desiguales, y los de los lados, más cortos.
    const huecos = Array.from({ length: n + 1 }, (_, i) => entre(0.6, 1.6) * (i % n ? 1 : 0.62)), total = huecos.reduce((a, b) => a + b);
    let x = 0;
    const agujas = Array.from({ length: n }, (_, i) => ({ x: enColumna((x += huecos[i]! / total) * ANCHO), y: Math.round(entre(200, TECHO)) }));
    const alturas = agujas.map(a => a.y);
    // Cada una distinta de la de al lado, y siempre una alta y otra baja: si no, no hay qué recordar.
    if (Math.max(...alturas) < 530 || Math.min(...alturas) > 360 || alturas.some((y, i) => i && Math.abs(y - alturas[i - 1]!) < 55)) continue;
    const collados = agujas.slice(1).map((b, i) => {
      const a = agujas[i]!, bajo = Math.min(a.y, b.y);
      return { x: enColumna(a.x + (b.x - a.x) * entre(0.36, 0.64)), y: Math.round(Math.min(bajo - 85, bajo * entre(0.25, 0.8))) };
    });
    const nudos = [{ x: 0, y: Math.round(entre(40, 150)) }, ...agujas.flatMap((a, i) => collados[i] ? [a, collados[i]] : [a]), { x: ANCHO, y: Math.round(entre(40, 150)) }];
    // Redondas arriba y con el collado en pico, como las de Montserrat. Cada ladera cae a su manera.
    const formas = nudos.map(() => entre(1.8, 3.2)), linea: number[] = [];
    for (let i = 0, k = 0; i < COLUMNAS; i++) {
      const en = i * PASO;
      while (en > nudos[k + 1]!.x) k++;
      const a = nudos[k]!, b = nudos[k + 1]!, sube = k % 2 === 0, [cima, pie] = sube ? [b, a] : [a, b];
      linea.push(pie.y + (cima.y - pie.y) * (1 - (Math.abs(en - cima.x) / (b.x - a.x)) ** formas[k]!));
    }
    // La joroba que haría cualquiera sin mirar no puede servir.
    if (valorar(linea, joroba) <= 25) return { linea, agujas, collados };
  }
}

/** La de prueba y las que cuentan. */
export function crearPrograma(semilla: number): Sierra[] {
  const azar = crearAzar(semilla);
  return AGUJAS.map(n => crearSierra(azar, n));
}

/** Lo que cuenta un metro de lado frente a uno de alto. Con uno, siete dientes iguales puntuarían como siete agujas recordadas; solo de alto, correr un pelo una pared lo hundiría todo. */
const LADO = 2.5, ANCHA = PASO * LADO;
/** De cada columna de `a`, los metros que hay hasta el punto más cercano de `b`; de media. */
function separa(a: number[], b: number[]): number {
  let suma = 0;
  for (let i = 0; i < COLUMNAS; i++) {
    const y = a[i]!;
    let cerca = Math.abs(b[i]! - y);
    const tramo = (j: number, x: number) => {
      const y0 = b[j]!, dy = b[j + 1]! - y0, k = Math.max(0, Math.min(1, (x * ANCHA + (y - y0) * dy) / (ANCHA * ANCHA + dy * dy)));
      cerca = Math.min(cerca, Math.hypot(k * ANCHA - x, y0 + k * dy - y));
    };
    for (let d = 0; d * ANCHA < cerca; d++) {
      if (i + d + 1 < COLUMNAS) tramo(i + d, -d * ANCHA);
      if (i - d - 1 >= 0) tramo(i - d - 1, (d + 1) * ANCHA);
    }
    suma += cerca;
  }
  return suma / COLUMNAS;
}
/** Metros que se separan las dos líneas, de media. Se mide de una a otra y al revés, y vale lo peor: un garabato que pase por todas partes no cuela. */
export const distancia = (a: number[], b: number[]): number => Math.max(separa(a, b), separa(b, a));

/** Lo que se separa de la sierra la mejor raya recta: la que va a la altura de en medio. */
export function deUnaRaya(linea: number[]): number {
  const medio = [...linea].sort((a, b) => a - b)[COLUMNAS >> 1]!;
  return linea.reduce((s, y) => s + Math.abs(y - medio), 0) / COLUMNAS;
}

/** Lo que vale una línea para esa sierra: clavada, 100; lo mismo que una raya, cero. Una imposible no vale nada. */
export function valorar(sierra: number[], dibujo: number[]): number {
  if (dibujo.length !== COLUMNAS || dibujo.some(y => !(y >= 0 && y <= TECHO))) return 0;
  return Math.max(0, Math.round(PUNTOS_POR_SIERRA * (1 - distancia(sierra, dibujo) / deUnaRaya(sierra))));
}

/** Puntos de la partida: se suman las que cuentan. La de prueba no viene en `jugadas`, y una sin dibujar va vacía. */
export const puntuar = (semilla: number, jugadas: number[][]): number =>
  crearPrograma(semilla).slice(1).reduce((suma, s, i) => suma + valorar(s.linea, jugadas[i] ?? []), 0);

/** Un cerro sin más, que es lo que se dibuja cuando no se ha visto nada. */
const joroba = Array.from({ length: COLUMNAS }, (_, i) => 90 + 380 * Math.sin(i / (COLUMNAS - 1) * Math.PI) ** 0.7);

/** El dibujo, con lo que falte unido en línea recta y los lados, a la altura de donde acaba. Sin nada dibujado, vacío. */
export function completar(dibujo: readonly (number | null)[]): number[] {
  const hechas = dibujo.flatMap((y, i) => y === null ? [] : [i]);
  if (!hechas.length) return [];
  let k = 0;
  return dibujo.map((y, i) => {
    if (y !== null) return y;
    while (k < hechas.length && hechas[k]! < i) k++;
    const b = hechas[k] ?? hechas[k - 1]!, a = hechas[k - 1] ?? b, ya = dibujo[a]!, yb = dibujo[b]!;
    return a === b ? ya : Math.round(ya + (yb - ya) * (i - a) / (b - a));
  });
}

/** La cima de la columna `i`. Si es roma, está en el medio de lo llano: así un temblor de la mano no la corre de sitio. */
function cima(linea: number[], i: number): Punto {
  let a = i, b = i;
  while (linea[a - 1]! >= linea[i]! - 8) a--;
  while (linea[b + 1]! >= linea[i]! - 8) b++;
  return { x: Math.round((a + b) / 2) * PASO, y: linea[i]! };
}
/** Las agujas de un dibujo: lo que sobresale 40 metros de lo que tiene a los lados. */
function cimas(linea: number[]): Punto[] {
  const sale: Punto[] = [];
  let alto = 0, bajo = 0, sube = true;
  linea.forEach((y, i) => {
    if (sube) {
      if (y > linea[alto]!) alto = i;
      else if (y < linea[alto]! - 40) { if (alto) sale.push(cima(linea, alto)); sube = false; bajo = i; }
    } else if (y < linea[bajo]!) bajo = i;
    else if (y > linea[bajo]! + 40) { sube = true; alto = i; }
  });
  if (sube && alto && alto < COLUMNAS - 1) sale.push(cima(linea, alto));
  return sale;
}

export interface Fallo {
  tipo: 'falta' | 'sobra' | 'alta' | 'lado' | 'collado';
  /** De qué aguja se habla, desde 1. En un collado, la de su izquierda. */
  aguja: number;
  /** Metros de más (o a la derecha) o de menos (o a la izquierda). */
  metros: number;
  /** Lo que mide la tuya respecto a la buena. */
  veces: number;
  /** Dónde está en la buena y dónde en la tuya. */
  era: Punto; es: Punto;
}
/** Dónde falla más. Empareja las agujas de las dos por orden, que es como se recuerdan. */
export function peor({ linea, collados, ...sierra }: Sierra, dibujo: number[]): Fallo {
  const agujas = sierra.agujas.map(a => cima(linea, a.x / PASO)), mias = cimas(dibujo), n = agujas.length, m = mias.length, NO = 170;
  const cuesta: number[][] = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => i ? (j ? 0 : i * NO) : j * NO));
  const par = (i: number, j: number) => Math.hypot(agujas[i]!.x - mias[j]!.x, (agujas[i]!.y - mias[j]!.y) * 0.6);
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) cuesta[i]![j] = Math.min(cuesta[i - 1]![j - 1]! + par(i - 1, j - 1), cuesta[i - 1]![j]! + NO, cuesta[i]![j - 1]! + NO);
  const suya: number[] = Array(n).fill(-1), fallos: Fallo[] = [], en = (l: number[], x: number) => ({ x, y: l[Math.round(x / PASO)]! });
  for (let i = n, j = m; i || j;) {
    if (i && j && cuesta[i]![j] === cuesta[i - 1]![j - 1]! + par(i - 1, j - 1)) { suya[--i] = --j; continue; }
    if (i && cuesta[i]![j] === cuesta[i - 1]![j]! + NO) { const a = agujas[--i]!, es = en(dibujo, a.x); fallos.push({ tipo: 'falta', aguja: i + 1, metros: es.y - a.y, veces: 0, era: a, es }); } else {
      const es = mias[--j]!, era = en(linea, es.x);
      fallos.push({ tipo: 'sobra', aguja: i, metros: es.y - era.y, veces: 0, era, es });
    }
  }
  agujas.forEach((era, i) => {
    if (suya[i]! < 0) return;
    const es = mias[suya[i]!]!;
    fallos.push({ tipo: 'alta', aguja: i + 1, metros: es.y - era.y, veces: es.y / era.y, era, es }, { tipo: 'lado', aguja: i + 1, metros: es.x - era.x, veces: 1, era, es });
    const sigue = suya[i + 1], c = collados[i];
    if (!c || sigue === undefined || sigue < 0) return;
    let k = es.x / PASO;
    for (let q = k; q <= mias[sigue]!.x / PASO; q++) if (dibujo[q]! < dibujo[k]!) k = q;
    fallos.push({ tipo: 'collado', aguja: i + 1, metros: dibujo[k]! - c.y, veces: dibujo[k]! / c.y, era: c, es: { x: k * PASO, y: dibujo[k]! } });
  });
  // Equivocarse en cuántas hay es lo más gordo, salvo que la de más o de menos sea poca cosa.
  const pesa = (f: Fallo) => Math.abs(f.metros) * (f.tipo === 'falta' || f.tipo === 'sobra' ? 1.6 : f.tipo === 'collado' ? 0.8 : 1);
  return fallos.reduce((a, b) => pesa(b) > pesa(a) ? b : a);
}
