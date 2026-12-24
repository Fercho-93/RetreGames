import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import {
  CORAL, TINTA, animar, arrastrar, calma, coma, crear, laminas, limitar, mezclar, montarEscena, montarTablero, papel, poner,
} from '../../nucleo/escena.ts';
import urlPaisaje from './arte/paisaje.webp';
import urlBotella from './arte/botella.webp';
import urlVaso from './arte/vaso.webp';
import './estilo.css';
import {
  ALTURA, BOTELLA, CULIN, CULINES, GUARDIA, HUECO, PASO, POR_BORDE, POR_CANTIDAD, RECORRIDO, TIEMPO, VASO,
  acabada, brisaEn, crearCondiciones, echar, grueso, guardia, nivel, radioDe, valorar,
  type Gota, type Jugada,
} from './reglas.ts';
import { crearChorro, sonar } from './sonidos.ts';

// Un pulgar inclina la botella y el otro lleva el vaso. El chorro que se ve son las porciones con las que se cuenta.
// Botella, vaso y distancias de lado van a la misma escala; solo la altura de la caída está encogida, para que quepan los dos.

/** Grados por punto de dedo y metros de vaso por punto de dedo. */
const GRADOS = 0.05, AVANCE = 0.0006;
/** Menos que esto no es un culín: se ha escapado, y se vuelve a empezar. */
const GOTEO = 3;
const LADEO = VASO.ladeo * Math.PI / 180, SEN = Math.sin(LADEO), COS = Math.cos(LADEO);
/** Del centro del culo del vaso a su borde bajo, en metros, y hacia dónde va la pared desde ese borde. */
const LABIO = { x: VASO.boca * COS + VASO.alto * SEN, y: VASO.alto * COS - VASO.boca * SEN };
/** Lo que se va a la izquierda la pared alta por cada metro que sube. */
const PARED_IZDA = ((VASO.boca - VASO.base) * COS + VASO.alto * SEN) / ((VASO.boca - VASO.base) * SEN + VASO.alto * COS);
const PARED = (LABIO.y + VASO.base * SEN) / (LABIO.x - VASO.base * COS);
/** Puntos por metro en las láminas, y dónde cae en ellas el labio de la botella y el centro del culo del vaso. */
const LAMINA = 3600, EN_BOTELLA = { x: 1110, y: 180 }, EN_VASO = { x: 200, y: 460 };

type Estado = 'lista' | 'echa' | 'golpe' | 'cambia';
interface Mota { x: number; y: number; vx: number; vy: number; t: number; dura: number; r: number; color: string }

let arte: Record<'campo' | 'botella' | 'vaso', HTMLImageElement>;
export async function montar(): Promise<void> {
  await montarEscena();
  const [campo, botella, vaso] = await laminas(urlPaisaje, urlBotella, urlVaso) as [HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { campo, botella, vaso };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const condiciones = crearCondiciones(op.semilla), jugadas: Jugada[] = [], chorro = crearChorro();
  const tablero = montarTablero(caja, 'sidra', urlPaisaje, op, CULINES, ['', ''], true);
  const { raiz, columna, datos, premio, ayuda, letra } = tablero, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!;
  crear('', datos, 'span').textContent = 'Brisa';
  const veleta = crear('veleta', datos, 'span'), soplo = crear('soplo', datos, 'span');
  const mandoBotella = tablero.mando('izquierda', 'Botella'), mandoVaso = tablero.mando('vaso', 'Vaso');

  // ---- Medidas ----

  let w = 1, h = 1, ppp = 1, S = 1, bx = 0, boca = 0, borde = 0;
  function medir(): void {
    const mide = tablero.medir();
    if (!mide) return;
    ({ w, h } = mide);
    ppp = Math.min(3, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    // Con el móvil tumbado manda la altura.
    S = Math.min(w / 390, h / 560) * 1100;
    bx = w * 0.32;
    boca = Math.max(h * 0.255, op.marca ? 214 : 190);
    borde = Math.max(boca + 40, Math.min(h * 0.7, h - 110 - S * 0.098));
  }
  const X = (m: number) => bx + m * S, Y = (m: number) => mezclar(boca, borde, m / ALTURA);

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, tiro = 0, puntos = 0;
  /** Pasos que lleva la partida: el reloj de la brisa y de la cuenta. */
  let pasos = 0, resto = 0;
  let mano = echar(condiciones, 0), base = guardia(condiciones.culines[0]!.queda);
  /** Lo que pide el dedo de la botella, en grados sobre la guardia. Sin dedo, nada. */
  let inclina = 0, agarrada = false, vaso = 0.15, corte = 0, marca = 0, volando = 0;
  let ficha = 0, espuma = 0, roto = 0, avisos: string[] = [], motas: Mota[] = [], onda = 0, borboton = 0;
  /** Lo último que cae, mientras siga cayendo, y lo que va de lado por cada punto que baja en la pantalla. */
  let cae: { x: number; ancho: number; rompe: number; ml: number } | null = null, sesgo = 0;
  const petalos = Array.from({ length: 7 }, () => ({ x: Math.random(), y: 0.12 + Math.random() * 0.5, lejos: 0.25 + Math.random() * 0.35, fase: Math.random() * 7 }));

  const culin = () => condiciones.culines[tiro]!, aire = () => brisaEn(condiciones, culin(), pasos * PASO);
  function pasar(a: Estado): void { estado = a; t = 0; }

  function cargar(): void {
    mano = echar(condiciones, tiro);
    base = guardia(culin().queda);
    corte = espuma = roto = 0;
    cae = null;
    premio.classList.remove('ver');
    tablero.rotular(tiro, puntos);
  }

  function siguiente(): void {
    if (tiro === CULINES) {
      cerrar();
      op.alTerminar({ puntos, jugadas });
      return;
    }
    pasar('cambia');
    sonar.vaso();
  }

  /** Qué ha pasado y lo que más puntos ha costado, con el número que hay que cambiar. */
  function explicar(): string[] {
    const { e } = mano, { cantidad, borde: suyo } = valorar(e), sobra = Math.round(e.dentro - CULIN), fuera = Math.round(e.sale - e.dentro);
    const dicho = `${Math.round(e.dentro)} ml · rompió el ${Math.round(100 * e.roto / Math.max(1, e.sale))} %`;
    const lejos = Math.round((e.hondo / e.sale) * 1000 - 4);
    if (fuera > 12 && sobra < 5) return [dicho, `${fuera} ml fuera: lleva el vaso ${Math.abs(lejos) || 1} mm a la ${lejos < 0 ? 'dcha.' : 'izda.'}`];
    if (POR_BORDE - suyo > POR_CANTIDAD - cantidad + 3) {
      if (lejos > 3) return [dicho, `Cayó adentro: vaso ${lejos} mm a la izda.`];
      return [dicho, 'Se movió mucho: chorro más parejo'];
    }
    if ((e.i - e.desde) * PASO > TIEMPO && sobra < 0) return [dicho, `Faltaron ${-sobra} ml: inclina un poco más`];
    if (Math.abs(sobra) < 2) return [dicho, 'Un culín clavado'];
    return [dicho, `${sobra > 0 ? 'Te pasaste' : 'Te faltaron'} ${Math.abs(sobra)} ml: corta cuando falten ${Math.round(volando)}`];
  }

  function parar(): void {
    const { puntos: gana } = valorar(mano.e);
    if (tiro) {
      puntos += gana;
      jugadas.push(mano.jugada());
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    agarrada = false;
    inclina = 0;
    cae = null;
    avisos = explicar();
    marca = corte > GOTEO ? corte : 0;
    tablero.apuntar(tiro, gana);
    tablero.rotular(tiro, puntos);
    premio.textContent = `+${gana}`;
    premio.classList.toggle('oro', gana >= 90);
    if (gana) premio.classList.add('ver');
    sonar.resultado(gana);
    pasar('golpe');
  }

  // ---- Dedos ----

  const escuchar = new AbortController(), { signal } = escuchar;
  const seMueve = () => estado !== 'golpe';
  /** Un toque tras el culín pasa ya al siguiente. */
  const puede = (alTocar: boolean) => {
    if (alTocar && estado === 'golpe' && t > 0.5 && tiro < CULINES) siguiente();
    return true;
  };
  let antes = 0;
  // Todo lo que no es la botella mueve el vaso, así el dedo se pone donde no tape.
  arrastrar(lienzo, signal, puede, {
    empezar: () => { antes = 0; },
    llevar: dx => { if (seMueve()) vaso = limitar(vaso + (dx - antes) * AVANCE, RECORRIDO.menos, RECORRIDO.mas); antes = dx; },
  });
  let fino = GRADOS;
  arrastrar(mandoBotella.zona, signal, puede, {
    empezar: (_, y) => {
      // Si empieza muy abajo queda poco sitio: lo mismo en menos recorrido.
      fino = GRADOS * 170 / limitar(raiz.getBoundingClientRect().bottom - 20 - y, 90, 170);
      agarrada = seMueve();
      inclina = 0;
    },
    llevar: (_, dy) => { if (agarrada) inclina = Math.max(0, dy * fino); },
    acabar: () => { if (agarrada) soltar(); },
  });
  function soltar(): void {
    agarrada = false;
    inclina = 0;
    if (estado === 'echa') mano.e.corta = true;
  }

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
    if (!corte && e.corta) { corte = Math.max(0.01, e.dentro); volando = e.gotas.reduce((s, g) => s + g.ml, 0); }
    if (e.cae?.i === e.i - 1) {
      const { x, ml, rompe } = e.cae;
      cae = { x, ml, rompe, ancho: grueso({ caudal: ml / PASO, vx: 0.4, vy: 5.2 } as Gota) };
      const ultima = e.gotas[0];
      if (ultima) sesgo = ultima.vx / ultima.vy * S * ALTURA / (borde - boca);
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
    if (estado === 'golpe' && t > 2.8) siguiente();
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
    ficha = estado === 'golpe' ? Math.min(1, ficha + dt * 5) : Math.max(0, ficha - dt * 6);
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
    // La raya del culín y, más corta, por dónde iba al cortar el de antes.
    const raya = (ml: number, color: string, ancho: number) => { const y = oy - nivel(ml) * S; c.strokeStyle = color; c.lineWidth = ancho; c.beginPath(); c.moveTo(ox - 0.1 * S, y); c.lineTo(ox + 0.15 * S, y); c.stroke(); };
    c.setLineDash([5, 4]);
    raya(CULIN, 'rgb(74 56 44 / .75)', 3.4); raya(CULIN, '#fffaf0', 1.8);
    c.setLineDash([]);
    c.restore();
    pintarCaida(true);
    c.save();
    c.translate(ox, oy); c.rotate(LADEO);
    c.drawImage(arte.vaso, -EN_VASO.x * k, -EN_VASO.y * k, arte.vaso.width * k, arte.vaso.height * k);
    c.restore();
    if (marca && estado !== 'golpe') {
      const y = nivel(marca) * S, x = ox - VASO.base * COS * S - (y - VASO.base * SEN * S) * PARED_IZDA;
      c.fillStyle = CORAL; c.strokeStyle = TINTA; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(x - 1, oy - y); c.lineTo(x - 11, oy - y - 5); c.lineTo(x - 11, oy - y + 5); c.closePath(); c.fill(); c.stroke();
    }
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

  /** Los puntos por partes: lo que hay en el vaso y lo que ha roto. */
  function pintarFicha(): void {
    const { cantidad, borde: suyo } = valorar(mano.e), ancho = 288, alto = 110;
    c.save();
    c.translate((w - ancho) / 2, mezclar(boca, borde, 0.5) - alto / 2 + (1 - ficha) * 14);
    c.globalAlpha = ficha * 0.97;
    papel(c, ancho, alto);
    c.font = letra;
    c.textBaseline = 'middle';
    ([['Cantidad', cantidad, POR_CANTIDAD, '#eab53e'], ['Al borde', suyo, POR_BORDE, '#4b92cc']] as const).forEach(([rotulo, n, de, color], i) => {
      const y = 64 + i * 24, largo = 118 * de / POR_CANTIDAD;
      c.fillStyle = TINTA; c.textAlign = 'left'; c.fillText(rotulo, 22, y);
      c.beginPath(); c.roundRect(92, y - 6, largo, 12, 6); c.fillStyle = 'rgb(74 56 44 / .18)'; c.fill();
      c.beginPath(); c.roundRect(92, y - 6, Math.max(6, largo * n / de * Math.min(1, t * 2)), 12, 6); c.fillStyle = color; c.fill();
      c.fillStyle = TINTA; c.fillText(`${Math.round(n)} de ${de}`, 100 + largo, y);
    });
    c.textAlign = 'center';
    avisos.forEach((frase, i) => { c.fillStyle = i ? '#a8412c' : TINTA; c.fillText(frase, ancho / 2, 22 + i * 18, ancho - 28); });
    c.restore();
  }

  function pintar(): void {
    const e = Math.max(w / 1080, h / 1920);
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.drawImage(arte.campo, (w - 1080 * e) / 2, (h - 1920 * e) * 0.4, 1080 * e, 1920 * e);
    pintarPetalos();
    // Al cambiar, el vaso se va por la derecha y vuelve limpio desde abajo; la botella, por la izquierda.
    const sale = estado === 'cambia' ? limitar(t / 0.24) : 0, entra = estado === 'cambia' && t > 0.24 ? 1 - limitar((t - 0.24) / 0.26) : 0, fuera = entra || !sale ? 0 : sale ** 2;
    pintarCaida(false);
    pintarVaso(fuera, entra ** 2);
    pintarChorro();
    pintarBotella(entra ? entra ** 2 : fuera);
    for (const m of motas) { c.globalAlpha = Math.min(1, (1 - m.t / m.dura) * 2); c.beginPath(); c.arc(m.x, m.y, m.r, 0, 7); c.fillStyle = m.color; c.fill(); }
    c.globalAlpha = 1;
    if (ficha > 0 && avisos.length) pintarFicha();

    // Rótulos que siguen al dibujo.
    const va = aire(), { e: echada } = mano;
    columna.classList.toggle('mandos', seMueve());
    columna.classList.toggle('ensena', !tiro && seMueve());
    columna.classList.toggle('echando', estado === 'echa');
    veleta.classList.toggle('izda', va < 0);
    veleta.style.opacity = String(limitar(Math.abs(va) * 2.5, 0.15));
    poner(soplo, `${coma(Math.abs(va), 1)} m/s`);
    mandoBotella.pomo.style.top = mandoBotella.relleno.style.height = `${limitar(inclina / fino / mandoBotella.carril.clientHeight) * 100}%`;
    mandoBotella.previo.style.top = `${GUARDIA / GRADOS / mandoBotella.carril.clientHeight * 100}%`;
    poner(mandoBotella.valor, `${Math.round(echada.caudal)} ml/s`);
    mandoVaso.pomo.style.left = `${(vaso - RECORRIDO.menos) / (RECORRIDO.mas - RECORRIDO.menos) * 100}%`;
    poner(ayuda, echada.corta ? 'Lo del aire también cae' : estado !== 'echa' ? 'Con un pulgar, baja la botella' : echada.dentro < 45 ? 'El otro, que rompa en el borde' : 'Suelta antes de llegar a la raya');
    if (estado === 'golpe') { premio.style.left = `${limitar(X(vaso) - 0.04 * S, 60, w - 60)}px`; premio.style.top = `${borde - 62}px`; }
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
