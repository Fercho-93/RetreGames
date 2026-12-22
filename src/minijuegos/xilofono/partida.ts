import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { CORAL, TINTA, animar, calma, crear, elegir, laminas, limitar, mezclar, montarEscena, montarTablero, papel, poner } from '../../nucleo/escena.ts';
import { sonarEnSilencio, sonidoActivo, sonidos } from '../../nucleo/sonido.ts';
import urlCabra from './arte/cabra.webp';
import urlListon from './arte/liston.webp';
import urlMaza from './arte/maza.webp';
import urlQuiosco from './arte/quiosco.webp';
import urlTeclas from './arte/teclas.webp';
import './estilo.css';
import {
  CANCIONES_QUE_CUENTAN, ESPERA, FRECUENCIAS, NOTAS, NOTAS_POR_CANCION, POR_TRAMO, TRAMOS, TRAMOS_DE_PRUEBA,
  anotar, compasDe, crearPrograma, desliz, repasar, type Jugada, type Repaso,
} from './reglas.ts';

// La cabra canta tres notas nuevas y quien juega toca la canción entera desde el principio. Cada toque se anota con el momento en
// que cae el dedo, no con el del fotograma: el compás se mide con lo que se ha tocado de verdad.

/** Cómo está pintada la plaza, y dónde pisa la cabra. */
const PINTURA = { ancho: 1080, alto: 1920, cabraX: 540, cabraY: 1028, talla: 0.86 };
const GESTOS = { normal: 0, canta: 1, horror: 2, feliz: 3 };
/** El color de cada lámina, para las notas que salen de ella. */
const COLOR = ['#c25442', '#d38a4c', '#dbb456', '#95a45a', '#54897a', '#5b8dac', '#7d79a6', '#b96f88'];
/** Segundos: lo que se tarda en empezar, lo que la maza se levanta antes de dar, y cuándo se oye la nota buena tras un fallo. */
const ENTRADA = 0.55, ALZA = 0.16, ERA = 0.75;
/** Sin tocar, a partir de aquí la cabra mete prisa. */
const PRISA = 3;

const FRASES = {
  empieza: ['¡Orejas arriba!', '¡Escucha bien!'],
  toca: ['¡Te toca!', '¡Tú solo!', '¡Venga, ahora tú!'],
  bien: ['¡Olé!', '¡Eso suena!', '¡Bien dada!', '¡Qué oído!'],
  mal: ['¡Mis orejas!', '¡Beee… rrible!', '¡Eso es reguetón!', '¡Los vecinos, por favor!', '¡Eso no es música, es una mudanza!'],
  blanco: ['¡Que cierran la plaza!', '¿Te has dormido?'],
  prisa: ['¡Que es para hoy!', '¿Y bien?'],
  entera: ['¡Otra, otra!', '¡Al conservatorio!'],
};

const nombreDe = (n: number) => NOTAS[n]! + (n === 0 ? ' grave' : n === 7 ? ' agudo' : '');

type Estado = 'llega' | 'escucha' | 'toca' | 'bien' | 'golpe';
/** `falta`: segundos para que dé en la lámina. `hace`: los que lleva desde que dio. */
interface Maza { x: number; y: number; tx: number; ty: number; falta: number; hace: number }
interface Suelta { x: number; y: number; vx: number; vy: number; t: number; color: string; doble: boolean }

let arte: Record<'quiosco' | 'cabra' | 'teclas' | 'maza' | 'liston', HTMLImageElement>;
export async function montar(): Promise<void> {
  await montarEscena();
  const [quiosco, cabra, teclas, maza, liston] = await laminas(urlQuiosco, urlCabra, urlTeclas, urlMaza, urlListon) as [HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { quiosco, cabra, teclas, maza, liston };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const programa = crearPrograma(op.semilla), jugadas: Jugada[] = [];
  const tablero = montarTablero(caja, 'xilofono', urlQuiosco, op, CANCIONES_QUE_CUENTAN, ['Notas', 'Compás']);
  const { raiz, columna, datos, punteria, lecturas: [verNotas, verCompas], globo, premio, ayuda, letra } = tablero, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  sonarEnSilencio(true);
  const c = lienzo.getContext('2d', { alpha: false })!, familia = letra.slice(letra.indexOf('px') + 3);
  crear('', datos, 'span').textContent = 'Canción';
  const titulo = crear('', datos, 'span');

  // ---- Medidas ----

  let w = 1, h = 1, ppp = 1, e = 1, ox = 0, oy = 0;
  /** El xilófono: arriba, abajo y el ancho que toca a cada lámina. */
  let techo = 0, base = 1, paso = 1;
  function medir(): void {
    const mide = tablero.medir();
    if (!mide) return;
    ({ w, h } = mide);
    ppp = Math.min(2.5, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    e = Math.max(w / PINTURA.ancho, h / PINTURA.alto);
    ox = (w - PINTURA.ancho * e) / 2;
    oy = (h - PINTURA.alto * e) * 0.4;
    base = punteria.offsetTop - 12;
    // Con poco alto encoge, para no tapar a la cabra.
    techo = base - limitar(base - 46 - (oy + PINTURA.cabraY * e), 128, h * 0.3);
    paso = (w - 12) / 8;
  }
  const centro = (n: number) => 6 + (n + 0.5) * paso;
  /** De arriba abajo, cada lámina es más corta cuanto más aguda. */
  const largoDe = (n: number) => (base - techo) * (1 - n * 0.042);

  // ---- Estado de la partida ----

  let estado: Estado = 'llega', t = 0, tiro = 0, puntos = 0, reloj = 0;
  let cancion = programa[0]!, tramos = TRAMOS_DE_PRUEBA, vuelta = 1, sitio = 0, jugada: Jugada = [], ratos: number[] = [];
  /** El instante del último toque y lo que se lleva sin tocar. */
  let ultimo = 0, espera = 0, sonadas = 0, alzada = -1, repaso: Repaso | null = null, marcada = -1, avisado = false, ficha = 0, aviso = '', antes = 0;
  const brillo = NOTAS.map(() => 0), mazas: Maza[] = [0, 1].map(() => ({ x: 0, y: 0, tx: 0, ty: 0, falta: 0, hace: 9 }));
  let sueltas: Suelta[] = [], canta = 0, bota = 0;

  const meta = () => vuelta * POR_TRAMO;
  /** Las notas nuevas de esta vuelta y cuándo suena cada una. */
  const nuevas = () => {
    let cuando = ENTRADA;
    return Array.from({ length: POR_TRAMO }, (_, i) => { const n = meta() - POR_TRAMO + i, va = cuando; cuando += cancion.figuras[n]! * cancion.pulso; return { nota: cancion.notas[n]!, cuando: va, hasta: cuando }; });
  };

  function pasar(a: Estado): void { estado = a; t = 0; }
  function decir(texto: string): void { globo.textContent = texto; globo.classList.add('ver'); }

  function cargar(): void {
    cancion = programa[tiro]!;
    tramos = tiro ? TRAMOS : TRAMOS_DE_PRUEBA;
    vuelta = 1;
    sitio = 0;
    jugada = [];
    ratos = [];
    repaso = null;
    marcada = -1;
    titulo.textContent = '¿Cuál será?';
    premio.classList.remove('ver');
    decir(tiro === 1 ? '¡Ahora va en serio!' : elegir(FRASES.empieza));
    pasar('llega');
    tablero.rotular(tiro, puntos);
  }

  function escuchar(): void {
    sitio = sonadas = 0;
    alzada = -1;
    ratos = [];
    pasar('escucha');
  }

  function siguiente(): void {
    if (tiro === CANCIONES_QUE_CUENTAN) {
      cerrar();
      op.alTerminar({ puntos, jugadas });
      return;
    }
    tiro++;
    cargar();
  }

  /** La maza más cercana, salvo que acabe de dar en otra lámina. */
  function mazaPara(x: number): Maza {
    const [a, b] = mazas as [Maza, Maza], cerca = Math.abs(a.tx - x) <= Math.abs(b.tx - x) ? a : b, otra = cerca === a ? b : a;
    return cerca.hace < 0.3 && Math.abs(cerca.tx - x) > paso / 2 ? otra : cerca;
  }

  function sonar(n: number): void {
    brillo[n] = 1;
    canta = 0.24;
    bota = 1;
    sonidos.lamina(FRECUENCIAS[n]!);
    if (!calma) soltar(n, 1);
  }
  function soltar(n: number, cuantas: number): void {
    for (let i = 0; i < cuantas; i++) sueltas.push({ x: centro(n), y: techo + 12, vx: (Math.random() - 0.5) * 50, vy: -70 - Math.random() * 50, t: 0, color: COLOR[n]!, doble: Math.random() < 0.4 });
  }

  function tocar(n: number, x: number, y: number, cuando: number): void {
    const m = mazaPara(x);
    Object.assign(m, { x, y, tx: x, ty: y, falta: 0, hace: 0 });
    const ms = sitio ? cuando - ultimo : 0;
    ultimo = cuando;
    espera = 0;
    avisado = false;
    jugada = anotar(jugada, n, ms);
    if (sitio) ratos.push(ms);
    sonar(n);
    if (n !== cancion.notas[sitio]) { parar(); return; }
    sitio++;
    globo.classList.remove('ver');
    if (sitio < meta()) return;
    if (vuelta === tramos) { parar(); return; }
    if (tiro) op.alAvanzar({ puntos: Math.max(puntos, repasar(cancion, jugada, tramos).puntos), jugadas: [...jugadas, jugada] });
    decir(elegir(FRASES.bien));
    pasar('bien');
  }

  function parar(): void {
    repaso = repasar(cancion, jugada, tramos);
    const { fallo, puntos: gana, compas } = repaso, entera = sitio === tramos * POR_TRAMO;
    if (tiro) {
      jugadas.push(jugada);
      puntos = Math.max(puntos, gana);
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    tablero.apuntar(tiro, gana);
    tablero.rotular(tiro, puntos);
    titulo.textContent = cancion.nombre;
    antes = repaso.notas;
    decir(elegir(entera ? FRASES.entera : fallo ? FRASES.mal : FRASES.blanco));
    const peor = entera && compas < 0.95 ? desliz(cancion, ratos) : null;
    if (peor) marcada = peor.sitio;
    aviso = entera ? `${peor ? '' : '¡Entera! '}Compás al ${Math.round(compas * 100)} %${peor ? `: ${peor.corta ? 'aguanta más' : 'acorta'} la roja` : ''}` : fallo ? `Era ${nombreDe(cancion.notas[fallo.sitio]!)}, no ${nombreDe(fallo.tocada)}` : `Se acabó el tiempo: tocaba ${nombreDe(cancion.notas[sitio]!)}`;
    if (gana) {
      premio.textContent = `+${gana}`;
      premio.classList.toggle('oro', entera);
      premio.classList.add('ver');
    }
    if (entera) {
      sonidos.fanfarria();
      if (!calma) for (let n = 0; n < 8; n++) soltar(n, 3);
    } else sonidos.balido();
    pasar('golpe');
  }

  // ---- Dedos ----

  const escuchas = new AbortController(), { signal } = escuchas;
  lienzo.addEventListener('pointerdown', ev => {
    if (estado === 'golpe' && t > 1.1 && tiro < CANCIONES_QUE_CUENTAN) { siguiente(); return; }
    const caja = lienzo.getBoundingClientRect(), x = ev.clientX - caja.left, y = ev.clientY - caja.top;
    if (estado !== 'toca' || y < techo - 16 || y > base + 30) return;
    tocar(limitar(Math.floor((x - 6) / paso), 0, 7), x, limitar(y, techo + 20, base - 16), ev.timeStamp);
  }, { signal });
  // Lo que se pasa fuera de la app no cuenta para el compás.
  let fuera = 0;
  document.addEventListener('visibilitychange', () => { if (document.hidden) fuera = performance.now(); else if (fuera) { ultimo += performance.now() - fuera; fuera = 0; } }, { signal });

  // ---- Avance ----

  function mover(dt: number): void {
    reloj += dt;
    t += dt;
    if (estado === 'llega' && t > 1.1) escuchar();
    else if (estado === 'escucha') {
      const notas = nuevas(), va = notas[sonadas];
      if (t > ENTRADA && vuelta > 1) globo.classList.remove('ver');
      if (va) {
        if (alzada < sonadas && t >= va.cuando - ALZA) {
          alzada = sonadas;
          const x = centro(va.nota);
          Object.assign(mazaPara(x), { tx: x, ty: techo + (base - techo) * 0.42, falta: Math.max(0.01, va.cuando - t), hace: 9 });
        }
        if (t >= va.cuando) { sonadas++; sonar(va.nota); }
      } else if (t > Math.min(notas.at(-1)!.hasta, notas.at(-1)!.cuando + 0.45)) {
        espera = 0;
        avisado = false;
        decir(elegir(FRASES.toca));
        pasar('toca');
      }
    } else if (estado === 'toca') {
      espera += dt;
      if (espera > PRISA && !avisado) { avisado = true; decir(elegir(FRASES.prisa)); }
      if (espera >= ESPERA) parar();
    } else if (estado === 'bien' && t > 0.75) { vuelta++; escuchar(); } else if (estado === 'golpe') {
      const era = repaso!.fallo && cancion.notas[repaso!.fallo.sitio]!;
      if (era !== null && t >= ERA && t - dt < ERA) { brillo[era] = 1; sonidos.lamina(FRECUENCIAS[era]!); }
      if (t > 3.4) siguiente();
    }
    if (signal.aborted) return;

    canta = Math.max(0, canta - dt);
    bota *= Math.exp(-dt * 9);
    brillo.forEach((b, n) => { brillo[n] = b * Math.exp(-dt * 5); });
    for (const m of mazas) {
      m.hace += dt;
      if (m.falta > 0) { m.falta -= dt; if (m.falta <= 0) m.hace = 0; } else if (m.hace > 0.55) { m.tx = w * (m === mazas[0] ? 0.27 : 0.73); m.ty = base + 34; }
      const k = 1 - Math.exp(-dt * (m.falta > 0 ? 26 : 9));
      m.x = m.x ? mezclar(m.x, m.tx, k) : m.tx;
      m.y = m.y ? mezclar(m.y, m.ty, k) : m.ty;
    }
    for (const s of sueltas) { s.t += dt; s.x += (s.vx + Math.sin(s.t * 6 + s.vx) * 22) * dt; s.y += s.vy * dt; }
    sueltas = sueltas.filter(s => s.t < 1.5);
    ficha = estado === 'golpe' && t > 0.4 ? Math.min(1, ficha + dt * 4) : Math.max(0, ficha - dt * 5);
  }

  // ---- Dibujo ----

  function pintarCabra(): void {
    const k = PINTURA.talla * e, x = ox + PINTURA.cabraX * e, y = oy + PINTURA.cabraY * e, triste = estado === 'golpe' && sitio < tramos * POR_TRAMO;
    const gesto = triste ? 'horror' : estado === 'golpe' || estado === 'bien' ? 'feliz' : canta > 0 ? 'canta' : 'normal';
    const salta = calma ? 0 : gesto === 'feliz' ? Math.abs(Math.sin(t * 9)) * 26 : 0;
    c.beginPath(); c.ellipse(x + 14 * k, y - 4 * k, (104 - salta) * k, 13 * k, 0, 0, 7); c.fillStyle = 'rgb(96 58 60 / .28)'; c.fill();
    c.save();
    c.translate(x, y - salta * k);
    // Respira, lleva el compás con todo el cuerpo y, si desafinas, tiembla.
    c.rotate(calma ? 0 : triste ? Math.sin(reloj * 46) * 0.02 * Math.exp(-t) : Math.sin(reloj * 1.6) * 0.012 + (estado === 'toca' && espera > PRISA ? Math.sin(reloj * 7) * 0.03 : 0));
    c.scale(1 + bota * 0.025, 1 - bota * 0.045 + Math.sin(reloj * 2.2) * 0.006);
    c.drawImage(arte.cabra, GESTOS[gesto] * 360, 0, 360, 550, -180 * k, -536 * k, 360 * k, 550 * k);
    c.restore();
  }

  /** Una lámina con el largo que toque: los cabos no se estiran. */
  function pintarLamina(n: number, x: number, y: number, ancho: number, alto: number): void {
    const cabo = ancho * 0.75, sx = n * 120;
    c.drawImage(arte.teclas, sx, 0, 120, 90, x, y, ancho, cabo);
    c.drawImage(arte.teclas, sx, 90, 120, 340, x, y + cabo - 0.5, ancho, alto - 2 * cabo + 1);
    c.drawImage(arte.teclas, sx, 430, 120, 90, x, y + alto - cabo, ancho, cabo);
  }

  function pintarXilofono(): void {
    const medio = (techo + base) / 2, grueso = Math.max(12, (base - techo) * 0.07);
// La sombra de cada lámina sobre la hierba, en tres capas para que el borde sea blando.
    c.fillStyle = 'rgb(38 60 48 / .11)';
    for (let n = 0; n < 8; n++) for (const m of [4, 1, -2]) { const alto = largoDe(n); c.beginPath(); c.roundRect(centro(n) - paso / 2 + 7 - m, medio - alto / 2 + 11 - m, paso - 4 + 2 * m, alto + 2 * m, 8 + m); c.fill(); }
    for (const l of [-1, 1]) {
      const y0 = medio + l * largoDe(0) * 0.31, y1 = medio + l * largoDe(7) * 0.31;
      c.save(); c.translate(0, y0); c.rotate(Math.atan2(y1 - y0, w)); c.drawImage(arte.liston, 0, -grueso / 2, w, grueso); c.restore();
    }
    const era = estado === 'golpe' && repaso!.fallo ? cancion.notas[repaso!.fallo.sitio]! : -1, tocada = estado === 'golpe' && repaso!.fallo ? repaso!.fallo.tocada : -1;
    for (let n = 0; n < 8; n++) {
      const b = brillo[n]!, alto = largoDe(n), ancho = paso - 4, x = centro(n) - ancho / 2, y = medio - alto / 2 + b * 3;
      pintarLamina(n, x, y, ancho, alto);
      if (b > 0.03) {
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = b * 0.3;
        pintarLamina(n, x, y, ancho, alto);
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      }
      // Mientras canta la cabra las demás se apagan un poco: se ve cuál suena.
      const vela = estado === 'escucha' || estado === 'llega' ? 0.24 * (1 - b) : estado === 'golpe' && n !== era && n !== tocada ? 0.34 : 0;
      if (vela) { c.beginPath(); c.roundRect(x + 1, y + 1, ancho - 2, alto - 2, ancho * 0.16); c.fillStyle = `rgb(74 56 60 / ${vela})`; c.fill(); }
      const aro = n === era && t > ERA ? 0.65 + 0.35 * Math.sin(t * 9) : b;
      if (aro > 0.05) { c.beginPath(); c.roundRect(x + 1, y + 1, ancho - 2, alto - 3, ancho * 0.16); c.lineWidth = 3.5; c.strokeStyle = `rgb(255 247 222 / ${aro})`; c.stroke(); }
      c.font = `800 ${Math.min(19, paso * 0.4)}px ${familia}`;
      c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 4;
      c.strokeStyle = TINTA; c.fillStyle = '#fffaf0';
      const ty = y + alto - ancho * 0.75 - 6, nombre = NOTAS[n]! + (n === 7 ? '′' : '');
      c.strokeText(nombre, centro(n), ty); c.fillText(nombre, centro(n), ty);
      if (n === tocada) {
        const r = ancho * 0.24, cy = y + alto * 0.45;
        c.lineCap = 'round';
        for (const [g, color] of [[9, '#fffaf0'], [5, '#a83224']] as const) { c.lineWidth = g; c.strokeStyle = color; c.beginPath(); c.moveTo(centro(n) - r, cy - r); c.lineTo(centro(n) + r, cy + r); c.moveTo(centro(n) + r, cy - r); c.lineTo(centro(n) - r, cy + r); c.stroke(); }
      }
    }
  }

  function pintarMazas(): void {
    mazas.forEach((m, i) => {
      // Se levanta antes de dar y rebota después.
      const alza = m.falta > 0 ? Math.sin(limitar(m.falta / ALZA) * Math.PI) : m.hace < 0.55 ? Math.sin(limitar(m.hace / 0.55) * Math.PI) * 0.75 : 0, k = w * 0.00092 * (1 + alza * 0.16);
      if (m.falta <= 0 && m.hace < 0.5) { c.beginPath(); c.ellipse(m.x + alza * 8, m.y + 4 + alza * 6, 40 * k, 30 * k, 0, 0, 7); c.fillStyle = 'rgb(60 40 50 / .25)'; c.fill(); }
      c.save();
      c.translate(m.x, m.y - alza * (base - techo) * 0.2);
      c.rotate(i ? -0.3 : 0.3);
      c.drawImage(arte.maza, -60 * k, -60 * k, 120 * k, 620 * k);
      c.restore();
    });
  }

  /** Lo que queda por tocar, de tres en tres: llenas las tocadas, en hueco las de esta vuelta, un punto las que aún no han sonado. */
  function pintarTira(): void {
    const ancho = Math.min(w - 28, tramos * 52 + 28), alto = 34, grupo = (ancho - 28) / tramos, suena = estado === 'escucha' ? meta() - POR_TRAMO + sonadas - 1 : -1;
    c.save();
    c.translate((w - ancho) / 2, techo - alto - 8);
    papel(c, ancho, alto);
    for (let i = 0; i < tramos * POR_TRAMO; i++) {
      const g = Math.floor(i / POR_TRAMO), x = 14 + (g + 0.5) * grupo + (i % POR_TRAMO - 1) * Math.min(14, grupo * 0.29), y = alto / 2;
      if (g && i % POR_TRAMO === 0) { c.fillStyle = 'rgb(74 56 44 / .22)'; c.fillRect(14 + g * grupo - 0.75, 9, 1.5, alto - 18); }
      const mal = estado === 'golpe' && i === sitio, hecha = estado === 'toca' || estado === 'golpe' ? i < sitio : estado === 'bien' && i < meta();
      c.beginPath(); c.arc(x, y, i === suena ? 6.2 : hecha || i < meta() ? 4.6 : 1.8, 0, 7);
      if (mal || i === suena) { c.fillStyle = CORAL; c.fill(); } else if (hecha || i >= meta()) { c.fillStyle = hecha ? TINTA : 'rgb(74 56 44 / .4)'; c.fill(); } else { c.lineWidth = 1.7; c.strokeStyle = 'rgb(74 56 44 / .6)'; c.stroke(); }
    }
    // El tiempo que queda, cuando empieza a apretar.
    if (estado === 'toca' && espera > PRISA) { c.fillStyle = 'rgb(74 56 44 / .2)'; c.fillRect(12, alto - 9, ancho - 24, 5); c.fillStyle = CORAL; c.fillRect(12, alto - 9, (ancho - 24) * (1 - (espera - PRISA) / (ESPERA - PRISA)), 5); }
    c.restore();
  }

  function pintarSueltas(): void {
    for (const s of sueltas) {
      const f = limitar((1.5 - s.t) * 2) * limitar(s.t * 8), k = w / 390;
      c.save();
      c.globalAlpha = f; c.translate(s.x, s.y); c.scale(k, k); c.rotate(Math.sin(s.t * 5 + s.vx) * 0.2);
      for (const [color, g] of [['#fff6dc', 3.4], [s.color, 0]] as const) {
        c.fillStyle = c.strokeStyle = color; c.lineWidth = 3 + g; c.lineCap = c.lineJoin = 'round';
        c.beginPath(); c.moveTo(6, 0); c.lineTo(6, -21);
        if (s.doble) { c.lineTo(20, -24); c.lineTo(20, -3); } else c.lineTo(14, -14);
        c.stroke();
        for (const dx of s.doble ? [0, 14] : [0]) { c.beginPath(); c.ellipse(1 + dx, dx ? -2 : 1, 6.4 + g / 2, 4.8 + g / 2, -0.35, 0, 7); c.fill(); }
      }
      c.restore();
    }
  }

  /** La canción en su pentagrama, hasta donde se ha llegado: en rojo la que se tocó y en hueco la que era. */
  function pintarFicha(): void {
    const ancho = Math.min(w - 24, 330), alto = 112, linea = 7, suelo = 84, Y = (n: number) => suelo + linea - n * linea / 2, columnaDe = (i: number) => 40 + (i + 0.5) * (ancho - 62) / NOTAS_POR_CANCION;
    const { fallo } = repaso!;
    c.save();
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.translate((w - ancho) / 2, punteria.offsetTop + punteria.offsetHeight - alto);
    c.globalAlpha = ficha * 0.98;
    papel(c, ancho, alto);
    c.fillStyle = c.strokeStyle = TINTA;
    c.font = letra; c.textAlign = 'center';
    c.fillText(aviso, ancho / 2, 24, ancho - 24);
    c.lineWidth = 1; c.globalAlpha *= 0.5;
    for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(14, suelo - i * linea); c.lineTo(ancho - 14, suelo - i * linea); c.stroke(); }
    c.globalAlpha = ficha;
    // Clave de sol, de un trazo.
    c.lineWidth = 1.8; c.lineCap = 'round';
    c.beginPath(); c.moveTo(24, suelo - 7); c.bezierCurveTo(17, suelo - 9, 18, suelo - 17, 25, suelo - 15); c.bezierCurveTo(34, suelo - 12, 31, suelo + 1, 23, suelo); c.bezierCurveTo(11, suelo - 2, 13, suelo - 16, 22, suelo - 24); c.bezierCurveTo(30, suelo - 32, 28, suelo - 42, 25, suelo - 40); c.bezierCurveTo(20, suelo - 36, 26, suelo - 8, 27, suelo + 6); c.bezierCurveTo(27, suelo + 12, 20, suelo + 11, 20, suelo + 7); c.stroke();
    const nota = (i: number, n: number, color: string, hueca: boolean, corre = 0) => {
      const x = columnaDe(i) + corre, y = Y(n), arriba = n < 6 ? -1 : 1;
      c.strokeStyle = c.fillStyle = color; c.lineWidth = 1.5;
      if (n === 0) { c.beginPath(); c.moveTo(x - 7, y); c.lineTo(x + 7, y); c.stroke(); }
      c.beginPath(); c.moveTo(x - arriba * 3.6, y); c.lineTo(x - arriba * 3.6, y + arriba * 19); c.stroke();
      c.beginPath(); c.ellipse(x, y, 4.3, 3.2, -0.35, 0, 7);
      if (hueca) { c.fillStyle = '#fbeccb'; c.fill(); c.stroke(); } else c.fill();
    };
    const llega = fallo ? fallo.sitio : sitio;
    for (let i = 0; i < llega; i++) nota(i, cancion.notas[i]!, i === marcada ? '#c0432f' : TINTA, false);
    if (llega < tramos * POR_TRAMO) nota(llega, cancion.notas[llega]!, TINTA, true);
    if (fallo) nota(fallo.sitio, fallo.tocada, '#c0432f', false, 11);
    c.restore();
  }

  function pintar(): void {
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.drawImage(arte.quiosco, ox, oy, PINTURA.ancho * e, PINTURA.alto * e);
    pintarCabra();
    pintarXilofono();
    pintarMazas();
    pintarTira();
    pintarSueltas();
    if (repaso && ficha > 0 && estado === 'golpe') pintarFicha();

    // Rótulos que siguen al dibujo.
    columna.classList.toggle('mandos', estado !== 'golpe');
    columna.classList.toggle('ensena', !tiro && estado !== 'golpe');
    poner(verNotas.valor, `${sitio} de ${estado === 'bien' ? meta() : Math.max(sitio, meta())}`);
    poner(verNotas.antes, antes ? `antes ${antes}` : ' ');
    poner(verCompas.valor, ratos.length > 1 ? `${Math.round(compasDe(cancion, ratos) * 100)} %` : '—');
    poner(verCompas.antes, ' ');
    poner(ayuda, estado === 'toca' ? vuelta > 1 ? 'Tócalas todas, desde el principio' : 'Repítelas en las láminas' : estado === 'escucha' && vuelta > 1 ? 'Tres notas nuevas' : sonidoActivo() ? 'Escucha las tres notas' : 'Sin sonido: fíjate en las láminas');
    const arriba = op.marca ? 218 : 182, gx = ox + (PINTURA.cabraX + 96) * e, gy = oy + (PINTURA.cabraY - 330) * e;
    globo.style.left = `${limitar(gx, 12, w - 146)}px`;
    globo.style.top = `${Math.max(gy, arriba + 40)}px`;
    premio.style.left = `${w * 0.2}px`;
    premio.style.top = `${techo - 124}px`;
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchas.abort();
    sonarEnSilencio(false);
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
