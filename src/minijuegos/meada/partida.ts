import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { CORAL, animar, arrastrar, calma, laminas, limitar, mezclar, montarMarco, type Guia } from '../../nucleo/escena.ts';
import { crearAzar } from '../../nucleo/azar.ts';
import urlPaisaje from './arte/paisaje.webp';
import './estilo.css';
import {
  ALTURA, GIRO, HONDO, MARCO, NIEVE, PASO, TIRADAS, TRAZO, VEJIGA,
  acabada, caeria, crearCondiciones, distancias, fundir, mear, valorar, vientoEn,
  type Dibujo, type Gota, type Jugada,
} from './reglas.ts';
import { crearChorro, sonar } from './sonidos.ts';

// Un dedo sobre la nieve: tocar abre el chorro, arrastrar lo lleva y soltar lo corta. El chorro que se ve son las mismas gotas que funden y que cuentan.

/** En puntos: hasta dónde un toque coge el aro tal como está, y lo que queda por encima del dedo si se toca más lejos. */
const CERCA = 90, ENCIMA = 70;
/** Segundos sin dedo para darla por acabada; con la vejiga casi sin tocar, lo que se aguante. */
const DEJA = 2, APENAS = 0.85;
/** La nieve se mira desde muy arriba, a 75 grados: lo que encoge lo que se aleja y lo que sube lo que está en alto. */
const LEJOS = 0.966, ALTO = 0.259;
/** El surco que se ve, más fino que el que cuenta: centímetros que abarca y casillas por centímetro. */
const FINO = 4, CAMPO = { x: -65, y: 40, ancho: 130, alto: 190 }, NX = CAMPO.ancho * FINO, NY = CAMPO.alto * FINO;
/** El grano de la nieve, que deja el borde del surco irregular. */
const GRANO = (() => {
  const z = crearAzar(3), n = Float32Array.from({ length: NX * NY }, z), suave = (paso: number) => { for (let i = n.length - 1; i >= 2 * paso; i--) n[i] = (n[i]! + n[i - paso]! + n[i - 2 * paso]!) / 3; };
  for (const paso of [1, NX, 1, NX]) suave(paso);
  return n.map(v => limitar(0.5 + (v - 0.5) * 3));
})();
type Estado = 'lista' | 'echa' | 'golpe' | 'cambia';
type XY = readonly [number, number];
interface Mota { x: number; y: number; vx: number; vy: number; t: number; dura: number; r: number }
interface Obra { d: Dibujo; hondo: Float32Array; lamina: HTMLCanvasElement; c: CanvasRenderingContext2D; falta: XY[][] }

let campo: HTMLImageElement;
export async function montar(): Promise<void> {
  campo = (await laminas(urlPaisaje))[0]!;
}

function empezarObra(d: Dibujo): Obra {
  const lamina = document.createElement('canvas');
  lamina.width = NX; lamina.height = NY;
  return { d, hondo: new Float32Array(NX * NY), lamina, c: lamina.getContext('2d')!, falta: [] };
}
/** Pinta un trozo del surco: amarillo según lo hondo, con la luz del amanecer, que entra de lado, y el labio en sombra. */
function sombrear({ hondo, c }: Obra, i0: number, j0: number, i1: number, j1: number): void {
  i0 = Math.max(1, i0); j0 = Math.max(1, j0); i1 = Math.min(NX - 1, i1); j1 = Math.min(NY - 1, j1);
  if (i1 <= i0 || j1 <= j0) return;
  const im = c.createImageData(i1 - i0, j1 - j0), p = im.data;
  for (let j = j0, k = 0; j < j1; j++) for (let i = i0; i < i1; i++, k += 4) {
    // La lámina va con lo lejano arriba.
    const m = (NY - 1 - j) * NX + i;
    const h = hondo[m]! * (0.55 + 0.9 * GRANO[m]!);
    if (h < 0.004) continue;
    // Lo que baja de verdad cada vez menos: la nieve se compacta.
    const baja = 0.5 / (hondo[m]! + 0.5) ** 2, luz = limitar(((hondo[m - 1]! - hondo[m + 1]!) + (hondo[m + NX]! - hondo[m - NX]!) * 0.7) * baja * 7 + (GRANO[m]! - 0.5) * 0.1, -1, 1);
    const a = limitar((h - 0.06) / 0.12), dentro = a * a * (3 - 2 * a), fondo = limitar(h / 1.8), sombra = luz < 0 ? -luz * 0.85 : 0, brillo = luz > 0 ? luz * 0.8 : 0;
    const tono = (claro: number, oscuro: number, lila: number, ocre: number, crema: number) =>
      mezclar(mezclar(mezclar(250, mezclar(claro, oscuro, fondo), dentro), mezclar(lila, ocre, dentro), sombra), crema, brillo);
    p[k] = tono(255, 247, 150, 196, 255); p[k + 1] = tono(230, 196, 150, 138, 250); p[k + 2] = tono(116, 52, 214, 62, 222);
    // Fuera, solo el labio que ha levantado: su sombra y su luz.
    p[k + 3] = 255 * Math.max(dentro * 0.95, limitar(h / 0.03) * Math.min(0.85, Math.abs(luz) * 2.4 + 0.12));
  }
  c.putImageData(im, i0, j0);
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const condiciones = crearCondiciones(op.semilla), jugadas: Jugada[] = [], chorro = crearChorro();
  const marco = montarMarco(caja, 'meada', urlPaisaje, op, TIRADAS, { suma: true });
  const { raiz, columna } = marco, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!;
  const aura = document.createElement('canvas'), brocha = aura.getContext('2d')!, difumina = brocha.createRadialGradient(32, 32, 0, 32, 32, 32);
  aura.width = aura.height = 64;
  for (const [en, a] of [[0, 0.5], [0.5, 0.22], [1, 0]] as const) difumina.addColorStop(en, `rgb(255 253 250 / ${a})`);
  brocha.fillStyle = difumina; brocha.fillRect(0, 0, 64, 64);

  // ---- Medidas ----

  let w = 1, h = 1, ppp = 1, S = 1, medio = 0;
  function medir(): void {
    const mide = marco.medir();
    if (!mide) return;
    ({ w, h } = mide);
    ppp = Math.min(3, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    // El dibujo, donde llega el pulgar, y el chorro entrando siempre por el borde de abajo.
    S = Math.min(w / 1.02, (mide.pie - mide.techo - 75) / 1.15);
    medio = Math.max(h + 6 - S * (MARCO.y * LEJOS - ALTURA * ALTO), mezclar(mide.techo, mide.pie, 0.52));
  }
  const X = (x: number) => w / 2 + x * S, Y = (y: number, z = 0) => medio - ((y - MARCO.y) * LEJOS + z * ALTO) * S, lejosDe = (py: number) => MARCO.y + (medio - py) / S / LEJOS;

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, reloj = 0, tiro = 0, puntos = 0, resto = 0;
  let mano = mear(condiciones, 0), obra = empezarObra(condiciones.dibujos[0]!);
  let vieja: Obra | null = null;
  /** Lo que pide el dedo, y el giro ya suavizado. `cerrado`: segundos que lleva cortado. */
  let giro = 0, mira = 0, aprieta = 0.5, abre = false, cerrado = 0;
  let motas: Mota[] = [], vahos: Mota[] = [], cuantas = 0;
  /** Lo que ha cambiado del surco y falta por pintar. */
  let sucio = [1e9, 1e9, -1, -1];
  const polvo = Array.from({ length: calma ? 8 : 20 }, () => ({ x: Math.random(), y: 0.24 + Math.random() * 0.76, lejos: 0.5 + Math.random(), fase: Math.random() * 7 }));

  const aire = () => vientoEn(condiciones, obra.d, mano.m.suelta ? mano.m.i * PASO : reloj);
  function pasar(a: Estado): void { estado = a; t = 0; }
  /** Pone el chorro para que caiga ahí, sin viento y con eso en la vejiga. */
  function apuntarA(x: number, y: number, queda = VEJIGA): void {
    giro = limitar(Math.atan2(x, y) * 180 / Math.PI, -GIRO, GIRO);
    const r = Math.hypot(x, y);
    let a = 0, b = 1;
    for (let i = 0; i < 12; i++) { const k = (a + b) / 2; if (caeria(0, k, queda).y < r) a = k; else b = k; }
    aprieta = (a + b) / 2;
  }
  /** De entrada mira a lo más cercano del dibujo. */
  const primero = () => obra.d.trazo.reduce((m, [, y], i, l) => y < l[m]![1] ? i : m, 0);

  function cargar(): void {
    mano = mear(condiciones, tiro);
    obra = empezarObra(condiciones.dibujos[tiro]!);
    abre = false;
    cerrado = 0;
    const [x, y] = obra.d.trazo[primero()]!;
    apuntarA(x, y);
    mira = giro;
    marco.premiar('');
    marco.rotular(tiro, puntos);
  }

  function siguiente(): void {
    if (tiro === TIRADAS) {
      cerrar();
      op.alTerminar({ puntos, jugadas });
      return;
    }
    vieja = obra;
    tiro++;
    cargar();
    pasar('cambia');
    sonar.cambia();
  }

  /** Lo que ha quedado sin pintar, por tramos. */
  function faltas(): XY[][] {
    const { nieve } = mano.m, { trazo } = obra.d, falta: XY[][] = [];
    let tramo: XY[] = [];
    for (let i = 1; i < trazo.length; i++) {
      const [ax, ay] = trazo[i - 1]!, [bx, by] = trazo[i]!, n = Math.ceil(Math.hypot(bx - ax, by - ay) * 100);
      for (let k = 0; k < n; k++) {
        const x = mezclar(ax, bx, k / n), y = mezclar(ay, by, k / n);
        if (nieve[Math.floor(y * 100 - NIEVE.y) * NIEVE.ancho + Math.floor(x * 100 - NIEVE.x)]! < HONDO / 2) tramo.push([x, y]);
        else if (tramo.length) { falta.push(tramo); tramo = []; }
      }
    }
    return tramo.length ? [...falta, tramo] : falta;
  }

  function parar(): void {
    const { puntos: gana } = valorar(mano.m.nieve, distancias(obra.d));
    if (tiro) {
      puntos += gana;
      jugadas.push(mano.jugada);
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    abre = false;
    obra.falta = faltas();
    marco.apuntar(tiro, gana);
    marco.rotular(tiro, puntos);
    if (gana) marco.premiar(`+${gana}`, w / 2, Math.min(Y(0.98), h - 96), gana >= 75);
    sonar.resultado(gana);
    pasar('golpe');
  }

  // ---- Dedo ----

  const escuchar = new AbortController(), { signal } = escuchar;
  const seMueve = () => estado === 'lista' || estado === 'echa';
  let base: XY = [0, 0], gastado = false;
  // La última se salta con el clic, ya sin dedo: si no, ese clic caería en los botones del resultado.
  lienzo.addEventListener('click', () => { if (gastado && estado === 'golpe' && t > 0.35 && tiro === TIRADAS) siguiente(); }, { signal });
  arrastrar(lienzo, signal, alTocar => {
    // El toque que pasa la obra no abre además el chorro de la siguiente.
    if (alTocar) { gastado = estado === 'golpe'; if (gastado && t > 0.35 && tiro < TIRADAS) siguiente(); }
    return !signal.aborted && !gastado && seMueve();
  }, {
    empezar: (x, y) => {
      const { queda } = mano.m, g = caeria(giro, aprieta, queda);
      if (Math.hypot(x - X(g.x), y - Y(g.y)) > CERCA) { apuntarA((x - w / 2) / S, lejosDe(y - ENCIMA), queda); mira = giro; }
      const p = caeria(giro, aprieta, VEJIGA);
      base = [p.x, p.y];
      abre = true;
    },
    llevar: (dx, dy) => { if (abre) apuntarA(base[0] + dx / S, Math.max(0.5, base[1] - dy / S / LEJOS)); },
    acabar: () => { abre = false; },
  });

  // ---- Avance ----

  /** Cada gota que cae: el surco que se ve se funde con la misma cuenta que el que puntúa. */
  function alCaer(g: Gota, s: number): void {
    const x = g.x * 100, y = g.y * 100, i = (x - CAMPO.x) * FINO, j = (CAMPO.y + CAMPO.alto - y) * FINO, r = (3.2 * s + 0.5) * FINO;
    fundir(obra.hondo, x, y, g.ml, s, 1 / FINO, CAMPO);
    sucio = [Math.min(sucio[0]!, i - r), Math.min(sucio[1]!, j - r), Math.max(sucio[2]!, i + r), Math.max(sucio[3]!, j + r)];
    cuantas++;
    if (cuantas % (calma ? 12 : 4) === 0) {
      const a = Math.random() * 6.3, v = 18 + 34 * Math.random();
      motas.push({ x: X(g.x), y: Y(g.y), vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - 48, t: 0, dura: 0.2 + Math.random() * 0.12, r: 0.8 + Math.random() * 1.1 });
    }
    if (cuantas % (calma ? 40 : 9) === 0) vahos.push({ x: X(g.x), y: Y(g.y), vx: (Math.random() - 0.5) * 8, vy: -20 - 14 * Math.random(), t: 0, dura: 1.5 + Math.random(), r: 9 + Math.random() * 6 });
  }

  function andar(): void {
    mira += (giro - mira) * (1 - Math.exp(-PASO / 0.025));
    const { m } = mano;
    mano.andar(mira, aprieta, abre && !m.vacia, alCaer);
    cerrado = m.suelta && !abre && !m.vacia ? cerrado + PASO : 0;
    if (cerrado > DEJA && m.queda < VEJIGA * APENAS) mano.dejar();
    if (estado === 'lista' && m.suelta) pasar('echa');
    if (acabada(m)) parar();
  }

  function mover(dt: number): void {
    t += dt; reloj += dt; resto += dt;
    while (resto >= PASO) { resto -= PASO; if (seMueve()) andar(); }
    if (estado === 'golpe' && t > 1.7) siguiente();
    if (signal.aborted) return;
    if (estado === 'cambia' && t > 0.4) pasar('lista');
    if (sucio[2]! > 0) {
      const [i0, j0, i1, j1] = sucio.map(Math.round) as [number, number, number, number];
      sombrear(obra, i0, j0, i1 + 1, j1 + 1);
      sucio = [1e9, 1e9, -1, -1];
    }
    const { m } = mano, va = aire();
    for (const o of motas) { o.t += dt; o.vy += 420 * dt; o.x += o.vx * dt; o.y += o.vy * dt; }
    for (const o of vahos) { o.t += dt; o.x += (o.vx + va * 30) * dt; o.y += o.vy * dt; o.r += 9 * dt; }
    motas = motas.filter(o => o.t < o.dura);
    vahos = vahos.filter(o => o.t < o.dura);
    for (const p of polvo) {
      p.fase += dt * 2;
      p.x = (p.x + va * p.lejos * (calma ? 0.2 : 0.55) * dt + 1.3) % 1.2 - 0.1;
      p.y += (0.03 + 0.02 * Math.sin(p.fase)) * p.lejos * dt;
      if (p.y > 1.02) p.y = 0.24;
    }
    const cae = seMueve() ? m.cae : null;
    chorro.poner(cae ? cae.ml / PASO / 18 : 0, cae ? obra.hondo[Math.floor((cae.y * 100 - CAMPO.y) * FINO) * NX + Math.floor((cae.x * 100 - CAMPO.x) * FINO)] ?? 0 : 0, m.grifo);
  }

  // ---- Dibujo ----

  /** Una obra con el centro del marco en `cx`. El dibujo es una huella azulada: lo ya regado la tapa, y lo que falta sigue viéndose. */
  function pintarObra(o: Obra, cx: number, falta = 0): void {
    const px = (x: number) => cx + (x - MARCO.x) * S, linea = (l: readonly XY[]) => { c.beginPath(); for (const [x, y] of l) c.lineTo(px(x), Y(y)); c.stroke(); };
    const g = Math.max(8, 2.2 * TRAZO / 100 * S);
    c.lineCap = c.lineJoin = 'round';
    for (const [ancho, tinte] of [[g + 5, 'rgb(255 255 255 / .8)'], [g, '#a3acdf']] as const) { c.lineWidth = ancho; c.strokeStyle = tinte; linea(o.d.trazo); }
    c.setLineDash([0.1, g]); c.lineWidth = g * 0.42; c.strokeStyle = '#4c59a8'; linea(o.d.trazo); c.setLineDash([]);
    c.drawImage(o.lamina, px(CAMPO.x / 100), Y((CAMPO.y + CAMPO.alto) / 100), CAMPO.ancho / 100 * S, CAMPO.alto / 100 * S * LEJOS);
    if (falta > 0) { c.globalAlpha = falta; c.strokeStyle = CORAL; c.lineWidth = g * 0.7; for (const l of o.falta) linea(l); c.globalAlpha = 1; }
  }

  /** El chorro, gota a gota: seguido al salir y roto en gotas al final. Debajo, su sombra en la nieve. */
  function pintarChorro(): void {
    const { gotas } = mano.m, e = S / 380;
    c.lineCap = 'round';
    const pasada = (color: string, ancho: (g: Gota) => number, px: (g: Gota) => number, py: (g: Gota) => number) => {
      c.strokeStyle = color;
      for (let i = 0; i < gotas.length; i++) {
        const g = gotas[i]!, b = gotas[i + 1], sigue = b && b.i - g.i === 1, x = px(g), y = py(g);
        // Rota, cada una va por su cuenta y deja hueco con la siguiente.
        const k = !sigue ? 0 : g.t < g.rota ? 1 : 0.45;
        c.lineWidth = ancho(g) * e * (g.grueso / 2.7);
        c.beginPath(); c.moveTo(x, y); c.lineTo(sigue ? mezclar(x, px(b), k) : x + 0.01, sigue ? mezclar(y, py(b), k) : y); c.stroke();
      }
    };
    const gordo = (g: Gota) => 4 + 2.6 * g.z, x = (g: Gota) => X(g.x), y = (g: Gota) => Y(g.y, g.z);
    c.strokeStyle = 'rgb(86 92 160 / .2)'; c.lineWidth = 4.6 * e; c.lineJoin = 'round';
    c.beginPath();
    gotas.forEach((g, i) => { const px = X(g.x + g.z * 0.22), py = Y(g.y - g.z * 0.12); if (i && g.i - gotas[i - 1]!.i === 1) c.lineTo(px, py); else c.moveTo(px, py); });
    c.stroke();
    pasada('#a9781c', g => gordo(g) + 2.2, x, y);
    pasada('#f7cd45', gordo, x, y);
    pasada('#fff4bd', g => gordo(g) * 0.34, g => x(g) - gordo(g) * 0.16, y);
  }

  /** Dónde caería sin viento: con el chorro abierto, fino y al instante. Sin dedo, el de fuera se cierra: al llegar, se acabó. */
  function pintarAro(): void {
    const { m } = mano, g = caeria(giro, aprieta, m.queda), x = X(g.x), y = Y(g.y), r = S * 0.034 + (calma ? 0 : 1.5 * Math.sin(reloj * 5));
    const k = cerrado / Math.min(cerrado + m.aguanta, m.queda < VEJIGA * APENAS ? DEJA : 99);
    for (const [ancho, color] of abre ? [[5, 'rgb(255 255 255 / .7)'], [2, CORAL]] as const : [[7, 'rgb(255 255 255 / .95)'], [3.2, CORAL]] as const) {
      c.strokeStyle = color; c.lineWidth = ancho;
      c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
      c.beginPath(); c.arc(x, y, 0.6, 0, 7); c.stroke();
      if (cerrado > 0.15) { c.beginPath(); c.arc(x, y, mezclar(S * 0.15, r, k), 0, 7); c.stroke(); }
    }
  }

  /** La mano, por debajo del aro, que no lo tape, y siguiendo el primer trecho. */
  function guia(): Guia {
    const l = obra.d.trazo, i = primero(), g = caeria(giro, aprieta, mano.m.queda), a = l[(i + Math.round(l.length / 7)) % l.length]!, de: [number, number] = [X(g.x), Y(g.y) + 46];
    return { de, a: mano.m.suelta ? undefined : [X(a[0]), Y(a[1]) + 46], manten: mano.m.suelta, frase: 'Mantén y repasa el dibujo' };
  }

  function pintar(): void {
    const e = Math.max(w / 1080, h / 1920);
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.drawImage(campo, (w - 1080 * e) / 2, 0, 1080 * e, 1920 * e);
    // Al cambiar, un paso al lado, a nieve sin estrenar.
    const k = estado === 'cambia' ? 1 - (1 - limitar(t / 0.4)) ** 3 : 1;
    if (k < 1 && vieja) pintarObra(vieja, X(0) - k * w * 1.1);
    pintarObra(obra, X(0) + (1 - k) * w * 1.1, estado === 'golpe' ? limitar(t * 4 - 0.4) : 0);
    // El viento son los copos: adónde van y a qué prisa.
    const va = aire();
    c.lineCap = 'round';
    for (const p of polvo) {
      const x = p.x * w, y = p.y * h, r = 1.5 * p.lejos + 1.1;
      c.strokeStyle = 'rgb(112 122 200 / .3)'; c.lineWidth = r; c.beginPath(); c.moveTo(x, y); c.lineTo(x - va * p.lejos * 34, y - 2); c.stroke();
      for (const [mas, tinte] of [[1, 'rgb(112 122 200 / .55)'], [0, '#fff']] as const) { c.fillStyle = tinte; c.beginPath(); c.arc(x, y, r + mas, 0, 7); c.fill(); }
    }
    if (mano.m.gotas.length) pintarChorro();
    c.fillStyle = '#f7cd45';
    for (const m of motas) { c.globalAlpha = 1 - m.t / m.dura; c.beginPath(); c.arc(m.x, m.y, m.r, 0, 7); c.fill(); }
    for (const v of vahos) { const k = v.t / v.dura; c.globalAlpha = Math.min(1, k * 6) * (1 - k) * 0.8; c.drawImage(aura, v.x - v.r, v.y - v.r, v.r * 2, v.r * 2); }
    c.globalAlpha = 1;
    const { m } = mano;
    if (seMueve() && !m.vacia) pintarAro();
    marco.barra(m.suelta && seMueve() ? m.queda / VEJIGA : null);
    marco.guiar(seMueve() && !m.vacia ? guia() : null, !tiro);
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchar.abort();
    chorro.cerrar();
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
