import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { CORAL, TINTA, animar, arrastrar, calma, crear, laminas, limitar, mezclar, montarEscena, montarMarco, type Guia } from '../../nucleo/escena.ts';
import { despertarSonido, sonidos } from '../../nucleo/sonido.ts';
import urlEncinas from './arte/encinas.webp';
import urlFrente from './arte/frente.webp';
import urlNube from './arte/nube.webp';
import urlPaisaje from './arte/paisaje.webp';
import urlRoca from './arte/roca.webp';
import './estilo.css';
import { AIRE, LADO, MONTE, cargarRoca, esculpir } from './monte.ts';
import {
  ANCHO, CLARO, COLUMNAS, PASE, PASO, SIERRAS_QUE_CUENTAN, TECHO, TIEMPO, completar, crearPrograma, peor, valorar, type Fallo,
} from './reglas.ts';
import { crearSonidos } from './sonidos.ts';

// Un claro entre nubes recorre la sierra y luego se dibuja de memoria encima de la nube, en el mismo sitio y a la misma escala.
// Al levantar el dedo con la línea entera, la roca sube hasta ella y se da por acabada; la buena sale encima, a rayas.

/** Cómo está pintado el paisaje: `base` es la altura cero de la sierra y `frente`, donde empieza la lámina de los pinos. */
const PINTURA = { ancho: 1080, alto: 1920, base: 1560, frente: 1440 };
/** La nube, en metros: cuánto sobresalen sus copos del borde y lo que sube por encima de la sierra. */
const NUBE = { ancho: 1500, alto: 860, copos: 110, sube: 110 };
/** Segundos: con todo tapado, lo que tarda en irse la nube, cuándo está entera la línea buena y cuándo se pasa. Desde `SALTA`, con un toque. */
const LLEGA = 0.5, SE_VA = 0.6, LISTO = 1, FIN = 2.5, SALTA = 0.35;
/** Segundos que tarda la roca en subir, con el dedo levantado y dibujada esta parte de la sierra. Volver a tocar la para. */
const CUAJA = 1.3, ENTERA = 0.95;
/** Puntos de pantalla: lo que la línea sale por encima de la yema, para que el dedo no la tape, y lo que rueda un toque sin dibujar. */
const ALZA = 46, ROCE = 3;

type Estado = 'llega' | 'mira' | 'dibuja' | 'fin';

let fondo: HTMLImageElement, frente: HTMLImageElement, nube: HTMLImageElement;
export async function montar(): Promise<void> {
  await montarEscena();
  const [a, b, c, roca, encinas] = await laminas(urlPaisaje, urlFrente, urlNube, urlRoca, urlEncinas) as [HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement];
  fondo = a; frente = b; nube = c;
  cargarRoca(roca, encinas);
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const programa = crearPrograma(op.semilla), jugadas: number[][] = [], suena = crearSonidos();
  const marco = montarMarco(caja, 'perfil', urlPaisaje, op, SIERRAS_QUE_CUENTAN, { suma: true }), { raiz, columna } = marco, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!, mirala = crear('frase', columna, 'p');
  mirala.textContent = 'Mírala bien';

  // ---- Medidas ----

  /** `e`: puntos por punto pintado. `m`: puntos por metro. `x0`, `y0`: dónde cae el cero de la sierra. */
  let w = 1, h = 1, ppp = 1, e = 1, ox = 0, oy = 0, m = 1, x0 = 0, y0 = 0;
  function medir(): void {
    const mide = marco.medir();
    if (!mide) return;
    ({ w, h } = mide);
    ppp = Math.min(3, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    e = Math.max(w / PINTURA.ancho, h / PINTURA.alto);
    ox = (w - PINTURA.ancho * e) / 2;
    oy = (h - PINTURA.alto * e) * 0.8;
    m = w / MONTE.ancho;
    x0 = LADO * m;
    y0 = oy + PINTURA.base * e;
  }

  // ---- Estado de la partida ----

  let estado: Estado = 'llega', desde = 0, t = 0, tiro = 0, puntos = 0, gana = 0;
  let sierra = programa[0]!, dibujo: (number | null)[] = [], hecho = false, fallo: Fallo | null = null, buena: HTMLCanvasElement, mia: HTMLCanvasElement | null = null, mostrado = false;
  /** Desde cuándo sube la roca, o cero, y por dónde va, de 0 a 1. `cumbre`: lo más alto del dibujo, en metros. */
  let cierra = 0, cuaja = 0, cumbre = 0;
  /** Dónde está el dedo que dibuja, en la pantalla, y lo que ha corrido desde el fotograma anterior. */
  let dedo: { x: number; y: number } | null = null, corrido = 0;

  /** El reloj es el de verdad: salir de la app no lo para, ni sirve para mirar más rato. */
  const ahora = () => performance.now() / 1000;
  function pasar(a: Estado): void { estado = a; desde = ahora(); t = 0; }
  function cargar(): void {
    sierra = programa[tiro]!;
    dibujo = Array(COLUMNAS).fill(null);
    hecho = mostrado = false;
    mia = fallo = null;
    cierra = cuaja = 0;
    buena = esculpir(sierra.linea);
    marco.premiar('');
    marco.rotular(tiro, puntos);
    pasar('llega');
  }

  /** El dibujo se hace montaña. */
  function tallar(): number[] {
    const linea = completar(dibujo);
    mia = linea.length ? esculpir(linea) : null;
    cumbre = Math.max(0, ...linea);
    return linea;
  }

  function terminar(): void {
    const linea = cierra ? completar(dibujo) : tallar();
    gana = valorar(sierra.linea, linea);
    if (tiro) {
      jugadas.push(linea);
      puntos += gana;
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    fallo = linea.length ? peor(sierra, linea) : null;
    dedo = null;
    marco.apuntar(tiro, gana);
    marco.rotular(tiro, puntos);
    pasar('fin');
    if (mia) suena.monte(0.3);
  }

  function mostrar(): void {
    mostrado = true;
    if (gana) marco.premiar(`+${gana}`, w / 2, Y(TECHO) - 90,gana >= 85);
    if (gana >= 85) sonidos.fanfarria(); else if (!gana) sonidos.fallo();
  }

  function siguiente(): void {
    if (tiro === SIERRAS_QUE_CUENTAN) {
      cerrar();
      op.alTerminar({ puntos, jugadas });
      return;
    }
    tiro++;
    cargar();
  }

  // ---- Dedo ----

  const escuchas = new AbortController(), { signal } = escuchas;
  /** De la yema a la sierra: columna, con decimales, y altura en metros. */
  const punta = (p: { x: number; y: number }) => ({ k: limitar((p.x - x0) / m, 0, ANCHO) / PASO, y: limitar((y0 - p.y + ALZA) / m, 0, TECHO) });
  /** Cambia las columnas por las que pasa la punta, y la más cercana a donde queda. */
  function trazar(a: { k: number; y: number }, b: { k: number; y: number }): void {
    for (let i = Math.ceil(Math.min(a.k, b.k)); i <= Math.max(a.k, b.k); i++) dibujo[i] = Math.round(mezclar(a.y, b.y, a.k === b.k ? 1 : (i - a.k) / (b.k - a.k)));
    dibujo[Math.round(b.k)] = Math.round(b.y);
    hecho = true;
  }
  let quieto = true;
  // Se puede dejar el dedo puesto antes de que toque dibujar.
  arrastrar(lienzo, signal, alTocar => {
    if (alTocar && estado === 'fin' && t > SALTA) siguiente();
    return !signal.aborted && estado !== 'fin';
  }, {
    empezar: (x, y) => { dedo = { x, y }; quieto = true; cierra = 0; },
    llevar: (dx, dy, x, y) => {
      const va = { x, y };
      if (!dedo || quieto && Math.hypot(dx, dy) < ROCE) return;
      if (estado === 'dibuja' && !quieto) trazar(punta(dedo), punta(va));
      quieto = false;
      corrido += Math.hypot(va.x - dedo.x, va.y - dedo.y);
      dedo = va;
    },
    acabar: suelta => {
      dedo = null;
      if (!suelta || estado !== 'dibuja' || dibujo.filter(y => y !== null).length < COLUMNAS * ENTERA) return;
      tallar();
      cierra = ahora();
      cuaja = 0;
    },
  });
  columna.addEventListener('pointerup', despertarSonido, { signal });

  // ---- Avance ----

  function mover(dt: number): void {
    t = ahora() - desde;
    if (estado === 'llega' && t > LLEGA) pasar('mira');
    else if (estado === 'mira' && t > PASE) pasar('dibuja');
    // En la de prueba no hay prisa.
    else if (estado === 'dibuja' && (tiro && t > TIEMPO || cierra && ahora() - cierra > CUAJA)) terminar();
    else if (estado === 'fin') { if (!mostrado && t > SE_VA) mostrar(); if (t > FIN) { siguiente(); if (signal.aborted) return; } }
    cuaja = limitar(cierra && estado === 'dibuja' ? (ahora() - cierra) / CUAJA : cuaja + (estado === 'fin' ? 4 : -6) * dt);
    // La racha que cruza la sierra y el soplido que se lleva la nube.
    suena.viento(estado === 'mira' ? 0.8 * Math.sin(Math.PI * limitar(t / PASE)) ** 0.5 : estado === 'fin' ? 1.3 * Math.sin(Math.PI * limitar(t / SE_VA)) : 0);
    suena.lapiz(estado === 'dibuja' && dt ? corrido / dt : 0);
    corrido = 0;
  }

  // ---- Dibujo ----

  const X = (metros: number) => x0 + metros * m, Y = (metros: number) => y0 - metros * m;
  const monte = (l: HTMLCanvasElement) => { c.drawImage(l, 0, Y(TECHO + AIRE), MONTE.ancho * m, MONTE.alto * m); };
  /** La tuya, con la roca subiendo desde el valle hasta la línea. */
  function pintarMia(): void {
    if (!mia || !cuaja) return;
    const y = Y(cumbre * cuaja) - 4;
    c.save();
    c.beginPath(); c.rect(0, y, w, h - y); c.clip();
    monte(mia);
    c.restore();
  }
  /** Una nube con el borde de copos en el metro `x`. Tapa desde ahí hacia la izquierda, o hacia la derecha si va del revés. */
  function correr(x: number, reves: boolean): void {
    c.save();
    c.translate(X(x), Y(TECHO + NUBE.sube));
    if (reves) c.scale(-1, 1);
    c.drawImage(nube, (NUBE.copos - NUBE.ancho) * m, 0, NUBE.ancho * m, NUBE.alto * m);
    c.restore();
  }
  const FUERA = LADO + NUBE.copos + 10;

  function pintarLinea(): void {
    if (!hecho) return;
    const linea = completar(dibujo), pasos: [boolean, Path2D][] = [[false, new Path2D()], [true, new Path2D()]];
    // Lo que falta se une a rayas: así va a contar.
    for (let i = 1; i < COLUMNAS; i++) {
      const p = pasos[+(dibujo[i] === null || dibujo[i - 1] === null)]![1];
      if (i === 1 || (dibujo[i - 2] === null || dibujo[i - 1] === null) !== (dibujo[i] === null || dibujo[i - 1] === null)) p.moveTo(X((i - 1) * PASO), Y(linea[i - 1]!));
      p.lineTo(X(i * PASO), Y(linea[i]!));
    }
    c.lineJoin = c.lineCap = 'round';
    for (const [falta, p] of pasos) {
      c.setLineDash(falta ? [1, 8] : []);
      c.globalAlpha = falta ? 0.55 : 1;
      c.lineWidth = falta ? 3 : 4.5; c.strokeStyle = TINTA; c.stroke(p);
    }
    c.setLineDash([]); c.globalAlpha = 1;
  }

  /** La yema, el hilo y la punta, que es donde sale la línea. */
  function pintarPunta(): void {
    if (!dedo || estado !== 'dibuja') return;
    const p = punta(dedo), x = X(p.k * PASO), y = Y(p.y);
    c.lineCap = 'round';
    for (const [grueso, color] of [[5, '#fff6e0'], [2, TINTA]] as const) { c.lineWidth = grueso; c.strokeStyle = color; c.beginPath(); c.moveTo(dedo.x, dedo.y); c.lineTo(x, y + 9); c.stroke(); }
    c.beginPath(); c.arc(x, y, 7, 0, 7); c.fillStyle = CORAL; c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#fff6e0'; c.stroke();
  }

  /** La línea buena, a rayas, y una flecha donde más se ha ido la tuya: de donde era a donde está. */
  function pintarFallo(): void {
    const k = calma ? 1 : limitar((t - SALTA) / (LISTO - SALTA)), claro = 'rgb(255 246 224 / .95)';
    if (k <= 0) return;
    c.lineJoin = c.lineCap = 'round';
    c.beginPath(); sierra.linea.forEach((y, i) => { if (i <= k * COLUMNAS) c.lineTo(X(i * PASO), Y(y)); });
    c.setLineDash([8, 8]); c.lineWidth = 6; c.strokeStyle = claro; c.stroke(); c.lineWidth = 3.2; c.strokeStyle = CORAL; c.stroke(); c.setLineDash([]);
    c.globalAlpha = limitar((t - LISTO) * 5);
    if (fallo) {
      const { era, es, tipo } = fallo, de = { x: X(era.x), y: Y(era.y) }, a = tipo === 'lado' ? { x: X(es.x), y: de.y } : { x: de.x, y: Y(es.y) }, largo = Math.hypot(a.x - de.x, a.y - de.y);
      if (largo > 12) {
        const ux = (a.x - de.x) / largo, uy = (a.y - de.y) / largo;
        c.beginPath(); c.moveTo(de.x, de.y); c.lineTo(a.x, a.y);
        for (const s of [-1, 1]) { c.moveTo(a.x, a.y); c.lineTo(a.x - ux * 11 + uy * 9 * s, a.y - uy * 11 - ux * 9 * s); }
        c.lineWidth = 9; c.strokeStyle = claro; c.stroke(); c.lineWidth = 4.5; c.strokeStyle = CORAL; c.stroke();
      }
    }
    c.globalAlpha = 1;
  }

  function pintar(): void {
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.drawImage(fondo, ox, oy, PINTURA.ancho * e, PINTURA.alto * e);
    if (estado === 'mira') monte(buena);
    if (estado === 'llega') correr(-FUERA, true);
    else if (estado === 'mira') {
      const centro = mezclar(-FUERA - CLARO / 2, ANCHO + FUERA + CLARO / 2, limitar(t / PASE));
      correr(centro - CLARO / 2, false);
      correr(centro + CLARO / 2, true);
    } else if (estado === 'dibuja') correr(ANCHO + FUERA, false);
    else if (t < SE_VA) correr(mezclar(ANCHO + FUERA, -FUERA, (t / SE_VA) ** 1.6), false);
    pintarMia();
    if (estado === 'fin') pintarFallo();
    c.drawImage(frente, ox, oy + PINTURA.frente * e, PINTURA.ancho * e, (PINTURA.alto - PINTURA.frente) * e);
    if (estado === 'dibuja') { pintarLinea(); pintarPunta(); }

    marco.barra(estado === 'dibuja' && tiro ? 1 - t / TIEMPO : null);
    marco.guiar(estado === 'dibuja' && !cierra ? guia() : null, true);
    mirala.classList.toggle('ver', !tiro && (estado === 'llega' || estado === 'mira'));
  }

  /** La mano sale en cuanto se va la montaña: es la señal de que toca dibujar. Con algo ya dibujado, señala el hueco más grande. */
  function guia(): Guia {
    if (!hecho) return { de: [X(0), Y(130) + ALZA], a: [X(ANCHO), Y(330) + ALZA], ...!tiro && { frase: 'Ahora dibújala' } };
    let a = 0, b = 0;
    for (let i = 0, k = 0; i <= COLUMNAS; i++) if (i === COLUMNAS || dibujo[i] !== null) { if (i - k > b - a) { a = k; b = i; } k = i + 1; }
    const linea = completar(dibujo), en = (i: number): [number, number] => [X(i * PASO), Y(linea[i]!) + ALZA];
    return { de: en(Math.max(0, a - 1)), a: en(Math.min(COLUMNAS - 1, b)), ...!tiro && !dedo && { frase: 'Llega de lado a lado' } };
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchas.abort();
    suena.cerrar();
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
