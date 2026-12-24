import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { CORAL, TINTA, animar, arrastrar, calma, laminas, limitar, mezclar, montarMarco, type Guia } from '../../nucleo/escena.ts';
import { sonidos } from '../../nucleo/sonido.ts';
import urlNiebla from './arte/niebla.webp';
import urlPaisaje from './arte/paisaje.webp';
import urlPiedras from './arte/piedras.webp';
import urlTronco from './arte/tronco.webp';
import './estilo.css';
import {
  FUERA, NIEBLA, PASO, POR_MUESTRA, TIRADAS, TRONCO,
  cauce, crearRio, empujar, enTronco, mirar, mitad, puntosDe, puntosEn, soltar, vale, type Bajada, type Punto,
} from './reglas.ts';
import { crearRumor, suena } from './sonidos.ts';

// Visto desde arriba y quieto: se ve el río entero. Un dedo: el gancho se clava en el extremo que queda más cerca y lo que se corre de lado es lo que tira de él.

const MUESTRA = PASO * POR_MUESTRA;
/** Puntos de pantalla que hay que correr el dedo para tirar a tope. Los mismos en todos los móviles. */
const TOPE = 50;
/** Las láminas: puntos por metro del paisaje, y dónde cae su borde de arriba; lo que mide un tronco y una piedra. */
const CAMPO = { m: 54, y: -9.3 }, LAMINA = { tronco: 100, piedra: 84, celda: 216 };
/** Lo que se ve del río, de arriba abajo y de lado a lado, y lo que asoma del banco de niebla. */
const ARRIBA = -2, ABAJO = 19, ANCHO = 12.6, ASOMA = 0.7;
const CREMA = '#fffaf0', ORO = '#ffd166';
const MITAD = TRONCO.largo / 2;
/** Parado y sin dedo, los segundos que se espera antes de darlo por acabado. */
const ABANDONO = 1.5;

type Estado = 'lista' | 'corre' | 'golpe';
type Cual = 'punta' | 'cola';
interface Mota extends Punto { t: number; dura: number; r: number }

let arte: Record<'niebla' | 'campo' | 'piedras' | 'tronco', HTMLImageElement>;
export async function montar(): Promise<void> {
  const [niebla, campo, piedras, tronco] = await laminas(urlNiebla, urlPaisaje, urlPiedras, urlTronco) as [HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { niebla, campo, piedras, tronco };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const rio = crearRio(op.semilla), jugadas: number[][] = [], rumor = crearRumor();
  const marco = montarMarco(caja, 'gancheros', urlPaisaje, op, TIRADAS);
  const { raiz, columna } = marco, lienzo = document.createElement('canvas'), suelo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!;

  // ---- Cámara: justo desde arriba ----

  let w = 1, h = 1, ppp = 1, m = 1, x0 = 0, y0 = 0;
  const X = (x: number) => x0 + x * m, Y = (y: number) => y0 + y * m;
  function medir(): void {
    const mide = marco.medir();
    if (!mide) return;
    ({ w, h } = mide);
    ppp = Math.min(3, devicePixelRatio || 1);
    lienzo.width = suelo.width = Math.round(w * ppp);
    lienzo.height = suelo.height = Math.round(h * ppp);
    const alto = mide.pie - mide.techo;
    m = Math.max(w / 20, Math.min(w / ANCHO, alto / (ABAJO - ARRIBA)));
    x0 = w / 2;
    // Lo que sobra, arriba: el pulgar llega antes a lo de abajo.
    y0 = mide.techo - ARRIBA * m + (alto - (ABAJO - ARRIBA) * m) * 0.7;
    pintarSuelo();
  }

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, tiro = 0, puntos = 0, b: Bajada = soltar(), jugada: number[] = [];
  /** Entre dos muestras se dibuja por el medio, para que en 120 Hz vaya igual de suave. */
  let antes = b, resto = 0;
  /** El extremo enganchado y lo que se tira de él, en tanto por ciento. En la pantalla, lo clavado que está el gancho y hacia dónde se inclina. */
  let coge: Cual | null = null, tira = 0, ultimo: Cual = 'punta', clavado = 0, inclina = 0;
  /** Los que ya se han usado en la prueba: la mano enseña el que falta. */
  const usados = new Set<Cual>();
  /** De 0, río abierto, a 1. */
  let bruma = 0, espera = false, reloj = 0, parado = 0, oido = -9;
  /** Por dónde fue cada extremo y dónde se fue más, esta vez y la anterior. */
  let rastro: Punto[][] = [[], []], previo: Punto[][] = [], fallos: Punto[] = [], hechos: (number | null)[] = [];
  const motas: Mota[] = Array.from({ length: calma ? 25 : 55 }, () => nacer({ x: 0, y: 0, t: 0, dura: 1, r: 1 }, true));

  function nacer(q: Mota, repartida = false): Mota {
    q.y = mezclar(-7, 24, Math.random());
    q.x = cauce(q.y) + (Math.random() * 2 - 1) * (mitad(q.y) - 0.6);
    q.dura = 2 + Math.random() * 3; q.t = repartida ? Math.random() * q.dura : 0; q.r = 0.6 + Math.random() * 0.9;
    return q;
  }

  function cargar(): void {
    antes = b = soltar();
    jugada = []; previo = rastro; rastro = [[], []]; hechos = rio.pasos.map(() => null); resto = parado = 0; oido = -9;
    marco.premiar('');
    estado = 'lista'; t = 0;
    marco.rotular(tiro, puntos);
  }

  function siguiente(): void {
    if (tiro === TIRADAS) {
      cerrar();
      op.alTerminar({ puntos, jugadas });
      return;
    }
    tiro++;
    sonidos.recargar();
    cargar();
  }

  function parar(): void {
    const gana = puntosDe(rio, b);
    if (tiro) {
      jugadas.push(jugada);
      puntos = Math.max(puntos, gana);
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    marco.apuntar(tiro, gana);
    marco.rotular(tiro, puntos);
    fallos = rio.pasos.flatMap((p, i) => b.cruces[i]!.filter(q => q && Math.abs(q.e) > FUERA * 0.3).map(q => ({ x: p.x + limitar(q!.e, -FUERA, FUERA) * p.ty, y: p.y - limitar(q!.e, -FUERA, FUERA) * p.tx })));
    hechos = hechos.map((q, i) => q ?? (b.cruces[i]![0] ? t : null));
    if (gana) marco.premiar(`+${gana}`, X(0), Y(9), gana >= 200);
    if (gana >= 200) sonidos.fanfarria(); else if (!gana || b.fin === 'atasco') sonidos.fallo();
    coge = null; tira = 0;
    estado = 'golpe'; t = 0;
  }

  // ---- Dedo ----

  const escuchar = new AbortController(), { signal } = escuchar;
  /** El extremo del lado del dedo: por encima del centro, el de arriba. Con el tronco atravesado, el que caiga más cerca. */
  function cercano(x: number, y: number): Cual {
    const s = Math.sin(b.giro), k = Math.cos(b.giro);
    return (Math.abs(k) > 0.3 ? (y - Y(b.y)) * k : (x - X(b.x)) * s) > 0 ? 'punta' : 'cola';
  }
  arrastrar(lienzo, signal, alTocar => {
    // Un toque tras el resultado pasa ya a la siguiente, y no hace nada más.
    if (alTocar && estado === 'golpe') { if (t > 0.35) siguiente(); return false; }
    return !signal.aborted && estado !== 'golpe';
  }, {
    deNuevas: true,
    empezar: (x, y) => { coge = ultimo = cercano(x, y); tira = 0; espera = false; if (estado === 'corre') usados.add(coge); suena.gancho(); },
    llevar: dx => {
      // El río se suelta con el primer tirón, no con el roce de apoyar el dedo.
      if (estado === 'lista' && Math.abs(dx) > 5) { estado = 'corre'; t = 0; usados.add(coge!); suena.agua(); }
      if (estado === 'corre') tira = Math.round(limitar(dx / TOPE, -1, 1) * 100);
    },
    acabar: () => { coge = null; tira = 0; },
  });
  // Al volver de otra aplicación espera a que haya un dedo: el tronco no baja solo mientras se vuelve.
  document.addEventListener('visibilitychange', () => { espera = estado === 'corre'; }, { signal });

  // ---- Avance ----

  function andar(): void {
    antes = { ...b };
    const punta = coge === 'punta' ? tira : 0, cola = coge === 'cola' ? tira : 0;
    jugada.push(punta, cola);
    empujar(rio, b, punta, cola);
    if (jugada.length % 8 === 2) [MITAD, -MITAD].forEach((s, i) => rastro[i]!.push(enTronco(b, s)));
    if (b.golpe.t !== oido) { oido = b.golpe.t; suena.golpe(limitar(b.golpe.v / 1.2)); }
    rio.pasos.forEach((p, i) => {
      const [a, z] = b.cruces[i]!;
      if (hechos[i] !== null || !a || !z) return;
      hechos[i] = reloj;
      // Los de la niebla se callan hasta el final.
      if (!p.niebla) suena.paso(puntosEn(rio, b, i) / vale(p));
    });
    // Encallado y sin dedo no hay que esperar: el resto va solo, como en las reglas.
    parado = coge || Math.hypot(b.vx, b.vy) > 0.12 ? 0 : parado + MUESTRA;
    if (parado > ABANDONO) while (!b.fin) empujar(rio, b, 0, 0);
    if (b.fin) parar();
  }

  function mover(dt: number): void {
    if (espera) return;
    t += dt; reloj += dt;
    if (estado === 'corre') for (resto += dt; resto >= MUESTRA && estado === 'corre'; resto -= MUESTRA) andar();
    else if (estado === 'golpe' && t > (b.fin === 'llega' ? 1.4 : 1.6)) siguiente();
    if (signal.aborted) return;
    const k = 1 - Math.exp(-dt * 20);
    clavado += ((coge ? 1 : 0) - clavado) * k;
    inclina += (tira / 100 - inclina) * k;
    bruma = estado === 'corre' ? Math.min(1, bruma + dt / 1.3) : Math.max(0, bruma - dt / 0.35);
    for (const q of motas) {
      const [vx, vy] = mirar(rio.agua, q.x, q.y) as [number, number, number, number];
      q.x += vx * dt; q.y += vy * dt; q.t += dt;
      if (q.t > q.dura || q.y > 25) nacer(q);
    }
    rumor.poner(1);
  }

  // ---- Dibujo ----

  /** El paisaje y las piedras de la semilla, pintados una vez. */
  function pintarSuelo(): void {
    const s = suelo.getContext('2d', { alpha: false })!, k = m / CAMPO.m;
    s.setTransform(ppp, 0, 0, ppp, 0, 0);
    s.imageSmoothingQuality = 'high';
    s.drawImage(arte.campo, X(0) - 540 * k, Y(CAMPO.y), 1080 * k, 1920 * k);
    rio.piedras.forEach((p, i) => {
      const l = LAMINA.celda * p.r * m / LAMINA.piedra;
      s.fillStyle = 'rgb(16 62 74 / .28)';
      s.beginPath(); s.ellipse(X(p.x) + 2, Y(p.y) + p.r * m * 0.18, p.r * m * 1.16, p.r * m * 1.1, 0, 0, 7); s.fill();
      s.drawImage(arte.piedras, (i * 3 + op.semilla) % 4 * LAMINA.celda, 0, LAMINA.celda, LAMINA.celda, X(p.x) - l / 2, Y(p.y) - l / 2, l, l);
    });
  }

  /** La corriente de verdad: cada mota va donde la lleva el agua, y su raya es más larga cuanto más corre. */
  function pintarAgua(): void {
    c.lineCap = 'round'; c.strokeStyle = '#e4f6ee';
    for (const q of motas) {
      const [vx, vy] = mirar(rio.agua, q.x, q.y) as [number, number, number, number];
      c.globalAlpha = 0.26 * Math.sin(Math.PI * limitar(q.t / q.dura));
      c.lineWidth = q.r * m / 9;
      const mx = q.x - vx * 0.4, my = q.y - vy * 0.4, [ux, uy] = mirar(rio.agua, mx, my) as [number, number, number, number];
      c.beginPath(); c.moveTo(X(q.x), Y(q.y)); c.quadraticCurveTo(X(mx), Y(my), X(mx - ux * 0.4), Y(my - uy * 0.4)); c.stroke();
    }
    c.globalAlpha = 1;
  }

  /** Por dónde fueron los dos extremos, y un aro donde alguno se arrimó a la piedra. */
  function pintarRastro(l: Punto[][], fuera: number): void {
    c.lineJoin = c.lineCap = 'round'; c.strokeStyle = CREMA; c.lineWidth = Math.max(2, m * 0.1);
    c.globalAlpha = fuera;
    for (const uno of l) { c.beginPath(); for (const q of uno) c.lineTo(X(q.x), Y(q.y)); c.stroke(); }
    c.globalAlpha = Math.min(1, fuera * 1.6); c.strokeStyle = CORAL; c.lineWidth = 3;
    for (const q of fallos) { c.beginPath(); c.arc(X(q.x), Y(q.y), m * 0.3, 0, 7); c.stroke(); }
    c.globalAlpha = 1;
  }

  /** El centro de cada paso: por ahí hay que meterlo. Al pasar se llena de oro, tanto como lo bien que se ha pasado. */
  function pintarPasos(): void {
    rio.pasos.forEach((p, i) => {
      const x = X(p.x), y = Y(p.y), r = Math.max(5, m * 0.26), hecho = hechos[i], gana = puntosEn(rio, b, i) / vale(p);
      c.lineWidth = 5; c.strokeStyle = 'rgb(22 70 80 / .3)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
      c.lineWidth = 2.6; c.strokeStyle = CREMA; c.stroke();
      if (hecho == null) return;
      const salta = estado === 'corre' ? limitar((reloj - hecho) / 0.5) : 1;
      c.fillStyle = ORO; c.beginPath(); c.arc(x, y, r * 1.1 * Math.sqrt(gana), 0, 7); c.fill();
      if (salta < 1 && gana > 0.3) { c.globalAlpha = 1 - salta; c.lineWidth = 4; c.strokeStyle = ORO; c.beginPath(); c.arc(x, y, r * (1 + 2.4 * salta), 0, 7); c.stroke(); c.globalAlpha = 1; }
    });
  }

  function pintarTronco(q: Bajada, fuera = 1): void {
    const k = m / LAMINA.tronco, { width, height } = arte.tronco;
    c.save();
    c.translate(X(q.x), Y(q.y)); c.rotate(Math.PI / 2 - q.giro);
    c.globalAlpha = fuera;
    c.drawImage(arte.tronco, -width / 2 * k, -height / 2 * k, width * k, height * k);
    c.restore();
  }

  /** Rayas de espuma donde ha pegado. */
  function pintarGolpe(): void {
    const k = (b.t - b.golpe.t) / 0.4;
    if (k > 1 || estado !== 'corre') return;
    c.globalAlpha = 1 - k; c.lineCap = 'round'; c.lineWidth = 3; c.strokeStyle = CREMA;
    c.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.3, r = m * (0.35 + 0.7 * k); c.moveTo(X(b.golpe.x) + Math.cos(a) * r, Y(b.golpe.y) + Math.sin(a) * r); c.lineTo(X(b.golpe.x) + Math.cos(a) * r * 1.5, Y(b.golpe.y) + Math.sin(a) * r * 1.5); }
    c.stroke();
    c.globalAlpha = 1;
  }

  /** El gancho clavado en su extremo: el palo se vence hacia donde se tira, y una flecha dice cuánto. */
  function pintarGancho(q: Bajada): void {
    if (clavado < 0.03) return;
    const s = ultimo === 'punta' ? 1 : -1, p = enTronco(q, s * MITAD * 0.82), x = X(p.x), y = Y(p.y), r = Math.max(8, TRONCO.radio * m * 1.35);
    c.save();
    c.translate(x, y); c.globalAlpha = clavado;
    // Atravesado al tronco, que es como tira.
    c.rotate(-q.giro);
    if (Math.abs(inclina) > 0.08) {
      const l = Math.sign(inclina), a = r + 7, z = a + 12 + 30 * Math.abs(inclina);
      for (const [tinte, ancho] of [[TINTA, 11], [CREMA, 6.5]] as const) {
        c.lineCap = c.lineJoin = 'round'; c.strokeStyle = tinte; c.lineWidth = ancho;
        c.beginPath(); c.moveTo(a * l, 0); c.lineTo(z * l, 0); c.moveTo((z - 9) * l, -9); c.lineTo(z * l, 0); c.lineTo((z - 9) * l, 9); c.stroke();
      }
    }
    c.save();
    c.rotate((s > 0 ? 0 : Math.PI) - inclina * 0.9 * s); c.translate(0, (1 - clavado) * 24);
    for (const [ancho, tinte] of [[9, TINTA], [5.6, '#e2ae6c']] as const) { c.lineCap = 'round'; c.lineWidth = ancho; c.strokeStyle = tinte; c.beginPath(); c.moveTo(0, 6); c.lineTo(0, 74); c.stroke(); }
    c.restore();
    c.fillStyle = CORAL; c.strokeStyle = TINTA; c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.stroke();
    c.lineWidth = 2.4; c.strokeStyle = CREMA; c.beginPath(); c.arc(0, 0, r * 0.5, 0, 7); c.stroke();
    c.restore();
  }

  function pintarNiebla(): void {
    if (!bruma) return;
    const { width, height } = arte.niebla, alto = NIEBLA.a - NIEBLA.de + 2 * ASOMA, k = alto * m / height, ancho = width * k, y = Y(NIEBLA.de - ASOMA);
    c.save();
    // Se cierra rodando y al final se abre donde está. En la prueba deja ver lo que tapa.
    const entra = estado === 'corre' ? (1 - bruma) ** 2 * w * 0.5 : 0, va = calma ? 0 : reloj * 3 % ancho;
    c.globalAlpha = bruma * (tiro ? 1 : 0.45);
    for (let x = entra - va - ancho; x < w; x += ancho) c.drawImage(arte.niebla, x, y, ancho, alto * m);
    c.restore();
  }

  function pintar(): void {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(suelo, 0, 0);
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    pintarAgua();
    if (estado === 'golpe') pintarRastro(rastro, 0.85); else pintarRastro(previo, 0.4);
    pintarPasos();
    const k = resto / MUESTRA, q = { ...b, x: mezclar(antes.x, b.x, k), y: mezclar(antes.y, b.y, k), giro: mezclar(antes.giro, b.giro, k) };
    if (estado === 'lista' && !calma) { q.x += 0.03 * Math.sin(reloj * 1.7); q.giro += 0.025 * Math.sin(reloj * 1.1); }
    pintarTronco(q);
    pintarGolpe();
    pintarNiebla();
    // La niebla esconde las piedras, no lo que se lleva en la mano.
    if (bruma && b.y > NIEBLA.de - MITAD - 1 && b.y < NIEBLA.a + MITAD + 1) pintarTronco(q, bruma * 0.55);
    pintarGancho(q);
    marco.guiar(guia(), !tiro);
  }

  /** La mano coge primero la punta; en la prueba, cuando ya baja, el extremo que aún no se ha cogido. Va hacia donde hace falta. */
  function guia(): Guia | null {
    if (estado === 'golpe' || estado === 'corre' && !espera && (tiro || usados.size > 1 || b.t < 1.5)) return null;
    const cual: Cual = usados.has('punta') && !usados.has('cola') ? 'cola' : 'punta', q = enTronco(b, (cual === 'punta' ? 1 : -1) * MITAD * 0.82), p = rio.pasos.find(n => n.y > q.y) ?? rio.pasos.at(-1)!;
    return { de: [X(q.x), Y(q.y)], a: [X(q.x) + (p.x > q.x ? 1 : -1) * TOPE * 1.2, Y(q.y)], frase: cual === 'punta' ? 'Engancha y tira de lado' : 'Y ahora, la cola' };
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchar.abort();
    rumor.cerrar();
    raiz.remove();
  }

  marco.rotular(0, 0);
  medir();
  mide.observe(caja);
  cargar();
  animar(signal, dt => {
    mover(dt);
    if (!signal.aborted) pintar();
  });
  return { cerrar };
}
