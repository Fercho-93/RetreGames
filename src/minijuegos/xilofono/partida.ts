import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { CORAL, TINTA, animar, calma, crear, elegir, laminas, limitar, mezclar, montarEscena, montarTablero, papel } from '../../nucleo/escena.ts';
import { despertarSonido, sonarEnSilencio, sonidoActivo, sonidoDormido, sonidos, tocarMelodia } from '../../nucleo/sonido.ts';
import urlListon from './arte/liston.webp';
import urlMaza from './arte/maza.webp';
import urlPaisaje from './arte/paisaje.webp';
import urlTeclas from './arte/teclas.webp';
import './estilo.css';
import {
  ESPERA, FRASES_QUE_CUENTAN, FRECUENCIAS, NOTAS, PULSO, REBOTE,
  anotar, crearPrograma, desliz, laminaDe, repasar, type Jugada, type Repaso,
} from './reglas.ts';

// La maza toca una frase nueva y quien juega la repite; la siguiente trae una nota más. Todo va por instantes, no por fotogramas: lo que
// suena queda puesto de antemano en el reloj de sonido y el dibujo lo sigue, y cada toque se anota con el momento en que cae el dedo.

const PINTURA = { ancho: 1080, alto: 1920 };
/** Segundos: lo que tarda en dar la primera nota, desde la última hasta que se puede tocar, y cuándo se oye la buena tras un fallo. */
const ENTRADA = 0.5, TURNO = 0.2, ERA = 0.75;
/** Lo que se queda cada cosa: el premio de una frase limpia, el del final y la ficha de una fallada, que desde `LEIDA` se puede pasar con un toque. */
const PREMIO = 1, FINAL = 2, FICHERO = 3, LEIDA = 0.8;
/** Sin tocar, a partir de aquí se ve correr el tiempo. */
const PRISA = 3;
/** Lo que se pinta ahora se ve un fotograma después. */
const PANTALLA = 16;
/** El alto de los papeles que van sobre las láminas. */
const FICHA = 126, TIRA = 38;

const BIEN = ['¡Eso suena!', '¡Bien!', '¡Qué oído!'], MAL = ['¡Eso es reguetón!', '¡Eso no es música, es una mudanza!'];
const DORMIDO = 'Toca la pantalla para que suene';
const nombreDe = (n: number) => NOTAS[n]! + (n === 0 ? ' grave' : n === 7 ? ' agudo' : '');

type Estado = 'llega' | 'escucha' | 'toca' | 'bien' | 'golpe';

let arte: Record<'paisaje' | 'teclas' | 'maza' | 'liston', HTMLImageElement>;
export async function montar(): Promise<void> {
  await montarEscena();
  const [paisaje, teclas, maza, liston] = await laminas(urlPaisaje, urlTeclas, urlMaza, urlListon) as [HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { paisaje, teclas, maza, liston };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const programa = crearPrograma(op.semilla), jugadas: Jugada[] = [];
  const tablero = montarTablero(caja, 'xilofono', urlPaisaje, op, FRASES_QUE_CUENTAN, ['', ''], true), { raiz, columna, datos, punteria, globo, premio, letra } = tablero, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  sonarEnSilencio(true);
  const c = lienzo.getContext('2d', { alpha: false })!, familia = letra.slice(letra.indexOf('px') + 3);
  crear('', datos, 'span').textContent = 'Melodía';
  const titulo = crear('', datos, 'span');

  // ---- Medidas ----

  let w = 1, h = 1, ppp = 1, e = 1;
  /** El xilófono: arriba, abajo y el ancho que toca a cada lámina. */
  let techo = 0, base = 1, paso = 1;
  function medir(): void {
    const mide = tablero.medir();
    if (!mide) return;
    // Con el móvil tumbado la columna saldría tan estrecha que no cabría un dedo en cada lámina.
    w = Math.max(mide.w, Math.min(caja.clientWidth, 400));
    h = mide.h;
    columna.style.width = `${w}px`;
    ppp = Math.min(2.5, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    e = Math.max(w / PINTURA.ancho, h / PINTURA.alto);
    // Abajo, donde caen los pulgares, por encima de la raya del iPhone.
    base = punteria.offsetTop + punteria.offsetHeight;
    techo = base - limitar(h * 0.36, 150, 330);
    paso = w / 8;
    colocar();
  }
  const centro = (n: number) => (n + 0.5) * paso;
  /** De arriba abajo, cada lámina es más corta cuanto más aguda. */
  const largoDe = (n: number) => (base - techo) * (1 - n * 0.042);

  // ---- Estado de la partida ----

  let estado: Estado = 'llega', t = 0, tiro = 0, puntos = 0;
  let frase = programa[0]!, sitio = 0, jugada: Jugada = [];
  /** El instante del último toque, o el de empezar el turno. */
  let ultimo = 0, repaso: Repaso | null = null, marcada = -1, avisos: string[] = [];
  /** Los golpes de la maza y el último de cada lámina, en instantes de `performance.now`. */
  let golpes: { n: number; t: number }[] = [], melodia = tocarMelodia([]);
  const dio = NOTAS.map(() => -1e9);
  /** Toques dados con el sonido dormido. */
  let intentos = 0;

  function pasar(a: Estado): void { estado = a; t = 0; colocar(); }
  function decir(texto: string): void { if (texto) globo.textContent = texto; globo.classList.toggle('ver', !!texto); }
  /** Los letreros van encima de lo que haya sobre las láminas. Si no caben los dos, se queda el premio. */
  function colocar(): void {
    const suelo = techo - (estado === 'golpe' ? FICHA : TIRA) - 18, cielo = datos.parentElement!.offsetTop + datos.parentElement!.offsetHeight, caben = suelo - cielo > 110;
    globo.style.top = `${suelo}px`;
    // Al saltar baja algo más de su alto: se cuenta para que quede en medio del hueco.
    premio.style.top = `${(cielo + suelo - (caben ? 40 : 0)) / 2 - 55}px`;
    raiz.classList.toggle('justo', estado === 'golpe' && suelo < cielo);
    if (estado === 'golpe' && !caben) decir('');
  }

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
    repaso = null;
    titulo.textContent = tiro ? `${tiro} de ${FRASES_QUE_CUENTAN}` : 'de prueba';
    premio.classList.remove('ver');
    decir(tiro === 1 ? '¡Ahora va en serio!' : !sonidoActivo() ? 'Mira dónde da la maza' : tiro ? 'Escucha' : 'Escucha y repite');
    pasar('llega');
    tablero.rotular(tiro, puntos);
  }

  function escuchar(): void {
    // Al volver a la app, iPhone tarda en devolver el sonido o espera a un toque. Si ni tocando vuelve, se sigue sin él.
    if (!sonidoDormido()) intentos = 0; else if (intentos < 2) { decir(DORMIDO); pasar('llega'); return; }
    if (globo.textContent === DORMIDO) decir('Escucha');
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
    decir('');
    if (sitio === frase.notas.length) parar();
  }

  function parar(): void {
    repaso = repasar(frase, jugada);
    const { fallo, ratos, compas, puntos: gana } = repaso, entera = sitio === frase.notas.length, ultima = tiro === FRASES_QUE_CUENTAN, peor = ratos.length > 1 && compas < 0.9 ? desliz(frase, ratos) : null, era = frase.notas[sitio]!, llevado = `Compás, ${Math.round(compas * 100)} %`;
    if (tiro) {
      jugadas.push(jugada);
      puntos += gana;
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    tablero.apuntar(tiro, gana);
    tablero.rotular(tiro, puntos);
    if (gana) {
      premio.textContent = `+${gana}`;
      premio.classList.toggle('oro', entera && !peor);
      premio.classList.add('ver');
    }
    if (entera) {
      decir(ultima && !peor ? '¡Ni la maza lo hace mejor!' : peor ? llevado : elegir(BIEN));
      if (ultima) sonidos.fanfarria();
      pasar('bien');
      return;
    }
    marcada = peor?.sitio ?? -1;
    avisos = [fallo ? `Era ${nombreDe(era)}, no ${nombreDe(fallo.tocada)}.` : `${ESPERA} segundos sin tocar: era ${nombreDe(era)}.`];
    if (ratos.length > 1) avisos.push(llevado + (peor ? `: ▲ más ${peor.corta ? 'larga' : 'corta'}` : ''));
    decir(fallo ? elegir(MAL) : '');
    sonidos.fallo();
    mandar([{ n: era, en: ERA }]);
    pasar('golpe');
  }

  // ---- Dedos ----

  const escuchas = new AbortController(), { signal } = escuchas;
  lienzo.addEventListener('pointerdown', ev => {
    despertarSonido();
    if (estado === 'golpe') { if (t > LEIDA) siguiente(); return; }
    const caja = lienzo.getBoundingClientRect();
    if (ev.clientY - caja.top < techo - 10) return;
    if (estado === 'escucha' || estado === 'llega') { if (!sonidoDormido()) decir('Espera a que acabe'); }
    // Dos dedos a la vez son uno: el segundo ni suena ni cuenta.
    else if (estado === 'toca' && !(sitio && ev.timeStamp - ultimo < REBOTE)) tocar(laminaDe((ev.clientX - caja.left) / paso, frase.notas[sitio]!), ev.timeStamp);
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
    if (estado === 'llega' && t > (tiro > 1 ? 0.35 : 0.8)) escuchar();
    else if (estado === 'escucha' && ahora > golpes.at(-1)!.t + TURNO * 1000) {
      ultimo = ahora;
      decir('Te toca');
      pasar('toca');
    } else if (estado === 'toca') { if (ahora - ultimo >= ESPERA * 1000) parar(); } else if (estado === 'bien' ? t > (tiro === FRASES_QUE_CUENTAN ? FINAL : PREMIO) : estado === 'golpe' && t > FICHERO) siguiente();
  }

  // ---- Dibujo ----

  /** Una lámina con el largo que toque: los cabos no se estiran. */
  function pintarLamina(n: number, x: number, y: number, ancho: number, alto: number): void {
    const cabo = ancho * 0.75, sx = n * 120;
    c.drawImage(arte.teclas, sx, 0, 120, 90, x, y, ancho, cabo);
    c.drawImage(arte.teclas, sx, 90, 120, 340, x, y + cabo - 0.5, ancho, alto - 2 * cabo + 1);
    c.drawImage(arte.teclas, sx, 430, 120, 90, x, y + alto - cabo, ancho, cabo);
  }
  function aspa(x: number, y: number, r: number): void { c.beginPath(); c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x + r, y - r); c.lineTo(x - r, y + r); c.stroke(); }

  function pintarXilofono(ahora: number): void {
    const medio = (techo + base) / 2, grueso = Math.max(12, (base - techo) * 0.07), ancho = paso - 3;
    // La sombra de cada lámina sobre la hierba, en tres capas para que el borde sea blando.
    c.fillStyle = 'rgb(38 60 48 / .11)';
    for (let n = 0; n < 8; n++) for (const m of [4, 1, -2]) { const alto = largoDe(n); c.beginPath(); c.roundRect(centro(n) - ancho / 2 + 6 - m, medio - alto / 2 + 11 - m, ancho + 2 * m, alto + 2 * m, 8 + m); c.fill(); }
    for (const l of [-1, 1]) {
      const y0 = medio + l * largoDe(0) * 0.31, y1 = medio + l * largoDe(7) * 0.31;
      c.save(); c.translate(0, y0); c.rotate(Math.atan2(y1 - y0, w)); c.drawImage(arte.liston, 0, -grueso / 2, w, grueso); c.restore();
    }
    const acaba = estado === 'golpe', era = acaba ? frase.notas[sitio]! : -1, tocada = acaba && repaso!.fallo ? repaso!.fallo.tocada : -1;
    for (let n = 0; n < 8; n++) {
      // Se hunde con el golpe y vuelve; la luz tarda más en irse.
      const hace = Math.max(0, ahora - dio[n]!) / 1000, b = Math.exp(-hace * 5), alto = largoDe(n), x = centro(n) - ancho / 2, y = medio - alto / 2 + 6 * Math.exp(-hace * 13), borde = () => { c.beginPath(); c.roundRect(x + 1, y + 1, ancho - 2, alto - 3, ancho * 0.16); };
      pintarLamina(n, x, y, ancho, alto);
      if (b > 0.03) {
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = b * 0.35;
        pintarLamina(n, x, y, ancho, alto);
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      }
      // Mientras toca la maza las demás se apagan un poco: se ve cuál suena.
      const vela = estado === 'escucha' || estado === 'llega' ? 0.24 * (1 - b) : acaba && n !== era && n !== tocada ? 0.4 : 0, aro = n === era ? 1 : b;
      if (vela) { borde(); c.fillStyle = `rgb(74 56 60 / ${vela})`; c.fill(); }
      if (aro > 0.05) { borde(); c.lineWidth = n === era ? 5 : 3.5; c.strokeStyle = `rgb(255 247 222 / ${aro})`; c.stroke(); }
      // El nombre va arriba, donde no lo tapan ni el dedo ni el mango.
      c.font = `800 ${Math.min(19, paso * 0.4)}px ${familia}`;
      c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = TINTA; c.fillStyle = '#fffaf0';
      const ty = y + ancho * 0.75 + 16, nombre = NOTAS[n]! + (n === 7 ? '′' : '');
      c.strokeText(nombre, centro(n), ty); c.fillText(nombre, centro(n), ty);
      if (n === tocada) {
        c.lineCap = 'round';
        for (const [g, color] of [[10, '#fffaf0'], [5.5, '#a83224']] as const) { c.lineWidth = g; c.strokeStyle = color; aspa(centro(n), y + alto / 2, ancho * 0.26); }
      }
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

  /** La frase sin decir sus notas: una raya por cada una, tan larga como dura. Llenas las hechas y en hueco las que faltan. */
  function pintarTira(ahora: number): void {
    const { figuras } = frase, pulsos = figuras.reduce((a, b) => a + b), u = Math.min(28, (w - 44) / pulsos), ancho = u * pulsos + 28;
    const suena = estado === 'escucha' ? golpes.filter(g => g.t <= ahora).length - 1 : -1, hechas = estado === 'escucha' ? suena : sitio;
    c.save();
    c.translate((w - ancho) / 2, techo - TIRA - 8);
    papel(c, ancho, TIRA);
    let x = 14;
    figuras.forEach((f, i) => {
      const largo = f * u - 2.5, alto = i === suena ? 20 : 9;
      c.beginPath(); c.roundRect(x, (TIRA - alto) / 2, largo, alto, Math.min(alto, largo) / 3);
      if (i !== suena && i >= hechas) { c.lineWidth = 1.5; c.strokeStyle = 'rgb(74 56 44 / .75)'; c.stroke(); } else { c.fillStyle = i === suena ? CORAL : TINTA; c.fill(); }
      x += f * u;
    });
    // El tiempo que queda, cuando empieza a apretar.
    const espera = (ahora - ultimo) / 1000;
    if (estado === 'toca' && espera > PRISA) { c.fillStyle = CORAL; c.fillRect(12, TIRA - 9, (ancho - 24) * (1 - (espera - PRISA) / (ESPERA - PRISA)), 5); }
    c.restore();
  }

  /** La frase entera en su pentagrama: con aspa la que se tocó, en hueco la que era, más claras las que faltaban y con un triángulo la que más se fue del compás. */
  function pintarFicha(): void {
    const ancho = Math.min(w - 16, 350), linea = 7, suelo = 99, columnaDe = (i: number) => 40 + (i + 0.5) * (ancho - 62) / frase.notas.length, { fallo } = repaso!;
    c.save();
    c.translate((w - ancho) / 2, techo - FICHA - 8);
    c.globalAlpha = limitar(t * 5);
    papel(c, ancho, FICHA);
    c.fillStyle = c.strokeStyle = TINTA;
    c.font = letra; c.textAlign = 'center';
    avisos.forEach((a, i) => c.fillText(a, ancho / 2, 24 + i * 18, ancho - 24));
    c.lineWidth = 1; c.globalAlpha /= 2;
    for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(14, suelo - i * linea); c.lineTo(ancho - 14, suelo - i * linea); c.stroke(); }
    c.globalAlpha *= 2;
    // Clave de sol, de un trazo.
    c.lineWidth = 1.8; c.lineCap = 'round';
    c.beginPath(); c.moveTo(24, suelo - 7); c.bezierCurveTo(17, suelo - 9, 18, suelo - 17, 25, suelo - 15); c.bezierCurveTo(34, suelo - 12, 31, suelo + 1, 23, suelo); c.bezierCurveTo(11, suelo - 2, 13, suelo - 16, 22, suelo - 24); c.bezierCurveTo(30, suelo - 32, 28, suelo - 42, 25, suelo - 40); c.bezierCurveTo(20, suelo - 36, 26, suelo - 8, 27, suelo + 6); c.bezierCurveTo(27, suelo + 12, 20, suelo + 11, 20, suelo + 7); c.stroke();
    const nota = (x: number, n: number, hueca: boolean) => {
      const y = suelo + linea - n * linea / 2, arriba = n < 6 ? -1 : 1;
      if (n === 0) { c.beginPath(); c.moveTo(x - 7, y); c.lineTo(x + 7, y); c.stroke(); }
      c.beginPath(); c.moveTo(x - arriba * 3.6, y); c.lineTo(x - arriba * 3.6, y + arriba * 19); c.stroke();
      c.beginPath(); c.ellipse(x, y, 4.3, 3.2, -0.35, 0, 7);
      c.fillStyle = hueca ? '#fbeccb' : TINTA; c.fill(); c.stroke();
    };
    c.lineWidth = 1.5;
    frase.notas.forEach((n, i) => {
      c.globalAlpha = limitar(t * 5) * (i > sitio ? 0.4 : 1);
      nota(columnaDe(i), n, i === sitio);
    });
    c.globalAlpha = limitar(t * 5);
    c.strokeStyle = c.fillStyle = '#b03a28';
    if (fallo) { c.lineWidth = 2.6; aspa(columnaDe(sitio) + 12, suelo + linea - fallo.tocada * linea / 2, 4); }
    if (marcada >= 0) { const x = columnaDe(marcada); c.beginPath(); c.moveTo(x, suelo + 12); c.lineTo(x + 5, suelo + 20); c.lineTo(x - 5, suelo + 20); c.fill(); }
    c.restore();
  }

  function pintar(ahora: number): void {
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.drawImage(arte.paisaje, (w - PINTURA.ancho * e) / 2, (h - PINTURA.alto * e) * 0.4, PINTURA.ancho * e, PINTURA.alto * e);
    pintarXilofono(ahora);
    if (estado === 'golpe') pintarFicha(); else pintarTira(ahora);
    pintarMaza(ahora);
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
