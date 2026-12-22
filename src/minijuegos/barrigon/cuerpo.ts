import type { Punto } from './reglas.ts';

// La forma del barrigón, como distancia a su piel: negativa dentro y positiva fuera, en metros.
// El dibujo y los choques salen de aquí, así que lo que se ve es exactamente lo que se golpea.
// Origen en el centro de la barriga y mirando hacia -z, que es hacia el arco.

export const RADIO_BARRIGA = 0.545;

/** Articulaciones del lado de x positiva; el otro es su espejo. */
export const HUESOS = {
  cuello: { x: 0, y: 0.66, z: 0.05 },
  hombro: { x: 0.35, y: 0.47, z: 0.12 },
  codo: { x: 0.65, y: 0.19, z: 0.12 },
  muneca: { x: 0.78, y: -0.1, z: 0 },
  cadera: { x: 0.2, y: -0.45, z: 0.1 },
  rodilla: { x: 0.215, y: -0.7, z: 0.07 },
  tobillo: { x: 0.215, y: -0.92, z: 0.1 },
};

/** Unión suave: `k` es cuánto se funden las dos formas, como carne y no como piezas sueltas. */
export function unir(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
}

export function elipse(x: number, y: number, z: number, rx: number, ry: number, rz: number): number {
  const ax = x / rx, ay = y / ry, az = z / rz, bx = ax / rx, by = ay / ry, bz = az / rz;
  const k0 = Math.sqrt(ax * ax + ay * ay + az * az), k1 = Math.sqrt(bx * bx + by * by + bz * bz);
  return k1 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
}

/** Cilindro de puntas redondas cuyo grosor pasa de `ra` a `rb`. */
export function tubo(x: number, y: number, z: number, a: Punto, b: Punto, ra: number, rb: number): number {
  const lx = b.x - a.x, ly = b.y - a.y, lz = b.z - a.z;
  const px = x - a.x, py = y - a.y, pz = z - a.z;
  const u = Math.max(0, Math.min(1, (px * lx + py * ly + pz * lz) / (lx * lx + ly * ly + lz * lz)));
  const dx = px - lx * u, dy = py - ly * u, dz = pz - lz * u;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - ra - (rb - ra) * u;
}

const { cuello, hombro, codo, muneca, cadera, rodilla, tobillo } = HUESOS;
const NUCA = { x: 0, y: 0.8, z: 0.05 };
const PALMA = { x: 0.8, y: -0.2, z: -0.03 };

export function cabeza(x: number, y: number, z: number): number {
  const s = Math.abs(x);
  let d = elipse(x, y - 0.9, z - 0.01, 0.195, 0.225, 0.205);
  d = unir(d, elipse(s - 0.095, y - 0.83, z + 0.105, 0.095, 0.085, 0.09), 0.06);
  return unir(d, elipse(x, y - 0.71, z + 0.03, 0.175, 0.085, 0.16), 0.06);
}

/** Tronco, cabeza, brazos y piernas. Es simétrico: basta con medir un lado. */
export function piel(x: number, y: number, z: number): number {
  const s = Math.abs(x);
  let d = Math.sqrt(x * x + y * y + z * z) - RADIO_BARRIGA;
  d = unir(d, elipse(x, y - 0.42, z - 0.12, 0.37, 0.24, 0.24), 0.14);
  d = unir(d, elipse(s - 0.17, y - 0.47, z + 0.1, 0.16, 0.115, 0.14), 0.05);
  d = unir(d, elipse(x, y + 0.42, z - 0.1, 0.4, 0.2, 0.29), 0.1);
  let brazo = tubo(s, y, z, hombro, codo, 0.115, 0.085);
  brazo = unir(brazo, tubo(s, y, z, codo, muneca, 0.082, 0.055), 0.04);
  brazo = unir(brazo, tubo(s, y, z, muneca, PALMA, 0.05, 0.062), 0.03);
  d = unir(d, brazo, 0.07);
  let pierna = tubo(s, y, z, cadera, rodilla, 0.165, 0.11);
  pierna = unir(pierna, tubo(s, y, z, rodilla, tobillo, 0.1, 0.065), 0.05);
  d = unir(d, pierna, 0.06);
  if (y > 0.4) {
    d = unir(d, tubo(x, y, z, cuello, NUCA, 0.15, 0.13), 0.07);
    d = unir(d, cabeza(x, y, z), 0.05);
  }
  return d;
}

export type Forma = (x: number, y: number, z: number) => number;

/** Hacia dónde mira la superficie más cercana. */
export function normalDe(forma: Forma, x: number, y: number, z: number, e = 0.002): Punto {
  const nx = forma(x + e, y, z) - forma(x - e, y, z);
  const ny = forma(x, y + e, z) - forma(x, y - e, z);
  const nz = forma(x, y, z + e) - forma(x, y, z - e);
  const n = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
  return { x: nx / n, y: ny / n, z: nz / n };
}
