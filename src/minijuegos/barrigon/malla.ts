import * as THREE from 'three';
import { normalDe, type Forma } from './cuerpo.ts';

/** De los ejes de las reglas (z hacia el fondo) a los del dibujo (z hacia quien mira). */
export const V = (p: { x: number; y: number; z: number }) => new THREE.Vector3(p.x, p.y, -p.z);

/**
 * Convierte una forma dada por distancias en una malla lisa («surface nets»): un vértice por celda que cruza la superficie.
 * Las zonas lejanas se saltan por bloques. En el color guarda la sombra de los pliegues.
 */
export function mallar(forma: Forma, min: [number, number, number], max: [number, number, number], paso: number): THREE.BufferGeometry {
  const [nx, ny, nz] = [0, 1, 2].map(i => Math.ceil((max[i]! - min[i]!) / paso) + 1) as [number, number, number];
  const campo = new Float32Array(nx * ny * nz);
  const en = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const B = 6, alcance = (B / 2 + 1) * paso * Math.sqrt(3) * 1.3;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const lejos = forma(min[0] + (i + B / 2) * paso, min[1] + (j + B / 2) * paso, min[2] + (k + B / 2) * paso);
    const saltar = Math.abs(lejos) > alcance;
    for (let c = k; c < Math.min(nz, k + B); c++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = i; a < Math.min(nx, i + B); a++) {
      campo[en(a, b, c)] = saltar ? lejos : forma(min[0] + a * paso, min[1] + b * paso, min[2] + c * paso);
    }
  }

  const vertice = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [], nor: number[] = [], col: number[] = [], caras: number[] = [];
  const esquinas = [0, 1, 2, 3, 4, 5, 6, 7].map(e => [e & 1, (e >> 1) & 1, (e >> 2) & 1] as const);
  const aristas: [number, number][] = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let dentro = 0;
    for (let e = 0; e < 8; e++) {
      const [a, b, c] = esquinas[e]!;
      v[e] = campo[en(i + a, j + b, k + c)]!;
      if (v[e]! < 0) dentro++;
    }
    if (!dentro || dentro === 8) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of aristas) {
      const va = v[a]!, vb = v[b]!;
      if (va < 0 === vb < 0) continue;
      const u = va / (va - vb), A = esquinas[a]!, C = esquinas[b]!;
      x += A[0] + (C[0] - A[0]) * u;
      y += A[1] + (C[1] - A[1]) * u;
      z += A[2] + (C[2] - A[2]) * u;
      n++;
    }
    x = min[0] + (i + x / n) * paso;
    y = min[1] + (j + y / n) * paso;
    z = min[2] + (k + z / n) * paso;
    // Un último ajuste para que quede justo sobre la superficie.
    let m = normalDe(forma, x, y, z);
    const d = Math.max(-paso, Math.min(paso, forma(x, y, z)));
    x -= m.x * d; y -= m.y * d; z -= m.z * d;
    m = normalDe(forma, x, y, z);
    let sombra = 0;
    for (const h of [0.02, 0.05, 0.1, 0.18]) sombra += Math.max(0, h - forma(x + m.x * h, y + m.y * h, z + m.z * h)) / h;
    const luz = Math.max(0.25, 1 - sombra * 0.32);
    vertice[en(i, j, k)] = pos.length / 3;
    pos.push(x, y, -z);
    nor.push(m.x, m.y, -m.z);
    col.push(luz, luz, luz);
  }
  // Cada cara mira hacia donde mira la superficie.
  const cara = (a: number, b: number, c: number, d: number) => {
    const u = [0, 1, 2].map(i => pos[c * 3 + i]! - pos[a * 3 + i]!), w = [0, 1, 2].map(i => pos[d * 3 + i]! - pos[b * 3 + i]!);
    const fuera = (u[1]! * w[2]! - u[2]! * w[1]!) * nor[a * 3]! + (u[2]! * w[0]! - u[0]! * w[2]!) * nor[a * 3 + 1]! + (u[0]! * w[1]! - u[1]! * w[0]!) * nor[a * 3 + 2]!;
    if (fuera > 0) caras.push(a, b, c, a, c, d);
    else caras.push(a, c, b, a, d, c);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const aqui = campo[en(i, j, k)]! < 0;
    const celda = (a: number, b: number, c: number) => vertice[en(i - a, j - b, k - c)]!;
    if (aqui !== campo[en(i + 1, j, k)]! < 0) cara(celda(0, 1, 1), celda(0, 0, 1), celda(0, 0, 0), celda(0, 1, 0));
    if (aqui !== campo[en(i, j + 1, k)]! < 0) cara(celda(1, 0, 1), celda(0, 0, 1), celda(0, 0, 0), celda(1, 0, 0));
    if (aqui !== campo[en(i, j, k + 1)]! < 0) cara(celda(1, 1, 0), celda(0, 1, 0), celda(0, 0, 0), celda(1, 0, 0));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(caras);
  return g;
}

export interface Retoque {
  /** Declaraciones comunes a los dos programas. */
  comun?: string;
  /** Cambia `transformed` (posición en reposo). */
  vertice?: string;
  /** Cambia `objectNormal`. */
  normal?: string;
  /** Cambia `diffuseColor.rgb`; dispone de `vSitio`, la posición en reposo. */
  color?: string;
  /** Cambia `roughnessFactor`. */
  brillo?: string;
  /** Cambia `outgoingLight`, ya iluminado. */
  luz?: string;
  uniforms?: Record<string, THREE.IUniform>;
}

const RUIDO = /* glsl */`
  float azar3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float ruido(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(azar3(i), azar3(i + vec3(1,0,0)), f.x), mix(azar3(i + vec3(0,1,0)), azar3(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(azar3(i + vec3(0,0,1)), azar3(i + vec3(1,0,1)), f.x), mix(azar3(i + vec3(0,1,1)), azar3(i + vec3(1,1,1)), f.x), f.y), f.z);
  }`;

/** Añade código propio a un material de Three.js sin perder su iluminación. */
export function retocar<M extends THREE.Material>(material: M, r: Retoque): M {
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, r.uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSitio;\n${r.comun ?? ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${r.normal ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvSitio = position;\n${r.vertice ?? ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSitio;\n${RUIDO}\n${r.comun ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${r.color ?? ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${r.brillo ?? ''}`)
      .replace('#include <opaque_fragment>', `${r.luz ?? ''}\n#include <opaque_fragment>`);
  };
  const clave = JSON.stringify([r.comun, r.vertice, r.normal, r.color, r.brillo, r.luz]);
  material.customProgramCacheKey = () => clave;
  return material;
}

/** Tira flexible (palas, cuerda, cinta): sigue una línea de puntos con una sección ovalada que puede afinarse. */
export class Tira {
  readonly malla: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private lados: number;
  private tramos: number;

  constructor(material: THREE.Material, tramos: number, lados = 8) {
    this.lados = lados;
    this.tramos = tramos;
    const g = new THREE.BufferGeometry(), n = (tramos + 1) * lados, caras: number[] = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < tramos; i++) for (let j = 0; j < lados; j++) {
      const a = i * lados + j, b = i * lados + ((j + 1) % lados);
      caras.push(a, b, a + lados, b, b + lados, a + lados);
    }
    g.setIndex(caras);
    this.malla = new THREE.Mesh(g, material);
    this.malla.frustumCulled = false;
  }

  /** `lado`: hacia dónde va el ancho. `medidas(u)`: medio ancho y medio grosor en cada punto. */
  poner(linea: THREE.Vector3[], lado: THREE.Vector3, medidas: (u: number) => [number, number]): void {
    const pos = this.malla.geometry.attributes.position as THREE.BufferAttribute;
    const nor = this.malla.geometry.attributes.normal as THREE.BufferAttribute;
    const t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i <= this.tramos; i++) {
      const p = linea[i]!;
      t.subVectors(linea[Math.min(this.tramos, i + 1)]!, linea[Math.max(0, i - 1)]!).normalize();
      b.crossVectors(t, lado).normalize();
      a.crossVectors(b, t).normalize();
      const [ancho, grueso] = medidas(i / this.tramos);
      for (let j = 0; j < this.lados; j++) {
        const g = (j / this.lados) * Math.PI * 2, c = Math.cos(g), s = Math.sin(g), k = i * this.lados + j;
        pos.setXYZ(k, p.x + a.x * c * ancho + b.x * s * grueso, p.y + a.y * c * ancho + b.y * s * grueso, p.z + a.z * c * ancho + b.z * s * grueso);
        n.copy(a).multiplyScalar(c / ancho).addScaledVector(b, s / grueso).normalize();
        nor.setXYZ(k, n.x, n.y, n.z);
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
  }
}
