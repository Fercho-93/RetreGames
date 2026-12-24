import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { CORAL, TINTA, animar, calma, crear, laminas, limitar, mezclar, montarEscena, montarMarco } from '../../nucleo/escena.ts';
import { despertarSonido, sonarEnSilencio, sonidoDormido, sonidos, tocarMelodia } from '../../nucleo/sonido.ts';
import urlListon from './arte/liston.webp';
import urlMaza from './arte/maza.webp';
import urlPaisaje from './arte/paisaje.webp';
import urlTeclas from './arte/teclas.webp';
import './estilo.css';
import {
  ESPERA, FRASES_QUE_CUENTAN, FRECUENCIAS, PULSO, REBOTE,
  anotar, crearPrograma, laminaDe, repasar, type Jugada,
} from './reglas.ts';

// La maza toca una frase nueva y quien juega la repite; la siguiente trae una nota más. Todo va por instantes, no por fotogramas: lo que
// suena queda puesto de antemano en el reloj de sonido y el dibujo lo sigue, y cada toque se anota con el momento en que cae el dedo.

const PINTURA = { ancho: 1080, alto: 1920 };
/** Segundos: lo que tarda en dar la primera nota, desde la última hasta que se puede tocar, y cuándo se oye la buena tras un fallo. */
const ENTRADA = 0.45, TURNO = 0.2, ERA = 0.45;
/** Lo que se queda una frase limpia, la última y una fallada. Desde `SALTA` se pasa con un toque. */
const LIMPIA = 0.8, FINAL = 1.6, FALLADA = 1.5, SALTA = 0.35;
/** Sin tocar, a partir de aquí se ve correr el tiempo. */
const PRISA = 3;
/** Lo que se pinta ahora se ve un fotograma después. */
const PANTALLA = 16;
type Estado = 'llega' | 'escucha' | 'toca' | 'bien' | 'golpe';

let arte: Record<'paisaje' | 'teclas' | 'maza' | 'liston', HTMLImageElement>;
export async function montar(): Promise<void> {
  await montarEscena();
  const [paisaje, teclas, maza, liston] = await laminas(urlPaisaje, urlTeclas, urlMaza, urlListon) as [HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { paisaje, teclas, maza, liston };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const programa = crearPrograma(op.semilla), jugadas: Jugada[] = [];
  const marco = montarMarco(caja, 'xilofono', urlPaisaje, op, FRASES_QUE_CUENTAN, { suma: true }), { raiz, columna } = marco, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  sonarEnSilencio(true);
  const c = lienzo.getContext('2d', { alpha: false })!, escucha = crear('frase', columna, 'p');
  escucha.textContent = 'Escucha';

  // ---- Medidas ----

  let w = 1, h = 1, ppp = 1, e = 1;
  /** El xilófono: arriba, abajo y el ancho que toca a cada lámina. */
  let techo = 0, base = 1, paso = 1;
  function medir(): void {
    const mide = marco.medir();
    if (!mide) return;
    ({ w, h } = mide);
    ppp = Math.min(2.5, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    e = Math.max(w / PINTURA.ancho, h / PINTURA.alto);
    // Abajo, donde caen los pulgares, por encima de la raya del iPhone.
    base = mide.pie - 14;
    techo = base - limitar(h * 0.4, 150, 380);
    paso = w / 8;
  }
  const centro = (n: number) => (n + 0.5) * paso;
  /** De arriba abajo, cada lámina es más corta cuanto más aguda. */
  const largoDe = (n: number) => (base - techo) * (1 - n * 0.042);

  // ---- Estado de la partida ----

  let estado: Estado = 'llega', t = 0, tiro = 0, puntos = 0;
  let frase = programa[0]!, sitio = 0, jugada: Jugada = [];
  /** El instante del último toque, o el de empezar el turno. */
  let ultimo = 0;
  /** Lo apagadas que están las láminas: mientras toca la maza, sí; cuando te toca, encendidas. */
  let vela = 1;
  /** Los golpes de la maza y el último de cada lámina, en instantes de `performance.now`. */
  let golpes: { n: number; t: number }[] = [], melodia = tocarMelodia([]);
  const dio = FRECUENCIAS.map(() => -1e9);
  /** Toques dados con el sonido dormido. */
  let intentos = 0;

  function pasar(a: Estado): void { estado = a; t = 0; }

  /** La maza toca estas notas: `en`, segundos desde ahora. */
  function mandar(notas: { n: number; en: number }[]): void {
    melodia.parar();
    melodia = tocarMelodia(notas.map(({ n, en }) => ({ nota: FRECUENCIAS[n]!, en })));
    golpes = notas.map(({ n, en }) => ({ n, t: melodia.cero + en * 1000 }));
  }

  function cargar(): void {
    frase = programa[tiro]!;
    sitio = 0;
    jugada = [];
    marco.premiar('');
    pasar('llega');
    marco.rotular(tiro, puntos);
  }

  function escuchar(): void {
    // Al volver a la app, iPhone tarda en devolver el sonido o espera a un toque. Si ni tocando vuelve, se sigue sin él.
    if (!sonidoDormido()) intentos = 0; else if (intentos < 2) { pasar('llega'); return; }
    let en = ENTRADA;
    mandar(frase.notas.map((n, i) => { const va = en; en += frase.figuras[i]! * PULSO; return { n, en: va }; }));
    pasar('escucha');
  }

  function siguiente(): void {
    if (tiro === FRASES_QUE_CUENTAN) {
      cerrar();
      op.alTerminar({ puntos, jugadas });
      return;
    }
    tiro++;
    cargar();
  }

  function tocar(n: number, cuando: number): void {
    // Lo primero, que suene.
    sonidos.lamina(FRECUENCIAS[n]!);
    dio[n] = performance.now();
    const ms = sitio ? cuando - ultimo : 0;
    ultimo = cuando;
    jugada = anotar(jugada, n, ms);
    if (n !== frase.notas[sitio]) { parar(); return; }
    sitio++;
    if (sitio === frase.notas.length) parar();
  }

  function parar(): void {
    const { compas, puntos: gana } = repasar(frase, jugada), entera = sitio === frase.notas.length;
    if (tiro) {
      jugadas.push(jugada);
      puntos += gana;
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    marco.apuntar(tiro, gana);
    marco.rotular(tiro, puntos);
    if (gana) marco.premiar(`+${gana}`, w / 2, techo - 165, entera && compas >= 0.9);
    if (!entera) {
      sonidos.fallo();
      mandar([{ n: frase.notas[sitio]!, en: ERA }]);
    } else if (tiro === FRASES_QUE_CUENTAN) sonidos.fanfarria();
    pasar(entera ? 'bien' : 'golpe');
  }

  // ---- Dedos ----

  const escuchas = new AbortController(), { signal } = escuchas;
  lienzo.addEventListener('pointerdown', ev => {
    despertarSonido();
    if (estado === 'golpe' || estado === 'bien') { if (t > SALTA) siguiente(); return; }
    const caja = lienzo.getBoundingClientRect();
    if (ev.clientY - caja.top < techo - 10) return;
    // Dos dedos a la vez son uno: el segundo ni suena ni cuenta.
    if (estado === 'toca' && !(sitio && ev.timeStamp - ultimo < REBOTE)) tocar(laminaDe((ev.clientX - caja.left) / paso, frase.notas[sitio]!), ev.timeStamp);
  }, { signal });
  // iPhone solo despierta el sonido al levantar el dedo.
  raiz.addEventListener('pointerup', () => { if (sonidoDormido()) { intentos++; despertarSonido(); } }, { signal });
  // Lo que se pasa fuera de la app no cuenta para el compás, y la frase que se quedó a medias vuelve a sonar.
  let fuera = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { fuera = performance.now(); melodia.parar(); return; }
    despertarSonido();
    ultimo += performance.now() - fuera;
    if (estado === 'escucha') { golpes = []; pasar('llega'); }
  }, { signal });

  // ---- Avance ----

  function mover(dt: number, ahora: number): void {
    t += dt;
    for (const g of golpes) if (g.t <= ahora) dio[g.n] = Math.max(dio[g.n]!, g.t);
    if (estado === 'llega' && t > (tiro > 1 ? 0.2 : 0.6)) escuchar();
    else if (estado === 'escucha' && ahora > golpes.at(-1)!.t + TURNO * 1000) {
      ultimo = ahora;
      pasar('toca');
    } else if (estado === 'toca') { if (ahora - ultimo >= ESPERA * 1000) parar(); } else if (estado === 'bien' ? t > (tiro === FRASES_QUE_CUENTAN ? FINAL : LIMPIA) : estado === 'golpe' && t > FALLADA) siguiente();
    vela += ((estado === 'toca' || estado === 'bien' ? 0 : 1) - vela) * Math.min(1, dt * 14);
  }

  // ---- Dibujo ----

  /** Una lámina con el largo que toque: los cabos no se estiran. */
  function pintarLamina(n: number, x: number, y: number, ancho: number, alto: number): void {
    const cabo = ancho * 0.75, sx = n * 120;
    c.drawImage(arte.teclas, sx, 0, 120, 90, x, y, ancho, cabo);
    c.drawImage(arte.teclas, sx, 90, 120, 340, x, y + cabo - 0.5, ancho, alto - 2 * cabo + 1);
    c.drawImage(arte.teclas, sx, 430, 120, 90, x, y + alto - cabo, ancho, cabo);
  }
  function pintarXilofono(ahora: number): void {
    const medio = (techo + base) / 2, grueso = Math.max(12, (base - techo) * 0.07), ancho = paso - 3;
    // La sombra de cada lámina sobre la hierba, en tres capas para que el borde sea blando.
    c.fillStyle = 'rgb(38 60 48 / .11)';
    for (let n = 0; n < 8; n++) for (const m of [4, 1, -2]) { const alto = largoDe(n); c.beginPath(); c.roundRect(centro(n) - ancho / 2 + 6 - m, medio - alto / 2 + 11 - m, ancho + 2 * m, alto + 2 * m, 8 + m); c.fill(); }
    for (const l of [-1, 1]) {
      const y0 = medio + l * largoDe(0) * 0.31, y1 = medio + l * largoDe(7) * 0.31;
      c.save(); c.translate(0, y0); c.rotate(Math.atan2(y1 - y0, w)); c.drawImage(arte.liston, 0, -grueso / 2, w, grueso); c.restore();
    }
    const era = estado === 'golpe' ? frase.notas[sitio]! : -1;
    for (let n = 0; n < 8; n++) {
      // Se hunde con el golpe y vuelve; la luz tarda más en irse.
      const hace = Math.max(0, ahora - dio[n]!) / 1000, b = Math.exp(-hace * 5), alto = largoDe(n), x = centro(n) - ancho / 2, y = medio - alto / 2 + 6 * Math.exp(-hace * 13), borde = () => { c.beginPath(); c.roundRect(x + 1, y + 1, ancho - 2, alto - 3, ancho * 0.16); };
      pintarLamina(n, x, y, ancho, alto);
      if (b > 0.03) {
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = b * 0.35;
        pintarLamina(n, x, y, ancho, alto);
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      }
      // Mientras toca la maza están apagadas y se enciende la que suena; tras un fallo, solo la que era.
      const apaga = n === era ? 0 : 0.5 * vela * (1 - b), aro = n === era ? 1 : b;
      if (apaga > 0.01) { borde(); c.fillStyle = `rgb(52 48 66 / ${apaga})`; c.fill(); }
      if (aro > 0.05) { borde(); c.lineWidth = n === era ? 6 : 3.5; c.strokeStyle = `rgb(255 247 222 / ${aro})`; c.stroke(); }
    }
  }

  /** Dónde está la maza sale solo del instante: entra por abajo, bota de lámina en lámina, da justo cuando suena y se va. */
  function pintarMaza(ahora: number): void {
    const a = golpes[0], z = golpes.at(-1);
    if (!a || !z) return;
    const lejos = h + 60, da = techo + (base - techo) * 0.52, paradas = [{ x: centro(a.n), y: lejos, t: a.t - 450 }, ...golpes.map(g => ({ x: centro(g.n), y: da, t: g.t })), { x: centro(z.n), y: lejos, t: z.t + 550 }], i = paradas.findIndex(p => p.t > ahora);
    if (i < 1) return;
    const de = paradas[i - 1]!, va = paradas[i]!, dura = va.t - de.t, p = (ahora - de.t) / dura, suave = p * p * (3 - 2 * p), bote = Math.min(160, dura / 2), x = mezclar(de.x, va.x, suave), y = mezclar(de.y, va.y, suave);
    const alza = Math.sin(Math.min(1, de.y === da ? (ahora - de.t) / bote : 1, va.y === da ? (va.t - ahora) / bote : 1) * Math.PI / 2) * (calma ? 0.4 : 1), k = Math.min(0.42, w * 0.00092) * (1 + alza * 0.14);
    c.beginPath(); c.ellipse(x + alza * 10, y + 5 + alza * 10, 42 * k, 32 * k, 0, 0, 7); c.fillStyle = `rgb(60 40 50 / ${0.32 - alza * 0.16})`; c.fill();
    c.save();
    c.translate(x, y - alza * (base - techo) * 0.2);
    c.rotate(mezclar(-0.32, 0.32, x / w));
    c.drawImage(arte.maza, -60 * k, -60 * k, 120 * k, 620 * k);
    c.restore();
  }

  /** Un punto por nota: se llenan con la maza y otra vez con lo que se toca. El que falló, en rojo. */
  function pintarPuntos(ahora: number): void {
    const suenan = estado === 'escucha' ? golpes.filter(g => g.t <= ahora).length : 0, llenos = estado === 'escucha' ? suenan : sitio, n = frase.notas.length, hueco = Math.min(34, (w - 40) / n), y = techo - 30;
    c.strokeStyle = TINTA; c.lineWidth = 2.5;
    for (let i = 0; i < n; i++) {
      const falla = estado === 'golpe' && i === sitio, r = hueco * (falla || estado === 'escucha' && i === suenan - 1 ? 0.36 : 0.27);
      c.beginPath(); c.arc(w / 2 + (i - (n - 1) / 2) * hueco, y, r, 0, 7);
      c.fillStyle = falla ? CORAL : i < llenos ? '#fff6e0' : 'rgb(74 56 44 / .28)'; c.fill(); c.stroke();
    }
  }

  function pintar(ahora: number): void {
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.drawImage(arte.paisaje, (w - PINTURA.ancho * e) / 2, (h - PINTURA.alto * e) * 0.4, PINTURA.ancho * e, PINTURA.alto * e);
    pintarXilofono(ahora);
    pintarPuntos(ahora);
    pintarMaza(ahora);

    const espera = (ahora - ultimo) / 1000, dormido = estado === 'llega' && sonidoDormido();
    marco.barra(estado === 'toca' && espera > PRISA ? 1 - (espera - PRISA) / (ESPERA - PRISA) : null);
    marco.guiar(dormido ? { de: [w / 2, h * 0.42], frase: 'Toca para que suene' } : !tiro && estado === 'toca' && !sitio ? { de: [centro(frase.notas[0]!), mezclar(techo, base, 0.6)], frase: 'Ahora tú' } : null, dormido || !tiro);
    escucha.classList.toggle('ver', !tiro && !dormido && (estado === 'llega' || estado === 'escucha'));
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    melodia.parar();
    mide.disconnect();
    escuchas.abort();
    sonarEnSilencio(false);
    raiz.remove();
  }

  medir();
  mide.observe(caja);
  cargar();
  animar(signal, dt => {
    const ahora = performance.now() + PANTALLA;
    mover(dt, ahora);
    if (!signal.aborted) pintar(ahora);
  });
  return { cerrar };
}
