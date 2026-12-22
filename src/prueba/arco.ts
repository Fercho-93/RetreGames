import { despertarSonido, sonidos } from '../nucleo/sonido.ts';
import { Barrigon, type Gesto } from './barrigon.ts';
import { pintarCielo, pintarPapel, pintarPrado, type Lienzo, type Vista } from './paisaje.ts';
import { ARCO, BARRIGA, LARGO, PASO, RECORRIDO, SUELTA, direccion, pulso, volar, type Donde, type Punto, type Tanda, type Vuelo } from './tiro.ts';

// Un solo gesto: tocar, tirar hacia abajo y soltar. La cámara no corta y el tiempo no se frena.

const TANDAS: Tanda[] = [{ distancia: 15, viento: 0 }, { distancia: 19, viento: 2.5 }, { distancia: 23, viento: -4 }];
const POR_TANDA = 3, TOTAL = TANDAS.length * POR_TANDA;
/** Puntos de dedo hasta tensar del todo y grados que gira la puntería por punto. */
const TIRON = 150, GRADOS = 0.05, MINIMA = 0.28;
/** De la empuñadura a la cuerda en reposo. */
const CUERDA = 0.2;
const LINEA = '#7d4f42', CORAL = '#ee8f86', CREMA = '#fffaf0', AZUL = '#79b3d8';

const FRASES: Record<Donde | 'centro', string[]> = {
  ombligo: ['¡Mi ombligo!', '¡Hasta el fondo!', '¡Eso no es un timbre!'],
  centro: ['¡Uf, la cena!', '¡Casi me la desatascas!', '¡Qué puntería, bribón!'],
  barriga: ['¡Ay, el michelín!', '¡Cosquillas!', '¡Que rebota!'],
  cuerpo: ['¡Eso no cuenta!', '¡Fuera de la diana!'],
  cara: ['¡En la cara no!', '¡Mi bigote!'],
  suelo: ['¡Ja, ja, ja!', '¡Regando el césped!', 'Aquí te espero.'],
};

type Estado = 'lista' | 'tensa' | 'suelta' | 'vuela' | 'golpe' | 'fin';
interface Clavada { p: Punto; d: Punto; t: number; enCuerpo: boolean }

const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
const limitar = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const mezclar = (a: number, b: number, k: number) => a + (b - a) * k;
const elegir = <T>(l: T[]): T => l[Math.floor(Math.random() * l.length)]!;
const coma = (n: number) => String(n).replace('.', ',');
const suma = (p: Punto, d: Punto, k: number): Punto => ({ x: p.x + d.x * k, y: p.y + d.y * k, z: p.z + d.z * k });

function crear(clase: string, padre: HTMLElement, etiqueta = 'div'): HTMLElement {
  const n = document.createElement(etiqueta);
  n.className = clase;
  padre.append(n);
  return n;
}

const raiz = document.querySelector<HTMLElement>('#prueba')!;
const lienzo = document.createElement('canvas');
raiz.append(lienzo);
const c: Lienzo = lienzo.getContext('2d')!;
const papel = crear('papel', raiz);
papel.style.backgroundImage = `url(${pintarPapel().toDataURL()})`;

const arriba = crear('arriba', raiz), marcador = crear('puntos', arriba), cuenta = crear('cuenta', arriba), datos = crear('datos', arriba);
const bolitas = Array.from({ length: TOTAL }, () => crear('bolita', cuenta));
const metros = crear('', datos, 'span'), veleta = crear('veleta', datos, 'span'), aire = crear('', datos, 'span');
const barra = crear('barra', raiz), carril = crear('carril', barra), relleno = crear('relleno', carril), marca = crear('marca', carril), grados = crear('grados', barra);
const globo = crear('globo', raiz), premio = crear('premio', raiz), pista = crear('pista', raiz);
crear('dedo', pista);
crear('', pista, 'p').textContent = 'Toca, tira hacia abajo y suelta';
const tarjeta = crear('tarjeta', raiz);
crear('rotulo', tarjeta).textContent = 'Total';
const total = crear('total', tarjeta), resumen = crear('resumen', tarjeta), otra = crear('otra', tarjeta, 'button');
otra.textContent = 'Otra vez';

let vista: Vista, cielo: HTMLCanvasElement, prado: HTMLCanvasElement, ppp = 1;

function medir(): void {
  const w = innerWidth, h = innerHeight, a = 3.7 * Math.min(w, 480, h * 0.48);
  const escala = (z: number) => a / (z + 3.4);
  // En pantallas bajas el horizonte baja para que la cabeza no choque con los rótulos.
  const horizonte = Math.max(h * 0.35, 116 + 1.9 * escala(15));
  vista = { w, h, horizonte, escala, suelo: z => horizonte + 2.1 * escala(z) };
  ppp = Math.min(2.5, devicePixelRatio || 1);
  lienzo.width = Math.round(w * ppp);
  lienzo.height = Math.round(h * ppp);
  cielo = pintarCielo(vista, ppp);
  prado = pintarPrado(vista, ppp);
}

const P = (p: Punto): [number, number] => {
  const e = vista.escala(p.z);
  return [vista.w / 2 + p.x * e, vista.horizonte + (2.1 - p.y) * e];
};

// ---- Estado de la partida ----

const gordo = new Barrigon();
let estado: Estado = 'lista', t = 0, reloj = 0, puntos = 0, tiro = 0;
let tension = 0, giro = 0, alza = 2, aguante = 0, crujido = 0, llega = 0;
let vuelo: Vuelo | null = null, estela = 0, clavadas: Clavada[] = [];
let lejos = TANDAS[0]!.distancia, zoom = 0, sacudida = 0, vibra = 9, fuerzaSuelta = 0;
let gesto: Gesto = 'normal', dedo: { id: number; x: number; y: number; dx: number; dy: number; k: number } | null = null;
let viento = 0;

const tanda = () => TANDAS[Math.min(TANDAS.length - 1, Math.floor(tiro / POR_TANDA))]!;

function pasar(e: Estado): void { estado = e; t = 0; }

function rotular(): void {
  marcador.textContent = String(puntos);
  const { distancia, viento: v } = tanda();
  metros.textContent = `${distancia} m`;
  aire.textContent = v ? `${coma(Math.abs(v))} m/s` : 'Sin viento';
  veleta.hidden = !v;
  veleta.style.transform = v < 0 ? 'scaleX(-1)' : '';
  bolitas.forEach((b, i) => b.classList.toggle('ahora', i === tiro));
}

function empezar(): void {
  puntos = tiro = 0;
  clavadas = [];
  vuelo = null;
  marca.style.opacity = '0';
  for (const b of bolitas) b.classList.remove('dio', 'nada');
  tarjeta.classList.remove('ver');
  cargar();
}

function cargar(): void {
  tension = 0;
  gesto = 'normal';
  globo.classList.remove('ver');
  premio.classList.remove('ver');
  llega = 0;
  pasar('lista');
  rotular();
}

function siguiente(): void {
  tiro++;
  if (tiro >= TOTAL) {
    pasar('fin');
    globo.classList.remove('ver');
    premio.classList.remove('ver');
    total.textContent = String(puntos);
    const dianas = bolitas.filter(b => b.classList.contains('dio')).length;
    resumen.textContent = `${dianas} de ${TOTAL} flechas en la diana`;
    tarjeta.classList.add('ver');
    return;
  }
  if (tiro % POR_TANDA === 0) { clavadas = []; vuelo = null; }
  sonidos.recargar();
  cargar();
}

function soltar(): void {
  dedo = null;
  if (estado !== 'tensa') return;
  if (tension < MINIMA) { pasar('lista'); return; }
  const p = pulso(aguante, tension);
  giro += p.giro;
  alza += p.alza;
  vuelo = volar(giro, alza, tension, tanda());
  estela = 1;
  fuerzaSuelta = tension;
  marca.style.opacity = '1';
  marca.style.bottom = `${tension * 100}%`;
  sonidos.disparo(tension);
  sonidos.silbido(vuelo.camino.length * PASO, tension);
  gesto = 'susto';
  pasar('suelta');
}

function impactar(): void {
  const { camino, donde, puntos: gana, dx, dy } = vuelo!, fin = camino.at(-1)!, enCuerpo = donde !== 'suelo';
  clavadas.push({ p: enCuerpo ? { x: dx, y: dy + BARRIGA.y, z: 0 } : fin.p, d: fin.d, t: 0, enCuerpo });
  puntos += gana;
  bolitas[tiro]!.classList.add(gana ? 'dio' : 'nada');
  marcador.textContent = String(puntos);
  const centro = donde === 'barriga' && gana >= 60;
  globo.textContent = elegir(FRASES[centro ? 'centro' : donde]);
  globo.classList.add('ver');
  if (enCuerpo) {
    premio.textContent = gana ? `+${gana}` : '0';
    premio.classList.toggle('oro', donde === 'ombligo');
    premio.classList.add('ver');
    gordo.golpear(dx, dy + BARRIGA.y, mezclar(0.55, 1.15, fuerzaSuelta));
    sonidos.carne(fuerzaSuelta);
    sonidos.ventosa();
    if (donde === 'ombligo') sonidos.ombligo();
    sacudida = calma ? 0 : 1;
    gesto = 'dolor';
  } else {
    sonidos.seco();
    sonidos.fallo();
    gesto = 'risa';
  }
  pasar('golpe');
}

// ---- Dedo ----

lienzo.addEventListener('pointerdown', ev => {
  despertarSonido();
  if (dedo) return;
  if (estado === 'golpe' && t > 0.7) siguiente();
  if (estado !== 'lista') return;
  lienzo.setPointerCapture(ev.pointerId);
  // Si empieza abajo queda poco sitio: el mismo gesto en menos recorrido.
  dedo = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, dx: 0, dy: 0, k: limitar((vista.h - 20 - ev.clientY) / 270, 0.4, 1) };
  aguante = crujido = 0;
  pasar('tensa');
});
lienzo.addEventListener('pointermove', ev => {
  if (dedo?.id !== ev.pointerId) return;
  dedo.dx = (ev.clientX - dedo.x) / dedo.k;
  dedo.dy = (ev.clientY - dedo.y) / dedo.k;
});
lienzo.addEventListener('pointerup', ev => { if (dedo?.id === ev.pointerId) soltar(); });
lienzo.addEventListener('pointercancel', () => { dedo = null; if (estado === 'tensa') pasar('lista'); });
otra.addEventListener('click', empezar);
addEventListener('resize', medir);

// ---- Avance ----

function mover(dt: number): void {
  reloj += dt;
  t += dt;
  vibra += dt;
  llega = Math.min(1, llega + dt * 4);
  viento += (tanda().viento - viento) * (1 - Math.exp(-dt * 2));
  const meta = tanda().distancia, paso = 5 * dt;
  lejos += limitar(meta - lejos, -paso * 3, paso);

  if (estado === 'tensa' && dedo) {
    const quiere = limitar(dedo.dy / TIRON);
    // La cuerda se queda donde llega: subir el dedo solo baja la puntería. Volver al inicio la destensa.
    if (dedo.dy < 14) tension = Math.max(0, tension - dt * 4);
    else if (quiere > tension) tension = Math.min(quiere, tension + dt * 2.6);
    const k = 1 - Math.exp(-dt * 24);
    giro = mezclar(giro, limitar(-dedo.dx * GRADOS, -14, 14), k);
    alza = mezclar(alza, limitar(-2 + dedo.dy * GRADOS, -3, 26), k);
    if (tension >= MINIMA) aguante += dt;
    if (tension - crujido > 0.09) { crujido = tension; sonidos.crujido(tension); }
  } else if (estado === 'lista') {
    tension = Math.max(0, tension - dt * 5);
    const k = 1 - Math.exp(-dt * 6);
    giro = mezclar(giro, Math.sin(reloj * 0.8) * 0.4, k);
    alza = mezclar(alza, 2 + Math.sin(reloj * 1.3) * 0.4, k);
  } else if (estado === 'suelta' && t >= SUELTA) {
    tension = 0;
    vibra = 0;
    pasar('vuela');
  } else if (estado === 'vuela' && t >= (vuelo!.camino.length - 1) * PASO) impactar();
  else if (estado === 'golpe' && t > 1.7) siguiente();

  // Un parón brevísimo al dar, para que se note el golpe.
  const quieto = estado === 'golpe' && t < 0.05;
  if (!quieto) {
    gordo.mover(dt, gesto);
    for (const f of clavadas) f.t += dt;
  }
  if (estado === 'golpe' || estado === 'lista') estela = Math.max(0, estela - dt / 1.3);
  if (gesto === 'dolor' && estado === 'golpe' && t > 0.95) gesto = 'risa';
  sacudida = Math.max(0, sacudida - dt * 3.5);
  const cerca = calma ? 0 : estado === 'vuela' || (estado === 'golpe' && t < 1.25) ? 1 : estado === 'tensa' ? 0.12 * tension : 0;
  zoom += (cerca - zoom) * (1 - Math.exp(-dt * (cerca === 1 ? 5.5 : 7)));
}

// ---- Dibujo ----

/** Cuerda de puntos ya proyectados, con ancho variable. */
function tira(ps: [number, number][], ancho: (f: number) => number, color: string): void {
  c.strokeStyle = color;
  for (let i = 1; i < ps.length; i++) {
    c.lineWidth = ancho((i - 0.5) / (ps.length - 1));
    c.beginPath(); c.moveTo(...ps[i - 1]!); c.lineTo(...ps[i]!); c.stroke();
  }
}

/** De lejos se dibuja algo mayor, para no perderla de vista. */
function flecha(punta: Punto, d: Punto, flexion = 0, agranda = 1 + Math.max(0, punta.z) * 0.035): void {
  const largo = LARGO * Math.min(agranda, 1.5), cola = suma(punta, d, -largo);
  const ps = Array.from({ length: 9 }, (_, i): [number, number] => {
    const f = i / 8, q = suma(cola, d, largo * f);
    return P({ ...q, x: q.x + flexion * Math.cos(f * Math.PI * 2) });
  });
  const e = vista.escala(cola.z), g = Math.max(2, e * 0.0125 * agranda), linea = Math.max(0.9, g * 0.24);
  const [px, py] = ps[8]!, v = Math.max(2.6, vista.escala(punta.z) * 0.032 * agranda);
  c.beginPath(); c.ellipse(px, py, v, v * 0.8, 0, 0, 7);
  c.fillStyle = CORAL; c.fill();
  c.lineWidth = linea; c.strokeStyle = LINEA; c.stroke();
  tira(ps, () => g + linea * 2, LINEA);
  tira(ps, () => g, '#f3d9ad');
  // Tres plumas en estrella. La de guía queda de canto y se ve como una línea.
  const alto = 0.052 * agranda;
  for (const [i, a] of [Math.PI / 2, Math.PI * 7 / 6, -Math.PI / 6].entries()) {
    const en = (f: number, r: number): [number, number] => {
      const q = suma(cola, d, largo * f);
      return P({ x: q.x + flexion + Math.cos(a) * r, y: q.y + Math.sin(a) * r, z: q.z });
    };
    c.beginPath();
    c.moveTo(...en(0.05, 0)); c.lineTo(...en(0.02, alto)); c.quadraticCurveTo(...en(0.15, alto), ...en(0.26, 0));
    c.closePath();
    c.fillStyle = i ? AZUL : CREMA; c.fill();
    c.lineWidth = linea; c.strokeStyle = LINEA; c.stroke();
  }
}

/** Mango quieto y dos palas que se doblan hacia el jugador cuanto más se tira. */
function arco(d: Punto): void {
  // Al soltar, la cuerda pasa de largo y zumba hasta pararse.
  const zumba = Math.exp(-vibra * 7) * Math.sin(vibra * Math.PI * 2 * 24) * fuerzaSuelta;
  const tira1 = estado === 'suelta' ? tension * Math.cos(limitar(t / SUELTA) * Math.PI / 2) : tension;
  const empuje = Math.exp(-vibra * 9) * Math.sin(Math.min(vibra, 0.35) * 9) * 0.05 * fuerzaSuelta;
  const centro = suma(ARCO, d, empuje), ladeo = -0.3, medio = 0.33 - 0.035 * tira1;
  const punto = (u: number): Punto => {
    const a = Math.abs(u), fondo = -(0.13 + 0.17 * tira1 - zumba * 0.025) * a ** 1.9 + 0.075 * Math.max(0, a - 0.72) / 0.28 * (1 - 0.6 * tira1);
    const q = suma(centro, d, fondo);
    return { x: q.x + Math.cos(ladeo) * u * medio, y: q.y + Math.sin(ladeo) * u * medio, z: q.z };
  };
  const ps = Array.from({ length: 33 }, (_, i) => P(punto(i / 16 - 1)));
  const e = vista.escala(0), ancho = (f: number) => e * (0.034 - 0.022 * Math.abs(f * 2 - 1) ** 1.4), linea = Math.max(1.5, e * 0.005);
  const nudo = suma(centro, d, -(CUERDA + RECORRIDO * tira1) + zumba * 0.05);

  c.lineCap = c.lineJoin = 'round';
  tira(ps, f => ancho(f) + linea * 2, LINEA);
  tira(ps, ancho, '#d39a6b');
  tira(ps.map(([x, y]): [number, number] => [x, y - e * 0.005]), f => ancho(f) * 0.3, '#edbf8f');
  tira(ps.slice(13, 20), () => e * 0.043 + linea * 2, LINEA);
  tira(ps.slice(13, 20), () => e * 0.043, CORAL);
  const cuerda = () => { c.beginPath(); c.moveTo(...ps[0]!); c.lineTo(...P(nudo)); c.lineTo(...ps[32]!); c.stroke(); };
  c.strokeStyle = 'rgb(125 79 66 / .55)'; c.lineWidth = linea * 2.1; cuerda();
  c.strokeStyle = CREMA; c.lineWidth = linea * 1.1; cuerda();

  if (estado === 'lista' || estado === 'tensa' || estado === 'suelta') {
    const entra = 1 - (1 - llega) ** 3, q = suma(nudo, d, LARGO - (1 - entra) * 0.35);
    c.globalAlpha = entra;
    flecha({ ...q, y: q.y + 0.012 }, d);
    c.globalAlpha = 1;
  }
}

const matas = Array.from({ length: 34 }, (_, i) => ({ x: Math.sin(i * 12.9898) * 43758.5453 % 1, z: 2.7 + (i / 34) ** 1.6 * 13, f: i * 1.7 }));
function hierba(): void {
  for (const m of matas) {
    const e = vista.escala(m.z), x = vista.w * (0.5 + m.x * 0.52), y = vista.suelo(m.z);
    const inclina = viento * 0.035 + Math.sin(reloj * (1.6 + Math.abs(viento) * 0.7) + m.f + m.x * 5) * (0.02 + Math.abs(viento) * 0.012);
    c.fillStyle = m.f % 3 < 1.5 ? '#7fbb78' : '#92c983';
    for (const [k, alto] of [[-0.05, 0.16], [0, 0.23], [0.05, 0.18]] as const) {
      c.beginPath();
      c.moveTo(x + (k - 0.014) * e, y);
      c.quadraticCurveTo(x + k * e, y - alto * 0.6 * e, x + (k * 1.7 + inclina) * e, y - alto * e);
      c.quadraticCurveTo(x + (k + 0.02) * e, y - alto * 0.5 * e, x + (k + 0.014) * e, y);
      c.fill();
    }
  }
}

const petalos = Array.from({ length: 12 }, (_, i) => ({ x: i / 12, y: (i * 0.618) % 1, f: i * 2.4, r: 2.2 + (i % 4) * 0.7 }));
function volarPetalos(dt: number): void {
  const { w, h } = vista;
  for (const p of petalos) {
    p.x = (p.x + (viento * 0.045 + Math.sin(reloj * 0.7 + p.f) * 0.01) * dt * 1.6 + 1.1) % 1.1;
    p.y = (p.y + (0.018 + Math.sin(reloj + p.f) * 0.012) * dt * 1.6 + 1) % 1;
    c.save();
    c.translate((p.x - 0.05) * w, h * (0.1 + p.y * 0.62));
    c.rotate(reloj * (0.6 + Math.abs(viento) * 0.4) + p.f);
    c.scale(1, 0.45 + 0.35 * Math.sin(reloj * 2.2 + p.f));
    c.beginPath(); c.ellipse(0, 0, p.r * 1.35, p.r, 0, 0, 7);
    c.fillStyle = 'rgb(252 205 208 / .9)'; c.fill();
    c.restore();
  }
}

function pintarEstela(hasta: number): void {
  const { camino } = vuelo!, tope = Math.min(hasta, camino.length - 1);
  c.lineCap = 'butt';
  for (let i = 4; i <= tope; i += 4) {
    const p = camino[i]!.p, viejo = (tope - i) / camino.length;
    c.strokeStyle = `rgb(255 255 250 / ${estela * 0.85 * (1 - viejo * 0.75)})`;
    c.lineWidth = Math.max(2.2, vista.escala(p.z) * 0.028);
    c.beginPath(); c.moveTo(...P(camino[i - 4]!.p)); c.lineTo(...P(p)); c.stroke();
  }
  c.lineCap = 'round';
}

/** El mismo vuelo visto de lado y a escala: aquí se aprecia toda la parábola. */
function perfil(hasta: number): void {
  const { w, h } = vista, ancho = 236, alto = 66, m = (ancho - 34) / (tanda().distancia + 1.5);
  const X = (z: number) => 14 + z * m, Y = (y: number) => alto - 9 - y * m, { camino } = vuelo!;
  c.save();
  c.setTransform(ppp, 0, 0, ppp, 0, 0);
  c.translate((w - ancho) / 2, h - alto - 40);
  c.globalAlpha = Math.min(1, estela * 2.5) * 0.92;
  c.beginPath(); c.roundRect(0, 0, ancho, alto, 18);
  c.fillStyle = CREMA; c.fill();
  c.clip();
  c.fillStyle = '#b9d99a'; c.fillRect(0, Y(0), ancho, alto);
  const z = X(tanda().distancia) + BARRIGA.radio * 0.6 * m;
  c.fillStyle = '#f1b998';
  c.beginPath(); c.ellipse(z, Y(BARRIGA.y), BARRIGA.radio * 0.6 * m, BARRIGA.radio * m, 0, 0, 7); c.fill();
  c.beginPath(); c.arc(z, Y(3.2), 0.5 * m, 0, 7); c.fill();
  c.fillRect(z - 0.3 * m, Y(0.7), 0.6 * m, 0.7 * m);
  c.lineWidth = 2; c.strokeStyle = LINEA;
  c.beginPath(); c.arc(X(0) - 5, Y(ARCO.y), 8, -1, 1); c.stroke();
  c.strokeStyle = CORAL; c.lineWidth = 2.4;
  c.beginPath();
  for (let i = 0; i <= hasta; i += 3) c.lineTo(X(camino[i]!.p.z), Y(camino[i]!.p.y));
  c.stroke();
  const { p } = camino[hasta]!;
  c.fillStyle = LINEA;
  c.beginPath(); c.arc(X(p.z), Y(p.y), 3, 0, 7); c.fill();
  c.restore();
}

function pintar(dt: number): void {
  const { w, h } = vista, blanco = P({ x: 0, y: BARRIGA.y, z: lejos });
  const amplia = 1 + zoom * 0.5, temblor = sacudida ** 2 * 5;
  const fx = mezclar(blanco[0], w / 2, zoom) + Math.sin(reloj * 71) * temblor, fy = mezclar(blanco[1], h * 0.43, zoom) + Math.cos(reloj * 83) * temblor;
  const enPantalla = ([x, y]: [number, number]): [number, number] => [fx + (x - blanco[0]) * amplia, fy + (y - blanco[1]) * amplia];

  c.setTransform(ppp, 0, 0, ppp, 0, 0);
  c.translate(fx, fy);
  c.scale(amplia, amplia);
  c.translate(-blanco[0], -blanco[1]);
  c.drawImage(cielo, -w * 0.25 + Math.sin(reloj * 0.012) * w * 0.24, 0, w * 1.5, h);
  c.drawImage(prado, 0, 0, w, h);
  hierba();

  const i = estado === 'vuela' ? Math.min(vuelo!.camino.length - 1, Math.floor(t / PASO)) : vuelo ? vuelo.camino.length - 1 : 0;
  const enVuelo = estado === 'vuela' ? vuelo!.camino[i]! : null, detras = (z: number) => z > lejos + 0.3;
  const suelta = () => {
    if (!enVuelo) return;
    // La física lleva el arco en cero; la punta sale algo más adelante y se ajusta por el camino.
    const falta = (LARGO - CUERDA) * (1 - i / vuelo!.camino.length);
    flecha(suma(enVuelo.p, enVuelo.d, falta), enVuelo.d, 0.03 * fuerzaSuelta * Math.exp(-t * 6) * Math.sin(t * Math.PI * 2 * 16));
  };
  const clavar = (f: Clavada) => {
    // Al frenar en seco, la cola cabecea; después cae un poco hacia arriba para que se vea.
    const cabeceo = Math.exp(-f.t * 5) * Math.sin(f.t * 46) * 0.28, posa = 1 - Math.exp(-f.t * 14);
    const y = mezclar(f.d.y, f.enCuerpo ? -0.34 : -0.42, posa) + cabeceo, x = f.d.x + cabeceo * 0.35;
    const d = { x, y, z: Math.sqrt(Math.max(0.1, 1 - x * x - y * y)) };
    if (!f.enCuerpo) { flecha(f.p, d); return; }
    const [px, py] = gordo.deformar(f.p.x, f.p.y);
    flecha({ x: px, y: py, z: lejos }, d);
  };

  for (const f of clavadas) if (!f.enCuerpo && detras(f.p.z)) clavar(f);
  if (enVuelo && detras(enVuelo.p.z)) suelta();
  const pie = P({ x: 0, y: 0, z: lejos }), anda = Math.abs(tanda().distancia - lejos) > 0.05 ? 1 : 0;
  const objetivo = enVuelo?.p ?? { x: Math.sin(reloj * 0.5) * 0.6, y: 1.5 };
  c.save();
  c.translate(pie[0], pie[1] - anda * Math.abs(Math.sin(reloj * 11)) * 5);
  c.rotate(anda * Math.sin(reloj * 11) * 0.05);
  gordo.pintar(c, vista.escala(lejos), gesto, [limitar(objetivo.x, -1, 1), limitar(objetivo.y - 2.4, -1, 1)]);
  c.restore();
  for (const f of clavadas) if (f.enCuerpo || !detras(f.p.z)) clavar(f);
  volarPetalos(dt);
  if (vuelo && estela > 0 && estado !== 'suelta') pintarEstela(i);
  if (enVuelo && !detras(enVuelo.p.z)) suelta();

  // Con la cuerda tensa, el principio del vuelo en puntos. El resto y el viento los pone el jugador.
  const p = estado === 'tensa' ? pulso(aguante, tension) : { giro: 0, alza: 0 }, d = direccion(giro + p.giro, alza + p.alza);
  if (estado === 'tensa' && tension >= MINIMA) {
    const { camino } = volar(giro + p.giro, alza + p.alza, tension, { distancia: tanda().distancia, viento: 0 });
    let toca = 1.6;
    for (const { p: q } of camino) {
      if (q.z > tanda().distancia * 0.36) break;
      if (q.z < toca) continue;
      const [x, y] = P(q);
      c.beginPath(); c.arc(x, y, Math.max(1.9, vista.escala(q.z) * 0.017), 0, 7);
      c.fillStyle = `rgb(255 253 245 / ${0.95 * (1 - q.z / (tanda().distancia * 0.42))})`; c.fill();
      toca *= 1.28;
    }
  }
  arco(d);

  if (vuelo && estela > 0 && estado !== 'suelta') perfil(i);

  // Rótulos que siguen al dibujo.
  relleno.style.transform = `scaleY(${estado === 'suelta' || estado === 'vuela' ? 0 : tension})`;
  barra.classList.toggle('ver', estado === 'tensa');
  pista.classList.toggle('fuera', tiro > 0 || estado !== 'lista');
  if (estado === 'tensa') grados.textContent = `${Math.round(alza)}°`;
  const [gx, gy] = enPantalla(P({ x: 0.62, y: 3.75, z: lejos }));
  globo.style.left = `${Math.min(gx, w - 142)}px`;
  globo.style.top = `${Math.max(gy, 158)}px`;
  const ultima = clavadas.at(-1);
  if (ultima?.enCuerpo) {
    const [x, y] = enPantalla(P({ x: ultima.p.x, y: ultima.p.y, z: lejos }));
    premio.style.left = `${x}px`;
    premio.style.top = `${y}px`;
  }
}

let antes = 0;
function cuadro(ahora: number): void {
  const dt = Math.min(0.05, (ahora - antes) / 1000);
  antes = ahora;
  mover(dt);
  pintar(dt);
  requestAnimationFrame(cuadro);
}

medir();
empezar();
requestAnimationFrame(ahora => { antes = ahora; cuadro(ahora); });
