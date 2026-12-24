import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { crearAzar } from '../../nucleo/azar.ts';
import { TINTA, animar, arrastrar, calma, laminas, limitar, mezclar, montarMarco, type Guia } from '../../nucleo/escena.ts';
import { despertarSonido, sonidos } from '../../nucleo/sonido.ts';
import urlHacha from './arte/hacha.webp';
import urlPaisaje from './arte/paisaje.webp';
import urlTajo from './arte/tajo.webp';
import { buscar, type Diana } from './diana.ts';
import './estilo.css';
import {
  ANCHO, INCLINADA, TIEMPO, TRONCOS_QUE_CUENTAN, alientoEn, crearPrograma, empezar, empuje, hachazo, pegar, trazar, valorar,
  type Corte, type Faena, type Golpe, type Hachazo, type Punto, type Trazado,
} from './reglas.ts';
import { suena } from './sonidos.ts';

// El tronco se ve aserrado a lo largo y se dibuja en centímetros: la muesca pintada es la misma con la que se hace la cuenta.
// Un trazo es un hachazo: donde se toca, el sitio; hacia donde se tira, la inclinación; lo que se arrastra, la hondura, y de ella sale la fuerza.

const PINTURA = { ancho: 1080, alto: 1920 };
/** Centímetros que se ven a lo ancho, los que sobresale la corteza por arriba y los que abulta por abajo. */
const VISTA = 25, LOMO = 1.3, PANZA = 0.55;
/** Lo que levantan los dos tajos en que descansa, y dónde están. */
const ALZADO = 2.7, APOYO = 10.6;
/** Lo que corre el dedo por cada punto que avanza el filo: así va por delante y no lo tapa. */
const DEDO = 1.6;
/** Puntos de pantalla: por debajo de esto no hay trazo, a esta altura se ha vuelto a la corteza, y lo que rueda el dedo al levantarse. */
const CORTO = 20, VUELTA = 9, RUEDA = 8;
/** Segundos que tarda el hacha en caer, en hundirse y en salir del todo. */
const CAER = 0.13, HUNDIR = 0.04, SALIR = 0.14;
/** Segundos: hasta que se cantan los puntos, y hasta que se pasa solo si ha caído y si no. */
const VEREDICTO = 0.3, SIGUE = 1.4, SIGUE_MAL = 1.6;
/** La prueba también se acaba. */
const GOLPES_PRUEBA = 8;
const LEJOS = 60, RAD = Math.PI / 180;
/** La lámina del hacha: puntos por centímetro, dónde está el filo y desde dónde viene, repetida, la cuña sola. */
const HACHA = { ppc: 40, x: 50, y: 635, cuna: 421 }, TOCON = { ppc: 40, x: 87, y: 5 };
const AMARILLO = '#ffd23f', CREMA = '#fff6e0';

/** `previa`: el que sigue clavado cuando ya se ha dado el trazo siguiente. */
interface Vuela { antes: Corte; golpe: Golpe; angulo: number; fuerza: number; cuando: number; libre: number; dado: boolean; previa: Vuela | null }
interface Trozo { forma: Punto[]; cx: number; cy: number; x: number; y: number; vx: number; vy: number; a: number; va: number; suelo: number; quieto: boolean }
interface Mota { x: number; y: number; vx: number; vy: number; a: number; va: number; l: number; t: number }
/** El dedo: dónde empezó, en la madera y en la pantalla, y lo que lleva andado. */
interface Dedo { x: number; y: number; px: number; py: number; dx: number; dy: number; huella: { t: number; dx: number; dy: number }[] }
interface Apunte { hachazo: [number, number, number]; r: Trazado; golpe: Golpe; tope: boolean }

let arte: Record<'hacha' | 'paisaje' | 'tajo', HTMLImageElement>;
export async function montar(): Promise<void> {
  const [hacha, paisaje, tajo] = await laminas(urlHacha, urlPaisaje, urlTajo) as [HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { hacha, paisaje, tajo };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const programa = crearPrograma(op.semilla), jugadas: number[][] = [];
  const marco = montarMarco(caja, 'aizkolari', urlPaisaje, op, TRONCOS_QUE_CUENTAN, { suma: true }), { raiz, columna } = marco, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!;

  // ---- Medidas ----

  let w = 1, h = 1, ppp = 1, e = 1;
  /** `u`: puntos por centímetro. `base`: la panza del tronco. */
  let u = 1, base = 0;
  function medir(): void {
    const mide = marco.medir();
    if (!mide) return;
    ({ w, h } = mide);
    ppp = Math.min(2.5, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    e = Math.max(w / PINTURA.ancho, h / PINTURA.alto);
    u = w / VISTA;
    // La corteza queda hacia la mitad, donde llega el pulgar, y debajo hay sitio para tirar.
    base = Math.min(h * 0.72, mide.pie - (ALZADO + 2) * u);
    pintarCara();
  }
  const X = (x: number) => w / 2 + x * u, Y = (y: number) => base - (tronco.grueso - y) * u;

  // ---- Estado de la partida ----

  let estado: 'tala' | 'fin' = 'tala', t = 0, tiro = 0, puntos = 0, desde = 0, tocado = false, tronco = programa[0]!, faena: Faena = empezar(), lista: number[] = [];
  let vuela: Vuela | null = null, visto = false, saltan = false, gana = 0, sacude = 0, sale = false, saltado = false;
  let trozos: Trozo[] = [], motas: Mota[] = [], cara: HTMLCanvasElement | null = null, raja: Punto[] = [];
  let dedo: Dedo | null = null, diana: Diana | null = null, busca: ReturnType<typeof buscar> | null = null;
  /** El aliento con que se midió la diana. */
  let mirado = 0;
  /** Dónde se tiene el hacha en alto. */
  const alza = { x: -4, y: 0, a: 45, s: 1.2 };

  /** El reloj de la prueba echa a andar al tocar. */
  const ms = () => tiro || tocado ? performance.now() - desde : 0;
  /** La muesca que hay a la vista: la de antes hasta que el filo llega. */
  const aVista = (): Corte => vuela && !vuela.dado ? vuela.antes : faena.corte;
  const aliento = () => alientoEn(faena, Math.max(ms(), faena.libre));

  let trazado: { x: number; angulo: number; corte: Corte; r: Trazado } | null = null, previsto: { r: Trazado; fuerza: number; al: number; golpe: Golpe } | null = null;
  /** El hachazo que saldría si se soltara ahora, o nada si el dedo está en la corteza. */
  function apunte(): Apunte | null {
    if (!dedo || dedo.dy < VUELTA) return null;
    const angulo = Math.round(limitar(Math.atan2(dedo.dx, dedo.dy) / RAD, -INCLINADA, INCLINADA)), tira = dedo.dx * Math.sin(angulo * RAD) + dedo.dy * Math.cos(angulo * RAD), corte = faena.corte, x = Math.round(dedo.x * 10);
    if (tira < CORTO) return null;
    if (trazado?.x !== x || trazado.angulo !== angulo || trazado.corte !== corte) trazado = { x, angulo, corte, r: trazar(tronco, corte, x / 10, angulo) };
    const { r } = trazado, al = aliento(), s = tira / DEDO / u, n = r.julios.length - 1, i = Math.min(n, Math.floor(s / r.paso)), fin = s >= Math.min(r.sale, n * r.paso);
    // Lo que haga falta para llegar ahí: ni un julio de más.
    const julios = fin ? r.julios[n]! : mezclar(r.julios[i]!, r.julios[Math.min(n, i + 1)]!, s / r.paso - i), pide = Math.sqrt(julios / empuje(1, al)) * 100, fuerza = limitar(fin ? Math.ceil(pide) : Math.round(pide), 1, 100);
    if (previsto?.r !== r || previsto.fuerza !== fuerza || Math.abs(previsto.al - al) > 0.004) previsto = { r, fuerza, al, golpe: pegar(tronco, r, empuje(fuerza / 100, al)) };
    return { hachazo: [x, angulo, fuerza], r, golpe: previsto.golpe, tope: pide > 100 };
  }

  function cargar(): void {
    tronco = programa[tiro]!;
    faena = empezar();
    lista = []; trozos = []; motas = []; raja = [];
    vuela = null; dedo = null;
    estado = 'tala';
    visto = sale = tocado = saltan = false;
    t = gana = 0;
    mirar();
    marco.premiar('');
    marco.rotular(tiro, puntos);
    pintarCara();
    desde = performance.now();
  }
  function mirar(): void { diana = null; busca = buscar(tronco, faena.corte, alientoEn(faena, faena.libre)); }

  function siguiente(): void {
    if (tiro === TRONCOS_QUE_CUENTAN) {
      cerrar();
      op.alTerminar({ puntos, jugadas });
      return;
    }
    tiro++;
    sonidos.recargar();
    cargar();
  }

  function soltar([x, angulo, fuerza]: [number, number, number]): void {
    const ahora = Math.max(0, Math.round(ms())), tope = TIEMPO * 1000;
    if (ahora > tope || faena.libre > tope) return;
    const z: Hachazo = [x, angulo, fuerza, ahora], antes = faena.corte, cuando = Math.max(ahora, faena.libre);
    const { faena: nueva, golpe } = hachazo(tronco, faena, z);
    faena = nueva;
    vuela = { antes, golpe, angulo, fuerza: fuerza / 100, cuando, libre: nueva.libre, dado: false, previa: vuela && { ...vuela, previa: null } };
    mirar();
    if (tiro) {
      lista.push(...z);
      op.alAvanzar({ puntos: puntos + valorar(tronco, faena), jugadas: [...jugadas, [...lista]] });
    }
  }

  /** El filo llega a la madera. */
  function dar(v: Vuela): void {
    const g = v.golpe, sen = Math.sin(v.angulo * RAD), cos = Math.cos(v.angulo * RAD);
    v.dado = true;
    suena.hachazo(v.fuerza, g.nudo);
    if (!calma) sacude = 0.4 + v.fuerza;
    astillar(g.entra, -sen, -cos, 7 + Math.round(v.fuerza * 12));
    if (g.astilla) {
      saltan = true;
      suena.astilla(limitar(area(g.astilla) / 16));
      soltarTrozo(g.astilla, -Math.sign(sen || 1));
    }
    if (g.partido || !tiro && faena.golpes >= GOLPES_PRUEBA) acabar();
  }

  function area(p: Punto[]): number { let s = 0; p.forEach(([x, y], i) => { const [x1, y1] = p[(i + 1) % p.length]!; s += x * y1 - x1 * y; }); return Math.abs(s) / 2; }

  function acabar(): void {
    estado = 'fin';
    t = 0;
    dedo = null;
    if (faena.partido) {
      diana = null; busca = null;
      const hoyo = faena.corte.perfil.reduce((a, b) => b[1] > a[1] ? b : a), punta = vuela!.golpe.punta, p = punta[1] > hoyo[1] ? punta : hoyo, azar = Math.random;
      // Por donde se quiebra lo que queda.
      raja = [p, [p[0] + 0.5 - azar(), mezclar(p[1], tronco.grueso, 0.45)], [p[0] + 0.9 - 1.8 * azar(), tronco.grueso + PANZA]];
      suena.partir();
    }
    gana = valorar(tronco, faena);
    if (tiro) { jugadas.push(lista); puntos += gana; op.alAvanzar({ puntos, jugadas: [...jugadas] }); }
  }

  function cantar(): void {
    const bien = gana >= 75;
    visto = true;
    marco.apuntar(tiro, gana);
    marco.rotular(tiro, puntos);
    if (gana) marco.premiar(`+${gana}`, w / 2, Y(-5), bien);
    if (bien) sonidos.fanfarria(); else if (!faena.partido) sonidos.fallo();
  }

  // ---- Dedo ----

  const escuchas = new AbortController(), { signal } = escuchas;
  /** Lo más cerca de ahí que hay madera a la vista. */
  function corteza(x: number, y: number): Punto {
    let mejor: Punto = [x, 0], menor = Infinity;
    const { perfil } = faena.corte;
    for (let i = 1; i < perfil.length; i++) {
      const [ax, ay] = perfil[i - 1]!, dx = perfil[i]![0] - ax, dy = perfil[i]![1] - ay, k = limitar(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)), d = Math.hypot(ax + dx * k - x, ay + dy * k - y);
      if (d < menor) { menor = d; mejor = [ax + dx * k, ay + dy * k]; }
    }
    return [limitar(mejor[0], -ANCHO, ANCHO), mejor[1]];
  }
  // Dónde se puso de verdad: si el hacha aún caía, el trazo empieza igual ahí.
  let toca: [number, number] = [0, 0];
  lienzo.addEventListener('pointerdown', ev => { if (dedo) return; const r = lienzo.getBoundingClientRect(); toca = [ev.clientX - r.left, ev.clientY - r.top]; }, { signal });
  arrastrar(lienzo, signal, alTocar => {
    if (alTocar) {
      saltado = estado === 'fin' && t > 0.35;
      // Ese toque solo pasa al siguiente tronco: no da además un hachazo.
      if (saltado) siguiente();
    }
    return !signal.aborted && !saltado && estado === 'tala' && !(vuela && !vuela.dado);
  }, {
    empezar: () => {
      const [px, py] = toca, [x, y] = corteza((px - w / 2) / u, tronco.grueso - (base - py) / u);
      if (!tiro && !tocado) { tocado = true; desde = performance.now(); }
      dedo = { x, y, px, py, dx: 0, dy: 0, huella: [] };
      despertarSonido();
    },
    llevar: (_, __, x, y) => {
      if (!dedo) return;
      dedo.huella.push({ t: performance.now(), dx: dedo.dx, dy: dedo.dy });
      if (dedo.huella.length > 40) dedo.huella.shift();
      dedo.dx = x - dedo.px; dedo.dy = y - dedo.py;
    },
    acabar: suelta => {
      if (!dedo) return;
      // El dedo rueda un poco al levantarse: si apenas ha movido, vale lo de antes.
      const antes = dedo.huella.find(q => q.t > performance.now() - 70);
      if (antes && Math.hypot(antes.dx - dedo.dx, antes.dy - dedo.dy) < RUEDA) { dedo.dx = antes.dx; dedo.dy = antes.dy; }
      const a = suelta && estado === 'tala' ? apunte() : null;
      dedo = null;
      if (a) soltar(a.hachazo);
    },
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) despertarSonido(); }, { signal });

  // ---- Avance ----

  function astillar([x, y]: Punto, dx: number, dy: number, cuantas: number): void {
    for (let i = 0; i < (calma ? cuantas / 3 : cuantas); i++) {
      const v = 40 + Math.random() * 130;
      motas.push({ x, y, vx: dx * v + (Math.random() - 0.5) * 110, vy: dy * v - Math.random() * 90, a: Math.random() * 7, va: (Math.random() - 0.5) * 30, l: 0.25 + Math.random() * 0.8, t: 0 });
    }
  }
  function soltarTrozo(forma: Punto[], hacia: number): void {
    const cx = forma.reduce((s, p) => s + p[0], 0) / forma.length, cy = forma.reduce((s, p) => s + p[1], 0) / forma.length, k = 1 / (1 + area(forma) / 25);
    trozos.push({ forma: forma.map(([x, y]) => [x - cx, y - cy]), cx, cy, x: cx, y: cy, vx: hacia * (5 + 26 * k * Math.random()), vy: -90 - 90 * k, a: 0, va: hacia * (2 + 9 * k), suelo: tronco.grueso + ALZADO + 0.3 + Math.random() * 1.6, quieto: false });
    if (trozos.length > 14) trozos.shift();
  }

  function mover(dt: number): void {
    t += dt;
    const ahora = ms(), hasta = performance.now() + 4;
    while (busca && performance.now() < hasta) { const q = busca.next(); if (q.done) { diana = q.value; busca = null; mirado = 0; } }
    // La raya crece según se recobra el aliento: esperar alarga el tajo.
    if (diana && Math.abs(aliento() - mirado) > 0.02) { mirado = aliento(); diana.largo = pegar(tronco, trazar(tronco, faena.corte, diana.entra[0], diana.angulo), empuje(1, mirado)).largo; }
    if (vuela && !vuela.dado) {
      if (!sale && ahora > vuela.cuando) { sale = true; sacar(vuela.previa); suena.aire(vuela.fuerza); }
      if (ahora > vuela.cuando + CAER * 1000) { sale = false; dar(vuela); }
    } else if (vuela && ahora > faena.libre) { if (!faena.partido) sacar(vuela); vuela = null; }
    if (estado === 'tala' && ahora > TIEMPO * 1000 && !(vuela && !vuela.dado)) acabar();
    sacude *= Math.exp(-dt * 13);
    for (const q of trozos) {
      if (q.quieto) continue;
      q.vy += 620 * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.va * dt;
      if (q.y > q.suelo && q.vy > 0) {
        q.y = q.suelo;
        if (q.vy > 60) { suena.cae(limitar(q.vy / 260)); q.vy *= -0.3; q.vx *= 0.5; q.va *= 0.4; } else q.quieto = true;
      }
    }
    for (const q of motas) { q.t += dt; q.vy += 620 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.va * dt; }
    motas = motas.filter(q => q.t < 1 && q.y < tronco.grueso + ALZADO + 2);
    if (estado === 'fin') {
      if (!visto && t > VEREDICTO) cantar();
      if (t > (faena.partido ? SIGUE : SIGUE_MAL)) siguiente();
    }
  }
  function sacar(v: Vuela | null): void { if (v && v.golpe.clavada > 2) suena.sacar(limitar(v.golpe.clavada / 8)); }

  // ---- Dibujo ----

  /** La cara aserrada del tronco, con su veta y sus nudos, y la corteza de arriba y de abajo. Una vez por tronco. */
  function pintarCara(): void {
    const { grueso, nudos } = tronco, k = u * ppp, n = cara ?? document.createElement('canvas'), azar = crearAzar(op.semilla + tiro * 77), alto = grueso + LOMO + PANZA, veta = Math.tan(tronco.veta * Math.PI / 180);
    n.width = Math.ceil((VISTA + 2) * k); n.height = Math.ceil(alto * k);
    cara = n;
    const g = n.getContext('2d')!, entre = (a: number, b: number) => a + (b - a) * azar();
    g.scale(k, k); g.translate(VISTA / 2 + 1, LOMO);
    const largo = VISTA / 2 + 1;
    g.fillStyle = '#eccb9d'; g.fillRect(-largo, 0, 2 * largo, grueso);
    // Aguadas: el corazón más rosado y las orillas más claras.
    const aguada = g.createLinearGradient(0, 0, 0, grueso);
    for (const [d, color] of [[0, '#f6dfb600'], [0.03, '#f4d9ad'], [0.3, '#e9bf92'], [0.52, '#dfa984'], [0.72, '#e8bd90'], [0.97, '#f3d6a8'], [1, '#c99a66']] as const) aguada.addColorStop(d, color);
    g.fillStyle = aguada; g.fillRect(-largo, 0, 2 * largo, grueso);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgb(${azar() < 0.5 ? '255 240 205' : '196 128 92'} / ${entre(0.05, 0.13)})`;
      g.beginPath(); g.ellipse(entre(-largo, largo), entre(0, grueso), entre(1.5, 5), entre(0.3, 1.1), Math.atan(veta), 0, 7); g.fill();
    }
    /** Las fibras se apartan al llegar a un nudo. */
    const fibra = (y0: number, x: number) => {
      let y = y0 + veta * x;
      for (const q of nudos) { const d = y - q.y, l = (x - q.x) / (q.r * 1.7); y += (d < 0 ? -1 : 1) * q.r * 1.05 * Math.exp(-l * l - (d / (q.r * 1.3)) ** 2); }
      return y;
    };
    g.save(); g.beginPath(); g.rect(-largo, 0, 2 * largo, grueso); g.clip();
    g.lineCap = 'round';
    for (let y0 = -6; y0 < grueso + 6; y0 += entre(0.2, 0.55)) {
      const onda = entre(0, 7), desde = azar() < 0.55 ? -largo : entre(-largo, largo), hasta = azar() < 0.55 ? largo : desde + entre(3, 14);
      g.beginPath();
      for (let x = desde; x <= Math.min(largo, hasta); x += 0.3) g.lineTo(x, fibra(y0 + 0.06 * Math.sin(x * 0.7 + onda), x));
      g.strokeStyle = `rgb(150 88 56 / ${entre(0.16, 0.5)})`; g.lineWidth = entre(0.035, 0.11); g.stroke();
    }
    // Las motas de la haya.
    for (let i = 0; i < 190; i++) {
      const x = entre(-largo, largo), y0 = entre(-3, grueso + 3), l = entre(0.12, 0.4);
      g.beginPath(); g.moveTo(x, fibra(y0, x)); g.lineTo(x + l, fibra(y0, x + l)); g.strokeStyle = `rgb(140 74 44 / ${entre(0.3, 0.6)})`; g.lineWidth = 0.055; g.stroke();
    }
    for (const q of nudos) {
      g.save(); g.translate(q.x, q.y); g.rotate(entre(-0.3, 0.3));
      for (const [r, color] of [[1, '#8a5234'], [0.84, '#a4663f'], [0.62, '#7c452c'], [0.46, '#94573a'], [0.22, '#5d3222']] as const) { g.beginPath(); g.ellipse(0, 0, q.r * r, q.r * r * 0.94, 0, 0, 7); g.fillStyle = color; g.fill(); }
      g.strokeStyle = 'rgb(66 34 22 / .8)'; g.lineWidth = 0.07;
      g.beginPath(); g.moveTo(-q.r * 0.5, -0.05); g.lineTo(0, 0.06); g.lineTo(q.r * 0.55, -0.1); g.moveTo(0, 0); g.lineTo(0.1, q.r * 0.5); g.stroke();
      g.restore();
    }
    g.restore();
    // La corteza de la haya: gris y lisa, con líquenes y musgo.
    for (const [y0, y1, a, b] of [[-LOMO, 0, '#a9a596', '#77715f'], [grueso, grueso + PANZA, '#6b6353', '#4c4438']] as const) {
      const tono = g.createLinearGradient(0, y0, 0, y1); tono.addColorStop(0, a); tono.addColorStop(1, b);
      g.fillStyle = tono; g.fillRect(-largo, y0, 2 * largo, y1 - y0);
      g.save(); g.beginPath(); g.rect(-largo, y0, 2 * largo, y1 - y0); g.clip();
      for (let i = 0; i < 60; i++) {
        g.fillStyle = `rgb(${elige(azar, ['214 209 190', '88 82 66', '122 134 78', '150 146 128'])} / ${entre(0.18, 0.5)})`;
        g.beginPath(); g.ellipse(entre(-largo, largo), entre(y0, y1), entre(0.2, 1.4), entre(0.06, 0.24), 0, 0, 7); g.fill();
      }
      g.restore();
    }
  }
  const elige = (azar: () => number, l: string[]) => l[Math.floor(azar() * l.length)]!;

  function camino(puntos: Punto[], cerrado = true): void { c.beginPath(); for (const [x, y] of puntos) c.lineTo(X(x), Y(y)); if (cerrado) c.closePath(); }
  const pintarMadera = () => c.drawImage(cara!, X(-VISTA / 2 - 1), Y(-LOMO), (VISTA + 2) * u, (tronco.grueso + LOMO + PANZA) * u);

  /** Un trozo de tronco: por detrás de la cara asoman el lomo de corteza y las paredes de la muesca. */
  function pintarCuerpo(perfil: Punto[], abajo: Punto[]): void {
    for (let i = 1; i < perfil.length; i++) {
      const [x0, y0] = perfil[i - 1]!, [x1, y1] = perfil[i]!, corteza = Math.abs(y0) + Math.abs(y1) < 1e-6;
      const pared: Punto[] = [[x0, y0], [x1, y1], [x1, y1 - LOMO], [x0, y0 - LOMO]];
      if (corteza) { c.save(); camino(pared); c.clip(); pintarMadera(); c.restore(); }
      else {
        // La luz viene de la izquierda: la pared que baja hacia la izquierda la recibe.
        const cae = Math.atan2(y1 - y0, x1 - x0) / (Math.PI / 2);
        c.fillStyle = `rgb(${Math.round(mezclar(222, 168, (cae + 1) / 2))} ${Math.round(mezclar(172, 108, (cae + 1) / 2))} ${Math.round(mezclar(116, 70, (cae + 1) / 2))})`;
        camino(pared); c.fill();
        c.strokeStyle = 'rgb(108 60 36 / .35)'; c.lineWidth = 1;
        for (const k of [0.35, 0.7]) { c.beginPath(); c.moveTo(X(x0), Y(y0 - LOMO * k)); c.lineTo(X(x1), Y(y1 - LOMO * k)); c.stroke(); }
      }
    }
    c.lineWidth = 2; c.strokeStyle = TINTA; c.lineJoin = 'round';
    c.beginPath(); for (const [x, y] of perfil) c.lineTo(X(x), Y(y - LOMO)); c.stroke();
    const todo = [...perfil, ...abajo];
    c.save(); camino(todo); c.clip(); pintarMadera(); c.restore();
    camino(todo); c.stroke();
  }

  /** Los tajos cerrados: una cuña de sombra. */
  function pintarTajo([a, b]: [Punto, Punto]): void {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, g = 0.13;
    c.fillStyle = '#5a3422';
    camino([[a[0] - dy / l * g, a[1] + dx / l * g], b, [a[0] + dy / l * g, a[1] - dx / l * g]]); c.fill();
  }

  function pintarTronco(): void {
    const { perfil, tajos } = aVista(), g = tronco.grueso + PANZA, lejos = VISTA / 2 + 1, dentro = (p: Punto[]) => p.map(([x, y]): Punto => [limitar(x, -lejos, lejos), y]);
    if (!raja.length) {
      pintarCuerpo(dentro(perfil), [[lejos, g], [-lejos, g]]);
      tajos.forEach(pintarTajo);
      return;
    }
    // Partido: cada mitad cabecea sobre su apoyo hasta dar con el suelo.
    const [p] = raja as [Punto], tope = Math.asin(ALZADO / APOYO) * 0.92, k = Math.min(1, t / 0.32), bota = t > 0.32 && !calma ? Math.sin(Math.min(1, (t - 0.32) / 0.2) * Math.PI) * 0.12 : 0, a = tope * (k * k - bota);
    for (const l of [-1, 1]) {
      c.save(); c.translate(X(l * APOYO), base); c.rotate(-l * a); c.translate(-X(l * APOYO), -base);
      const suyo = dentro(perfil.filter(v => l < 0 ? v[0] < p[0] - 1e-6 : v[0] > p[0] + 1e-6));
      if (l < 0) pintarCuerpo([...suyo, p], [...raja.slice(1), [-lejos, g]]); else pintarCuerpo([p, ...suyo], [[lejos, g], ...raja.slice(1).reverse()]);
      c.restore();
    }
  }

  /** `s`: lo que ha avanzado el filo por la línea; negativo, por el aire. La hoja se pierde tronco adentro; la cuña se ve en la cara aserrada. */
  function pintarHacha([x, y]: Punto, angulo: number, s: number, vuelta = 0): void {
    const a = angulo * Math.PI / 180, k = u / HACHA.ppc;
    const lamina = (de: number, hasta: number) => {
      c.translate(X(x + Math.sin(a) * s), Y(y + Math.cos(a) * s)); c.rotate(-a + vuelta);
      if (angulo < 0) c.scale(-1, 1);
      c.drawImage(arte.hacha, de, 0, hasta - de, arte.hacha.height, -HACHA.x * k, -HACHA.y * k, (hasta - de) * k, arte.hacha.height * k);
      c.restore();
    };
    c.save(); camino([[-LEJOS, -LEJOS], ...aVista().perfil.map(([x, y]): Punto => [x, y - LOMO / 2]), [LEJOS, -LEJOS]]); c.clip(); lamina(0, HACHA.cuna);
    c.save(); lamina(HACHA.cuna, arte.hacha.width);
  }

  function raya([x0, y0]: [number, number], [x1, y1]: [number, number], color: string, ancho: number, trazo: number[] = []): void {
    c.setLineDash(trazo); c.lineCap = 'round';
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.strokeStyle = color; c.lineWidth = ancho; c.stroke();
    c.setLineDash([]); c.lineCap = 'butt';
  }
  const enPantalla = ([x, y]: Punto): [number, number] => [X(x), Y(y)];

  /** Lo que conviene cortar ahora; más tenue si ya se está trazando. */
  function pintarDiana(): void {
    if (!diana) return;
    const { entra: [x, y], angulo, largo } = diana, a = enPantalla([x, y]), b = enPantalla([x + Math.sin(angulo * RAD) * largo, y + Math.cos(angulo * RAD) * largo]);
    c.globalAlpha = dedo ? 0.3 : calma ? 0.85 : 0.78 + 0.16 * Math.sin(t * 4);
    raya(a, b, TINTA, 13); raya(a, b, AMARILLO, 9);
    c.globalAlpha = 1;
  }

  /** Hasta dónde entrará el tajo; en amarillo, con su astilla, si la va a sacar. A puntos, lo que se pide y no da. */
  function pintarTrazo({ golpe: g, tope }: Apunte): void {
    const a = enPantalla(g.entra), b = enPantalla(g.punta), salta = !!g.astilla || g.partido;
    if (g.astilla) { camino(g.astilla); c.fillStyle = 'rgb(255 210 63 / .42)'; c.fill(); }
    if (tope && dedo) {
      const d: [number, number] = [X(dedo.x) + dedo.dx, Y(dedo.y) + dedo.dy];
      raya(b, d, TINTA, 5.5, [0.1, 10]); raya(b, d, CREMA, 3, [0.1, 10]);
    }
    raya(a, b, TINTA, 9); raya(a, b, salta ? AMARILLO : CREMA, 5.5);
  }

  function pintarClavada(v: Vuela, ahora: number): void {
    const desde = (ahora - v.cuando) / 1000 - CAER, mete = limitar(desde / HUNDIR) * v.golpe.largo, saca = limitar(1 - (v.libre - ahora) / 1000 / SALIR);
    pintarHacha(v.golpe.entra, v.angulo, mezclar(mete, -1.2, saca * saca), v.golpe.clavada > 2 && !calma ? 0.05 * Math.sin(desde * 30) * limitar(desde * 3) * (1 - saca) : 0);
  }

  /** En alto: sobre lo que se traza o, si no, sobre la diana. Cuanto menos aliento, más tiembla y menos se levanta. */
  function pintarAlzada(a: Apunte | null, dt: number): void {
    const al = aliento(), k = calma ? 1 : 1 - Math.exp(-dt * 22), va = a ? { e: a.golpe.entra, a: a.hachazo[1], s: 1.2 + 3 * a.hachazo[2] / 100 * mezclar(0.4, 1, al) } : dedo ? { e: [dedo.x, dedo.y], a: alza.a, s: 1.2 } : diana ? { e: diana.entra, a: diana.angulo, s: 1.2 } : null;
    if (va) { alza.x = mezclar(alza.x, va.e[0]!, k); alza.y = mezclar(alza.y, va.e[1]!, k); alza.a = mezclar(alza.a, va.a, k); alza.s = mezclar(alza.s, va.s, k); }
    const flojo = (1 - al) ** 1.5;
    pintarHacha([alza.x, alza.y], alza.a, -alza.s - (calma ? 0 : (0.12 + 0.5 * flojo) * Math.sin(t * (2.4 + 5 * flojo))), calma ? 0 : 0.09 * flojo * (Math.sin(t * 37) + 0.6 * Math.sin(t * 23)));
  }

  function pintar(dt: number): void {
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.drawImage(arte.paisaje, (w - PINTURA.ancho * e) / 2, (h - PINTURA.alto * e) * 0.4, PINTURA.ancho * e, PINTURA.alto * e);
    const suelo = base + ALZADO * u;
    c.fillStyle = 'rgb(70 34 16 / .32)'; c.beginPath(); c.ellipse(w / 2, suelo, w * 0.62, 0.95 * u, 0, 0, 7); c.fill();
    for (const l of [-1, 1]) { const k = u / TOCON.ppc; c.drawImage(arte.tajo, X(l * APOYO) - TOCON.x * k, base - TOCON.y * k, arte.tajo.width * k, arte.tajo.height * k); }
    const ahora = ms(), v = vuela, tala = estado === 'tala', a = tala ? apunte() : null;
    c.save();
    c.translate(0, sacude * 4 * Math.sin(t * 90));
    pintarTronco();
    if (v && !v.dado) {
      // Con la anterior aún clavada, el trazo ya dado espera a que salga.
      pintarTrazo({ golpe: v.golpe } as Apunte);
      if (ahora >= v.cuando) { const k = limitar((ahora - v.cuando) / 1000 / CAER); pintarHacha(v.golpe.entra, v.angulo, -(1.2 + 3 * v.fuerza) * (1 - k * k)); }
      else if (v.previa) pintarClavada(v.previa, ahora);
    } else {
      // Si se queda sin cortar, se ve por dónde había que seguir.
      pintarDiana();
      if (a) pintarTrazo(a);
      if (v && (tala || t < 0.3)) {
        c.globalAlpha = tala ? a ? 0.45 : 1 : 1 - t / 0.3;
        pintarClavada(v, ahora);
        c.globalAlpha = 1;
      } else if (tala) pintarAlzada(a, dt);
    }
    c.restore();
    for (const q of trozos) {
      c.save(); c.translate(X(q.x), Y(q.y)); c.rotate(q.a);
      c.beginPath(); for (const [x, y] of q.forma) c.lineTo(x * u, y * u); c.closePath();
      c.save(); c.clip(); c.translate(-X(q.cx), -Y(q.cy)); pintarMadera(); c.restore();
      c.lineWidth = 2; c.lineJoin = 'round'; c.strokeStyle = TINTA; c.stroke();
      c.restore();
    }
    for (const q of motas) {
      c.save(); c.translate(X(q.x), Y(q.y)); c.rotate(q.a); c.globalAlpha = limitar((1 - q.t) * 4);
      c.fillStyle = '#f6dcae'; c.strokeStyle = TINTA; c.lineWidth = 1;
      c.beginPath(); c.moveTo(-q.l * u / 2, 0); c.lineTo(0, -0.12 * u); c.lineTo(q.l * u / 2, 0.02 * u); c.lineTo(0, 0.1 * u); c.closePath(); c.fill(); c.stroke();
      c.restore();
    }
    marco.barra(tala ? 1 - ahora / 1000 / TIEMPO : null);
    marco.guiar(tala && diana && !v && !dedo ? guia(diana) : null, !tiro);
  }

  /** La mano da el tajo de la diana: entra por la corteza y tira hacia dentro, primero por un lado y luego por el otro. */
  function guia({ entra: [x, y], angulo, largo }: Diana): Guia {
    const d = Math.min(largo * DEDO * u, (h - 30 - Y(y)) / Math.cos(angulo * RAD));
    return { de: [X(x), Y(y)], a: [X(x) + Math.sin(angulo * RAD) * d, Y(y) + Math.cos(angulo * RAD) * d], frase: tiro || saltan ? undefined : faena.golpes ? 'Y ahora, cruza el corte' : 'Da un tajo hacia dentro' };
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchas.abort();
    raiz.remove();
  }

  marco.rotular(0, 0);
  cargar();
  medir();
  mide.observe(caja);
  animar(signal, dt => {
    mover(dt);
    if (!signal.aborted) pintar(dt);
  });
  return { cerrar };
}
