import {
  FUERZA_MINIMA, INCLINACION_MAXIMA, PARED_FONDO, PARED_LADO, RADIO_BARRIGA, RADIO_DIANA, SALIDA, direccion,
  type Estado, type Punto,
} from './reglas.ts';

type C = CanvasRenderingContext2D;

export const ANCHO = 360;
export const ALTO = 640;
/** Barra de fuerza: el dedo tira de ella hacia abajo. */
export const BARRA = { x: 326, y: 318, ancho: 24, largo: 200 };
export const PANEL_ALTO = 74;

const TINTA = '#2b2140';
const PIEL = '#f6bd92';
const LETRA = 'ui-rounded, system-ui, sans-serif';
/** El barrigón se dibuja en unidades propias: 78 son el radio de la diana. */
const RADIO = 78;
const UNIDADES = RADIO / RADIO_DIANA;

export type Cara = 'normal' | 'dolor' | 'risa' | 'susto';

// ---------- Cámara: detrás del arco, a la altura de los ojos ----------

const CAMARA = { y: 1.7, z: -2.8, foco: 1150, horizonte: 190 };

/** De metros a pantalla. `k` son los píxeles por metro a esa distancia. */
export function proyectar(p: Punto): { x: number; y: number; k: number } {
  const k = CAMARA.foco / Math.max(0.3, p.z - CAMARA.z);
  return { x: ANCHO / 2 + p.x * k, y: CAMARA.horizonte + (CAMARA.y - p.y) * k, k };
}

const suma = (p: Punto, d: Punto, n: number): Punto => ({ x: p.x + d.x * n, y: p.y + d.y * n, z: p.z + d.z * n });

function forma(c: C, relleno: string, traza: () => void, grosor = 4): void {
  c.beginPath();
  traza();
  c.fillStyle = relleno;
  c.fill();
  c.lineWidth = grosor;
  c.strokeStyle = TINTA;
  c.stroke();
}

function linea(c: C, a: Punto, b: Punto): void {
  const p = proyectar(a), q = proyectar(b);
  c.moveTo(p.x, p.y);
  c.lineTo(q.x, q.y);
}

/** Cuarto de baño largo en perspectiva, con las mismas paredes contra las que choca el tiro. */
export function fondo(c: C, margenX: number, margenY: number): void {
  const x0 = -margenX, x1 = ANCHO + margenX, y0 = -margenY, y1 = ALTO + margenY;
  const cerca = -2.4, cielo = 14;
  c.fillStyle = '#a9d6ce';
  c.fillRect(x0, y0, x1 - x0, y1 - y0);
  const a = proyectar({ x: -PARED_LADO, y: 0, z: PARED_FONDO }), b = proyectar({ x: PARED_LADO, y: 0, z: PARED_FONDO });
  c.fillStyle = '#c9ebe5';
  c.fillRect(a.x, y0, b.x - a.x, a.y - y0);

  c.strokeStyle = '#93c4bb';
  c.lineWidth = 1.2;
  c.beginPath();
  for (let y = 0.5; y < cielo; y += 0.5) {
    linea(c, { x: -PARED_LADO, y, z: PARED_FONDO }, { x: PARED_LADO, y, z: PARED_FONDO });
    for (const s of [-1, 1]) linea(c, { x: s * PARED_LADO, y, z: cerca }, { x: s * PARED_LADO, y, z: PARED_FONDO });
  }
  for (let x = -PARED_LADO; x <= PARED_LADO + 0.01; x += PARED_LADO / 4) linea(c, { x, y: 0, z: PARED_FONDO }, { x, y: cielo, z: PARED_FONDO });
  for (const s of [-1, 1]) for (let z = 0; z < PARED_FONDO; z++) linea(c, { x: s * PARED_LADO, y: 0, z }, { x: s * PARED_LADO, y: cielo, z });
  c.stroke();

  // Baldosas de un metro de fondo: sirven para medir la distancia a ojo.
  const ancho = PARED_LADO / 2;
  for (let f = -3; f < PARED_FONDO; f++) {
    for (let i = 0; i < 4; i++) {
      const z = Math.max(cerca, f), z2 = Math.min(PARED_FONDO, f + 1), x = -PARED_LADO + i * ancho;
      const e = [{ x, y: 0, z }, { x: x + ancho, y: 0, z }, { x: x + ancho, y: 0, z: z2 }, { x, y: 0, z: z2 }].map(proyectar);
      c.fillStyle = (f + i) & 1 ? '#8c7fb8' : '#7d70aa';
      c.beginPath();
      e.forEach((p, n) => n ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y));
      c.fill();
    }
  }
  c.strokeStyle = TINTA;
  c.lineWidth = 3;
  c.beginPath();
  linea(c, { x: -PARED_LADO, y: 0, z: PARED_FONDO }, { x: PARED_LADO, y: 0, z: PARED_FONDO });
  for (const s of [-1, 1]) {
    linea(c, { x: s * PARED_LADO, y: 0, z: cerca }, { x: s * PARED_LADO, y: 0, z: PARED_FONDO });
    linea(c, { x: s * PARED_LADO, y: 0, z: PARED_FONDO }, { x: s * PARED_LADO, y: cielo, z: PARED_FONDO });
  }
  c.stroke();
}

/** Desatascador con la ventosa en `p`, apuntando hacia `d`. De lejos se agranda algo para que se vea. */
export function desatascador(c: C, p: Punto, d: Punto): void {
  const punta = proyectar(p);
  const real = proyectar(suma(p, d, -0.42));
  const s = (punta.k * 0.06 / 22) * (1 + 0.6 * Math.max(0, 1 - punta.k / 400));
  const agrandado = s / (punta.k * 0.06 / 22);
  const mx = (real.x - punta.x) * agrandado, my = (real.y - punta.y) * agrandado;
  const largo = Math.hypot(mx, my), deLado = Math.min(1, largo / (150 * s));
  c.save();
  c.lineCap = c.lineJoin = 'round';
  c.translate(punta.x, punta.y);
  c.rotate(Math.atan2(my, mx) - Math.PI / 2);
  forma(c, '#e8492f', () => {
    const alto = 22 - 6 * deLado;
    c.ellipse(0, 0, 22 * s, alto * s, 0, 0, Math.PI * 2);
  }, 4 * s);
  c.fillStyle = '#b8321d';
  c.beginPath();
  c.ellipse(0, 4 * s * deLado, 12 * s, 10 * s, 0, 0, Math.PI * 2);
  c.fill();
  for (const [grosor, color] of [[17, TINTA], [10, '#d99a4e']] as const) {
    c.lineWidth = grosor * s;
    c.strokeStyle = color;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, largo);
    c.stroke();
  }
  c.restore();
}

/** `salto` en metros; `temblor` deforma la barriga conservando más o menos el volumen. */
export function barrigon(c: C, centro: Punto, salto: number, ms: number, temblor: number, cara: Cara): void {
  const e = proyectar(centro);
  const pie = 180;
  c.save();
  c.translate(e.x, e.y);
  c.scale(e.k / UNIDADES, e.k / UNIDADES);
  c.lineJoin = c.lineCap = 'round';
  c.fillStyle = `rgba(43,33,64,${0.28 - salto * 0.3})`;
  c.beginPath();
  c.ellipse(0, pie + 4 + salto * UNIDADES, 82 * (1 - salto * 0.5), 14, 0, 0, Math.PI * 2);
  c.fill();

  for (const s of [-1, 1]) {
    forma(c, PIEL, () => c.roundRect(s * 30 - 13, 60, 26, pie - 60, 10));
    forma(c, '#f06ba0', () => c.roundRect(s * 36 - 22, pie - 12, 44, 16, 8));
  }
  // Brazos en jarras.
  for (const [grosor, color] of [[30, TINTA], [22, PIEL]] as const) {
    c.lineWidth = grosor;
    c.strokeStyle = color;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * 50, -70);
      c.lineTo(s * 104, -18);
      c.lineTo(s * 66, 34);
      c.stroke();
    }
  }
  // Camiseta que no llega a tapar nada, y toalla.
  forma(c, '#fff', () => { c.moveTo(-44, -92); c.lineTo(44, -92); c.lineTo(70, -10); c.lineTo(-70, -10); c.closePath(); });
  forma(c, '#ffc93c', () => c.roundRect(-66, 42, 132, 62, 12));

  c.save();
  c.scale(1 + temblor * 0.09, 1 - temblor * 0.09);
  forma(c, PIEL, () => c.arc(0, 0, RADIO_BARRIGA * UNIDADES, 0, Math.PI * 2), 5);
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
  c.ellipse(0, 0, 7, 9, 0, 0, Math.PI * 2);
  c.fill();
  c.restore();

  cabeza(c, 0, -122 + Math.sin(ms / 600) * 2, cara);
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

/** Arco tumbado visto desde atrás. Todo sale de puntos en 3D: al inclinarlo o tensarlo se ve de verdad. */
export function arco(c: C, giro: number, inclinacion: number, tension: number, cargado: boolean): void {
  const d = direccion(giro, inclinacion), lado = direccion(giro + 90, 0);
  const punta = suma(SALIDA, d, 0.1);
  const cuerda = suma(SALIDA, d, -0.08 - 0.32 * tension);
  const palas = [-1, 1].map(s => suma(suma(SALIDA, lado, s * (0.24 - 0.04 * Math.abs(tension))), d, -0.08 - 0.12 * tension));
  const codos = [-1, 1].map(s => suma(suma(SALIDA, lado, s * 0.17), d, 0.13));
  const [i, j, a, b, g, q] = [palas[0]!, palas[1]!, codos[0]!, codos[1]!, punta, cuerda].map(proyectar) as ReturnType<typeof proyectar>[];
  c.save();
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = '#fff';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(i!.x, i!.y);
  c.lineTo(q!.x, q!.y);
  c.lineTo(j!.x, j!.y);
  c.stroke();
  for (const [grosor, color] of [[15, TINTA], [8, '#d99a4e']] as const) {
    c.lineWidth = grosor;
    c.strokeStyle = color;
    c.beginPath();
    c.moveTo(i!.x, i!.y);
    c.quadraticCurveTo(a!.x, a!.y, g!.x, g!.y);
    c.quadraticCurveTo(b!.x, b!.y, j!.x, j!.y);
    c.stroke();
  }
  c.restore();
  if (cargado) desatascador(c, suma(cuerda, d, 0.42), d);
}

/** Primeros metros del vuelo, sacados de la propia simulación. */
export function guia(c: C, camino: Estado[]): void {
  c.save();
  c.fillStyle = '#fff';
  c.strokeStyle = TINTA;
  c.lineWidth = 1.5;
  camino.forEach(({ p }, i) => {
    const e = proyectar(p);
    c.globalAlpha = 1 - i / (camino.length + 1);
    c.beginPath();
    c.arc(e.x, e.y, Math.max(2.5, e.k * 0.014), 0, Math.PI * 2);
    c.fill();
    c.stroke();
  });
  c.restore();
}

export function estela(c: C, camino: Estado[]): void {
  c.save();
  c.lineCap = 'round';
  c.strokeStyle = 'rgba(255,255,255,.75)';
  for (let i = 4; i < camino.length; i += 4) {
    const a = proyectar(camino[i - 4]!.p), b = proyectar(camino[i]!.p);
    c.lineWidth = Math.max(1.5, b.k * 0.018 * (i / camino.length));
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
  }
  c.restore();
}

/** Nubes verdes que viajan por la sala a la velocidad y en la dirección exactas del viento. */
export function ventolera(c: C, viento: Punto, ms: number): void {
  if (!viento.x && !viento.z) return;
  const vuelta = (n: number, max: number) => ((n % max) + max) % max;
  c.save();
  c.fillStyle = 'rgba(126,166,60,.4)';
  for (let i = 0; i < 9; i++) {
    const e = proyectar({
      x: vuelta(i * 1.37 + (viento.x * ms) / 1000, PARED_LADO * 2) - PARED_LADO,
      y: 0.25 + ((i * 0.83) % 2.1),
      z: 1.5 + vuelta(i * 3.1 + (viento.z * ms) / 1000, PARED_FONDO - 2),
    });
    const u = e.k / 100;
    c.beginPath();
    for (const [dx, dy, r] of [[0, 0, 12], [13, 3, 9], [-12, 4, 8]] as const) {
      c.moveTo(e.x + (dx + r) * u, e.y + dy * u);
      c.arc(e.x + dx * u, e.y + dy * u, r * u, 0, Math.PI * 2);
    }
    c.fill();
  }
  c.restore();
}

// ---------- Instrumentos ----------

const cifra = (n: number, decimales = 1) => n.toFixed(decimales).replace('.', ',');

/** Barra de fuerza. `anterior` marca la del último tiro de la tanda, para poder corregir. */
export function barraFuerza(c: C, tension: number, anterior: number | null, invita: boolean, ms: number): void {
  const { x, y, ancho, largo } = BARRA;
  c.save();
  forma(c, 'rgba(255,255,255,.85)', () => c.roundRect(x - ancho / 2, y, ancho, largo, ancho / 2), 3.5);
  c.beginPath();
  c.roundRect(x - ancho / 2 + 2, y + 2, ancho - 4, largo - 4, ancho / 2 - 2);
  c.clip();
  const tono = c.createLinearGradient(0, y, 0, y + largo);
  tono.addColorStop(0, '#6cc24a');
  tono.addColorStop(0.55, '#ffc93c');
  tono.addColorStop(1, '#e8492f');
  c.fillStyle = tono;
  c.fillRect(x - ancho / 2, y, ancho, largo * tension);
  c.strokeStyle = 'rgba(43,33,64,.45)';
  c.lineWidth = 1.5;
  c.beginPath();
  for (let i = 1; i < 10; i++) {
    c.moveTo(x + ancho / 2, y + (largo * i) / 10);
    c.lineTo(x + ancho / 2 - (i === 5 ? 13 : 7), y + (largo * i) / 10);
  }
  c.stroke();
  c.restore();
  if (anterior !== null) {
    const h = y + largo * anterior;
    forma(c, '#fff', () => { c.moveTo(x - ancho / 2 - 2, h); c.lineTo(x - ancho / 2 - 13, h - 7); c.lineTo(x - ancho / 2 - 13, h + 7); c.closePath(); }, 2.5);
  }
  const tirador = y + largo * tension + (invita ? 5 + Math.sin(ms / 220) * 5 : 0);
  forma(c, tension >= FUERZA_MINIMA ? '#ffc93c' : '#fff', () => c.arc(x, tirador, 17, 0, Math.PI * 2), 3.5);
  c.strokeStyle = TINTA;
  c.lineWidth = 3;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(x - 6, tirador - 3);
  c.lineTo(x, tirador + 4);
  c.lineTo(x + 6, tirador - 3);
  c.stroke();
  rotulo(c, tension ? `${Math.round(tension * 100)} %` : 'Fuerza', x - 4, y - 30, tension ? 18 : 14, '#fff');
}

/** Transportador de 0 a 45 grados con la aguja del arco y la marca del último tiro. */
export function inclinometro(c: C, inclinacion: number, giro: number, anterior: number | null): void {
  const x = 16, y = 500, r = 62, RAD = Math.PI / 180;
  const extremo = (grados: number, radio: number) => [x + Math.cos(grados * RAD) * radio, y - Math.sin(grados * RAD) * radio] as const;
  c.save();
  c.lineCap = c.lineJoin = 'round';
  forma(c, 'rgba(255,255,255,.85)', () => { c.moveTo(x, y); c.arc(x, y, r, 0, -INCLINACION_MAXIMA * RAD, true); c.closePath(); }, 3.5);
  c.lineWidth = 1.5;
  c.beginPath();
  for (let g = 5; g < INCLINACION_MAXIMA; g += 5) {
    c.moveTo(...extremo(g, r - 2));
    c.lineTo(...extremo(g, r - (g % 15 ? 7 : 13)));
  }
  c.stroke();
  const aguja = (grados: number, color: string, grosor: number, largo: number) => {
    c.strokeStyle = color;
    c.lineWidth = grosor;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(...extremo(grados, largo));
    c.stroke();
  };
  if (anterior !== null) aguja(anterior, 'rgba(43,33,64,.35)', 3, r - 4);
  aguja(inclinacion, '#e8492f', 4.5, r + 6);
  c.fillStyle = TINTA;
  c.beginPath();
  c.arc(x, y, 5, 0, Math.PI * 2);
  c.fill();
  c.restore();
  rotulo(c, `${cifra(inclinacion)}°`, x + 26, y + 18, 17, '#fff');
  const lado = Math.abs(giro) < 0.05 ? 'recto' : `${giro < 0 ? '◀ ' : ''}${cifra(Math.abs(giro))}°${giro > 0 ? ' ▶' : ''}`;
  rotulo(c, lado, x + 26, y + 38, 13, '#fff');
}

/** Rosa del viento vista desde arriba: hacia arriba empuja a favor del tiro; hacia abajo, en contra. */
export function rosaViento(c: C, viento: Punto, y: number): void {
  const x = 36, r = 21, fuerza = Math.hypot(viento.x, viento.z);
  c.save();
  c.lineCap = c.lineJoin = 'round';
  forma(c, 'rgba(255,255,255,.85)', () => c.arc(x, y, r, 0, Math.PI * 2), 3);
  if (fuerza) {
    c.translate(x, y);
    c.rotate(Math.atan2(viento.x, viento.z));
    const l = 7 + Math.min(1, fuerza / 3.5) * 8;
    for (const [grosor, color] of [[8, TINTA], [4, '#9ccc3c']] as const) {
      c.strokeStyle = color;
      c.lineWidth = grosor;
      c.beginPath();
      c.moveTo(0, l); c.lineTo(0, -l);
      c.moveTo(-6, -l + 7); c.lineTo(0, -l); c.lineTo(6, -l + 7);
      c.stroke();
    }
  }
  c.restore();
  rotulo(c, fuerza ? `${cifra(fuerza)} m/s` : 'Calma', x + 4, y + r + 13, 13, fuerza ? '#c5e86c' : '#fff');
}

/** La sala de lado y a escala: distancia, altura y curva del tiro. */
export function vistaLateral(
  c: C, y: number, centro: Punto, distancia: number, inclinacion: number, camino: Estado[], anterior: Estado[] | null, enVuelo: boolean,
): void {
  const x = 10, ancho = ANCHO - 20, m = ancho / (PARED_FONDO + 0.8), suelo = y + PANEL_ALTO - 8;
  const X = (z: number) => x + (z + 0.8) * m, Y = (alto: number) => suelo - alto * m;
  const curva = (puntos: Estado[], color: string, grosor: number) => {
    if (puntos.length < 2) return;
    c.strokeStyle = color;
    c.lineWidth = grosor;
    c.beginPath();
    puntos.forEach(({ p }, i) => i ? c.lineTo(X(p.z), Y(p.y)) : c.moveTo(X(p.z), Y(p.y)));
    c.stroke();
  };
  c.save();
  c.lineCap = c.lineJoin = 'round';
  forma(c, 'rgba(255,255,255,.9)', () => c.roundRect(x, y, ancho, PANEL_ALTO, 12), 3);
  c.beginPath();
  c.roundRect(x, y, ancho, PANEL_ALTO, 12);
  c.clip();
  c.fillStyle = '#8c7fb8';
  c.fillRect(x, suelo, ancho, 10);
  c.strokeStyle = TINTA;
  c.lineWidth = 1.5;
  c.beginPath();
  for (let z = 0; z <= 15; z++) { c.moveTo(X(z), suelo); c.lineTo(X(z), suelo + (z % 5 ? 3 : 7)); }
  c.stroke();

  // Barrigón de perfil.
  forma(c, PIEL, () => c.roundRect(X(centro.z) - 3, Y(centro.y - 0.4), 6, 0.75 * m, 2), 1.5);
  forma(c, PIEL, () => c.arc(X(centro.z), Y(centro.y + 0.8), 0.23 * m, 0, Math.PI * 2), 1.5);
  forma(c, '#e8492f', () => c.arc(X(centro.z), Y(centro.y), RADIO_BARRIGA * m, 0, Math.PI * 2), 1.5);

  if (anterior) curva(anterior, 'rgba(43,33,64,.25)', 2);
  curva(camino, '#e8492f', 2.5);
  const ultimo = camino.at(-1);
  if (enVuelo && ultimo) {
    c.fillStyle = TINTA;
    c.beginPath();
    c.arc(X(ultimo.p.z), Y(ultimo.p.y), 3.5, 0, Math.PI * 2);
    c.fill();
  }
  c.translate(X(0), Y(SALIDA.y));
  c.rotate((-inclinacion * Math.PI) / 180);
  c.strokeStyle = TINTA;
  c.lineWidth = 2.5;
  c.beginPath();
  c.arc(-7, 0, 11, -1, 1);
  c.moveTo(-9, 0);
  c.lineTo(13, 0);
  c.stroke();
  c.restore();
  rotulo(c, `${cifra(distancia)} m`, (X(0) + X(distancia)) / 2, y + 15, 15, '#fff');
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
