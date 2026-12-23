import { crearAzar } from '../../nucleo/azar.ts';
import { TINTA, limitar, mezclar } from '../../nucleo/escena.ts';
import { ANCHO, COLUMNAS, PASO, TECHO } from './reglas.ts';

// Convierte una línea en montaña de Montserrat: roca pintada, recortada con el perfil, con la luz a la izquierda de cada aguja,
// una canal en cada collado y encinas donde agarran. Vale igual para la sierra buena que para el garabato.

/** El lienzo de una montaña: un punto por metro. A los lados de la sierra sobran `LADO` metros y por arriba, `AIRE`. */
export const LADO = 68, AIRE = 30, PIE = 80, MONTE = { ancho: ANCHO + 2 * LADO, alto: AIRE + TECHO + PIE };
/** Las cinco encinas de la lámina, en cuadros iguales. */
const MATAS = 5, MATA = 96;

const suave = (x: number, a: number, b: number) => { const t = limitar((x - a) / (b - a)); return t * t * (3 - 2 * t); };
let roca: ImageData, matas: HTMLImageElement;
export function cargarRoca(lamina: HTMLImageElement, encinas: HTMLImageElement): void {
  const l = document.createElement('canvas');
  l.width = MONTE.ancho; l.height = MONTE.alto;
  const c = l.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(lamina, 0, 0, MONTE.ancho, MONTE.alto);
  roca = c.getImageData(0, 0, MONTE.ancho, MONTE.alto);
  matas = encinas;
}

/** Alturas en cada metro, también por fuera de la sierra, donde cae hacia el valle. */
function contorno(linea: number[]): Float32Array {
  return Float32Array.from({ length: MONTE.ancho }, (_, px) => {
    const x = px - LADO, k = limitar(x, 0, ANCHO) / PASO, i = Math.min(COLUMNAS - 2, Math.floor(k)), fuera = Math.max(-x, x - ANCHO, 0) / LADO;
    return mezclar(linea[i]!, linea[i + 1]!, k - i) * (1 - 0.45 * fuera);
  });
}
/** Los hondos entre agujas, y las dos orillas: ahí cambia la luz. */
function hondos(y: Float32Array): number[] {
  const sale = [0];
  let alto = 0, bajo = 0, baja = false;
  y.forEach((v, i) => {
    if (baja) {
      if (v < y[bajo]!) bajo = i;
      else if (v > y[bajo]! + 25) { sale.push(bajo); baja = false; alto = i; }
    } else if (v > y[alto]!) alto = i;
    else if (v < y[alto]! - 25) { baja = true; bajo = i; }
  });
  return [...sale, y.length - 1];
}

export function esculpir(linea: number[]): HTMLCanvasElement {
  const { ancho, alto } = MONTE, y = contorno(linea), canales = hondos(y), lienzo = document.createElement('canvas'), c = lienzo.getContext('2d')!;
  lienzo.width = ancho; lienzo.height = alto;
  const im = c.createImageData(ancho, alto), d = im.data, r = roca.data, suelo = AIRE + TECHO;
  for (let x = 0; x < ancho; x++) {
    const cima = suelo - y[x]!, cuesta = (y[Math.min(ancho - 1, x + 7)]! - y[Math.max(0, x - 7)]!) / 14;
    let k = 0;
    while (k < canales.length - 2 && canales[k + 1]! <= x) k++;
    for (let py = Math.max(0, Math.floor(cima)); py < alto; py++) {
      const i = (py * ancho + x) * 4, hondo = py - cima, grano = (r[i]! - 190) / 60;
      // La canal serpentea al bajar. La sombra entra por el lado derecho de cada aguja, a brochazos: el borde lo pone el grano de la roca.
      const tuerce = 9 * Math.sin(py / 31 + k * 2) + 5 * Math.sin(py / 13), a = canales[k]!, b = canales[k + 1]!, u = (x + tuerce * Math.min(1, hondo / 60) - a) / Math.max(1, b - a);
      const sombra = 0.95 * suave(u - grano * 0.09, 0.5, 0.68) + 0.35 * suave(-cuesta, 0.6, 2.5) * (1 - suave(hondo, 20, 70)) + 0.5 * (1 - suave(u, 0, 0.09)) * (k ? 1 : 0);
      const s = limitar(sombra) * (1 - 0.35 * suave(hondo, 150, 420)), luz = 1 + 0.13 * (1 - suave(hondo, 3, 16)) * suave(cuesta, -0.2, 0.9), niebla = 0.5 * suave(py, suelo - 190, suelo + 10);
      d[i] = mezclar(r[i]! * luz * mezclar(1, 0.56, s), 226, niebla);
      d[i + 1] = mezclar(r[i + 1]! * luz * mezclar(1, 0.58, s), 222, niebla);
      d[i + 2] = mezclar(r[i + 2]! * luz * mezclar(1, 0.75, s), 202, niebla);
      d[i + 3] = 255 * limitar(hondo + 1);
    }
  }
  c.putImageData(im, 0, 0);

  // Encinas: en las canales y en alguna repisa. No cuelgan de una pared ni asoman por encima del perfil.
  const azar = crearAzar(7), mata = (x: number, py: number, talla: number) => {
    if (py - talla * 0.6 < suelo - Math.min(y[limitar(Math.round(x - talla * 0.4), 0, ancho - 1)]!, y[limitar(Math.round(x + talla * 0.4), 0, ancho - 1)]!)) return;
    c.drawImage(matas, Math.floor(azar() * MATAS) * MATA, 0, MATA, MATA, x - talla / 2, py - talla * 0.8, talla, talla);
  };
  const puestas: [number, number, number][] = [];
  canales.slice(1, -1).forEach(x => { for (let py = suelo - y[x]! + 26; py < suelo; py += 16 + azar() * 34) puestas.push([x + (azar() - 0.5) * 46, py, 24 + azar() ** 2 * 32]); });
  // Las sueltas, a corros.
  for (let n = 0; n < 17; n++) { const x = azar() * ancho, py = suelo - azar() ** 1.8 * 400; for (let i = azar() * 5; i > 0; i--) puestas.push([x + (azar() - 0.5) * 70, py + (azar() - 0.5) * 22, 20 + azar() ** 2 * 30]); }
  puestas.sort((a, b) => a[1] - b[1]).forEach(p => { mata(...p); });

  c.beginPath();
  y.forEach((v, x) => { c.lineTo(x, suelo - v); });
  c.lineWidth = 4.2; c.lineJoin = 'round'; c.strokeStyle = TINTA; c.stroke();
  return lienzo;
}
