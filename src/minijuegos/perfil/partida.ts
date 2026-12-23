import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { CORAL, TINTA, animar, arrastrar, calma, coma, crear, laminas, limitar, mezclar, montarEscena, montarTablero, poner } from '../../nucleo/escena.ts';
import { despertarSonido, sonidos } from '../../nucleo/sonido.ts';
import urlEncinas from './arte/encinas.webp';
import urlFrente from './arte/frente.webp';
import urlNube from './arte/nube.webp';
import urlPaisaje from './arte/paisaje.webp';
import urlRoca from './arte/roca.webp';
import './estilo.css';
import { AIRE, LADO, MONTE, cargarRoca, esculpir } from './monte.ts';
import {
  AGUJAS, ANCHO, CLARO, COLUMNAS, PASE, PASO, SIERRAS_QUE_CUENTAN, TECHO, TIEMPO, completar, crearPrograma, distancia, peor, valorar, type Fallo,
} from './reglas.ts';
import { crearSonidos } from './sonidos.ts';

// Un claro entre nubes recorre la sierra y luego se dibuja de memoria encima de la nube, en el mismo sitio y a la misma escala.
// Al terminar, el dibujo se vuelve montaña y la buena asoma detrás, aguja sobre aguja.

/** Cómo está pintado el paisaje: `base` es la altura cero de la sierra y `frente`, donde empieza la lámina de los pinos. */
const PINTURA = { ancho: 1080, alto: 1920, base: 1560, frente: 1440 };
/** La nube, en metros: cuánto sobresalen sus copos del borde y lo que sube por encima de la sierra. */
const NUBE = { ancho: 1500, alto: 860, copos: 110, sube: 110 };
/** Segundos: con todo tapado, lo que tarda en irse la nube y cuándo sube la sierra buena. */
const LLEGA = 1, SE_VA = 0.75, SUBE = 0.65, LISTO = 1.35;
/** Puntos de pantalla: lo que la línea sale por encima de la yema, para que el dedo no la tape, y lo que rueda un toque sin dibujar. */
const ALZA = 46, ROCE = 3;
const ORDINAL = ['primera', 'segunda', 'tercera', 'cuarta', 'quinta', 'sexta', 'séptima'];

type Estado = 'llega' | 'mira' | 'dibuja' | 'fin';

let fondo: HTMLImageElement, frente: HTMLImageElement, nube: HTMLImageElement;
export async function montar(): Promise<void> {
  await montarEscena();
  const [a, b, c, roca, encinas] = await laminas(urlPaisaje, urlFrente, urlNube, urlRoca, urlEncinas) as [HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement];
  fondo = a; frente = b; nube = c;
  cargarRoca(roca, encinas);
}

/** Qué ha fallado más, cuánto y hacia dónde. */
function explicar({ tipo, aguja, metros, veces }: Fallo): string {
  const cual = ORDINAL[aguja - 1], m = Math.round(Math.abs(metros) / 10) * 10, mas = metros > 0;
  if (tipo === 'falta') return `Te has comido la ${cual} aguja`;
  if (tipo === 'sobra') return 'Te has inventado una aguja';
  if (m < 30) return '¡La has calcado!';
  if (tipo === 'lado') return `La ${cual}, ${m} m a la ${mas ? 'derecha' : 'izquierda'}`;
  if (tipo === 'collado') return `Hueco ${aguja}: ${m} m ${mas ? 'menos' : 'más'} hondo`;
  return veces > 1.8 ? `La ${cual}, el doble de alta` : veces < 0.58 ? `La ${cual}, la mitad de alta` : `A la ${cual} le ${mas ? 'sobran' : 'faltan'} ${m} m`;
}

/** De ella se dice lo que parece. */
const parecido = (n: number) => n >= 85 ? 'De postal' : n >= 65 ? 'Son hermanas' : n >= 40 ? 'Son primas lejanas' : n >= 15 ? 'Eso es una huevera' : 'Eso es un flan';

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const programa = crearPrograma(op.semilla), jugadas: number[][] = [], suena = crearSonidos();
  const tablero = montarTablero(caja, 'perfil', urlPaisaje, op, SIERRAS_QUE_CUENTAN, ['', ''], true);
  const { raiz, columna, datos, premio, ayuda, letra } = tablero, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!;
  const verAgujas = crear('', datos, 'span'), verTiempo = crear('', datos, 'span'), ficha = crear('ficha retal', columna), verFallo = crear('', ficha, 'strong'), verMedia = crear('', ficha, 'span');
  const boton = crear('boton principal', columna, 'button') as HTMLButtonElement;
  boton.type = 'button';
  boton.onclick = () => { if (estado === 'dibuja') terminar(); else if (estado === 'fin') siguiente(); };

  // ---- Medidas ----

  /** `e`: puntos por punto pintado. `m`: puntos por metro. `x0`, `y0`: dónde cae el cero de la sierra. `alza`: lo que sube la buena al comparar. */
  let w = 1, h = 1, ppp = 1, e = 1, ox = 0, oy = 0, m = 1, x0 = 0, y0 = 0, alza = 0;
  function medir(): void {
    const mide = tablero.medir();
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
    const arriba = datos.parentElement!;
    alza = Math.max(0, Math.min(TECHO * m * 1.2, y0 - TECHO * m - arriba.offsetTop - arriba.offsetHeight - 26));
  }

  // ---- Estado de la partida ----

  let estado: Estado = 'llega', desde = 0, t = 0, tiro = 0, puntos = 0, gana = 0;
  let sierra = programa[0]!, dibujo: (number | null)[] = [], hecho = false, fallo: Fallo | null = null, buena: HTMLCanvasElement, mia: HTMLCanvasElement | null = null, mostrado = false;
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
    buena = esculpir(sierra.linea);
    premio.classList.remove('ver');
    tablero.rotular(tiro, puntos);
    poner(verAgujas, `${AGUJAS[tiro]} agujas`);
    pasar('llega');
  }

  function terminar(): void {
    const linea = completar(dibujo);
    gana = valorar(sierra.linea, linea);
    if (tiro) {
      jugadas.push(linea);
      puntos += gana;
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    mia = linea.length ? esculpir(linea) : null;
    fallo = linea.length ? peor(sierra, linea) : null;
    poner(verFallo, fallo ? explicar(fallo) : 'Eso era niebla');
    poner(verMedia, fallo ? `${parecido(gana)} · ${Math.round(distancia(sierra.linea, linea))} m de media` : 'No has dibujado nada');
    dedo = null;
    pasar('fin');
    if (mia) suena.monte(0.3, SE_VA * 0.6);
  }

  function mostrar(): void {
    mostrado = true;
    tablero.apuntar(tiro, gana);
    tablero.rotular(tiro, puntos);
    premio.textContent = `+${gana}`;
    premio.classList.toggle('oro', gana >= 85);
    premio.classList.toggle('ver', gana > 0);
    if (gana >= 85) sonidos.fanfarria(); else if (gana) suena.monte(0.2); else sonidos.fallo();
  }

  function siguiente(): void {
    if (!mostrado) return;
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
  let tocoX = 0, tocoY = 0, quieto = true;
  lienzo.addEventListener('pointerdown', ev => { if (!dedo) { const r = lienzo.getBoundingClientRect(); tocoX = ev.clientX - r.left; tocoY = ev.clientY - r.top; } }, { signal });
  // Se puede dejar el dedo puesto antes de que toque dibujar.
  arrastrar(lienzo, signal, () => estado !== 'fin', {
    empezar: () => { dedo = { x: tocoX, y: tocoY }; quieto = true; },
    llevar: (dx, dy) => {
      const va = { x: tocoX + dx, y: tocoY + dy };
      if (!dedo || quieto && Math.hypot(dx, dy) < ROCE) return;
      if (estado === 'dibuja' && !quieto) trazar(punta(dedo), punta(va));
      quieto = false;
      corrido += Math.hypot(va.x - dedo.x, va.y - dedo.y);
      dedo = va;
    },
    acabar: () => { dedo = null; },
  });
  columna.addEventListener('pointerup', despertarSonido, { signal });

  // ---- Avance ----

  function mover(dt: number): void {
    t = ahora() - desde;
    if (estado === 'llega' && t > LLEGA) pasar('mira');
    else if (estado === 'mira' && t > PASE) pasar('dibuja');
    // En la de prueba no hay prisa.
    else if (estado === 'dibuja' && tiro && t > TIEMPO) terminar();
    else if (estado === 'fin' && !mostrado && t > LISTO) mostrar();
    // La racha que cruza la sierra y el soplido que se lleva la nube.
    suena.viento(estado === 'mira' ? 0.8 * Math.sin(Math.PI * limitar(t / PASE)) ** 0.5 : estado === 'fin' ? 1.3 * Math.sin(Math.PI * limitar(t / SE_VA)) : 0);
    suena.lapiz(estado === 'dibuja' && dt ? corrido / dt : 0);
    corrido = 0;
  }

  // ---- Dibujo ----

  const X = (metros: number) => x0 + metros * m, Y = (metros: number) => y0 - metros * m;
  const monte = (l: HTMLCanvasElement, sube = 0) => { c.drawImage(l, 0, Y(TECHO + AIRE) - sube, MONTE.ancho * m, MONTE.alto * m); };
  /** Una nube con el borde de copos en el metro `x`. Tapa desde ahí hacia la izquierda, o hacia la derecha si va del revés. */
  function correr(x: number, reves: boolean, baja = 0): void {
    c.save();
    c.translate(X(x), Y(TECHO + NUBE.sube) + baja);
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

  /** El rótulo, encima de la aguja más alta y sin pisar la otra línea. */
  function nombrar(texto: string, linea: number[], sube: number, otra = linea): void {
    const i = linea.indexOf(Math.max(...linea)), x = limitar(X(i * PASO), 40, w - 40), y = Y(Math.max(...linea, ...otra.slice(Math.max(0, i - 18), i + 19))) - sube - 9;
    c.font = letra; c.textAlign = 'center'; c.lineJoin = 'round';
    c.lineWidth = 5; c.strokeStyle = '#fff6e0'; c.strokeText(texto, x, y); c.fillStyle = TINTA; c.fillText(texto, x, y);
  }

  function pintarComparacion(): void {
    const k = limitar((t - SUBE) / (LISTO - SUBE)), sube = calma ? 1 : 1 - (1 - k) ** 3;
    // Detrás, la buena sale de su propio mar de nubes.
    c.save();
    c.globalAlpha = limitar(k * 3);
    monte(buena, alza * sube);
    c.restore();
    correr(ANCHO + FUERA, false, mezclar(NUBE.sube * m, (TECHO + NUBE.sube - 70) * m - alza, sube));
    if (mia) monte(mia);
  }
  function pintarFallo(): void {
    const k = limitar((t - LISTO) * 5);
    if (!k) return;
    c.globalAlpha = k;
    const claro = 'rgb(255 246 224 / .95)';
    // La línea buena, encima de la tuya.
    c.lineJoin = c.lineCap = 'round';
    c.beginPath(); sierra.linea.forEach((y, i) => { c.lineTo(X(i * PASO), Y(y)); });
    c.setLineDash([7, 7]); c.lineWidth = 5; c.strokeStyle = claro; c.stroke(); c.lineWidth = 2.6; c.strokeStyle = CORAL; c.stroke(); c.setLineDash([]);
    if (fallo) {
      const { era, es, tipo } = fallo, de = { x: X(era.x), y: Y(era.y) }, a = tipo === 'lado' ? { x: X(es.x), y: de.y } : { x: de.x, y: Y(es.y) }, largo = Math.hypot(a.x - de.x, a.y - de.y);
      if (largo > 12) {
        const ux = (a.x - de.x) / largo, uy = (a.y - de.y) / largo;
        c.beginPath(); c.moveTo(de.x, de.y); c.lineTo(a.x, a.y);
        for (const s of [-1, 1]) { c.moveTo(a.x, a.y); c.lineTo(a.x - ux * 9 + uy * 7 * s, a.y - uy * 9 - ux * 7 * s); }
        c.lineWidth = 8; c.strokeStyle = claro; c.stroke(); c.lineWidth = 4; c.strokeStyle = CORAL; c.stroke();
      }
    }
    c.globalAlpha = 1;
  }

  function pintar(): void {
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.drawImage(fondo, ox, oy, PINTURA.ancho * e, PINTURA.alto * e);
    if (estado === 'fin') pintarComparacion(); else if (estado === 'mira') monte(buena);
    if (estado === 'llega') correr(-FUERA, true);
    else if (estado === 'mira') {
      const centro = mezclar(-FUERA - CLARO / 2, ANCHO + FUERA + CLARO / 2, limitar(t / PASE));
      correr(centro - CLARO / 2, false);
      correr(centro + CLARO / 2, true);
    } else if (estado === 'dibuja') correr(ANCHO + FUERA, false);
    else if (t < SE_VA) correr(mezclar(ANCHO + FUERA, -FUERA, (t / SE_VA) ** 1.6), false);
    if (estado === 'fin') pintarFallo();
    c.drawImage(frente, ox, oy + PINTURA.frente * e, PINTURA.ancho * e, (PINTURA.alto - PINTURA.frente) * e);
    if (estado === 'dibuja') { pintarLinea(); pintarPunta(); }
    if (estado === 'fin' && t > LISTO) {
      c.globalAlpha = limitar((t - LISTO) * 4);
      nombrar('La buena', sierra.linea, alza);
      if (fallo) nombrar('La tuya', completar(dibujo), 0, sierra.linea);
      c.globalAlpha = 1;
    }

    // Rótulos que siguen al dibujo.
    const dibuja = estado === 'dibuja', fin = estado === 'fin';
    columna.classList.toggle('ensena', !fin && !(dibuja && hecho));
    columna.classList.toggle('prueba-mano', dibuja && !tiro && !hecho && !dedo);
    ficha.classList.toggle('ver', fin && mostrado);
    boton.classList.toggle('ver', dibuja || fin && mostrado);
    boton.disabled = dibuja ? !hecho : !fin || !mostrado;
    poner(boton, !fin ? 'Así era' : tiro === SIERRAS_QUE_CUENTAN ? 'Resultado' : 'Siguiente');
    const queda = Math.ceil(TIEMPO - t);
    poner(verTiempo, !dibuja ? fin ? `${coma(gana)} puntos` : 'mira bien' : tiro ? `${queda} s` : 'sin prisa');
    verTiempo.classList.toggle('prisa', dibuja && tiro > 0 && queda < 6);
    poner(ayuda, dibuja ? 'Ahora dibújala con el dedo' : 'Quédate con la sierra');
    premio.style.left = `${w / 2}px`;
    premio.style.top = `${Y(TECHO)}px`;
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
    pintar();
  });
  return { cerrar };
}
