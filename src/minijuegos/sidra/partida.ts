import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { animar, arrastrar, calma, laminas, limitar, mezclar, montarMarco, type Guia } from '../../nucleo/escena.ts';
import urlPaisaje from './arte/paisaje.webp';
import urlBotella from './arte/botella.webp';
import urlVaso from './arte/vaso.webp';
import './estilo.css';
import {
  ALTURA, BOTELLA, CULIN, CULINES, GUARDIA, HUECO, PASO, RECORRIDO, TIEMPO, VASO,
  acabada, brisaEn, crearCondiciones, echar, grueso, guardia, nivel, radioDe, repartir, valorar,
  type Gota, type Jugada,
} from './reglas.ts';
import { crearChorro, sonar } from './sonidos.ts';

// Un dedo en cualquier sitio: hacia abajo inclina la botella, de lado lleva el vaso, y al soltar se corta. El chorro que se ve son las porciones con las que se cuenta.
// Botella, vaso y distancias de lado van a la misma escala; solo la altura de la caída está encogida, para que quepan los dos.

/** Los primeros puntos de dedo llevan la botella hasta un chorro que ya sirve; desde ahí, grados por punto, para dosificar. */
const LLEGA = 25, ABRE = GUARDIA + 4.5, FINO = 0.05;
/** Metros de vaso por punto de dedo, y los puntos de lado que no cuentan: bajar el dedo no mueve el vaso. */
const AVANCE = 0.0006, HOLGURA = 7;
/** Menos que esto no es un culín: se ha escapado, y se vuelve a empezar. */
const GOTEO = 12;
const LADEO = VASO.ladeo * Math.PI / 180, SEN = Math.sin(LADEO), COS = Math.cos(LADEO);
/** Del centro del culo del vaso a su borde bajo, en metros, y hacia dónde va la pared desde ese borde. */
const LABIO = { x: VASO.boca * COS + VASO.alto * SEN, y: VASO.alto * COS - VASO.boca * SEN };
const PARED = (LABIO.y + VASO.base * SEN) / (LABIO.x - VASO.base * COS);
/** Puntos por metro en las láminas, y dónde cae en ellas el labio de la botella y el centro del culo del vaso. */
const LAMINA = 3600, EN_BOTELLA = { x: 1110, y: 180 }, EN_VASO = { x: 200, y: 460 };

type Estado = 'lista' | 'echa' | 'golpe' | 'cambia';
interface Mota { x: number; y: number; vx: number; vy: number; t: number; dura: number; r: number; color: string }

/** Lo que se ha ido a la hierba, por centímetros. */
type Charcos = Map<number, number>;

let arte: Record<'campo' | 'botella' | 'vaso', HTMLImageElement>;
export async function montar(): Promise<void> {
  const [campo, botella, vaso] = await laminas(urlPaisaje, urlBotella, urlVaso) as [HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { campo, botella, vaso };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const condiciones = crearCondiciones(op.semilla), jugadas: Jugada[] = [], chorro = crearChorro();
  const marco = montarMarco(caja, 'sidra', urlPaisaje, op, CULINES, { suma: true });
  const { raiz, columna } = marco, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!;

  // ---- Medidas ----

  let w = 1, h = 1, pie = 1, ppp = 1, S = 1, bx = 0, boca = 0, borde = 0;
  function medir(): void {
    const mide = marco.medir();
    if (!mide) return;
    ({ w, h, pie } = mide);
    ppp = Math.min(3, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    // Con el móvil tumbado manda la altura.
    S = Math.min(w / 390, h / 560) * 1100;
    bx = w * 0.32;
    // El vaso, por encima de donde anda el pulgar.
    boca = Math.max(h * 0.255, mide.techo + 90);
    borde = Math.max(boca + 40, Math.min(h * 0.64, pie - 40 - S * 0.098));
  }
  const X = (m: number) => bx + m * S, Y = (m: number) => mezclar(boca, borde, m / ALTURA);

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, tiro = 0, puntos = 0;
  /** Pasos que lleva la partida: el reloj de la brisa y de la cuenta. */
  let pasos = 0, resto = 0;
  let mano = echar(condiciones, 0), base = guardia(condiciones.culines[0]!.queda);
  /** Lo que pide el dedo de la botella, en grados sobre la guardia. Sin dedo, nada. */
  let inclina = 0, agarrada = false, vaso = 0.15, marca = 0, espuma = 0, roto = 0, motas: Mota[] = [], onda = 0, borboton = 0;
  let charcos: Charcos = new Map(), viejos: Charcos = new Map();
  /** Lo último que cae, mientras siga cayendo, y lo que va de lado por cada punto que baja en la pantalla. */
  let cae: { x: number; ancho: number; rompe: number; ml: number } | null = null, sesgo = 0;
  const petalos = Array.from({ length: 9 }, () => ({ x: Math.random(), y: 0.12 + Math.random() * 0.5, lejos: 0.35 + Math.random() * 0.45, fase: Math.random() * 7 }));

  const culin = () => condiciones.culines[tiro]!, aire = () => brisaEn(condiciones, culin(), pasos * PASO);
  function pasar(a: Estado): void { estado = a; t = 0; }

  function cargar(): void {
    mano = echar(condiciones, tiro);
    base = guardia(culin().queda);
    espuma = roto = 0;
    cae = null;
    viejos = charcos;
    charcos = new Map();
    marco.rotular(tiro, puntos);
  }

  function siguiente(): void {
    marco.premiar('');
    if (tiro === CULINES) {
      cerrar();
      op.alTerminar({ puntos, jugadas });
      return;
    }
    pasar('cambia');
    sonar.vaso();
  }

  function parar(): void {
    const { e } = mano, { puntos: gana } = valorar(e);
    if (tiro) {
      puntos += gana;
      jugadas.push(mano.jugada());
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    agarrada = false;
    inclina = 0;
    cae = null;
    marca = e.dentro;
    marco.apuntar(tiro, gana);
    marco.rotular(tiro, puntos);
    if (gana) marco.premiar(`+${gana}`, X(vaso) - 0.045 * S, borde - 0.115 * S, gana >= 85);
    sonar.resultado(gana);
    pasar('golpe');
  }

  // ---- Dedo ----

  const escuchar = new AbortController(), { signal } = escuchar;
  /** Dónde estaba el vaso al poner el dedo, lo que se le descuenta de lado, y los grados por punto. */
  let desde = 0, holgura = 0, fino = FINO;
  arrastrar(lienzo, signal, alTocar => {
    if (estado !== 'golpe') return !signal.aborted;
    // El toque que pasa al siguiente no echa.
    if (alTocar && t > 0.35) siguiente();
    return false;
  }, {
    deNuevas: true,
    empezar: (_, y) => {
      agarrada = true;
      inclina = holgura = 0;
      desde = vaso;
      // Si empieza muy abajo queda poco sitio: lo mismo en menos recorrido.
      fino = FINO * 90 / limitar(h - 20 - LLEGA - y, 45, 90);
    },
    llevar: (dx, dy) => {
      if (!agarrada) return;
      inclina = Math.max(0, dy < LLEGA ? ABRE * dy / LLEGA : ABRE + (dy - LLEGA) * fino);
      if (!holgura && Math.abs(dx) > HOLGURA) holgura = Math.sign(dx) * HOLGURA;
      if (holgura) vaso = limitar(desde + (dx - holgura) * AVANCE, RECORRIDO.menos, RECORRIDO.mas);
    },
    acabar: () => {
      if (agarrada && estado === 'echa') mano.e.corta = true;
      agarrada = false;
      inclina = 0;
    },
  });

  // ---- Avance ----

  function salpicar(x: number, y: number, cuantas: number, fuerza: number, color: string): void {
    for (let i = 0; i < cuantas; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = fuerza * (0.4 + Math.random());
      motas.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, dura: 0.28 + Math.random() * 0.2, r: 0.7 + Math.random() * 1.5, color });
    }
  }
  /** Dónde da lo que cae, en la pantalla: en la pared del vaso, en la sidra que ya hay o en la hierba. */
  function golpea(x: number): { x: number; y: number; en: 'pared' | 'sidra' | 'hierba' } {
    const adentro = vaso - x, en = (baja: number, en: 'pared' | 'sidra' | 'hierba') => ({ x: X(x + baja * sesgo), y: borde + baja * S, en });
    if (adentro <= 0 || adentro >= HUECO) return en(0.098, 'hierba');
    const pared = adentro / (1 / PARED + sesgo), sidra = LABIO.y - nivel(mano.e.dentro);
    return pared < sidra ? en(pared, 'pared') : en(sidra, 'sidra');
  }

  function andar(): void {
    mano.andar(pasos, vaso, base + inclina);
    const { e } = mano;
    if (estado === 'lista') { if (e.sale) { pasar('echa'); sonar.corcho(); } return; }
    if (e.cae?.i === e.i - 1) {
      const { x, ml, rompe } = e.cae;
      cae = { x, ml, rompe, ancho: grueso({ caudal: ml / PASO, vx: 0.4, vy: 5.2 } as Gota) };
      const ultima = e.gotas[0];
      if (ultima) sesgo = ultima.vx / ultima.vy * S * ALTURA / (borde - boca);
      const fuera = ml * (1 - repartir(vaso - x, cae.ancho).entra), donde = Math.round((x + 0.098 * sesgo) * 100);
      if (fuera) charcos.set(donde, (charcos.get(donde) ?? 0) + fuera);
      onda += ml;
      if (onda > (calma ? 6 : 1.4)) {
        onda = 0;
        const { x: da, y, en } = golpea(x);
        if (en === 'hierba') salpicar(da, y, 3, 60, '#f3cf6b');
        else if (en === 'pared') salpicar(da, y, rompe > 0.4 ? 6 : 3, 40 + 70 * rompe, rompe > 0.4 ? '#fff8e6' : '#f3cf6b');
        else salpicar(da, y, 2, 45, '#f3cf6b');
      }
    } else if (!e.cae || e.i - e.cae.i > 4) cae = null;
    const late = Math.sin(e.fase);
    if (e.lleno > 0.62 && late > 0.9 && borboton <= 0.9) sonar.gluglu(e.lleno);
    borboton = late;
    if (!acabada(e)) return;
    if (e.sale < GOTEO) { cargar(); pasar('lista'); } else parar();
  }

  function mover(dt: number): void {
    t += dt;
    resto += dt;
    while (resto >= PASO) {
      resto -= PASO;
      if (estado === 'lista' || estado === 'echa') andar();
      pasos++;
    }
    if (estado === 'golpe' && t > (valorar(mano.e).puntos ? 1.2 : 1.6)) siguiente();
    if (signal.aborted) return;
    if (estado === 'cambia') {
      if (t > 0.24 && mano.e.sale) { tiro++; cargar(); sonar.corcho(); }
      if (t > 0.5) pasar('lista');
    }
    const { e } = mano;
    espuma = Math.min(16, espuma * Math.exp(-dt / 1.1) + (e.roto - roto) * 0.3);
    roto = e.roto;
    for (const m of motas) { m.t += dt; m.vy += 520 * dt; m.x += m.vx * dt; m.y += m.vy * dt; }
    motas = motas.filter(m => m.t < m.dura);
    const va = aire();
    for (const p of petalos) {
      p.fase += dt * 2.4;
      p.x += va * S * p.lejos * dt / w;
      p.y += (14 + 6 * Math.sin(p.fase)) * p.lejos * dt * 2 / h;
      if (p.y > 0.66) p.y = 0.1;
      p.x = (p.x + 1.1) % 1.2 - 0.1;
    }
    const q = cae && !signal.aborted ? limitar(cae.ml / PASO / 30, 0, 1.3) : 0;
    chorro.poner(q, cae?.rompe ?? 0, cae ? golpea(cae.x).en : 'hierba', e.dentro / CULIN);
  }

  // ---- Dibujo ----

  const recorrer = (puntos: [number, number][]) => { c.beginPath(); puntos.forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); };
  const DENTRO: [number, number][] = Array.from({ length: 30 }, (_, i) => i / 29 * BOTELLA.largo).map(s => [-s, radioDe(s)]);
  const BOTELLIN = [...DENTRO, ...DENTRO.map(([s, r]): [number, number] => [s, -r]).reverse()];

  function pintarBotella(va: number): void {
    const { e } = mano, a = e.grados * Math.PI / 180, k = S / LAMINA;
    c.save();
    c.translate(bx - va * w * 0.55, boca);
    c.rotate(a);
    c.save();
    recorrer(BOTELLIN.map(([x, y]) => [x * S, (y - BOTELLA.boca) * S]));
    c.fillStyle = 'rgb(150 184 110 / .45)'; c.fill();
    c.clip();
    c.rotate(-a);
    c.fillStyle = '#8f8a1e'; c.fillRect(-0.4 * S, -e.asoma * S, 0.5 * S, 0.4 * S);
    c.fillStyle = 'rgb(255 244 190 / .55)'; c.fillRect(-0.4 * S, -e.asoma * S, 0.5 * S, 1.4);
    c.restore();
    c.drawImage(arte.botella, -EN_BOTELLA.x * k, -EN_BOTELLA.y * k, arte.botella.width * k, arte.botella.height * k);
    c.restore();
  }

  /** El chorro, de porción en porción. */
  function pintarChorro(): void {
    const { gotas } = mano.e;
    c.lineCap = 'round';
    for (const [mas, color, corre] of [[2.2, '#a8701a', 0], [0, '#f0b93a', 0], [-0.62, '#ffe9a0', -0.16]] as const) {
      c.strokeStyle = color;
      for (let i = 0; i < gotas.length; i++) {
        const g = gotas[i]!, b = gotas[i + 1], ancho = grueso(g) * S, sigue = b && b.i - g.i === 1;
        if (mas < 0 && ancho < 3.4) continue;
        c.lineWidth = mas < 0 ? ancho * 0.3 : Math.max(1.8, ancho) + mas;
        const x = X(g.x) + corre * ancho, y = Y(g.y);
        c.beginPath(); c.moveTo(x, y);
        c.lineTo(sigue ? X(b.x) + corre * ancho : x + 0.01, sigue ? Y(b.y) : y);
        c.stroke();
      }
    }
  }
  /** Lo último de la caída, del borde del vaso para abajo. */
  function pintarCaida(dentro: boolean): void {
    if (!cae) return;
    const { x, y, en } = golpea(cae.x), ultima = mano.e.gotas[0], ancho = Math.max(1.8, cae.ancho * S);
    if (dentro === (en === 'hierba')) return;
    for (const [mas, color] of [[2.2, '#a8701a'], [0, '#f0b93a']] as const) { c.strokeStyle = color; c.lineWidth = ancho + mas; c.beginPath(); if (ultima && ultima.y > ALTURA - 0.06) c.moveTo(X(ultima.x), Y(ultima.y)); c.lineTo(X(cae!.x), borde); c.lineTo(x, y); c.stroke(); }
    if (en === 'pared') {
      // Resbala por el vidrio hasta la sidra.
      const abajo = borde + (LABIO.y - nivel(mano.e.dentro)) * S;
      c.strokeStyle = 'rgb(240 185 58 / .75)'; c.lineWidth = ancho * 1.6;
      c.beginPath(); c.moveTo(x, y); c.lineTo(X(vaso) - (abajo - borde) / PARED, abajo); c.stroke();
    }
    if (cae.rompe > 0.05) { c.fillStyle = `rgb(255 248 226 / ${0.5 + 0.5 * cae.rompe})`; c.beginPath(); for (let i = 0; i < 5; i++) { const a = pasos * 0.9 + i * 2.1, r = ancho * cae.rompe; c.moveTo(x, y); c.arc(x + Math.cos(a) * r * 0.9, y - Math.abs(Math.sin(a * 1.7)) * r * 0.9, ancho * 0.45 + r * 0.35, 0, 7); } c.fill(); }
  }

  /** Lo derramado, en la hierba: lo de ahora y, más tenue, lo de la vez anterior. */
  function pintarCharcos(): void {
    for (const [cuales, tinte] of [[viejos, 'rgb(150 98 20 / .2)'], [charcos, 'rgb(170 110 20 / .55)']] as const) {
      c.fillStyle = tinte;
      c.beginPath();
      for (const [x, ml] of cuales) { const r = Math.min(26, 3 + Math.sqrt(ml) * 3.2), y = borde + 0.1 * S; c.moveTo(X(x / 100) + r, y); c.ellipse(X(x / 100), y, r, r * 0.3, 0, 0, 7); }
      c.fill();
    }
  }

  function pintarVaso(va: number, sube: number): void {
    const { e } = mano, k = S / LAMINA, ox = X(vaso) - LABIO.x * S + va * w * 0.7, oy = borde + LABIO.y * S + sube * h * 0.4, alto = nivel(Math.max(0.01, e.dentro)) * S;
    c.beginPath(); c.ellipse(ox + 0.02 * S, borde + 0.1 * S + sube * h * 0.4, 0.045 * S, 0.008 * S, 0, 0, 7); c.fillStyle = 'rgb(60 60 30 / .22)'; c.fill();
    const dentro = () => { c.translate(ox, oy); c.rotate(LADEO); recorrer([[-VASO.base * S, 0], [-VASO.boca * S, -VASO.alto * S], [VASO.boca * S, -VASO.alto * S], [VASO.base * S, 0]]); c.rotate(-LADEO); c.translate(-ox, -oy); };
    c.save();
    dentro();
    c.fillStyle = 'rgb(255 255 250 / .2)'; c.fill();
    c.clip();
    if (e.dentro > 0.5) {
      const y = oy - alto;
      c.fillStyle = '#eeb63c'; c.fillRect(ox - 0.1 * S, y, 0.25 * S, 0.2 * S);
      c.fillStyle = 'rgb(255 236 160 / .55)'; c.fillRect(ox - 0.1 * S, y, 0.25 * S, 2.5);
      // La espuma sube al romper y se va enseguida.
      if (espuma > 0.4) {
        const alta = espuma * S / 1000;
        c.fillStyle = '#fff4d6'; c.beginPath(); c.rect(ox - 0.1 * S, y - alta * 0.7, 0.25 * S, alta);
        for (let i = 0; i < 26; i++) { const bx2 = ox + (i / 25 - 0.4) * 0.2 * S; c.moveTo(bx2, y - alta * 0.7); c.arc(bx2, y - alta * (0.6 + 0.35 * Math.sin(i * 2.4 + pasos * 0.02)), 1.4 + alta * 0.35, 0, 7); }
        c.fill();
      }
    }
    // Hasta dónde llegó el de antes, tenue, y la raya del culín.
    const raya = (ml: number, color: string, ancho: number) => { const y = oy - nivel(ml) * S; c.strokeStyle = color; c.lineWidth = ancho; c.beginPath(); c.moveTo(ox - 0.1 * S, y); c.lineTo(ox + 0.15 * S, y); c.stroke(); };
    if (marca && estado !== 'golpe') raya(marca, 'rgb(217 103 76 / .5)', 3);
    raya(CULIN, 'rgb(74 56 44 / .8)', 7); raya(CULIN, '#fffaf0', 4);
    c.restore();
    pintarCaida(true);
    c.save();
    c.translate(ox, oy); c.rotate(LADEO);
    c.drawImage(arte.vaso, -EN_VASO.x * k, -EN_VASO.y * k, arte.vaso.width * k, arte.vaso.height * k);
    c.restore();
  }

  function pintarPetalos(): void {
    for (const p of petalos) {
      c.save();
      c.translate(p.x * w, p.y * h);
      c.rotate(p.fase * 0.7);
      c.beginPath(); c.ellipse(0, 0, 9 * p.lejos, 5.5 * p.lejos * (0.4 + 0.6 * Math.abs(Math.sin(p.fase))), 0, 0, 7);
      c.fillStyle = '#fff3ee'; c.fill(); c.lineWidth = 0.8; c.strokeStyle = 'rgb(200 120 120 / .55)'; c.stroke();
      c.restore();
    }
  }

  function pintar(): void {
    const e = Math.max(w / 1080, h / 1920);
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.drawImage(arte.campo, (w - 1080 * e) / 2, (h - 1920 * e) * 0.4, 1080 * e, 1920 * e);
    pintarPetalos();
    pintarCharcos();
    // Al cambiar, el vaso se va por la derecha y vuelve limpio desde abajo; la botella, por la izquierda.
    const sale = estado === 'cambia' ? limitar(t / 0.24) : 0, entra = estado === 'cambia' && t > 0.24 ? 1 - limitar((t - 0.24) / 0.26) : 0, fuera = entra || !sale ? 0 : sale ** 2;
    pintarCaida(false);
    pintarVaso(fuera, entra ** 2);
    pintarChorro();
    pintarBotella(entra ? entra ** 2 : fuera);
    for (const m of motas) { c.globalAlpha = Math.min(1, (1 - m.t / m.dura) * 2); c.beginPath(); c.arc(m.x, m.y, m.r, 0, 7); c.fillStyle = m.color; c.fill(); }
    c.globalAlpha = 1;
    const { e: echada } = mano;
    marco.barra(estado === 'echa' && !echada.corta ? 1 - (echada.i - echada.desde) * PASO / TIEMPO : null);
    marco.guiar(estado === 'lista' ? guia() : null, !tiro);
  }

  /** La mano baja por donde llega el pulgar, sin tapar el vaso. */
  function guia(): Guia {
    const y = pie - 125;
    return { de: [w * 0.4, y], a: [w * 0.4, y + 75], frase: 'Mantén hasta la raya' };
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
