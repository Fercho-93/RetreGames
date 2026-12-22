import { crearAzar } from '../../nucleo/azar.ts';

// Todo lo que decide los puntos está aquí y no depende de la pantalla: con la semilla y las jugadas se
// puede repetir la partida en un servidor. Las medidas van en unidades de un escenario de 360 × 640.
export const ANCHO = 360;
export const ALTO = 640;
export const ARCO = { x: 180, y: 560 };
export const RADIO = 78;
export const DISPAROS = 8;
export const MS_POR_DISPARO = 8000;
export const MS_VUELO = 450;
export const TENSION_MINIMA = 25;
export const TENSION_MAXIMA = 170;
export const PUNTOS_OMBLIGO = 150;
export const PUNTOS_MAXIMOS = DISPAROS * PUNTOS_OMBLIGO;

const FUERZA = 2.6;
const EMPUJE_VIENTO = 9;
const CENTRO = { x: 180, y: 262 };
const OMBLIGO = 0.12;

export interface Ronda {
  viento: number;
  ampX: number;
  ampY: number;
  periodo: number;
  fase: number;
}

/** ms desde que empieza el disparo y tensión del arco en décimas. Todo enteros, para que se repita exacto. */
export type Jugada = [ms: number, tx: number, ty: number];

export interface Impacto {
  x: number;
  y: number;
  puntos: number;
  tipo: 'ombligo' | 'barriga' | 'cara' | 'fallo' | 'tarde';
}

/** Ocho disparos: los primeros fáciles, los últimos con el barrigón bailando. */
export function crearRondas(semilla: number): Ronda[] {
  const azar = crearAzar(semilla);
  return Array.from({ length: DISPAROS }, (_, i) => {
    const maxViento = Math.min(5, i + 1);
    return {
      viento: i === 0 ? 0 : Math.round((azar() * 2 - 1) * maxViento),
      ampX: i < 2 ? 0 : 14 + i * 7 + azar() * 12,
      ampY: i < 5 ? 0 : 6 + azar() * 12,
      periodo: 3600 - i * 210 + azar() * 500,
      fase: azar() * Math.PI * 2,
    };
  });
}

export function posicionBarriga(r: Ronda, ms: number): { x: number; y: number } {
  const a = (ms / r.periodo) * Math.PI * 2 + r.fase;
  return { x: CENTRO.x + Math.sin(a) * r.ampX, y: CENTRO.y + Math.sin(a * 2) * r.ampY };
}

/** Recorta el gesto a la tensión máxima y lo pasa a décimas. */
export function tensar(dx: number, dy: number): [number, number] {
  const largo = Math.hypot(dx, dy);
  const k = largo > TENSION_MAXIMA ? TENSION_MAXIMA / largo : 1;
  return [Math.round(dx * k * 10), Math.round(dy * k * 10)];
}

export function destino(tx: number, ty: number, viento: number): { x: number; y: number } {
  return { x: ARCO.x - (tx / 10) * FUERZA + viento * EMPUJE_VIENTO, y: ARCO.y - (ty / 10) * FUERZA };
}

export function resolver(r: Ronda, [ms, tx, ty]: Jugada): Impacto {
  const { x, y } = destino(tx, ty, r.viento);
  if (ms >= MS_POR_DISPARO) return { x, y, puntos: 0, tipo: 'tarde' };
  const b = posicionBarriga(r, ms + MS_VUELO);
  const d = Math.hypot(x - b.x, y - b.y) / RADIO;
  if (d <= OMBLIGO) return { x, y, puntos: PUNTOS_OMBLIGO, tipo: 'ombligo' };
  if (d <= 1) return { x, y, puntos: Math.max(10, Math.round(100 * (1 - d))), tipo: 'barriga' };
  const enLaCara = Math.hypot(x - b.x, y - (b.y - 122)) < 36;
  return { x, y, puntos: 0, tipo: enLaCara ? 'cara' : 'fallo' };
}

export function puntuar(semilla: number, jugadas: Jugada[]): number {
  const rondas = crearRondas(semilla);
  return jugadas.slice(0, DISPAROS).reduce((s, j, i) => s + resolver(rondas[i]!, j).puntos, 0);
}
