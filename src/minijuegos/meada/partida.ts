import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import {
  CORAL, TINTA, animar, arrastrar, calma, coma, crear, laminas, limitar, mezclar, montarEscena, montarTablero, papel, poner,
} from '../../nucleo/escena.ts';
import { crearAzar } from '../../nucleo/azar.ts';
import urlPaisaje from './arte/paisaje.webp';
import './estilo.css';
import {
  ALTURA, APURO, GIRO, HONDO, MARCO, NIEVE, PASO, PERDONA, TIRADAS, VEJIGA,
  acabada, caeria, crearCondiciones, distancias, fundir, mear, valorar, vientoEn,
  type Dibujo, type Gota, type Jugada,
} from './reglas.ts';
import { crearChorro, sonar } from './sonidos.ts';

// Un pulgar gira el chorro y el otro aprieta: apretar lo abre y soltarlo lo corta. El chorro que se ve son las mismas gotas que funden y que cuentan.

/** Grados y parte del recorrido por punto de dedo. */
const GRADOS = 0.27, APRIETE = 1 / 150;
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
const FRASES: [number, string][] = [[90, 'Para enmarcar'], [75, 'Digno de museo'], [55, 'Se reconoce y todo'], [35, 'Arte abstracto'], [15, 'Con mucha imaginación'], [0, 'Pobre nieve']];

const EXPO: [number, string][] = [[240, 'Esto va al Prado'], [160, 'Tríptico sobre nieve'], [80, 'Obra de juventud'], [0, 'Expresionismo abstracto']];

type Estado = 'lista' | 'echa' | 'golpe' | 'cambia' | 'muestra';
type XY = readonly [number, number];
interface Mota { x: number; y: number; vx: number; vy: number; t: number; dura: number; r: number }
interface Obra { d: Dibujo; hondo: Float32Array; lamina: HTMLCanvasElement; c: CanvasRenderingContext2D; falta: XY[][]; gana: number }

let campo: HTMLImageElement;
export async function montar(): Promise<void> {
  await montarEscena();
  campo = (await laminas(urlPaisaje))[0]!;
}

function empezarObra(d: Dibujo): Obra {
  const lamina = document.createElement('canvas');
  lamina.width = NX; lamina.height = NY;
  return { d, hondo: new Float32Array(NX * NY), lamina, c: lamina.getContext('2d')!, falta: [], gana: 0 };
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
  const tablero = montarTablero(caja, 'meada', urlPaisaje, op, TIRADAS, ['', ''], true);
  const { raiz, columna, datos, premio, ayuda, letra } = tablero, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!;
  crear('', datos, 'span').textContent = 'Viento';
  const veleta = crear('veleta', datos, 'span'), soplo = crear('soplo', datos, 'span'), vejiga = crear('vejiga', datos, 'span'), lleno = crear('', vejiga, 'i'), mililitros = crear('', vejiga, 'b');
  const mandoGira = tablero.mando('dirige', 'Dirige'), mandoAprieta = tablero.mando('aprieta', 'Aprieta');
  const ya = crear('ya retal', columna, 'button'), aguante = crear('', ya, 'small');
  ya.prepend('¡Ya está!');
  const aura = document.createElement('canvas'), brocha = aura.getContext('2d')!, difumina = brocha.createRadialGradient(32, 32, 0, 32, 32, 32);
  aura.width = aura.height = 64;
  for (const [en, a] of [[0, 0.5], [0.5, 0.22], [1, 0]] as const) difumina.addColorStop(en, `rgb(255 253 250 / ${a})`);
  brocha.fillStyle = difumina; brocha.fillRect(0, 0, 64, 64);

  // ---- Medidas ----

  let w = 1, h = 1, ppp = 1, S = 1, medio = 0;
  function medir(): void {
    const mide = tablero.medir();
    if (!mide) return;
    ({ w, h } = mide);
    ppp = Math.min(3, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    // El chorro entra justo por el borde de abajo, y el dibujo cabe entero bajo el marcador.
    S = Math.min(w / 1.02, (h - (op.marca ? 186 : 160)) / 1.65);
    medio = h + 6 - S * (MARCO.y * LEJOS - ALTURA * ALTO);
  }
  const X = (x: number) => w / 2 + x * S, Y = (y: number, z = 0) => medio - ((y - MARCO.y) * LEJOS + z * ALTO) * S;

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, reloj = 0, tiro = 0, puntos = 0, resto = 0;
  let mano = mear(condiciones, 0), obra = empezarObra(condiciones.dibujos[0]!);
  const obras: Obra[] = [];
  /** Lo que piden los dedos, y el giro ya suavizado. */
  let giro = 0, mira = 0, aprieta = 0.5, abre = false, cerrado = 0;
  let ficha = 0, avisos: string[] = [], motas: Mota[] = [], vahos: Mota[] = [], caidas: { x: number; y: number; queda: number }[] = [], cuantas = 0;
  /** Lo que ha cambiado del surco y falta por pintar. */
  let sucio = [1e9, 1e9, -1, -1];
  const polvo = Array.from({ length: calma ? 6 : 22 }, () => ({ x: Math.random(), y: 0.22 + Math.random() * 0.78, lejos: 0.5 + Math.random(), fase: Math.random() * 7 }));

  const aire = () => vientoEn(condiciones, obra.d, mano.m.suelta ? mano.m.i * PASO : reloj);
  function pasar(a: Estado): void { estado = a; t = 0; }
  /** Pone los mandos para que caiga ahí, sin viento. */
  function apuntarA(x: number, y: number): void {
    giro = limitar(Math.atan2(x, y) * 180 / Math.PI, -GIRO, GIRO);
    const r = Math.hypot(x, y);
    let a = 0, b = 1;
    for (let i = 0; i < 12; i++) { const k = (a + b) / 2; if (caeria(0, k, mano.m.queda).y < r) a = k; else b = k; }
    aprieta = (a + b) / 2;
  }

  function cargar(): void {
    mano = mear(condiciones, tiro);
    obra = empezarObra(condiciones.dibujos[tiro]!);
    caidas = [];
    abre = false;
    // De entrada mira a lo más cercano del dibujo.
    const [x, y] = obra.d.trazo.reduce((a, b) => b[1] < a[1] ? b : a);
    apuntarA(x, y);
    mira = giro;
    premio.classList.remove('ver');
    tablero.rotular(tiro, puntos);
  }

  function siguiente(): void {
    if (estado === 'muestra') {
      cerrar();
      op.alTerminar({ puntos, jugadas });
    } else if (tiro === TIRADAS) {
      pasar('muestra');
      ficha = 0;
      avisos = [EXPO.find(([n]) => puntos >= n)![1], 'Se expone hasta que apriete el sol'];
      premio.classList.remove('ver');
      sonar.muestra(puntos);
    } else {
      obras.push(obra);
      tiro++;
      cargar();
      pasar('cambia');
      sonar.cambia();
    }
  }

  /** Qué se ha hecho, y lo que más ha costado con el número que hay que corregir. Marca lo que ha quedado sin pintar. */
  function explicar(): string[] {
    const { m } = mano, { trazo } = obra.d, { cubre, fuera, puntos: gana } = valorar(m.nieve, distancias(obra.d));
    const falta: { x: number; y: number }[] = [];
    let tramo: XY[] = [];
    for (let i = 1; i < trazo.length; i++) {
      const [ax, ay] = trazo[i - 1]!, [bx, by] = trazo[i]!, n = Math.ceil(Math.hypot(bx - ax, by - ay) * 100);
      for (let k = 0; k < n; k++) {
        const x = mezclar(ax, bx, k / n), y = mezclar(ay, by, k / n);
        if (m.nieve[Math.floor(y * 100 - NIEVE.y) * NIEVE.ancho + Math.floor(x * 100 - NIEVE.x)]! < HONDO / 2) { falta.push({ x, y }); tramo.push([x, y]); }
        else if (tramo.length) { obra.falta.push(tramo); tramo = []; }
      }
    }
    if (tramo.length) obra.falta.push(tramo);
    // Hacia dónde se iba lo que ha caído fuera, y cuánto fue de las últimas gotas.
    let dx = 0, dy = 0, idas = 0, gotas = 0;
    for (const g of caidas) {
      let cerca = 1e9, ex = 0, ey = 0;
      for (const [x, y] of trazo) { const d = Math.hypot(g.x - x, g.y - y); if (d < cerca) { cerca = d; ex = g.x - x; ey = g.y - y; } }
      if (cerca < PERDONA / 100 + 0.01) continue;
      idas++; dx += ex; dy += ey;
      if (g.queda < APURO) gotas++;
    }
    const pc = (n: number) => `${Math.round(100 * n)} %`, sin = 1 - cubre, media = (k: 'x' | 'y') => falta.reduce((s, p) => s + p[k], 0) / (falta.length || 1);
    const donde = Math.abs(media('x') - MARCO.x) > Math.abs(media('y') - MARCO.y) ? media('x') < MARCO.x ? 'por la izda.' : 'por la dcha.' : media('y') < MARCO.y ? 'por abajo' : 'por arriba';
    const frase = FRASES.find(([n]) => gana >= n)![1], dicho = `Pintado ${pc(cubre)} · fuera ${pc(fuera)}`;
    if (gana >= 90) return [frase, dicho, 'Ni con pincel'];
    if (fuera > sin) {
      dx *= 100 / (idas || 1); dy *= 100 / (idas || 1);
      if (gotas > idas * 0.45) return [frase, dicho, 'Corta antes de que se acorte el chorro'];
      if (Math.hypot(dx, dy) < 2) return [frase, dicho, 'Se te fue a los dos lados: mira dónde cae'];
      return [frase, dicho, Math.abs(dx) > Math.abs(dy) ? `Se iba ${Math.round(Math.abs(dx))} cm a la ${dx > 0 ? 'dcha.: gira antes' : 'izda.: gira antes'}` : `Se iba ${Math.round(Math.abs(dy))} cm ${dy > 0 ? 'largo: aprieta menos' : 'corto: aprieta más'}`];
    }
    if (m.queda < 8) return [frase, dicho, `Te quedaste seco: faltó ${donde}. Más ligero`];
    return [frase, dicho, `Faltó ${donde} y te sobraban ${Math.round(m.queda)} ml`];
  }

  function parar(): void {
    const { puntos: gana } = valorar(mano.m.nieve, distancias(obra.d));
    if (tiro) {
      puntos += gana;
      jugadas.push(mano.jugada);
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    abre = false;
    avisos = explicar();
    obra.gana = gana;
    tablero.apuntar(tiro, gana);
    tablero.rotular(tiro, puntos);
    premio.textContent = `+${gana}`;
    premio.classList.toggle('oro', gana >= 75);
    if (gana) premio.classList.add('ver');
    sonar.resultado(gana);
    pasar('golpe');
  }

  // ---- Dedos ----

  const escuchar = new AbortController(), { signal } = escuchar;
  const seMueve = () => estado === 'lista' || estado === 'echa';
  const gira = (grados: number) => { giro = limitar(giro + grados, -GIRO, GIRO); };
  /** Un toque tras la obra pasa ya a la siguiente. */
  const puede = (alTocar: boolean) => {
    if (alTocar && t > 0.6 && (estado === 'golpe' || estado === 'muestra')) { siguiente(); return false; }
    return true;
  };
  let ax = 0, ay = 0;
  // Por la nieve: con el chorro abierto solo gira, como el mando; cerrado, lleva el aro.
  arrastrar(lienzo, signal, puede, {
    empezar: () => { ax = ay = 0; },
    llevar: (dx, dy) => {
      if (seMueve()) {
        if (mano.m.cortada) { const g = caeria(giro, aprieta, mano.m.queda); apuntarA(g.x + (dx - ax) / S, Math.max(0.5, g.y - (dy - ay) / S / LEJOS)); }
        else gira((dx - ax) * GRADOS);
      }
      ax = dx; ay = dy;
    },
  });
  let bx = 0, by = 0;
  arrastrar(mandoGira.zona, signal, puede, { empezar: () => { bx = 0; }, llevar: dx => { if (seMueve()) gira((dx - bx) * GRADOS); bx = dx; } });
  arrastrar(mandoAprieta.zona, signal, puede, {
    empezar: () => { by = 0; abre = seMueve(); },
    llevar: (_, dy) => { if (abre) aprieta = limitar(aprieta - (dy - by) * APRIETE); by = dy; },
    acabar: () => { abre = false; },
  });
  ya.addEventListener('click', () => mano.dejar(), { signal });

  // ---- Avance ----

  /** Cada gota que cae: el surco que se ve se funde con la misma cuenta que el que puntúa. */
  function alCaer(g: Gota, s: number): void {
    const x = g.x * 100, y = g.y * 100, i = (x - CAMPO.x) * FINO, j = (CAMPO.y + CAMPO.alto - y) * FINO, r = (3.2 * s + 0.5) * FINO;
    fundir(obra.hondo, x, y, g.ml, s, 1 / FINO, CAMPO);
    sucio = [Math.min(sucio[0]!, i - r), Math.min(sucio[1]!, j - r), Math.max(sucio[2]!, i + r), Math.max(sucio[3]!, j + r)];
    cuantas++;
    if (cuantas % 4 === 0) caidas.push({ x: g.x, y: g.y, queda: mano.m.queda });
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
    if (estado === 'lista' && m.suelta) pasar('echa');
    if (acabada(m)) parar();
  }

  function mover(dt: number): void {
    t += dt; reloj += dt; resto += dt;
    while (resto >= PASO) { resto -= PASO; if (seMueve()) andar(); }
    if (estado === 'golpe' && t > 3.6 || estado === 'muestra' && t > 4.5) siguiente();
    if (signal.aborted) return;
    if (estado === 'cambia' && t > 0.55) pasar('lista');
    if (sucio[2]! > 0) {
      const [i0, j0, i1, j1] = sucio.map(Math.round) as [number, number, number, number];
      sombrear(obra, i0, j0, i1 + 1, j1 + 1);
      sucio = [1e9, 1e9, -1, -1];
    }
    const { m } = mano, va = aire();
    cerrado = estado === 'echa' && !abre && !m.vacia ? cerrado + dt : 0;
    for (const o of motas) { o.t += dt; o.vy += 420 * dt; o.x += o.vx * dt; o.y += o.vy * dt; }
    for (const o of vahos) { o.t += dt; o.x += (o.vx + va * 30) * dt; o.y += o.vy * dt; o.r += 9 * dt; }
    motas = motas.filter(o => o.t < o.dura);
    vahos = vahos.filter(o => o.t < o.dura);
    ficha = estado === 'golpe' || estado === 'muestra' && t > 0.9 ? Math.min(1, ficha + dt * 5) : Math.max(0, ficha - dt * 6);
    for (const p of polvo) {
      p.fase += dt * 2;
      p.x = (p.x + va * p.lejos * 0.22 * dt + 1.1) % 1.2 - 0.1;
      p.y += (0.012 + 0.015 * Math.sin(p.fase)) * p.lejos * dt;
      if (p.y > 1.02) p.y = 0.2;
    }
    const cae = seMueve() ? m.cae : null;
    chorro.poner(cae ? cae.ml / PASO / 18 : 0, cae ? obra.hondo[Math.floor((cae.y * 100 - CAMPO.y) * FINO) * NX + Math.floor((cae.x * 100 - CAMPO.x) * FINO)] ?? 0 : 0, m.grifo);
  }

  // ---- Dibujo ----

  /** Una obra con el centro del marco en `cx`, `cy` y a esa talla. */
  function pintarObra(o: Obra, cx: number, cy: number, talla: number, falta: number): void {
    const s = S * talla, px = (x: number) => cx + (x - MARCO.x) * s, py = (y: number) => cy - (y - MARCO.y) * LEJOS * s;
    c.drawImage(o.lamina, px(CAMPO.x / 100), py((CAMPO.y + CAMPO.alto) / 100), CAMPO.ancho / 100 * s, CAMPO.alto / 100 * s * LEJOS);
    const linea = (l: readonly XY[]) => { c.beginPath(); for (const [x, y] of l) c.lineTo(px(x), py(y)); c.stroke(); };
    const g = Math.max(1.6, 4 * talla);
    c.lineCap = c.lineJoin = 'round';
    c.setLineDash([0.1, g * 2.1]);
    c.lineWidth = g; c.strokeStyle = 'rgb(255 255 255 / .9)'; c.translate(0.8, 1.2); linea(o.d.trazo); c.translate(-0.8, -1.2);
    c.strokeStyle = '#5a68b4'; linea(o.d.trazo);
    c.setLineDash([]);
    if (falta > 0) { c.globalAlpha = falta; c.strokeStyle = CORAL; c.lineWidth = g * 1.1; for (const l of o.falta) linea(l); c.globalAlpha = 1; }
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

  /** Cerrado, dónde caería sin viento. */
  function pintarAro(): void {
    const g = caeria(giro, aprieta, mano.m.queda), x = X(g.x), y = Y(g.y), r = S * 0.032 + (calma ? 0 : 1.5 * Math.sin(reloj * 5));
    for (const [ancho, color] of [[6, 'rgb(255 255 255 / .95)'], [2.6, CORAL]] as const) {
      c.strokeStyle = color; c.lineWidth = ancho;
      c.beginPath(); c.ellipse(x, y, r, r * LEJOS, 0, 0, 7); c.stroke();
      c.beginPath(); c.arc(x, y, 0.6, 0, 7); c.stroke();
    }
  }

  function pintarFicha(): void {
    const ancho = 300, [frase, dicho, pega] = avisos as [string, string, string?], alto = pega ? 92 : 70;
    c.save();
    c.translate((w - ancho) / 2, (pega ? Y(MARCO.y - MARCO.alto / 2) + 26 : h - 104) + (1 - ficha) * 14);
    c.globalAlpha = ficha * 0.97;
    papel(c, ancho, alto);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = TINTA; c.font = letra.replace('700 13px', '800 19px'); c.fillText(frase, ancho / 2, 25);
    c.font = letra; c.fillText(dicho, ancho / 2, 48);
    if (pega) { c.fillStyle = '#a8412c'; c.fillText(pega, ancho / 2, 68, ancho - 28); }
    c.restore();
  }

  /** Las tres obras juntas, cada una con su nombre. */
  function pintarMuestra(): void {
    const arriba = Y(MARCO.y + MARCO.alto / 2) - 8, entera = MARCO.alto * LEJOS * S, k = Math.min(0.6, (h - 186 - arriba) / 2 / entera), alto = entera * k, y0 = arriba + alto / 2;
    [...obras.slice(1), obra].forEach((o, i) => {
      const x = w * [0.26, 0.74, 0.5][i]!, y = y0 + (i === 2 ? alto + 46 : 0), a = limitar((t - i * 0.22) * 4);
      if (!a) return;
      c.save();
      c.globalAlpha = a;
      c.beginPath(); c.rect(x - w * 0.25, y - alto * 0.6, w * 0.5, alto * 1.18); c.clip();
      pintarObra(o, x, y, k, 0);
      c.restore();
      c.globalAlpha = a; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      c.font = letra.replace('700 13px', '800 15px'); c.strokeStyle = 'rgb(255 255 255 / .9)'; c.lineWidth = 5; c.fillStyle = TINTA;
      const rotulo = `${o.d.nombre}: ${o.gana}`, yr = y + alto / 2 + 20;
      c.strokeText(rotulo, x, yr); c.fillText(rotulo, x, yr);
      c.globalAlpha = 1;
    });
    pintarFicha();
  }

  function pintar(): void {
    const e = Math.max(w / 1080, h / 1920);
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.drawImage(campo, (w - 1080 * e) / 2, 0, 1080 * e, 1920 * e);
    if (estado === 'muestra') pintarMuestra();
    else {
      // Al cambiar, un paso al lado, a nieve sin estrenar.
      const k = estado === 'cambia' ? 1 - (1 - limitar(t / 0.5)) ** 3 : 1, vieja = obras.at(-1);
      if (k < 1 && vieja) pintarObra(vieja, X(0) - k * w * 1.1, medio, 1, 0);
      pintarObra(obra, X(0) + (1 - k) * w * 1.1, medio, 1, estado === 'golpe' ? limitar(t * 3 - 0.6) * 0.9 : 0);
    }
    for (const p of polvo) {
      const x = p.x * w, y = p.y * h, cola = aire() * p.lejos * 9;
      c.strokeStyle = `rgb(255 255 255 / ${0.35 + 0.35 * Math.sin(p.fase) ** 2})`; c.lineWidth = 1.5 * p.lejos + 0.6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x, y); c.lineTo(x - cola, y - 1.5); c.stroke();
    }
    if (mano.m.gotas.length) pintarChorro();
    c.fillStyle = '#f7cd45';
    for (const m of motas) { c.globalAlpha = 1 - m.t / m.dura; c.beginPath(); c.arc(m.x, m.y, m.r, 0, 7); c.fill(); }
    for (const v of vahos) { const k = v.t / v.dura; c.globalAlpha = Math.min(1, k * 6) * (1 - k) * 0.8; c.drawImage(aura, v.x - v.r, v.y - v.r, v.r * 2, v.r * 2); }
    c.globalAlpha = 1;
    const { m } = mano;
    if (seMueve() && !abre && !m.vacia) pintarAro();
    if (ficha > 0 && estado !== 'muestra') pintarFicha();

    const va = aire();
    columna.classList.toggle('mandos', seMueve() || estado === 'cambia');
    columna.classList.toggle('expuesta', estado === 'muestra');
    columna.classList.toggle('ensena', !tiro && seMueve());
    columna.classList.toggle('echando', abre);
    columna.classList.toggle('para', cerrado > 0.12);
    veleta.classList.toggle('izda', va < 0);
    veleta.style.opacity = String(limitar(Math.abs(va) * 2, 0.15));
    poner(soplo, `${coma(Math.abs(va), 1)} m/s`);
    poner(mililitros, `${Math.ceil(m.queda)} ml`);
    lleno.style.width = `${m.queda / VEJIGA * 100}%`;
    vejiga.classList.toggle('apuro', m.queda < APURO);
    mandoGira.pomo.style.left = `${(giro + GIRO) / GIRO * 50}%`;
    mandoAprieta.pomo.style.top = `${(1 - aprieta) * 100}%`;
    mandoAprieta.relleno.style.height = `${aprieta * 100}%`;
    poner(aguante, `Aguantas ${Math.ceil(m.aguanta)} s`);
    poner(ayuda, !m.suelta ? 'Mantén «Aprieta» y sale' : !abre ? 'Aprieta otra vez para seguir' : m.queda < APURO ? 'Se acorta: suelta para cortar' : m.queda > 235 ? 'Sube y llega más lejos' : 'Adelántate: tarda en caer');
    if (estado === 'golpe') { premio.style.left = '50%'; premio.style.top = `${Y(MARCO.y)}px`; }
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchar.abort();
    chorro.cerrar();
    raiz.remove();
  }

  medir();
  mide.observe(caja);
  cargar();
  animar(signal, dt => {
    mover(dt);
    if (!signal.aborted) pintar();
  });
  return { cerrar };
}
