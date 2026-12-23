import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { TINTA, animar, arrastrar, calma, crear, elegir, limitar, laminas, mezclar, montarEscena, montarTablero, poner } from '../../nucleo/escena.ts';
import { sonidos } from '../../nucleo/sonido.ts';
import urlCosas from './arte/cosas.webp';
import urlPaisaje from './arte/paisaje.webp';
import './estilo.css';
import {
  HUERTAS_QUE_CUENTAN, SUELTAS,
  crearHuertas, repartir, soltar, valorEn,
  type Jugada, type Reparto, type Suelta,
} from './reglas.ts';
import { crearCorriente, suena } from './sonidos.ts';

// La huerta se ve desde arriba: la acequia madre cruza la pantalla, de ella baja la red y al pie están los bancales.
// Tocar una compuerta la abre o la cierra; el botón levanta la compuerta madre. El agua que se ve es la que reparten las reglas.

type Estado = 'lista' | 'corre' | 'acierta' | 'ensena';
interface Punto { x: number; y: number }
/** Agua que se suma: `q` litros desde el segundo `t`. */
interface Golpe { t: number; q: number }
interface Agua extends Reparto { pasan: Golpe[][]; entran: Golpe[][]; viaje: number[]; t: number; alfa: number }
interface Cauce { puntos: Punto[]; hasta: number[]; largo: number; puerta: Punto }

/** Lo que tarda el agua en llegar al último bancal y en llenarlo. */
const LLEGA = 1.8, LLENA = 0.7, CORRE = LLEGA + LLENA;
/** Lo que se queda a la vista una huerta bien regada, y cuándo se enseña cómo era y cuánto dura. */
const VER = 2.4, ANTES = 1.7, ENSENA = 6.2;
const suma = (l: number[]) => l.reduce((a, b) => a + b, 0);

/** Dónde está cada cosa en su lámina: x, y, ancho, alto y el punto por el que se coloca. */
const COSAS = {
  arbol1: [0, 204, 150, 150, 68, 66], arbol2: [158, 204, 150, 150, 68, 66], seco: [316, 204, 150, 150, 68, 66],
  marco: [474, 204, 162, 150, 75, 88], tabla: [644, 204, 104, 104, 52, 8], cartel: [0, 358, 268, 176, 125, 76],
  rastrojo: [756, 204, 60, 60, 30, 36], lirio: [276, 358, 84, 84, 40, 42], naranja: [368, 358, 36, 36, 17, 17], libre: [412, 358, 104, 104, 52, 8],
} as const;
let campo: HTMLImageElement, cosas: HTMLImageElement, TIERRA: CanvasPattern, LECHO: CanvasPattern, AGUA: CanvasPattern, SUELO: CanvasPattern;

export async function montar(): Promise<void> {
  [[campo, cosas]] = await Promise.all([laminas(urlPaisaje, urlCosas) as Promise<[HTMLImageElement, HTMLImageElement]>, montarEscena()]);
  // Las cuatro texturas van en fila arriba de la lámina, y casan por los bordes.
  [TIERRA, LECHO, AGUA, SUELO] = [0, 1, 2, 3].map(i => {
    const l = document.createElement('canvas'), p = l.getContext('2d')!;
    l.width = l.height = 200;
    p.drawImage(cosas, -208 * i, 0);
    const trama = p.createPattern(l, 'repeat')!;
    trama.setTransform(new DOMMatrix().scale(0.45));
    return trama;
  }) as [CanvasPattern, CanvasPattern, CanvasPattern, CanvasPattern];
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const huertas = crearHuertas(op.semilla), jugadas: Jugada[] = [];
  const tablero = montarTablero(caja, 'riego', '', op, HUERTAS_QUE_CUENTAN, ['', ''], true);
  const { raiz, columna, premio, ayuda, letra } = tablero, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  for (const n of [tablero.datos, tablero.punteria, tablero.globo]) n.remove();
  const c = lienzo.getContext('2d', { alpha: false })!, familia = letra.slice(letra.indexOf('px') + 3);
  const arriba = columna.querySelector<HTMLElement>('.arriba')!, pista = ayuda.parentElement!;
  const madre = crear('boton principal madre', columna, 'button') as HTMLButtonElement;
  madre.type = 'button';
  const gasta = crear('gasta', madre), rotulo = crear('', madre, 'span'), dato = crear('', madre, 'span'), segundos = crear('segundos', madre, 'span');

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, reloj = 0, n = 0, h = huertas[0]!, puntos = 0, mejor = 0;
  let abiertas = 0, sueltas = 0, agua: Agua | null = null, llego: number[] | null = null, suelta: Suelta, frase = '';
  /** Cómo está cada compuerta, de 0 cerrada a 1 levantada, camino de donde toque. */
  let alza: number[] = [], madreAlza = 0;
  /** Desde que se suelta el agua hasta que se toca algo, lo que se ve sigue siendo lo que pasó. */
  let vista = false, tocada = false;
  const corriente = crearCorriente();
  /** Es el reloj del móvil: salir de la app no lo para. */
  let cero = 0;
  const lleva = () => Math.max(0, (Date.now() - cero) / 1000);

  // ---- La red en la pantalla ----

  let w = 1, h0 = 1, ppp = 1, u = 1;
  let nudos: Punto[] = [], cauces: Cauce[] = [], yMadre = 0, bancal = { w: 1, h: 1 };
  const base = document.createElement('canvas'), b = base.getContext('2d', { alpha: false })!;
  function medir(): void {
    const mide = tablero.medir();
    if (!mide) return;
    ({ w, h: h0 } = mide);
    ppp = Math.min(2.5, devicePixelRatio || 1);
    for (const l of [lienzo, base]) { l.width = Math.round(w * ppp); l.height = Math.round(h0 * ppp); }
    trazar();
  }
  function trazar(): void {
    const capas = h.capas, saltos = capas.length - 1, techo = arriba.offsetTop + arriba.offsetHeight + 8, suelo = madre.offsetTop - 8, alto = suelo - techo;
    // Todo mengua con la pantalla, pero no tanto como ella: las compuertas y los números tienen que verse.
    u = limitar(Math.min(w / 390, alto / 560), 0.78, 1.25);
    bancal = { w: Math.min(150 * u, (w - 12) / capas.at(-1)! - 6), h: limitar(alto * 0.26, 88, 200) };
    const tramo = Math.min(215 * u, (alto - 88 * u - bancal.h) / saltos), sobra = alto - 88 * u - bancal.h - tramo * saltos;
    yMadre = techo + 18 * u + sobra * 0.35;
    // Los avisos flotan en la acequia madre, donde no tapan nada que haya que mirar.
    pista.style.top = `${yMadre - pista.offsetHeight / 2}px`;
    const y0 = yMadre + 66 * u;
    nudos = capas.flatMap((k, i) => Array.from({ length: k }, (_, j) => ({ x: w * (j + 0.5) / k, y: y0 + tramo * i })));
    // Cada compuerta, lo más cerca que pueda de la línea recta entre sus dos nudos, sin pegarse a la de al lado.
    const sitio: number[] = h.tramos.map(z => mezclar(nudos[z.de]!.x, nudos[z.a]!.x, 0.45));
    for (let k = 0, primero = 0; k < saltos; primero += capas[k++]!) {
      const fila = h.tramos.flatMap((z, i) => z.de >= primero && z.de < primero + capas[k]! ? [i] : []), hueco = Math.min(58 * u, (w - 12) / fila.length), orilla = 6 + hueco / 2;
      for (let v = 0; v < 60; v++) {
        for (let j = 1; j < fila.length; j++) {
          const falta = (hueco - sitio[fila[j]!]! + sitio[fila[j - 1]!]!) / 2;
          if (falta > 0) { sitio[fila[j]!]! += falta; sitio[fila[j - 1]!]! -= falta; }
        }
        for (const i of fila) sitio[i] = limitar(sitio[i]!, orilla, w - orilla);
      }
    }
    cauces = h.tramos.map((z, i) => {
      const a = nudos[z.de]!, d = nudos[z.a]!, puerta = { x: sitio[i]!, y: mezclar(a.y, d.y, 0.47) }, puntos: Punto[] = [], hasta = [0];
      const curva = (p: Punto, q: Punto, r: Punto, s: Punto) => {
        for (let k = puntos.length ? 1 : 0; k <= 14; k++) {
          const v = k / 14, m = 1 - v, A = m * m * m, B = 3 * m * m * v, C = 3 * m * v * v, D = v * v * v;
          puntos.push({ x: A * p.x + B * q.x + C * r.x + D * s.x, y: A * p.y + B * q.y + C * r.y + D * s.y });
        }
      };
      const alto = d.y - a.y;
      curva(a, { x: mezclar(a.x, puerta.x, 0.7), y: a.y + alto * 0.06 }, { x: puerta.x, y: puerta.y - alto * 0.3 }, puerta);
      curva(puerta, { x: puerta.x, y: puerta.y + alto * 0.32 }, { x: mezclar(d.x, puerta.x, 0.45), y: d.y - alto * 0.1 }, d);
      for (let k = 1; k < puntos.length; k++) hasta.push(hasta[k - 1]! + Math.hypot(puntos[k]!.x - puntos[k - 1]!.x, puntos[k]!.y - puntos[k - 1]!.y));
      return { puntos, hasta, largo: hasta.at(-1)!, puerta };
    });
    pintarBase();
  }

  // ---- El agua ----

  /** Qué agua pasa por cada sitio y desde cuándo. Con más caudal corre más, como en una acequia de verdad: a la raíz cuarta. */
  function echar(cuales: number): Agua {
    const r = repartir(h, cuales), entran: Golpe[][] = nudos.map(() => []), viaje = h.tramos.map((_, i) => r.tramos[i] ? cauces[i]!.largo / (r.tramos[i]! / h.caudal) ** 0.25 : 0);
    entran[0]!.push({ t: 0, q: h.caudal });
    const pasan = h.tramos.map((z, i) => {
      if (!r.tramos[i]) return [];
      const parte = r.tramos[i]! / r.nudos[z.de]!, l = entran[z.de]!.sort((p, q) => p.t - q.t).map(g => ({ t: g.t, q: g.q * parte }));
      entran[z.a]!.push(...l.map(g => ({ t: g.t + viaje[i]!, q: g.q })));
      return l;
    });
    const k = LLEGA / Math.max(1, ...entran.flat().map(g => g.t));
    for (const g of [...pasan.flat(), ...entran.flat()]) g.t *= k;
    return { ...r, pasan, entran, viaje: viaje.map(v => v * k), t: calma ? CORRE : 0, alfa: 1 };
  }
  /** Lo que ha entrado ya en un nudo: en un bancal, lo que lo va llenando. */
  const lleno = (a: Agua, i: number) => suma(a.entran[i]!.map(g => g.q * limitar((a.t - g.t) / LLENA)));

  // ---- Reglas del juego ----

  function pasar(a: Estado): void { estado = a; t = 0; }

  function empezar(): void {
    h = huertas[n]!;
    abiertas = sueltas = mejor = 0;
    alza = Array<number>(h.puertas).fill(0);
    agua = llego = null;
    vista = false; frase = '';
    premio.classList.remove('ver');
    tablero.rotular(n, puntos);
    cero = Date.now();
    pasar('lista');
    trazar();
  }
  function siguiente(): void {
    if (n === HUERTAS_QUE_CUENTAN) { cerrar(); op.alTerminar({ puntos, jugadas }); } else { n++; sonidos.recargar(); empezar(); }
  }

  function levantar(tarda: number): void {
    // Se cuenta con la jugada ya redondeada: así el recálculo da exactamente lo mismo.
    const jugada: Jugada = [n, abiertas, Math.round(tarda * 1000)];
    suelta = soltar(h, abiertas, jugada[2] / 1000, sueltas++);
    if (n) jugadas.push(jugada);
    agua = echar(abiertas);
    llego = null; vista = true; frase = '';
    suena.madre();
    pasar('corre');
  }

  /** Ya ha llegado todo: se cuenta, y se sigue, se celebra o se enseña cómo era. */
  function asentar(): void {
    const { exacta, llega, fuera } = suelta, gana = Math.max(0, suelta.puntos - mejor), acaba = exacta || sueltas === SUELTAS || lleva() >= h.segundos;
    llego = llega;
    mejor += gana;
    if (n) { puntos += gana; op.alAvanzar({ puntos, jugadas: [...jugadas] }); }
    if (acaba) tablero.apuntar(n, mejor);
    tablero.rotular(n, puntos);
    const sobra = llega.some((q, i) => q > h.pide[i]!), falta = llega.some((q, i) => q < h.pide[i]!);
    frase = exacta ? elegir(['¡Ni una gota de más!', '¡Clavado! Da gusto verlo.', '¡Riego de catedrático!'])
      : suma(fuera) ? 'Has regado el camino' : sobra && falta ? elegir(['Uno se ahoga y otro se agrieta', 'Aquí piscina, allí secano']) : '';
    if (gana) {
      premio.textContent = `+${gana}`;
      premio.classList.toggle('oro', exacta);
      premio.classList.remove('ver'); void premio.offsetWidth; premio.classList.add('ver');
      premio.style.left = '50%';
      premio.style.top = `${nudos.at(-1)!.y - 34 * u}px`;
    }
    if (exacta) sonidos.fanfarria(); else { sonidos.fallo(); if (sobra || suma(fuera)) suena.ahoga(); if (falta) suena.agrieta(); }
    pasar(exacta ? 'acierta' : acaba ? 'ensena' : 'lista');
  }

  // ---- Dedos ----

  const escuchar = new AbortController(), { signal } = escuchar;
  lienzo.addEventListener('pointerdown', ev => {
    if (estado === 'acierta' && t > 0.8 || estado === 'ensena' && t > 0.8) { siguiente(); return; }
    if (estado !== 'lista') return;
    const r = lienzo.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
    let cual = -1, cerca = 46 * Math.max(1, u);
    h.tramos.forEach((z, i) => {
      const d = z.puerta < 0 ? Infinity : Math.hypot(cauces[i]!.puerta.x - x, (cauces[i]!.puerta.y - y) * 0.8);
      if (d < cerca) { cerca = d; cual = z.puerta; }
    });
    if (cual < 0) return;
    abiertas ^= 1 << cual;
    vista = false; tocada = true; frase = '';
    suena.compuerta(!!(abiertas >> cual & 1));
  }, { signal });
  // Soltar no tiene vuelta atrás: vale al levantar el dedo, y apartándolo se cancela.
  let dentro = false;
  arrastrar(madre, signal, alTocar => !alTocar || estado === 'lista' && !vista, {
    empezar: () => { dentro = true; madre.classList.add('pulsado'); },
    llevar: (dx, dy) => { dentro = Math.abs(dx) < 90 && Math.abs(dy) < 50; madre.classList.toggle('pulsado', dentro); },
    acabar: suelta => { madre.classList.remove('pulsado'); if (suelta && dentro && estado === 'lista' && !vista) levantar(Math.min(lleva(), h.segundos)); },
  });

  // ---- Avance ----

  function mover(dt: number): void {
    t += dt; reloj += dt;
    const paso = calma ? 1 : dt / 0.16;
    alza = alza.map((a, i) => a + limitar((abiertas >> i & 1) - a, -paso, paso));
    madreAlza += limitar((agua && vista ? 1 : 0) - madreAlza, -paso, paso);
    if (agua) {
      agua.t += dt;
      if (!vista) { agua.alfa -= dt / 0.25; if (agua.alfa <= 0 || calma) agua = null; }
    }
    // Ruge mientras se reparte y luego se queda corriendo por lo bajo.
    corriente.poner(!agua || !vista ? 0 : agua.t < CORRE ? 0.34 * limitar(agua.t / 0.3) : mezclar(0.34, 0.1, limitar((agua.t - CORRE) / 0.6)), agua && agua.t < CORRE ? 1.05 : 0.95);
    if (estado === 'lista' && lleva() >= h.segundos) {
      // Se acabó el turno: el agua sale como estén las compuertas, salvo que ya se haya visto.
      if (vista) { tablero.apuntar(n, mejor); pasar('ensena'); } else levantar(h.segundos);
    } else if (estado === 'corre' && t >= (calma ? 0.4 : CORRE)) asentar();
    else if (estado === 'acierta' && t >= VER) siguiente();
    else if (estado === 'ensena') {
      if (t >= ANTES && abiertas !== h.solucion) { abiertas = h.solucion; agua = echar(abiertas); vista = true; llego = null; frase = 'Era así'; suena.madre(); }
      if (t >= ENSENA) siguiente();
    }
  }

  // ---- Dibujo ----

  /** Lo ancho del cauce, y del agua que lo llena. Doble de agua no se ve doble de ancha: también va más honda y más deprisa. */
  const CAUCE = 19, GORDO = 15;
  const ancho = (q: number) => Math.max(3, GORDO * (q / h.caudal) ** 0.375) * u;
  /** Siempre el mismo salto para la misma cosa: así el campo no cambia al repintar. */
  const capricho = (i: number) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  function linea(p: CanvasRenderingContext2D, puntos: Punto[]): void {
    p.beginPath();
    puntos.forEach((q, i) => i ? p.lineTo(q.x, q.y) : p.moveTo(q.x, q.y));
  }
  function pon(p: CanvasRenderingContext2D, cual: keyof typeof COSAS, x: number, y: number, k: number, giro = 0, kx = k): void {
    const [sx, sy, sw, sh, ax, ay] = COSAS[cual];
    p.save(); p.translate(x, y); if (giro) p.rotate(giro); p.scale(kx, k);
    p.drawImage(cosas, sx, sy, sw, sh, -ax, -ay, sw, sh); p.restore();
  }

  /** Lo que no cambia en toda la huerta: el campo, los naranjos de alrededor y los cauces y bancales en seco. */
  function pintarBase(): void {
    const e = Math.max(w / 1080, h0 / 1920), red = nudos.slice(0, -h.pide.length), entrada = [{ x: w / 2, y: yMadre }, nudos[0]!];
    b.setTransform(ppp, 0, 0, ppp, 0, 0);
    b.imageSmoothingQuality = 'high';
    b.drawImage(campo, (w - 1080 * e) / 2, (h0 - 1920 * e) * 0.4, 1080 * e, 1920 * e);
    b.lineCap = b.lineJoin = 'round';
    /** Toda la red de una pasada, con `mas` de sobra a cada cauce. */
    const cavar = (color: string | CanvasPattern, mas: number, dx = 0, dy = 0) => {
      b.save(); b.translate(dx * u, dy * u);
      b.strokeStyle = b.fillStyle = color;
      b.lineWidth = (CAUCE + mas + 8) * u; linea(b, [{ x: -20, y: yMadre }, { x: w + 20, y: yMadre }]); b.stroke();
      b.lineWidth = (CAUCE + mas) * u; linea(b, entrada); b.stroke();
      for (const { puntos } of cauces) { linea(b, puntos); b.stroke(); }
      for (const p of red) { b.beginPath(); b.arc(p.x, p.y, (CAUCE * 0.7 + mas / 2) * u, 0, 7); b.fill(); }
      b.restore();
    };
    // Naranjos donde no estorban: por encima de la acequia madre y en los claros de la red.
    const paso = 47 * u, lejos = (x: number, y: number) => Math.min(...cauces.flatMap(z => z.puntos.map(p => Math.hypot(p.x - x, p.y - y))));
    for (let fila = 0, y = yMadre - 45 * u; y > -30; fila++, y -= paso * 0.86) for (let x = fila % 2 ? 0 : paso / 2, i = 0; x < w + paso; x += paso, i++) pon(b, capricho(fila * 31 + i) < 0.5 ? 'arbol1' : 'arbol2', x + capricho(i + fila * 9) * 7 - 3, y + capricho(i * 3 + fila) * 7 - 3, 0.4 * u);
    for (let fila = 0, y = yMadre + 58 * u; y < nudos.at(-1)!.y - 34 * u; fila++, y += paso * 0.9) for (let x = fila % 2 ? 0 : paso / 2, i = 0; x < w + paso; x += paso, i++) {
      if (lejos(x, y) > 41 * u && (x < w / 2 - 28 * u || x > w / 2 + 105 * u || y > yMadre + 85 * u)) pon(b, capricho(fila * 17 + i) < 0.5 ? 'arbol1' : 'arbol2', x, y, 0.4 * u);
    }
    for (let y = nudos.at(-1)!.y + bancal.h + 22 * u, i = 0; y < madre.offsetTop - 22 * u; y += paso * 0.86, i++) for (let x = i % 2 ? 0 : paso / 2; x < w + paso; x += paso) pon(b, capricho(x + i) < 0.5 ? 'arbol1' : 'arbol2', x, y, 0.4 * u);
    cavar('rgb(74 96 44 / .32)', 13, 2, 4);
    cavar(TINTA, 11.5); cavar(TIERRA, 8.5); cavar('#4b2e20', 1.5); cavar(LECHO, -2.5, 0.9, 1.3);
    // Lirios al borde del agua.
    red.forEach((p, i) => { if (i && capricho(i + h.caudal) < 0.6) pon(b, 'lirio', p.x + (p.x < w / 2 ? -19 : 19) * u, p.y + 8 * u, 0.28 * u); });
    for (let i = 0; i < 5; i++) { const x = w * (0.06 + 0.22 * i + 0.06 * capricho(i)); if (Math.abs(x - w / 2) > 90 * u) pon(b, 'lirio', x, yMadre + (i % 2 ? 19 : -18) * u, 0.3 * u); }
    h.pide.forEach((pide, i) => {
      const { x, y, a, al, dentro, surcos } = parcela(i);
      b.fillStyle = 'rgb(74 96 44 / .32)'; b.beginPath(); b.roundRect(x - 1, y + 3, a + 6, al + 4, 12 * u); b.fill();
      b.fillStyle = TIERRA; b.strokeStyle = TINTA; b.lineWidth = 1.7 * u; b.beginPath(); b.roundRect(x, y, a, al, 10 * u); b.fill(); b.stroke();
      b.save(); b.beginPath(); b.roundRect(x + 5 * u, y + 5 * u, a - 10 * u, al - 10 * u, 6 * u); b.fillStyle = pide ? SUELO : TIERRA; b.fill(); b.lineWidth = 1.2 * u; b.strokeStyle = 'rgb(74 56 44 / .6)'; b.stroke(); b.clip();
      if (pide) {
        for (const [color, g, d] of [['#5d3826', 7.5, 0], [LECHO, 5, 0.8]] as const) {
          b.strokeStyle = color; b.lineWidth = g * u;
          linea(b, [{ x: surcos[0]! + d, y: dentro + d }, { x: surcos.at(-1)! + d, y: dentro + d }]); b.stroke();
          for (const s of surcos) { linea(b, [{ x: s + d, y: dentro }, { x: s + d, y: y + al - 12 * u }]); b.stroke(); }
        }
      } else for (let j = 0; j < 14; j++) pon(b, 'rastrojo', x + a * (0.14 + 0.24 * (j % 4) + 0.1 * capricho(j + i)), y + al * (0.1 + 0.16 * Math.floor(j / 4) + 0.08 * capricho(j * 7 + i)), 0.3 * u, capricho(j) - 0.5);
      b.restore();
    });
  }

  /** Las medidas de un bancal: los surcos bajan de la regadera de arriba y entre ellos van los naranjos. */
  function parcela(i: number) {
    const p = nudos[nudos.length - h.pide.length + i]!, { w: a, h: al } = bancal, x = p.x - a / 2, y = p.y - 5 * u, calles = Math.max(2, Math.round(a / (32 * u))), orilla = 11 * u, cada = (a - 2 * orilla) / calles;
    return { p, x, y, a, al, cada, calles, orilla, dentro: y + 11 * u, surcos: Array.from({ length: calles + 1 }, (_, j) => x + orilla + cada * j) };
  }

  function numero(q: number, x: number, y: number, cuerpo: number): void {
    c.font = `800 ${Math.round(cuerpo)}px ${familia}`;
    const texto = String(q), a = c.measureText(texto).width + cuerpo * 0.75, al = cuerpo * 1.3;
    c.beginPath(); c.roundRect(x - a / 2, y - al / 2, a, al, al / 2); c.fillStyle = '#245f8f'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = TINTA; c.stroke();
    c.fillStyle = '#fff6e0'; c.fillText(texto, x, y + 1);
  }

  function pintarAgua(a: Agua): void {
    c.globalAlpha = limitar(a.alfa);
    c.lineDashOffset = 0;
    const cabezas: [Punto, number][] = [];
    /** Primero la orilla clara y encima el agua. */
    const chorro = (z: { puntos: Punto[]; hasta?: number[] }, largo: number, golpes: Golpe[], viaje: number, mas: number, color: string | CanvasPattern) => {
      let q = 0;
      c.strokeStyle = color;
      for (const g of golpes) {
        const va = limitar((a.t - g.t) / viaje);
        q += g.q;
        if (va <= 0) break;
        c.setLineDash([largo * va, 1e4]); c.lineWidth = ancho(q) + mas * u; linea(c, z.puntos); c.stroke();
        if (!mas && va < 1 && z.hasta) { const k = z.hasta.findIndex(l => l >= largo * va); cabezas.push([z.puntos[Math.max(0, k)]!, ancho(q)]); }
      }
      c.setLineDash([]);
    };
    c.lineCap = 'round';
    for (const [mas, color] of [[2.6, '#d3ecef'], [0, AGUA]] as const) {
      nudos.slice(0, -h.pide.length).forEach((p, i) => {
        const q = suma(a.entran[i]!.filter(g => g.t <= a.t).map(g => g.q));
        if (!q) return;
        c.fillStyle = color; c.beginPath(); c.arc(p.x, p.y, ancho(q) * 0.62 + mas * u / 2, 0, 7); c.fill();
        // Sin salida, se desborda ahí mismo.
        if (a.fuera[i]) { const k = Math.sqrt(lleno(a, i) / h.caudal), m = mas * u / 2; for (const [dx, dy, r] of [[0, 4, 1], [-0.6, 10, 0.6], [0.62, 13, 0.55]] as const) { c.beginPath(); c.ellipse(p.x + dx * 60 * k * u, p.y + dy * u * k, (16 + 44 * k) * r * u + m, (11 + 25 * k) * r * u + m, 0, 0, 7); c.fill(); } }
      });
      chorro({ puntos: [{ x: w / 2, y: yMadre }, nudos[0]!] }, 66 * u, [{ t: -0.2, q: h.caudal }], 0.2, mas, color);
      cauces.forEach((z, i) => chorro(z, z.largo, a.pasan[i]!, a.viaje[i]!, mas, color));
    }
    // La espuma de la punta.
    c.fillStyle = '#f2fbf8';
    for (const [p, g] of cabezas) for (let i = 0; i < 5; i++) { const v = i * 1.257 + reloj * 9; c.beginPath(); c.arc(p.x + Math.cos(v) * g * 0.34, p.y + Math.sin(v) * g * 0.34, g * (0.16 + 0.07 * (i % 3)), 0, 7); c.fill(); }
    // Que corre: rayas claras, más deprisa cuanta más agua lleva.
    c.strokeStyle = 'rgb(240 250 250 / .8)'; c.lineWidth = 1.7 * u; c.setLineDash([8, 25]);
    cauces.forEach((z, i) => {
      if (!a.tramos[i] || a.t < a.pasan[i]![0]!.t + a.viaje[i]!) return;
      c.lineDashOffset = calma ? 0 : -reloj * 90 * (a.tramos[i]! / h.caudal) ** 0.25;
      linea(c, z.puntos); c.stroke();
    });
    c.setLineDash([]); c.lineDashOffset = 0;
    c.globalAlpha = 1;
  }

  /** `a`: de 0, tabla abajo, roja, y paso cortado, a 1, tabla arriba, clara, y paso libre. */
  function pintarPuerta(p: Punto, a: number, k = 1): void {
    const s = u * k;
    if (a < 0.5) { c.fillStyle = 'rgb(40 22 14 / .35)'; c.fillRect(p.x - 13 * s, p.y + 8 * s, 26 * s, 5 * s); }
    pon(c, 'marco', p.x, p.y, s / 3.2);
    const y = p.y - (19.5 + 23 * a) * s;
    pon(c, 'tabla', p.x, y, s / 3.2);
    if (a > 0.3) { c.globalAlpha = limitar((a - 0.3) / 0.6); pon(c, 'libre', p.x, y, s / 3.2); c.globalAlpha = 1; }
  }

  function cartel(x: number, y: number, a: number, al: number): void { pon(c, 'cartel', x, y, al / 134, 0, a / 238); }

  function pintarBancal(i: number): void {
    const { p, x, y, a, al, cada, calles, orilla, dentro, surcos } = parcela(i), pide = h.pide[i]!, q = agua ? lleno(agua, nudos.length - h.pide.length + i) * limitar(agua.alfa) : 0;
    /** Hasta dónde baja el agua por los surcos, y cuánta va por encima. */
    const k = pide ? Math.min(1, q / pide) : 0, sobra = q > pide + 1e-6 ? limitar(0.45 + (q - pide) / Math.max(12, pide)) * limitar((q - pide) * 2) : 0;
    const fondo = y + al - 12 * u, moja = dentro + (fondo - dentro) * k, seca = llego && llego[i]! < pide, bota = estado === 'acierta' && !calma ? Math.abs(Math.sin(t * 7)) * Math.max(0, 1 - t / 1.3) : 0;
    c.save();
    c.beginPath(); c.roundRect(x + 5 * u, y + 5 * u, a - 10 * u, al - 10 * u, 6 * u); c.clip();
    if (seca) {
      // Donde no ha llegado, la tierra se agrieta.
      c.strokeStyle = 'rgb(62 34 22 / .8)'; c.lineWidth = 1.5 * u;
      for (let j = 0; j < 26; j++) {
        let gx = x + a * capricho(j + i * 5), gy = y + al * capricho(j * 3 + i), v = capricho(j * 11) * 6.3;
        if (gy < moja + 5 * u) continue;
        c.beginPath(); c.moveTo(gx, gy);
        for (let s = 0; s < 4; s++) { v += capricho(j * 5 + s) * 2.2 - 1.1; gx += Math.cos(v) * 7 * u; gy = Math.max(moja + 4 * u, gy + Math.sin(v) * 7 * u); c.lineTo(gx, gy); }
        c.stroke();
      }
    }
    if (k) for (const [mas, color] of [[2.2, '#d3ecef'], [0, AGUA]] as const) {
      const lado = Math.min(1, k * 9) * (surcos.at(-1)! - surcos[0]!) / 2;
      c.strokeStyle = color; c.lineWidth = (4.6 + mas) * u;
      linea(c, [{ x: p.x - lado, y: dentro }, { x: p.x + lado, y: dentro }]); c.stroke();
      for (const s of surcos) if (Math.abs(s - p.x) <= lado + 0.5) { linea(c, [{ x: s, y: dentro }, { x: s, y: moja }]); c.stroke(); }
    }
    if (sobra) { c.globalAlpha = 0.35 + 0.6 * sobra; c.fillStyle = AGUA; c.fillRect(x, y, a, al); c.globalAlpha = 1; }
    if (pide) for (let f = 0, d = Math.min(29 * u, cada * 1.02), ty = dentro + d * 0.72; ty < y + al - 30 * u; f++, ty += d * 0.98) for (let j = 0; j < calles; j++) {
      const mece = sobra && !calma ? Math.sin(reloj * 2.6 + j * 2 + f) * 1.5 * u : 0;
      if (sobra) { c.globalAlpha = 0.8; c.strokeStyle = '#d3ecef'; c.lineWidth = 1.6 * u; c.beginPath(); c.ellipse(x + orilla + cada * (j + 0.5), ty + 1, d * 0.5, d * 0.46, 0, 0, 7); c.stroke(); c.globalAlpha = 1; }
      pon(c, seca && ty > moja ? 'seco' : (j + f) % 2 ? 'arbol1' : 'arbol2', x + orilla + cada * (j + 0.5) + mece, ty - bota * 5 * u, d / 122 * (sobra ? 0.9 : 1 + bota * 0.08), mece * 0.03);
    }
    // Con agua de más, las naranjas se van flotando.
    if (sobra && pide) for (let j = 0; j < 5; j++) pon(c, 'naranja', x + a * (0.14 + 0.18 * j) + (calma ? 0 : Math.sin(reloj * 1.3 + j * 2) * 3 * u), y + al * (0.2 + 0.32 * capricho(j + i)) + (calma ? 0 : Math.sin(reloj * 2 + j) * 1.5 * u), 0.29 * u * sobra);
    c.restore();
    // El cartel: lo que pide y, después de soltar, lo que le ha llegado.
    const cw = Math.min(a - 7, 88 * u), ch = 49 * u, cy = y + al - ch / 2 - 3 * u, d = llego ? llego[i]! - pide : 0, pie = Math.max(11, Math.round(12.5 * u));
    cartel(p.x, cy, cw, ch);
    c.fillStyle = TINTA; c.font = `800 ${Math.round(27 * u)}px ${familia}`; c.fillText(String(pide), p.x, cy - 7 * u);
    c.font = `800 ${pie}px ${familia}`; c.fillStyle = !llego ? TINTA : d ? d > 0 ? '#1f5f94' : '#a8391f' : '#3f6b24';
    c.fillText(!llego ? 'litros' : d ? d > 0 ? `sobran ${d}` : `faltan ${-d}` : 'justo', p.x, cy + 14 * u);
  }

  function pintar(): void {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(base, 0, 0);
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineCap = c.lineJoin = 'round';
    for (const [g, color] of [[24.5, '#d3ecef'], [21.5, AGUA]] as const) { c.strokeStyle = color; c.lineWidth = g * u; linea(c, [{ x: -20, y: yMadre }, { x: w + 20, y: yMadre }]); c.stroke(); }
    c.strokeStyle = 'rgb(240 250 250 / .75)'; c.lineWidth = 1.7 * u; c.setLineDash([12, 34]);
    for (const [dy, v] of [[-5, 34], [4, 42]] as const) { c.lineDashOffset = calma ? dy : -reloj * v; linea(c, [{ x: -20, y: yMadre + dy * u }, { x: w + 20, y: yMadre + dy * u }]); c.stroke(); }
    c.setLineDash([]); c.lineDashOffset = 0;
    if (agua) pintarAgua(agua);
    for (let i = 0; i < h.pide.length; i++) pintarBancal(i);
    // Hasta el primer toque, las tablas tiemblan: ahí se toca.
    const llama = !n && !tocada && !calma ? Math.max(0, Math.sin(reloj * 4)) * 0.22 : 0;
    h.tramos.forEach((z, i) => { if (z.puerta >= 0) pintarPuerta(cauces[i]!.puerta, alza[z.puerta]! + llama); });
    pintarPuerta({ x: w / 2, y: yMadre + 36 * u }, madreAlza, 1.15);
    cartel(w / 2 + 57 * u, yMadre + 41 * u, 58 * u, 39 * u);
    c.fillStyle = TINTA; c.font = `800 ${Math.round(23 * u)}px ${familia}`; c.fillText(String(h.caudal), w / 2 + 57 * u, yMadre + 36 * u);
    c.font = `800 ${Math.round(11 * Math.max(1, u))}px ${familia}`; c.fillText('litros', w / 2 + 57 * u, yMadre + 51 * u);
    // Los litros de cada acequia, cuando ya han pasado todos.
    if (agua && agua.alfa === 1) cauces.forEach((z, i) => {
      const { pasan, viaje, tramos } = agua!;
      if (tramos[i] && agua!.t > pasan[i]!.at(-1)!.t + viaje[i]!) numero(tramos[i]!, z.puerta.x, z.puerta.y + 27 * u, 14 * Math.max(1, u));
    });

    const lista = estado === 'lista', queda = Math.max(0, h.segundos - lleva());
    columna.classList.toggle('ensena', !n && lista && !tocada);
    madre.disabled = !lista || vista;
    poner(rotulo, 'Soltar el agua');
    poner(dato, !lista ? '' : vista ? 'primero cambia algo' : !n ? 'de prueba, sin prisa' : `${SUELTAS - sueltas > 1 ? `quedan ${SUELTAS - sueltas}` : 'la última'} · vale ${valorEn(h, lleva(), sueltas)}`);
    poner(segundos, n ? `${Math.ceil(queda)} s` : '');
    madre.classList.toggle('apura', n > 0 && queda < 8);
    gasta.style.transform = `scaleX(${n ? queda / h.segundos : 1})`;
    poner(ayuda, frase || guia());
  }

  function guia(): string {
    if (estado !== 'lista') return '';
    if (!n) return vista ? '' : !tocada ? 'Toca una compuerta para abrirla' : sueltas ? 'Cambia lo que haga falta y suelta otra vez' : 'El agua se reparte a partes iguales';
    if (lleva() > 5 || sueltas) return '';
    return h.pide.includes(0) ? 'El del cero no quiere ni gota' : n === 1 ? 'A cada bancal, sus litros justos' : '';
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchar.abort();
    corriente.cerrar();
    raiz.remove();
  }

  medir();
  mide.observe(caja);
  empezar();
  animar(signal, dt => {
    mover(dt);
    if (!signal.aborted) pintar();
  });
  return { cerrar };
}
