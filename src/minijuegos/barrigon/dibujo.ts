import { ALTO, ANCHO, ARCO, RADIO } from './reglas.ts';

type C = CanvasRenderingContext2D;
const TINTA = '#2b2140';
const PIEL = '#f6bd92';
const LETRA = 'ui-rounded, system-ui, sans-serif';

export interface Pegado { dx: number; dy: number }
export type Cara = 'normal' | 'dolor' | 'risa' | 'susto';

function forma(c: C, relleno: string, traza: () => void, grosor = 4): void {
  c.beginPath();
  traza();
  c.fillStyle = relleno;
  c.fill();
  c.lineWidth = grosor;
  c.strokeStyle = TINTA;
  c.stroke();
}

/** Cuarto de baño. Pinta más allá del escenario para cubrir pantallas de cualquier proporción. */
export function fondo(c: C, margenX: number, margenY: number): void {
  const x0 = -margenX, x1 = ANCHO + margenX, y0 = -margenY, y1 = ALTO + margenY;
  const suelo = 432;
  c.fillStyle = '#bfe4dd';
  c.fillRect(x0, y0, x1 - x0, suelo - y0);
  c.strokeStyle = '#a5d3cb';
  c.lineWidth = 2;
  c.beginPath();
  for (let x = Math.floor(x0 / 45) * 45; x <= x1; x += 45) { c.moveTo(x, y0); c.lineTo(x, suelo); }
  for (let y = suelo; y >= y0; y -= 45) { c.moveTo(x0, y); c.lineTo(x1, y); }
  c.stroke();
  c.fillStyle = '#8c7fb8';
  c.fillRect(x0, suelo, x1 - x0, y1 - suelo);
  c.fillStyle = '#7d70aa';
  for (let f = 0; suelo + f * 40 < y1; f++) {
    for (let x = Math.floor(x0 / 80) * 80 + (f % 2) * 40; x < x1; x += 80) c.fillRect(x, suelo + f * 40, 40, 40);
  }
  c.fillStyle = TINTA;
  c.fillRect(x0, suelo - 2, x1 - x0, 4);
}

function desatascador(c: C, escala: number): void {
  c.save();
  c.scale(escala, escala);
  forma(c, '#d99a4e', () => c.roundRect(-5, 0, 10, 74, 4));
  forma(c, '#e8492f', () => {
    c.moveTo(-22, 6);
    c.quadraticCurveTo(-20, -20, 0, -20);
    c.quadraticCurveTo(20, -20, 22, 6);
    c.closePath();
  });
  c.restore();
}

export function barrigon(c: C, x: number, y: number, ms: number, temblor: number, cara: Cara, pegados: Pegado[]): void {
  const pie = 442;
  c.save();
  c.lineJoin = c.lineCap = 'round';
  c.fillStyle = 'rgba(43,33,64,.25)';
  c.beginPath();
  c.ellipse(x, pie + 8, 78, 11, 0, 0, Math.PI * 2);
  c.fill();

  for (const s of [-1, 1]) {
    forma(c, PIEL, () => c.roundRect(x + s * 30 - 13, y + 60, 26, pie - y - 60, 10));
    forma(c, '#f06ba0', () => c.roundRect(x + s * 36 - 22, pie - 8, 44, 16, 8));
  }
  // Brazos en jarras.
  for (const [grosor, color] of [[30, TINTA], [22, PIEL]] as const) {
    c.lineWidth = grosor;
    c.strokeStyle = color;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(x + s * 50, y - 70);
      c.lineTo(x + s * 104, y - 18);
      c.lineTo(x + s * 66, y + 34);
      c.stroke();
    }
  }
  // Camiseta que no llega a tapar nada, y toalla.
  forma(c, '#fff', () => { c.moveTo(x - 44, y - 92); c.lineTo(x + 44, y - 92); c.lineTo(x + 70, y - 10); c.lineTo(x - 70, y - 10); c.closePath(); });
  forma(c, '#ffc93c', () => c.roundRect(x - 66, y + 42, 132, 62, 12));

  const g = 1 + temblor * 0.09, h = 1 - temblor * 0.09;
  c.save();
  c.translate(x, y);
  c.scale(g, h);
  forma(c, PIEL, () => c.ellipse(0, 0, RADIO + 7, RADIO + 5, 0, 0, Math.PI * 2), 5);
  c.globalAlpha = 0.88;
  for (const [r, color] of [[1, '#fff'], [0.8, '#e8492f'], [0.6, '#fff'], [0.4, '#e8492f'], [0.22, '#fff']] as const) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(0, 0, RADIO * r, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
  c.fillStyle = TINTA;
  c.beginPath();
  c.ellipse(0, 0, 6, 8, 0, 0, Math.PI * 2);
  c.fill();
  c.restore();

  cabeza(c, x, y - 122 + Math.sin(ms / 600) * 2, cara);

  for (const p of pegados) {
    c.save();
    c.translate(x + p.dx * g, y + p.dy * h);
    c.rotate(p.dx / 160);
    desatascador(c, 0.5);
    c.restore();
  }
  c.restore();
}

function cabeza(c: C, x: number, y: number, cara: Cara): void {
  forma(c, PIEL, () => c.ellipse(x, y, 34, 36, 0, 0, Math.PI * 2));
  // Gorro de ducha con lunares.
  forma(c, '#6fb7ff', () => {
    c.moveTo(x - 38, y - 10);
    c.bezierCurveTo(x - 44, y - 58, x + 44, y - 58, x + 38, y - 10);
    c.quadraticCurveTo(x, y - 22, x - 38, y - 10);
  });
  c.fillStyle = '#fff';
  for (const [dx, dy] of [[-18, -26], [2, -36], [20, -24]] as const) {
    c.beginPath();
    c.arc(x + dx, y + dy, 4, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = c.fillStyle = TINTA;
  c.lineWidth = 3.5;
  for (const s of [-1, 1]) {
    c.beginPath();
    if (cara === 'dolor') {
      c.moveTo(x + s * 18, y - 6); c.lineTo(x + s * 8, y); c.lineTo(x + s * 18, y + 5);
      c.stroke();
    } else if (cara === 'risa') {
      c.arc(x + s * 13, y + 2, 6, Math.PI, 0);
      c.stroke();
    } else {
      c.arc(x + s * 13, y, cara === 'susto' ? 5.5 : 3.5, 0, Math.PI * 2);
      c.fill();
    }
  }
  forma(c, '#f09a7c', () => c.ellipse(x, y + 8, 7, 6, 0, 0, Math.PI * 2), 3);
  c.beginPath();
  c.fillStyle = TINTA;
  c.fillStyle = TINTA;
  if (cara === 'dolor' || cara === 'susto') { c.ellipse(x, y + 26, 7, 6, 0, 0, Math.PI * 2); c.fill(); }
  else { c.arc(x, y + 18, 10, 0.2, Math.PI - 0.2); c.stroke(); }
  forma(c, '#5b3a29', () => {
    c.moveTo(x, y + 13);
    c.quadraticCurveTo(x + 16, y + 10, x + 24, y + 21);
    c.quadraticCurveTo(x + 10, y + 23, x, y + 18);
    c.quadraticCurveTo(x - 10, y + 23, x - 24, y + 21);
    c.quadraticCurveTo(x - 16, y + 10, x, y + 13);
  }, 2);
}

export function proyectil(c: C, x: number, y: number, giro: number, escala: number): void {
  c.save();
  c.lineJoin = 'round';
  c.translate(x, y);
  c.rotate(giro);
  desatascador(c, escala);
  c.restore();
}

/** Arco con el desatascador cargado. `tx` y `ty` son la tensión actual. */
export function arco(c: C, tx: number, ty: number, cargado: boolean): void {
  const giro = ty > 4 ? Math.atan2(-tx, ty) : 0;
  const tension = Math.hypot(tx, ty) * 0.36;
  c.save();
  c.translate(ARCO.x, ARCO.y);
  c.rotate(giro);
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = '#fff';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(-88, 22);
  c.lineTo(0, 22 + tension);
  c.lineTo(88, 22);
  c.stroke();
  for (const [grosor, color] of [[15, TINTA], [8, '#d99a4e']] as const) {
    c.lineWidth = grosor;
    c.strokeStyle = color;
    c.beginPath();
    c.moveTo(-88, 22);
    c.quadraticCurveTo(-52, -26, 0, -22);
    c.quadraticCurveTo(52, -26, 88, 22);
    c.stroke();
  }
  if (cargado) {
    c.translate(0, tension - 50);
    desatascador(c, 1);
  }
  c.restore();
}

export function globo(c: C, texto: string, x: number, y: number): void {
  c.save();
  c.font = `800 17px ${LETRA}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  const w = c.measureText(texto).width + 28;
  const cx = Math.max(w / 2 + 8, Math.min(ANCHO - w / 2 - 8, x));
  forma(c, '#fff', () => c.roundRect(cx - w / 2, y - 19, w, 38, 16), 3.5);
  forma(c, '#fff', () => { c.moveTo(x - 8, y + 18); c.lineTo(x, y + 31); c.lineTo(x + 8, y + 18); }, 3.5);
  c.fillStyle = '#fff';
  c.fillRect(x - 7, y + 13, 14, 5);
  c.fillStyle = TINTA;
  c.fillText(texto, cx, y + 1);
  c.restore();
}

export function rotulo(c: C, texto: string, x: number, y: number, tam: number, color: string): void {
  c.save();
  c.font = `900 ${tam}px ${LETRA}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = tam / 4;
  c.strokeStyle = TINTA;
  c.strokeText(texto, x, y);
  c.fillStyle = color;
  c.fillText(texto, x, y);
  c.restore();
}

/** Nubes verdes que cruzan la pantalla hacia donde empuja el viento: más fuerza, más nubes y más rápidas. */
export function ventolera(c: C, viento: number, ms: number): void {
  const n = Math.abs(viento);
  c.save();
  c.fillStyle = 'rgba(126,166,60,.45)';
  for (let i = 0; i < n; i++) {
    const recorrido = (ms * (0.05 + n * 0.02) + i * 97) % (ANCHO + 80);
    const x = viento > 0 ? recorrido - 40 : ANCHO + 40 - recorrido;
    const y = 462 + ((i * 23) % 50);
    c.beginPath();
    for (const [dx, dy, r] of [[0, 0, 13], [14, 3, 10], [-13, 4, 9]] as const) {
      c.moveTo(x + dx + r, y + dy);
      c.arc(x + dx, y + dy, r, 0, Math.PI * 2);
    }
    c.fill();
  }
  c.restore();
}
