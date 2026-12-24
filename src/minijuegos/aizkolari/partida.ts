import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { crearAzar } from '../../nucleo/azar.ts';
import { TINTA, animar, arrastrar, calma, coma, crear, elegir, laminas, limitar, mezclar, montarEscena, montarTablero, papel, poner } from '../../nucleo/escena.ts';
import { despertarSonido, sonidos } from '../../nucleo/sonido.ts';
import urlHacha from './arte/hacha.webp';
import urlPaisaje from './arte/paisaje.webp';
import urlTajo from './arte/tajo.webp';
import './estilo.css';
import {
  ANCHO, INCLINADA, PARTE, RAJA, SACAR, TIEMPO, TRONCOS_QUE_CUENTAN, alientoEn, crearPrograma, empezar, hachazo, trazar, valorar,
  type Corte, type Faena, type Golpe, type Hachazo, type Punto, type Trazado,
} from './reglas.ts';
import { suena } from './sonidos.ts';

// El tronco se ve aserrado a lo largo y se dibuja en centímetros: la muesca pintada es la misma con la que se hace la cuenta.
// Sitio, inclinación y fuerza van cada uno por su lado y se quedan puestos; soltar la fuerza es el hachazo.

const PINTURA = { ancho: 1080, alto: 1920 };
/** Centímetros que se ven a lo ancho, los que sobresale la corteza por arriba y los que abulta por abajo. */
const VISTA = 26, LOMO = 1.3, PANZA = 0.55;
/** Lo que levantan los dos tajos en que descansa, y dónde están. */
const ALZADO = 2.7, APOYO = 10.6;
/** Con el dedo despacio, el mando anda a un tercio. En puntos por segundo. */
const FINO = 0.35, DESPACIO = 20, DEPRISA = 140;
/** Segundos que tarda el hacha en caer, en hundirse y en salir del todo. */
const CAER = 0.13, HUNDIR = 0.04, SALIR = 0.14;
/** Por debajo de esto se arrepiente uno. */
const FUERZA_MINIMA = 0.08;
/** Segundos: hasta que se cantan los puntos, y hasta que se pasa solo. */
const VEREDICTO = 0.8, LEER = 6;
const PRISA = 8, LEJOS = 60;
/** La lámina del hacha: puntos por centímetro, dónde está el filo y desde dónde viene, repetida, la cuña sola. */
const HACHA = { ppc: 40, x: 50, y: 635, cuna: 421 }, TOCON = { ppc: 40, x: 87, y: 5 };

const GANA = ['¡A mí no me gana nadie! Casi nadie.', '¡Aúpa, leñero!', 'Vale, tú pones la chimenea.'], PIERDE = ['Un castor va más deprisa.', 'Eso no es talar, es hacer serrín.', 'La haya aún se está riendo.'];

interface Vuela { antes: Corte; golpe: Golpe; angulo: number; fuerza: number; cuando: number; dado: boolean }
interface Trozo { forma: Punto[]; cx: number; cy: number; x: number; y: number; vx: number; vy: number; a: number; va: number; suelo: number; quieto: boolean }
interface Mota { x: number; y: number; vx: number; vy: number; a: number; va: number; l: number; t: number }

let arte: Record<'hacha' | 'paisaje' | 'tajo', HTMLImageElement>;
export async function montar(): Promise<void> {
  await montarEscena();
  const [hacha, paisaje, tajo] = await laminas(urlHacha, urlPaisaje, urlTajo) as [HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { hacha, paisaje, tajo };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const programa = crearPrograma(op.semilla), jugadas: number[][] = [];
  const tablero = montarTablero(caja, 'aizkolari', urlPaisaje, op, TRONCOS_QUE_CUENTAN, ['', ''], true), { raiz, columna, datos, globo, premio, ayuda, letra } = tablero, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!, familia = letra.slice(letra.indexOf('px') + 3);
  const verGolpes = crear('', datos, 'span'), verTiempo = crear('', datos, 'span');
  const incl = tablero.mando('inclina', 'Inclinación'), fuerza = tablero.mando('fuerza', 'Fuerza');
  const otro = crear('boton otro', columna, 'button') as HTMLButtonElement, seguir = crear('boton principal', columna, 'button') as HTMLButtonElement;
  otro.type = seguir.type = 'button';
  otro.textContent = 'Otro lado';
  const pecho = crear('aliento retal', columna);
  crear('rotulo', pecho).textContent = 'Aliento';
  const verAliento = crear('', crear('barra', pecho));

  // ---- Medidas ----

  let w = 1, h = 1, ppp = 1, e = 1;
  /** `u`: puntos por centímetro. `base`: la panza del tronco. */
  let u = 1, base = 0, bajo = 0;
  function medir(): void {
    const mide = tablero.medir();
    if (!mide) return;
    ({ w, h } = mide);
    ppp = Math.min(2.5, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    e = Math.max(w / PINTURA.ancho, h / PINTURA.alto);
    u = w / VISTA;
    const cielo = datos.parentElement!.offsetTop + datos.offsetTop + datos.offsetHeight;
    base = Math.min(cielo + 23.5 * u, h - 262);
    bajo = base + (ALZADO + 0.9) * u;
    fuerza.zona.style.top = `${bajo}px`;
    fuerza.zona.style.height = `${h - bajo - 10}px`;
    pintarCara();
  }
  const X = (x: number) => w / 2 + x * u, Y = (y: number) => base - (tronco.grueso - y) * u;

  // ---- Estado de la partida ----

  let estado: 'tala' | 'fin' = 'tala', t = 0, tiro = 0, puntos = 0, desde = 0, tronco = programa[0]!, faena: Faena = empezar(), lista: number[] = [];
  /** Lo que marcan los mandos es lo que se dibuja y lo que pega. */
  const quiere = { x: -4, angulo: 45, fuerza: 0 };
  let tira = false, movido = false, girado = false, vuela: Vuela | null = null, visto = false, gana = 0, sacude = 0, sueltas = 0, blancos = 0, sacando = 0, dicho = 0;
  let trozos: Trozo[] = [], motas: Mota[] = [], cara: HTMLCanvasElement | null = null, raja: Punto[] = [], sale = false;

  const ms = () => performance.now() - desde;
  /** La muesca que hay a la vista: la de antes hasta que el filo llega. */
  const aVista = (): Corte => vuela && !vuela.dado ? vuela.antes : faena.corte;

  /** La línea de ahora, y dónde saltaría la astilla. Solo se rehace si algo cambia. */
  let linea: { x: number; angulo: number; corte: Corte; r: Trazado; zona: [number, number][]; fin: number } | null = null;
  function apuntada() {
    const corte = faena.corte, { x, angulo } = quiere;
    if (linea && linea.x === x && linea.angulo === angulo && linea.corte === corte) return linea;
    const r = trazar(tronco, corte, x, angulo), fin = r.sale < Infinity ? r.sale : (r.julios.length - 1) * r.paso, zona: [number, number][] = [];
    for (let s = 0.3; s <= fin; s += r.paso) {
      if (r.hueco(s).d > RAJA) continue;
      const z = zona.at(-1);
      if (z && s - z[1] < r.paso * 1.5) z[1] = s; else zona.push([s, s]);
    }
    return linea = { x, angulo, corte, r, zona, fin };
  }

  function decir(texto: string): void { if (texto) { globo.textContent = texto; dicho = 0; } globo.classList.toggle('ver', !!texto); }

  function cargar(): void {
    tronco = programa[tiro]!;
    faena = empezar();
    lista = [];
    trozos = []; motas = []; raja = [];
    vuela = null; linea = null;
    estado = 'tala';
    visto = sale = tira = false;
    t = gana = sueltas = blancos = sacando = 0;
    Object.assign(quiere, { x: -4, angulo: 45, fuerza: 0 });
    columna.classList.remove('repite');
    premio.classList.remove('ver');
    decir(tiro === 1 ? '¡Ahora va en serio!' : tiro ? 'Más gordo y con nudos.' : '');
    tablero.rotular(tiro, puntos);
    pintarCara();
    desde = performance.now();
  }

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

  function soltar(): void {
    const ahora = Math.max(0, Math.round(ms())), tope = TIEMPO * 1000;
    if (tiro && (ahora > tope || faena.libre > tope)) return;
    const z: Hachazo = [Math.round(quiere.x * 10), quiere.angulo, Math.round(quiere.fuerza * 100), ahora], antes = faena.corte, cuando = Math.max(ahora, faena.libre);
    const { faena: nueva, golpe } = hachazo(tronco, faena, z);
    faena = nueva;
    vuela = { antes, golpe, angulo: quiere.angulo, fuerza: quiere.fuerza, cuando, dado: false };
    if (tiro) {
      lista.push(...z);
      op.alAvanzar({ puntos: puntos + valorar(tronco, faena), jugadas: [...jugadas, [...lista]] });
    }
    columna.classList.add('repite');
    fuerza.previo.style.top = `${quiere.fuerza * 100}%`;
    incl.previo.style.left = `${lugar(quiere.angulo)}%`;
  }

  /** El filo llega a la madera. */
  function dar(v: Vuela): void {
    const g = v.golpe, sen = Math.sin(v.angulo * Math.PI / 180), cos = Math.cos(v.angulo * Math.PI / 180);
    v.dado = true;
    suena.hachazo(v.fuerza, g.nudo);
    sacando += SACAR * g.clavada ** 2;
    if (!calma) sacude = 1;
    astillar(g.entra, -sen, -cos, 5 + Math.round(v.fuerza * 7));
    if (g.astilla) {
      sueltas++;
      suena.astilla(limitar(area(g.astilla) / 16));
      soltarTrozo(g.astilla, -Math.sign(sen || 1));
    } else if (!g.partido) blancos++;
    if (g.partido) { acabar(); return; }
    if (g.astilla && area(g.astilla) > 1.5) { decir(g.clavada > 2.5 ? `Clavada ${coma(g.clavada, 1)} cm: te sobró fuerza` : ''); return; }
    // Lo que le faltó al filo para llegar a la franja, si la había.
    const r = trazar(tronco, v.antes, Math.round(golpeX * 10) / 10, v.angulo), fin = r.sale < Infinity ? r.sale : (r.julios.length - 1) * r.paso;
    let s = g.largo;
    while (s <= fin && r.hueco(s).d > RAJA) s += r.paso;
    decir(g.nudo ? '¡Nudo! Rodéalo' : s <= fin ? `Te faltaron ${coma(s - g.largo, 1)} cm de filo` : g.falta > RAJA && Number.isFinite(g.falta) ? `Lejos del otro corte: ${coma(g.falta - RAJA, 1)} cm` : v.antes.tajos.length ? 'Sin franja no hay astilla: mueve la línea' : '');
  }
  let golpeX = 0;

  function area(p: Punto[]): number { let s = 0; p.forEach(([x, y], i) => { const [x1, y1] = p[(i + 1) % p.length]!; s += x * y1 - x1 * y; }); return Math.abs(s) / 2; }

  function acabar(): void {
    estado = 'fin';
    t = 0;
    tira = false;
    quiere.fuerza = 0;
    decir('');
    if (faena.partido) {
      const hoyo = faena.corte.perfil.reduce((a, b) => b[1] > a[1] ? b : a), punta = vuela!.golpe.punta, p = punta[1] > hoyo[1] ? punta : hoyo, azar = Math.random;
      // Por donde se quiebra lo que queda.
      raja = [p, [p[0] + 0.5 - azar(), mezclar(p[1], tronco.grueso, 0.45)], [p[0] + 0.9 - 1.8 * azar(), tronco.grueso + PANZA]];
      suena.partir();
    }
    gana = valorar(tronco, faena);
    if (tiro) { jugadas.push(lista); puntos += gana; op.alAvanzar({ puntos, jugadas: [...jugadas] }); }
  }

  function cantar(): void {
    const bien = faena.partido && faena.golpes <= tronco.bueno;
    visto = true;
    frase = elegir(bien ? GANA : PIERDE);
    tablero.apuntar(tiro, gana);
    tablero.rotular(tiro, puntos);
    premio.textContent = `+${gana}`;
    premio.classList.toggle('oro', bien);
    premio.classList.toggle('ver', gana > 0);
    if (bien) sonidos.fanfarria(); else if (!faena.partido) sonidos.fallo();
  }

  // ---- Dedos ----

  const escuchas = new AbortController(), { signal } = escuchas, lugar = (a: number) => (a + INCLINADA) / (2 * INCLINADA) * 100;
  /** Lo que avanza el dedo, y a un tercio si va despacio. */
  function fino() {
    let previo = 0, cuando = 0, rapidez = 0;
    return {
      empezar: () => { previo = 0; cuando = performance.now(); rapidez = DEPRISA; despertarSonido(); },
      llevar: (dx: number) => {
        const ahora = performance.now(), pasan = Math.max(1, ahora - cuando), da = dx - previo;
        rapidez = mezclar(rapidez, Math.abs(da) / pasan * 1000, 1 - Math.exp(-pasan / 60));
        previo = dx; cuando = ahora;
        return da * mezclar(FINO, 1, limitar((rapidez - DESPACIO) / (DEPRISA - DESPACIO)));
      },
    };
  }
  const tala = () => estado === 'tala', sitio = fino(), gira = fino();
  let crudo = 0;
  arrastrar(lienzo, signal, tala, {
    empezar: () => { sitio.empezar(); crudo = quiere.x; },
    llevar: dx => {
      crudo = limitar(crudo + sitio.llevar(dx) / u, -ANCHO, ANCHO);
      quiere.x = Math.round(crudo * 10) / 10;
      if (Math.abs(dx) > 12) movido = true;
    },
  });
  arrastrar(incl.zona, signal, tala, {
    empezar: () => { gira.empezar(); crudo = quiere.angulo; },
    llevar: dx => {
      crudo = limitar(crudo + gira.llevar(dx) / incl.carril.clientWidth * 2 * INCLINADA, -INCLINADA, INCLINADA);
      quiere.angulo = Math.round(crudo);
      girado = true;
    },
  });
  // Al tocar, no al soltar: con otro dedo puesto, el iPhone no manda el clic.
  otro.addEventListener('pointerdown', () => { if (!tala()) return; quiere.angulo = -quiere.angulo || 45; crudo = quiere.angulo; girado = true; suena.vuelta(); }, { signal });

  let recorrido = 1, huella: { t: number; n: number }[] = [];
  arrastrar(fuerza.zona, signal, () => tala() && !(vuela && !vuela.dado), {
    empezar: (_, y) => {
      recorrido = limitar(raiz.getBoundingClientRect().bottom - 24 - y, 70, fuerza.carril.clientHeight);
      quiere.fuerza = 0;
      huella = [];
      tira = true;
      despertarSonido();
    },
    llevar: (_, dy) => {
      const n = Math.round(limitar(dy / recorrido) * 100) / 100;
      if (n !== quiere.fuerza) { huella.push({ t: performance.now(), n: quiere.fuerza }); quiere.fuerza = n; }
    },
    acabar: suelta => {
      if (!tira) return;
      tira = false;
      // El dedo rueda un poco al levantarse: si apenas ha movido, vale lo de antes.
      const antes = huella.find(o => o.t > performance.now() - 70);
      if (antes && Math.abs(antes.n - quiere.fuerza) <= 0.03) quiere.fuerza = antes.n;
      if (suelta && quiere.fuerza >= FUERZA_MINIMA) { golpeX = quiere.x; soltar(); }
      quiere.fuerza = 0;
    },
  });
  seguir.onclick = () => { if (visto) siguiente(); };
  lienzo.addEventListener('click', () => { if (visto && t > VEREDICTO + 0.5) siguiente(); }, { signal });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) despertarSonido(); }, { signal });

  // ---- Avance ----

  function astillar([x, y]: Punto, dx: number, dy: number, cuantas: number): void {
    for (let i = 0; i < (calma ? cuantas / 3 : cuantas); i++) {
      const v = 40 + Math.random() * 130;
      motas.push({ x, y, vx: dx * v + (Math.random() - 0.5) * 110, vy: dy * v - Math.random() * 90, a: Math.random() * 7, va: (Math.random() - 0.5) * 30, l: 0.25 + Math.random() * 0.7, t: 0 });
    }
  }
  function soltarTrozo(forma: Punto[], hacia: number): void {
    const cx = forma.reduce((s, p) => s + p[0], 0) / forma.length, cy = forma.reduce((s, p) => s + p[1], 0) / forma.length, k = 1 / (1 + area(forma) / 25);
    trozos.push({ forma: forma.map(([x, y]) => [x - cx, y - cy]), cx, cy, x: cx, y: cy, vx: hacia * (5 + 26 * k * Math.random()), vy: -90 - 90 * k, a: 0, va: hacia * (2 + 9 * k), suelo: tronco.grueso + ALZADO + 0.3 + Math.random() * 1.6, quieto: false });
    if (trozos.length > 14) trozos.shift();
  }

  function mover(dt: number): void {
    t += dt;
    dicho += dt;
    const ahora = ms();
    if (vuela && !vuela.dado) {
      if (!sale && ahora > vuela.cuando) { sale = true; suena.aire(vuela.fuerza); }
      if (ahora > vuela.cuando + CAER * 1000) { sale = false; dar(vuela); }
    } else if (vuela && ahora > faena.libre) { if (vuela.golpe.clavada > 2 && !faena.partido) suena.sacar(limitar(vuela.golpe.clavada / 8)); vuela = null; }
    if (tala() && tiro && ahora > TIEMPO * 1000 && !(vuela && !vuela.dado)) acabar();
    if (dicho > 3) decir('');
    sacude *= Math.exp(-dt * 16);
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
      if (tiro && t > LEER) siguiente();
    }
  }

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

  function pintarLinea(): void {
    const { r: { entra: [x, y], sen, cos, hueco }, zona, fin } = apuntada(), en = (s: number): [number, number] => [X(x + sen * s), Y(y + cos * s)];
    const raya = (a: number, b: number, color: string, g: number, trazo: number[] = []) => { c.setLineDash(trazo); c.beginPath(); c.moveTo(...en(a)); c.lineTo(...en(b)); c.strokeStyle = color; c.lineWidth = g; c.stroke(); c.setLineDash([]); };
    c.lineCap = 'round';
    raya(0, fin, 'rgb(255 246 224 / .75)', 5);
    raya(0, fin, TINTA, 1.8, [1, 5]);
    for (const [a, b] of zona) {
      raya(a, b, TINTA, 9); raya(a, b, '#ffd23f', 5.5);
      // Por dónde se abriría la veta.
      const s = (a + b) / 2, { d } = hueco(s), v = tronco.veta * Math.PI / 180, l = sen < 0 ? -1 : 1, [px, py] = en(s);
      if (b - a > 0.6) { c.setLineDash([3, 4]); c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(v) * l * d * u, py + Math.sin(v) * l * d * u); c.strokeStyle = '#8f3524'; c.lineWidth = 1.8; c.stroke(); c.setLineDash([]); }
    }
    c.lineCap = 'butt';
    const [ex, ey] = en(0);
    c.beginPath(); c.arc(ex, ey, 4.5, 0, 7); c.fillStyle = '#d9674c'; c.fill(); c.lineWidth = 1.8; c.strokeStyle = TINTA; c.stroke();
  }

  function pintarFicha(): void {
    const ancho = Math.min(w - 16, 350), alto = 104, n = faena.golpes, seg = faena.reloj / 1000;
    c.save(); c.translate((w - ancho) / 2, seguir.offsetTop - alto - 14);
    c.globalAlpha = limitar((t - VEREDICTO) * 6);
    papel(c, ancho, alto);
    c.fillStyle = TINTA; c.textAlign = 'center';
    c.font = `800 17px ${familia}`;
    c.fillText(faena.partido ? `Tú, ${n} hachazos; yo, ${tronco.bueno}.` : `Se acabó: te faltaban ${coma(tronco.grueso - PARTE - Math.max(...faena.corte.perfil.map(v => v[1])), 1)} cm.`, ancho / 2, 32, ancho - 28);
    c.font = `700 14px ${familia}`; c.globalAlpha *= 0.85;
    c.fillText(`${faena.partido ? `${coma(seg, 1)} s: ` : ''}${sueltas} astilla${sueltas === 1 ? '' : 's'}, ${blancos} en blanco, ${coma(sacando, 1)} s sacando el hacha.`, ancho / 2, 56, ancho - 28);
    c.fillText(frase, ancho / 2, 80, ancho - 28);
    c.restore();
  }
  let frase = '';

  function pintar(): void {
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.drawImage(arte.paisaje, (w - PINTURA.ancho * e) / 2, (h - PINTURA.alto * e) * 0.4, PINTURA.ancho * e, PINTURA.alto * e);
    const suelo = base + ALZADO * u;
    c.fillStyle = 'rgb(70 34 16 / .32)'; c.beginPath(); c.ellipse(w / 2, suelo, w * 0.62, 0.95 * u, 0, 0, 7); c.fill();
    for (const l of [-1, 1]) { const k = u / TOCON.ppc; c.drawImage(arte.tajo, X(l * APOYO) - TOCON.x * k, base - TOCON.y * k, arte.tajo.width * k, arte.tajo.height * k); }
    const ahora = ms(), v = vuela;
    c.save();
    c.translate(0, sacude * 3 * Math.sin(t * 90));
    pintarTronco();
    // El hacha y la línea.
    if (v && v.dado) {
      const queda = (faena.libre - ahora) / 1000, desde = (ahora - v.cuando) / 1000 - CAER, mete = limitar(desde / HUNDIR) * v.golpe.largo, saca = limitar(1 - queda / SALIR);
      if (tala()) pintarLinea();
      if (tala() || t < 0.3) {
        c.save();
        c.globalAlpha = tala() ? 1 : 1 - t / 0.3;
        pintarHacha(v.golpe.entra, v.angulo, mezclar(mete, -2, saca * saca), v.golpe.clavada > 2 && !calma ? 0.05 * Math.sin(desde * 30) * limitar(desde * 3) * (1 - saca) : 0);
        c.restore();
      }
    } else if (v && ahora >= v.cuando) {
      const k = limitar((ahora - v.cuando) / 1000 / CAER);
      pintarHacha(v.golpe.entra, v.angulo, -(2 + 4 * v.fuerza) * (1 - k * k));
    } else if (tala()) {
      pintarLinea();
      pintarHacha(apuntada().r.entra, quiere.angulo, -(v ? 2 + 4 * v.fuerza : 2 + 4 * quiere.fuerza + (calma ? 0 : 0.12 * Math.sin(t * 2.4))), tira && !calma ? 0.012 * quiere.fuerza * Math.sin(t * 40) : 0);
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
    if (visto) pintarFicha();

    // Los mandos y los letreros.
    const queda = TIEMPO - ahora / 1000, cortes = faena.golpes, { zona } = apuntada();
    columna.classList.toggle('mandos', tala());
    columna.classList.toggle('acaba', visto);
    columna.classList.toggle('ensena', !tiro && tala() && !(vuela && !vuela.dado));
    columna.classList.toggle('pide-fuerza', movido && !cortes);
    columna.classList.toggle('pide-lado', cortes > 0 && !girado);
    columna.classList.toggle('calla', globo.classList.contains('ver'));
    otro.hidden = !tala(); seguir.hidden = !visto;
    poner(seguir, tiro === TRONCOS_QUE_CUENTAN ? 'Resultado' : 'Siguiente');
    poner(verGolpes, `${cortes} hachazo${cortes === 1 ? '' : 's'}`);
    if (!faena.partido) poner(verTiempo, tiro ? `${Math.max(0, Math.ceil(queda))} s` : 'sin prisa');
    verTiempo.classList.toggle('prisa', !!tiro && queda < PRISA);
    poner(ayuda, !movido ? 'Arrastra: ahí pegará el hacha' : !cortes ? 'Tira de Fuerza y suelta' : !girado ? 'Y ahora cruza: Otro lado' : zona.length ? 'Llega a la franja y salta la astilla' : 'Mueve la línea hasta ver la franja');
    fuerza.pomo.style.top = `${quiere.fuerza * 100}%`; fuerza.relleno.style.height = `${quiere.fuerza * 100}%`;
    poner(fuerza.valor, `${Math.round(quiere.fuerza * 100)} %`);
    incl.pomo.style.left = `${lugar(quiere.angulo)}%`;
    poner(incl.valor, `${Math.abs(quiere.angulo)}°`);
    const al = alientoEn(faena, Math.max(ahora, faena.reloj));
    verAliento.style.width = `${al * 100}%`;
    pecho.classList.toggle('poco', al < 0.45);
    premio.style.left = `${w / 2}px`; premio.style.top = `${Y(tronco.grueso / 2)}px`;
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchas.abort();
    raiz.remove();
  }

  cargar();
  medir();
  mide.observe(caja);
  animar(signal, dt => {
    mover(dt);
    if (!signal.aborted) pintar();
  });
  return { cerrar };
}
