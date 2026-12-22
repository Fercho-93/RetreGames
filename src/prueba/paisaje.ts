import { crearAzar } from '../nucleo/azar.ts';

// Fondo pintado una sola vez, como una lámina de gouache: manchas suaves, sin líneas.

export type Lienzo = CanvasRenderingContext2D;
/** Convierte metros en puntos de pantalla. */
export interface Vista { w: number; h: number; horizonte: number; escala: (z: number) => number; suelo: (z: number) => number }

export function lamina(w: number, h: number, ppp: number): { lienzo: HTMLCanvasElement; c: Lienzo } {
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(w * ppp);
  lienzo.height = Math.round(h * ppp);
  const c = lienzo.getContext('2d')!;
  c.scale(ppp, ppp);
  return { lienzo, c };
}

/** Pincelada redonda de borde blando. */
function mancha(c: Lienzo, x: number, y: number, rx: number, ry: number, rgb: string, alfa: number, duro = 0.72): void {
  c.save();
  c.translate(x, y);
  c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgb(${rgb} / ${alfa})`);
  g.addColorStop(duro, `rgb(${rgb} / ${alfa})`);
  g.addColorStop(1, `rgb(${rgb} / 0)`);
  c.fillStyle = g;
  c.fillRect(-rx, -rx, rx * 2, rx * 2);
  c.restore();
}

/** Cúmulo: base plana y en sombra, copete iluminado por la izquierda. */
function nube(c: Lienzo, azar: () => number, x: number, y: number, ancho: number, alto: number): void {
  const bolas = Array.from({ length: 26 }, () => {
    const u = azar() * 2 - 1, techo = Math.sqrt(1 - u * u) ** 1.3 * (0.72 + 0.28 * Math.sin(u * 5 + ancho));
    return { x: x + u * ancho * 0.5, y: y - azar() ** 0.6 * techo * alto, r: alto * (0.17 + 0.17 * azar()) * (1.15 - Math.abs(u) * 0.55) };
  }).sort((a, b) => a.y - b.y);
  for (const b of bolas) mancha(c, b.x + b.r * 0.1, b.y + b.r * 0.2, b.r * 1.12, b.r, '188 211 230', 0.9, 0.8);
  for (const b of bolas) mancha(c, b.x, b.y, b.r, b.r * 0.92, '226 236 241', 0.9, 0.7);
  for (const b of bolas) mancha(c, b.x - b.r * 0.2, b.y - b.r * 0.24, b.r * 0.78, b.r * 0.7, '255 253 245', 0.95, 0.66);
  for (let i = 0; i < 7; i++) mancha(c, x + (azar() - 0.5) * ancho * 0.9, y + alto * 0.1, ancho * 0.16, alto * 0.09, '205 223 235', 0.55, 0.3);
}

export function pintarCielo({ w, h, horizonte }: Vista, ppp: number): HTMLCanvasElement {
  // Más ancho que la pantalla: las nubes se desplazan despacio.
  const W = w * 1.5, { lienzo, c } = lamina(W, h, ppp), azar = crearAzar(11);
  const g = c.createLinearGradient(0, 0, 0, horizonte);
  g.addColorStop(0, '#83bfe2');
  g.addColorStop(0.5, '#b1daea');
  g.addColorStop(0.85, '#e2f0e8');
  g.addColorStop(1, '#fbf1da');
  c.fillStyle = g;
  c.fillRect(0, 0, W, h);
  for (let i = 0; i < 60; i++) mancha(c, azar() * W, azar() * horizonte, 40 + azar() * 90, 8 + azar() * 16, '255 255 255', 0.045, 0.1);
  nube(c, azar, W * 0.14, horizonte * 0.8, w * 0.62, horizonte * 0.5);
  nube(c, azar, W * 0.66, horizonte * 0.86, w * 0.74, horizonte * 0.62);
  nube(c, azar, W * 0.4, horizonte * 0.9, w * 0.4, horizonte * 0.2);
  nube(c, azar, W * 0.95, horizonte * 0.5, w * 0.3, horizonte * 0.16);
  nube(c, azar, W * 0.33, horizonte * 0.27, w * 0.26, horizonte * 0.1);
  return lienzo;
}

function loma(c: Lienzo, w: number, base: number, alto: number, fase: number, color: string): void {
  c.beginPath();
  c.moveTo(-2, base + 60);
  for (let x = -2; x <= w + 4; x += 6) {
    c.lineTo(x, base - alto * (0.55 + 0.3 * Math.sin(x / w * 5 + fase) + 0.15 * Math.sin(x / w * 11 + fase * 2)));
  }
  c.lineTo(w + 4, base + 60);
  c.fillStyle = color;
  c.fill();
}

function arbol(c: Lienzo, azar: () => number, x: number, y: number, r: number): void {
  c.fillStyle = '#9a7b62';
  c.fillRect(x - r * 0.09, y - r * 0.9, r * 0.18, r * 0.95);
  const hojas = Array.from({ length: 13 }, () => ({ x: x + (azar() - 0.5) * r * 1.7, y: y - r * (0.95 + azar() * 1.15), r: r * (0.34 + azar() * 0.22) }));
  for (const f of hojas) mancha(c, f.x, f.y + f.r * 0.25, f.r * 1.1, f.r, '104 158 122', 1, 0.86);
  for (const f of hojas) mancha(c, f.x - f.r * 0.15, f.y - f.r * 0.1, f.r * 0.85, f.r * 0.75, '139 190 135', 1, 0.8);
  for (const f of hojas) mancha(c, f.x - f.r * 0.35, f.y - f.r * 0.35, f.r * 0.42, f.r * 0.34, '186 218 152', 0.85, 0.6);
}

/** Retrete de campo: tablas, tejado y la luna en la puerta. */
function caseta(c: Lienzo, x: number, y: number, e: number): void {
  const caja = (a: number, b: number, l: number, t: number, color: string) => { c.fillStyle = color; c.fillRect(x + a * e, y - b * e, l * e, t * e); };
  mancha(c, x + 0.3 * e, y, 1.3 * e, 0.18 * e, '92 140 98', 0.5, 0.4);
  caja(-0.7, 2.3, 1.4, 2.3, '#d9b48f');
  caja(0.3, 2.3, 0.4, 2.3, '#c39a78');
  caja(-0.48, 1.95, 0.9, 1.95, '#e9cba6');
  c.strokeStyle = 'rgb(140 100 75 / .35)';
  c.lineWidth = Math.max(0.8, 0.03 * e);
  for (const a of [-0.18, 0.12]) { c.beginPath(); c.moveTo(x + a * e, y - 1.95 * e); c.lineTo(x + a * e, y); c.stroke(); }
  c.fillStyle = '#8d6a55';
  c.beginPath();
  c.arc(x - 0.03 * e, y - 1.5 * e, 0.17 * e, 0.6, 5.2);
  c.quadraticCurveTo(x - 0.06 * e, y - 1.5 * e, x + 0.11 * e, y - 1.4 * e);
  c.fill();
  c.fillStyle = '#d98f86';
  c.beginPath();
  c.moveTo(x - 0.95 * e, y - 2.2 * e); c.lineTo(x - 0.05 * e, y - 2.85 * e); c.lineTo(x + 0.95 * e, y - 2.2 * e);
  c.closePath();
  c.fill();
  c.fillStyle = '#c0766f';
  c.beginPath();
  c.moveTo(x - 0.05 * e, y - 2.85 * e); c.lineTo(x + 0.95 * e, y - 2.2 * e); c.lineTo(x + 0.4 * e, y - 2.2 * e);
  c.closePath();
  c.fill();
}

export function pintarPrado(vista: Vista, ppp: number): HTMLCanvasElement {
  const { w, h, horizonte: hz, escala, suelo } = vista, { lienzo, c } = lamina(w, h, ppp), azar = crearAzar(5);
  loma(c, w, hz + 2, hz * 0.2, 1.2, '#b9d6dc');
  loma(c, w, hz + 4, hz * 0.12, 3.6, '#a5cdbf');
  for (let i = 0; i < 40; i++) mancha(c, azar() * w, hz - 2 - azar() * 7, 8 + azar() * 9, 6 + azar() * 5, i % 3 ? '136 187 156' : '160 203 163', 0.9, 0.7);

  const g = c.createLinearGradient(0, hz, 0, h);
  g.addColorStop(0, '#d5e6a6');
  g.addColorStop(0.14, '#bcdc92');
  g.addColorStop(0.5, '#98c97f');
  g.addColorStop(1, '#6fae72');
  c.fillStyle = g;
  c.fillRect(0, hz, w, h - hz);

  // Pinceladas tumbadas, más largas cuanto más cerca.
  for (let i = 0; i < 520; i++) {
    const z = 0.2 + 60 * azar() ** 2.4, e = escala(z), y = suelo(z), claro = azar();
    mancha(c, azar() * w, y, e * (0.35 + azar() * 0.7), e * 0.05, claro < 0.4 ? '226 238 160' : claro < 0.75 ? '122 184 118' : '88 158 108', 0.16, 0.2);
  }
  // Sombra de nube que cruza el prado.
  mancha(c, w * 0.9, suelo(34), w * 0.55, 9, '96 160 122', 0.35, 0.3);
  mancha(c, w * 0.05, suelo(9), w * 0.45, 26, '96 160 118', 0.26, 0.2);

  arbol(c, azar, w * 0.05, suelo(38), 34);
  arbol(c, azar, w * 0.14, suelo(46), 24);
  caseta(c, w * 0.86, suelo(30), escala(30) * 1.1);
  arbol(c, azar, w * 0.99, suelo(40), 30);

  // Flores: motas al fondo y corolas cerca.
  const colores = ['255 255 250', '250 190 196', '253 226 140', '214 196 236'];
  for (let i = 0; i < 230; i++) {
    const z = 0.4 + 34 * azar() ** 1.7, e = escala(z), x = azar() * w, y = suelo(z), r = Math.max(0.9, e * 0.014), color = colores[Math.floor(azar() * 4)]!;
    if (r < 1.8) { mancha(c, x, y, r * 1.3, r, color, 0.95, 0.6); continue; }
    c.strokeStyle = 'rgb(84 148 98 / .7)';
    c.lineWidth = r * 0.35;
    c.beginPath(); c.moveTo(x, y + r * 3.5); c.lineTo(x, y); c.stroke();
    for (let p = 0; p < 5; p++) mancha(c, x + Math.cos(p * 1.257) * r * 0.8, y + Math.sin(p * 1.257) * r * 0.6, r * 0.7, r * 0.6, color, 1, 0.8);
    mancha(c, x, y, r * 0.42, r * 0.36, '244 190 92', 1, 0.8);
  }
  return lienzo;
}

/** Grano de papel, en mosaico. */
export function pintarPapel(): HTMLCanvasElement {
  const { lienzo, c } = lamina(180, 180, 1), azar = crearAzar(3), datos = c.createImageData(180, 180);
  for (let i = 0; i < datos.data.length; i += 4) {
    datos.data[i] = 120; datos.data[i + 1] = 95; datos.data[i + 2] = 70;
    datos.data[i + 3] = azar() * 17;
  }
  c.putImageData(datos, 0, 0);
  return lienzo;
}
