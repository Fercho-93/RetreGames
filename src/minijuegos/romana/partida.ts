import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { CORAL, TINTA, animar, arrastrar, calma, coma, laminas, limitar, mezclar, montarMarco, type Guia } from '../../nucleo/escena.ts';
import { despertarSonido, sonidos } from '../../nucleo/sonido.ts';
import urlBrazo from './arte/brazo.webp';
import urlPaisaje from './arte/paisaje.webp';
import urlPiezas from './arte/piezas.webp';
import urlTripode from './arte/tripode.webp';
import './estilo.css';
import {
  CAIDA, GRAVEDAD, PALMO, PESADAS_QUE_CUENTAN, PUNTA, SALIDA, TIEMPO, balancear, crearPrograma, encajar, valorar, type Balanceo, type Cesta, type Jugada,
} from './reglas.ts';
import { suena } from './sonidos.ts';

// La romana cuelga frenada. El pilón sigue al dedo por el brazo; tocar el pasador rojo la suelta, una sola vez, y lo que hace el hierro sale de las reglas.
// Se dibuja en palmos, con la misma cuenta que reparte los puntos: donde está el pilón pintado es donde pesa.

const PINTURA = { ancho: 1080, alto: 1920 };
/** Las láminas van a 60 puntos por palmo. De cada pieza: su recorte y el punto por el que se coloca. */
const LAMINA = 60, PIEZAS = {
  cestaDetras: [0, 371, 214, 61, 107, 35],
  cestaDelante: [269, 0, 214, 140, 107, 16],
  melon: [173, 281, 94, 71, 43, 35],
  sandia: [79, 281, 92, 80, 41, 40],
  granada: [0, 281, 77, 88, 38, 51],
  pera: [136, 0, 131, 145, 65, 79],
  vastago: [485, 0, 41, 118, 20, 17],
  gancho: [528, 0, 46, 109, 23, 39],
  horquilla: [0, 0, 134, 279, 67, 250],
  pasador: [269, 281, 186, 66, 122, 33],
  brazo: [0, 0, 1191, 298, 428, 163],
  tripode: [0, 0, 809, 1186, 389, 312],
} as const, FRUTAS = ['melon', 'sandia', 'granada'] as const;
type Pieza = keyof typeof PIEZAS;
/** Palmos que se ven a cada lado del cuchillo: el ancho de la pantalla, sea la que sea. */
const IZQUIERDA = 8, DERECHA = 12.7;
/** Palmos que cuelga cada cesta, corta o larga, y lo que cuelga el pilón. Todo se mece desde la anilla de su gancho, `ANILLA` por debajo del brazo. */
const CUERDA = [3.3, 7.3] as const, CADENA = 2.9, ANILLA = 0.78;
/** Palmos del cuchillo a la hierba. */
const SUELO = 14;
/** Dónde cruza el pasador la horquilla y su tamaño; lo que se va saliendo solo mientras corre el tiempo. */
const PASADOR = { y: -1.5, talla: 1.55, sale: 2.3 };
/** En puntos de pantalla: media zona del pasador y lo que un toque puede apartarse del brazo o del pilón. */
const TOCA = 38, CERCA = 44;
/** Palmos que hay que apartarse de una muesca para dejarla: más de la mitad, que no baile entre dos. */
const SUELTA = 0.31;
/** El paso de la física, igual en todos los móviles. */
const PASO = 1 / 240;
/** Segundos desde que se suelta: hasta que se dan los puntos y hasta que se pasa solo, si se clava y si no. */
const VEREDICTO = 0.5, BIEN = 1.6, APRENDE = 2.5;
const VERDE = '#3f8a3a';
/** Velocidad con que tiene que dar en el tope para que salte la fruta, en radianes por segundo. */
const VUELCO = 0.5;
/** La gravedad en palmos, para lo que se mece y lo que rueda. */
const G = GRAVEDAD / PALMO;

type Estado = 'pone' | 'cae';
interface Colgada extends Cesta { cuerda: number; angulo: number; giro: number; vuelca: number; x: number; y: number; vx: number; vy: number; clase: Pieza; frutas: [number, number][] }
interface Suelta { x: number; y: number; vx: number; vy: number; a: number; suelo: number; clase: Pieza }

/** Las frutas de una cesta, una por kilo, apiladas de tres en tres. */
function apilar(kilos: number): [number, number][] {
  const filas = [[], [], [2], [2, 1], [3, 1], [3, 2], [3, 2, 1], [3, 3, 1], [3, 3, 2], [3, 3, 2, 1]][kilos]!;
  return filas.flatMap((n, f) => Array.from({ length: n }, (_, i): [number, number] => [(i - (n - 1) / 2) * 0.98 + (n === 3 && f % 2 ? 0.1 : 0), -0.24 - f * 0.74]));
}

let arte: Record<'piezas' | 'verdes' | 'brazo' | 'tripode' | 'paisaje', CanvasImageSource>;
export async function montar(): Promise<void> {
  const [paisaje, piezas, brazo, tripode] = await laminas(urlPaisaje, urlPiezas, urlBrazo, urlTripode) as [HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement];
  // Las mismas piezas en verde, para el pilón que enseña dónde iba.
  const verdes = document.createElement('canvas'), v = verdes.getContext('2d')!;
  verdes.width = piezas.naturalWidth; verdes.height = piezas.naturalHeight;
  v.drawImage(piezas, 0, 0);
  v.globalCompositeOperation = 'source-atop'; v.globalAlpha = 0.72; v.fillStyle = '#6fce5e';
  v.fillRect(0, 0, verdes.width, verdes.height);
  arte = { paisaje, piezas, verdes, brazo, tripode };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const programa = crearPrograma(op.semilla), jugadas: Jugada[] = [];
  const marco = montarMarco(caja, 'romana', urlPaisaje, op, PESADAS_QUE_CUENTAN, { suma: true }), { raiz, columna, letra } = marco, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!, familia = letra.slice(letra.indexOf('px') + 3);

  // ---- Medidas ----

  let w = 1, h = 1, ppp = 1, e = 1, techo = 0;
  /** `u`: puntos de pantalla por palmo. `px`, `py`: el cuchillo. */
  let u = 1, px = 0, py = 0;
  function medir(): void {
    const mide = marco.medir();
    if (!mide) return;
    ({ w, h, techo } = mide);
    ppp = Math.min(2.5, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    e = Math.max(w / PINTURA.ancho, h / PINTURA.alto);
    u = w / (IZQUIERDA + DERECHA);
    px = IZQUIERDA * u;
    // El brazo, a media pantalla, donde llega el pulgar.
    py = Math.max(techo + 5.4 * u, h * 0.52 - CAIDA * u);
  }

  // ---- Estado de la partida ----

  let estado: Estado = 'pone', t = 0, tiro = 0, puntos = 0, reloj = 0, resto = 0;
  let pesada = programa[0]!, cestas: Colgada[] = [], sueltas: Suelta[] = [], b: Balanceo = { angulo: 0, giro: 0, choque: 0 };
  /** `crudo`: lo que marca el dedo. Lo que se ve, se lee y pesa es `lugar`, ya en su muesca. `saca`: palmos que el dedo ha tirado del pasador. */
  let lugar = SALIDA, crudo = SALIDA, desde = 0, gana = 0, vaiven = 0, ultimo = 0, visto = false, volcada = false, movido = false, saca = 0, niega = 0;
  const colgante = { angulo: 0, giro: 0, x: 0, vx: 0 };

  const error = () => lugar - pesada.solucion;
  const segundos = () => tiro ? Math.min(TIEMPO, (performance.now() - desde) / 1000) : 0;
  /** Lo que el pasador se ha salido ya: el tiempo, o el dedo que tira. */
  const fuera = () => Math.max(PASADOR.sale * segundos() / TIEMPO, saca);
  /** Dónde está un punto del brazo, en palmos desde el cuchillo y con la inclinación que lleve. */
  const punto = (d: number): [number, number] => [d * Math.cos(b.angulo) - CAIDA * Math.sin(b.angulo), d * Math.sin(b.angulo) + CAIDA * Math.cos(b.angulo)];

  function cargar(): void {
    pesada = programa[tiro]!;
    let cortas = 0;
    // En el brazo corto, si son dos, una cuelga alta y la otra baja; la del pilón, siempre baja, para que él pase por encima.
    cestas = pesada.cestas.map((q, i) => ({ ...q, cuerda: CUERDA[q.lugar > 0 || cortas++ ? 1 : 0], angulo: calma ? 0 : 0.12 * Math.sign(q.lugar), giro: 0, vuelca: 0, x: q.lugar, y: CAIDA, vx: 0, vy: 0, clase: FRUTAS[(tiro + i) % 3]!, frutas: apilar(q.kilos) }));
    sueltas = [];
    b = { angulo: 0, giro: 0, choque: 0 };
    lugar = crudo = colgante.x = SALIDA;
    colgante.angulo = colgante.giro = colgante.vx = 0;
    visto = volcada = movido = false;
    agarra = null;
    estado = 'pone';
    t = resto = vaiven = saca = 0;
    desde = performance.now();
    marco.premiar('');
    marco.rotular(tiro, puntos);
  }

  function siguiente(): void {
    if (!visto) cantar();
    if (tiro === PESADAS_QUE_CUENTAN) {
      cerrar();
      op.alTerminar({ puntos, jugadas });
      return;
    }
    tiro++;
    cargar();
  }

  function soltar(): void {
    const jugada: Jugada = [Math.round(lugar * 100), Math.round(segundos() * 1000)];
    gana = valorar(pesada, jugada);
    if (tiro) {
      jugadas.push(jugada);
      puntos += gana;
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    estado = 'cae';
    t = 0;
    agarra = null;
    suena.pasador();
    suena.mimbre(0.6);
  }

  function cantar(): void {
    visto = true;
    marco.apuntar(tiro, gana);
    marco.rotular(tiro, puntos);
    if (gana) marco.premiar(`+${gana}`, X(lugar), Math.min(Y(SUELO - 1), h - 112), !error());
    if (!error()) sonidos.fanfarria(); else if (!gana) sonidos.fallo();
  }

  /** La fruta de una cesta salta con lo que esta llevaba. */
  function volcar(): void {
    volcada = true;
    for (const q of cestas) {
      const lado = Math.sign(q.x);
      for (const [fx, fy] of q.frutas) sueltas.push({ x: q.x + q.cuerda * Math.sin(-q.angulo) + fx, y: q.y + q.cuerda + fy, vx: q.vx + lado * (1 + Math.random() * 5), vy: Math.min(0, q.vy) - 4 - Math.random() * 12, a: Math.random() * 7, suelo: SUELO + Math.random() * 2.6, clase: q.clase });
      q.frutas = [];
    }
  }

  // ---- Dedo ----

  const escuchas = new AbortController(), { signal } = escuchas;
  let agarra: 'pilon' | 'pasador' | null = null, origen = 0, cambio = 0, firme: number | null = null, gastado = false;
  const alPasador = (x: number, y: number) => Math.abs(x - X(-1.55 * PASADOR.talla - fuera())) < TOCA && Math.abs(y - Y(PASADOR.y)) < TOCA;
  function llevar(a: number): void {
    crudo = limitar(a, SALIDA, PUNTA);
    if (Math.abs(crudo - lugar) < SUELTA) return;
    const ahora = performance.now();
    firme = ahora - cambio > 250 ? lugar : null;
    cambio = ahora;
    lugar = encajar(crudo);
    movido = true;
    suena.muesca();
  }
  // La última se salta con el clic, ya sin dedo: si no, ese clic caería en los botones del resultado.
  lienzo.addEventListener('click', () => { if (gastado && estado === 'cae' && t > 0.35 && tiro === PESADAS_QUE_CUENTAN) siguiente(); }, { signal });
  arrastrar(lienzo, signal, alTocar => {
    // El toque que pasa la pesada no mueve ni suelta nada en la siguiente.
    if (alTocar) { gastado = estado === 'cae'; if (gastado && t > 0.35 && tiro < PESADAS_QUE_CUENTAN) siguiente(); }
    return !signal.aborted && !gastado && estado === 'pone';
  }, {
    empezar: (x, y) => {
      despertarSonido();
      firme = null; cambio = 0;
      if (alPasador(x, y)) { agarra = 'pasador'; return; }
      agarra = 'pilon';
      // Cogido el pilón, va como estaba; tocando el brazo en otro sitio, viene al dedo.
      const cogido = Math.abs(x - X(lugar)) < Math.max(24, 1.4 * u);
      if (!cogido && x > X(0) && Math.abs(y - Y(CAIDA)) < CERCA) llevar((x - px) / u);
      origen = crudo = lugar;
    },
    llevar: dx => {
      if (agarra === 'pilon') llevar(origen + dx / u);
      else if (agarra) saca = limitar(-dx / u, 0, 1.2);
    },
    acabar: suelta => {
      const era = agarra;
      agarra = null; saca = 0;
      if (era === 'pasador') { if (suelta && movido) soltar(); else niega = 0.35; return; }
      // Al levantar el dedo se escurre un poco: que no se lleve la muesca por delante.
      if (era && firme !== null && performance.now() - cambio < 80 && Math.abs(crudo - firme) < 0.42) lugar = firme;
    },
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) despertarSonido(); }, { signal });

  // ---- Avance ----

  /** Lo que cuelga de un punto que se mueve: un péndulo empujado por su gancho. */
  function mecer(q: { angulo: number; giro: number; vx: number }, larga: number, vx: number, roce: number, dt: number, tope = 1.2): void {
    const ax = (vx - q.vx) / dt;
    q.vx = vx;
    q.giro += (-(G * Math.sin(q.angulo) + ax * Math.cos(q.angulo)) / larga - q.giro * roce) * dt;
    q.angulo = limitar(q.angulo + q.giro * dt, -tope, tope);
    if (Math.abs(q.angulo) === tope) q.giro = 0;
  }

  function dar(dt: number): void {
    if (estado === 'cae') {
      const antes = b.giro;
      b = balancear(pesada, lugar, b, dt);
      vaiven = Math.max(vaiven, Math.abs(b.giro));
      if (b.choque > 0.08) suena.tope(limitar(b.choque / 1.2));
      else if (antes * b.giro < 0 && vaiven > 0.06) { suena.chirrido(limitar(vaiven / 0.6)); suena.mimbre(limitar(vaiven)); }
      if (antes * b.giro < 0) vaiven = 0;
      if (b.choque > VUELCO && !volcada) volcar();
    }
    for (const q of cestas) {
      const [x, y] = punto(q.lugar);
      q.vy = (y - q.y) / dt;
      const vx = (x - q.x) / dt;
      q.x = x; q.y = y;
      mecer(q, q.cuerda - ANILLA, vx, 1.6, dt);
      if (volcada) q.vuelca = mezclar(q.vuelca, 0.75 * Math.sign(q.x), 1 - Math.exp(-dt * 14));
    }
    // El dedo mueve el pilón a saltos, uno por fotograma: se le suaviza el tirón.
    const x = mezclar(colgante.x, punto(lugar)[0], 1 - Math.exp(-dt * 18));
    mecer(colgante, CADENA - ANILLA, (x - colgante.x) / dt, 9, dt, 0.35);
    colgante.x = x;
    for (const f of sueltas) {
      f.vy += G * dt;
      f.x += f.vx * dt; f.y += f.vy * dt;
      f.a += f.vx / 0.5 * dt;
      if (f.y > f.suelo) {
        f.y = f.suelo;
        // Caen casi juntas: con un golpe cada poco se oyen todas.
        if (f.vy > 6 && reloj - ultimo > 0.05) { ultimo = reloj; suena.melon(limitar(f.vy / 50)); }
        f.vy = f.vy > 6 ? -f.vy * 0.36 : 0;
        f.vx *= f.vy ? 0.8 : Math.exp(-dt * 2);
      }
    }
  }

  function mover(dt: number): void {
    reloj += dt;
    t += dt;
    niega = Math.max(0, niega - dt);
    if (estado === 'pone' && tiro && segundos() >= TIEMPO) soltar();
    resto += dt;
    while (resto >= PASO) { dar(PASO); resto -= PASO; }
    if (estado !== 'cae') return;
    if (!visto && t > VEREDICTO) cantar();
    if (t > (error() ? APRENDE : BIEN)) siguiente();
  }

  // ---- Dibujo ----

  const X = (x: number) => px + x * u, Y = (y: number) => py + y * u;
  function rotulo(texto: string, x: number, y: number, tam: number, color = '#fffaf0', borde = TINTA): void {
    c.font = `800 ${tam}px ${familia}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.lineWidth = tam * 0.28; c.strokeStyle = borde; c.strokeText(texto, x, y); c.fillStyle = color; c.fillText(texto, x, y);
    c.textBaseline = 'alphabetic';
  }
  /** Los kilos, grandes, con su unidad pequeña detrás. */
  function kilos(n: number, y: number, tam: number, pinta: (texto: string, x: number, y: number, tam: number) => void): void {
    c.font = `800 ${tam}px ${familia}`;
    const a = c.measureText(String(n)).width;
    c.font = `800 ${tam * 0.55}px ${familia}`;
    const b = c.measureText('kg').width, x = -(a + b + tam * 0.08) / 2;
    pinta('kg', x + a + tam * 0.08 + b / 2, y + tam * 0.16, tam * 0.55);
    pinta(String(n), x + a / 2, y, tam);
  }
  /** Una pieza, a su tamaño, en el origen de ahora. */
  function pieza(n: Pieza, talla = 1, lamina: 'piezas' | 'verdes' = 'piezas'): void {
    const [x, y, an, al, ox, oy] = PIEZAS[n], k = u / LAMINA * talla;
    c.drawImage(n === 'brazo' || n === 'tripode' ? arte[n] : arte[lamina], x, y, an, al, -ox * k, -oy * k, an * k, al * k);
  }
  /** Dibuja en palmos corridos: el origen en (x, y) y girado. */
  function en(x: number, y: number, a: number, dibujar: () => void): void { c.save(); c.translate(X(x), Y(y)); c.rotate(a); dibujar(); c.restore(); }
  function sombra(x: number, y: number, ancho: number, fuerza: number): void {
    c.fillStyle = `rgb(58 66 24 / ${fuerza})`; c.beginPath(); c.ellipse(X(x), Y(y), ancho * u, ancho * 0.2 * u, 0, 0, 7); c.fill();
  }
  /** Soga: contorno, cuerpo y la vuelta de los cabos. */
  function soga(x0: number, y0: number, x1: number, y1: number): void {
    c.beginPath(); c.moveTo(x0 * u, y0 * u); c.lineTo(x1 * u, y1 * u);
    for (const [color, g] of [[TINTA, 0.21], ['#d2ae72', 0.12]] as const) { c.strokeStyle = color; c.lineWidth = g * u; c.stroke(); }
    c.setLineDash([0.07 * u, 0.1 * u]); c.strokeStyle = '#94713f'; c.stroke(); c.setLineDash([]);
  }

  function pintarBrazo(): void {
    const marca = visto ? pesada.solucion : lugar;
    en(0, 0, b.angulo, () => {
      pieza('brazo');
      for (let d = -6; d < PUNTA; d++) {
        if (d > -2 && d < 1) continue;
        const cuelga = cestas.some(q => q.lugar === d), y = (CAIDA - 0.94) * u, n = String(Math.abs(d));
        // Bajo la raya de los palmos grandes, nada.
        if (!cuelga) { if (!movido || Math.abs(d - marca) > 0.6) rotulo(n, d * u, y, 0.74 * u); continue; }
        c.beginPath(); c.arc(d * u, y - 0.12 * u, 0.64 * u, 0, 7); c.fillStyle = '#fff6e0'; c.fill(); c.lineWidth = 2; c.strokeStyle = TINTA; c.stroke();
        c.font = `800 ${1.05 * u}px ${familia}`; c.textAlign = 'center'; c.fillStyle = TINTA; c.fillText(n, d * u, y + 0.25 * u);
      }
    });
  }

  /** El gancho va con el brazo; lo que lleva, a plomo. */
  function colgar(x: number, y: number, a: number, dibujar: () => void): void {
    en(x, y, b.angulo, () => pieza('gancho'));
    en(x - ANILLA * Math.sin(b.angulo), y + ANILLA * Math.cos(b.angulo), a, dibujar);
  }
  function pintarCesta(q: Colgada): void {
    colgar(q.x, q.y, q.angulo, () => {
      const y = q.cuerda - ANILLA;
      c.save(); c.translate(0, y * u); c.rotate(q.vuelca); pieza('cestaDetras'); c.restore();
      const bx = 1.5 * Math.cos(q.vuelca), by = 1.5 * Math.sin(q.vuelca);
      soga(0, 0.05, -bx, y - by); soga(0, 0.05, bx, y + by);
      for (const [fx, fy] of q.frutas) { c.save(); c.translate(fx * u, (y + fy) * u); c.rotate(fx * 0.5); pieza(q.clase); c.restore(); }
      c.translate(0, y * u); c.rotate(q.vuelca); pieza('cestaDelante');
      kilos(q.kilos, 1.06 * u, 1.2 * u, (texto, x, y, tam) => { c.font = `800 ${tam}px ${familia}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = TINTA; c.fillText(texto, x, y); c.textBaseline = 'alphabetic'; });
    });
  }

  function pintarPilon(): void {
    colgar(...punto(lugar), colgante.angulo, () => {
      pieza('vastago');
      c.translate(0, (CADENA - ANILLA) * u);
      pieza('pera', talla());
      kilos(pesada.pilon, 0, 1.3 * u, (texto, x, y, tam) => rotulo(texto, x, y, tam, '#ffd766'));
    });
  }
  const talla = () => 1.08 + pesada.pilon * 0.045;

  /** Los palmos, grandes, por encima del brazo, donde el dedo no llega. */
  function pintarPalmos(d: number, color: string): void {
    const [x, y] = punto(d), texto = coma(d), tam = Math.max(28, 1.6 * u);
    c.font = `800 ${tam}px ${familia}`;
    const medio = c.measureText(texto).width / 2 + 6;
    c.lineCap = 'round';
    for (const [g, tinte] of [[7, '#fff6e0'], [3.5, color]] as const) { c.lineWidth = g; c.strokeStyle = tinte; c.beginPath(); c.moveTo(X(x), Y(y) - 0.5 * u); c.lineTo(X(x), Y(y) - 1.7 * u); c.stroke(); }
    rotulo(texto, limitar(X(x), medio, w - medio), Y(y) - 1.9 * u - tam * 0.5, tam, color, '#fff6e0');
  }

  /** Dónde iba: el pilón, en verde y a media tinta, colgado de su sitio. */
  function pintarFantasma(a: number): void {
    c.globalAlpha = a * 0.85;
    en(...punto(pesada.solucion), b.angulo, () => pieza('gancho', 1, 'verdes'));
    const [x, y] = punto(pesada.solucion);
    en(x - ANILLA * Math.sin(b.angulo), y + ANILLA * Math.cos(b.angulo), 0, () => { pieza('vastago', 1, 'verdes'); c.translate(0, (CADENA - ANILLA) * u); pieza('pera', talla(), 'verdes'); });
    c.globalAlpha = a;
    pintarPalmos(pesada.solucion, VERDE);
    c.globalAlpha = 1;
  }

  /** La cuenta, en una línea: a cada lado del igual, lo que cuelga de cada brazo. */
  function pintarCuenta(a: number): void {
    const { cestas: todas, pilon, solucion } = pesada, lado = (corto: boolean) => todas.filter(q => q.lugar < 0 === corto).map(q => `${q.kilos} × ${Math.abs(q.lugar)}`);
    const antes = `${lado(true).join(' + ')} = ${lado(false).map(q => `${q} + `).join('')}`, final = `${pilon} × ${coma(solucion)}`;
    c.font = `800 100px ${familia}`;
    const an = c.measureText(antes).width / 100, af = c.measureText(final).width / 100, tam = Math.min(30, (w - 28) / (an + af)), x = w / 2 - (an + af) * tam / 2, y = (techo + Y(-5.2)) / 2 + 4;
    c.globalAlpha = a;
    rotulo(antes, x + an * tam / 2, y, tam);
    rotulo(final, x + (an + af / 2) * tam, y, tam, '#a9ee8f');
    c.globalAlpha = 1;
  }

  /** El pasador: se va saliendo con el tiempo y, con el pilón ya movido, late. Al soltar, sale por un lado y cae a la hierba. */
  function pintarPasador(): void {
    if (estado === 'cae') {
      if (t < 1.5) en(-fuera() - 9 * t, Math.min(PASADOR.y + G / 2 * t * t, SUELO + 1), -7 * Math.min(t, 0.48), () => pieza('pasador', PASADOR.talla));
      return;
    }
    const queda = TIEMPO - segundos(), late = movido && !agarra, k = calma ? 0.5 : reloj * 1.4 % 1, prisa = queda < 5 && !calma ? 0.05 * Math.sin(reloj * 60) : 0, no = 0.18 * Math.sin(niega * 36) * niega / 0.35;
    en(-fuera() + prisa + no, PASADOR.y, 0, () => {
      const x = -1.55 * PASADOR.talla * u;
      if (late) for (const [g, tinte] of [[6, '#fff6e0'], [3, CORAL]] as const) { c.globalAlpha = 1 - k; c.lineWidth = g; c.strokeStyle = tinte; c.beginPath(); c.arc(x, 0, (1.1 + 0.9 * k) * u, 0, 7); c.stroke(); }
      c.globalAlpha = 1;
      pieza('pasador', PASADOR.talla * (late && !calma ? 1 + 0.07 * Math.max(0, Math.cos(k * 6.28)) : 1));
    });
  }

  function guia(): Guia {
    if (movido) return { de: [X(-1.55 * PASADOR.talla), Y(PASADOR.y)], frase: 'Toca el pasador rojo' };
    const y = Y(CAIDA + CADENA);
    return { de: [X(lugar), y], a: [X(lugar + 5), y], frase: 'Mueve el pilón y equilibra' };
  }

  function pintar(): void {
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.drawImage(arte.paisaje, (w - PINTURA.ancho * e) / 2, (h - PINTURA.alto * e) * 0.4, PINTURA.ancho * e, PINTURA.alto * e);
    for (const q of cestas) sombra(q.x + 0.5, SUELO + 0.5, 2, 0.2);
    sombra(colgante.x + 0.5, SUELO + 0.5, 1.3, 0.2);
    sombra(-4.8, SUELO + 0.2, 1, 0.24); sombra(6.4, SUELO + 0.3, 1, 0.24);
    en(0, 0, 0, () => { pieza('tripode'); soga(0, -4.1, 0, -3.5); pieza('horquilla'); });
    pintarBrazo();
    pintarPasador();
    // La que cuelga alta, delante: que ninguna cuerda le tape los kilos.
    for (const q of [...cestas].reverse()) pintarCesta(q);
    const ensena = visto && error() ? limitar((t - VEREDICTO) * 5) : 0;
    if (ensena) pintarFantasma(ensena);
    pintarPilon();
    for (const f of sueltas) { sombra(f.x + 0.2, f.suelo + 0.5, 0.6, 0.22); en(f.x, f.y, f.a, () => pieza(f.clase)); }
    if (movido && !ensena) pintarPalmos(lugar, CORAL);
    if (ensena) pintarCuenta(ensena);
    marco.guiar(estado === 'pone' && !tiro ? guia() : null, !tiro);
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchas.abort();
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
