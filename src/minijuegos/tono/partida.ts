import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { CORAL, TINTA, animar, arrastrar, calma, crear, laminas, limitar, mezclar, montarEscena, montarMarco, poner, type Guia } from '../../nucleo/escena.ts';
import { crearCoro, despertarSonido, sonarEnSilencio, sonidoDormido, sonidos } from '../../nucleo/sonido.ts';
import urlPaisaje from './arte/paisaje.webp';
import './estilo.css';
import {
  ALTURAS, CLAVADA, COSTE, MAS_GRAVE, NOTAS_QUE_CUENTAN, PERDIDA, REPETICIONES, TIEMPO, crearPrograma, frecuencia, ganancia, valorar, type Jugada,
} from './reglas.ts';

// Suena una nota y quien juega la busca de memoria. El cable vibra con tu tono: cuanto más agudo, más tenso, más fino y con la onda más apretada.
// Con la nota solo tiembla, sin decir a qué altura, y al final se ven los dos cables, el tuyo más arriba o más abajo según te hayas ido.

/** Cómo está pintado el paisaje: el cable va de aislador a aislador, y el tuyo, al final, de palo a palo. */
const PINTURA = { ancho: 1080, alto: 1920, cableX: 200, cableFin: 880, cableY: 824, paloX: 160, paloFin: 920 };
/** Segundos: hasta que entra la nota, lo que dura y el silencio de después. Siempre iguales, para que todas se recuerden con la misma ventaja. */
const LLEGA = 0.7, ESCUCHA = 2, SILENCIO = 0.4;
/** Lo que sigue sonando tu tono al levantar el dedo. Poco: oírlo de más borra la nota que se recuerda. */
const SIGUE = 3;
/** Puntos de pantalla que rueda un dedo al tocar para volver a oírse: no mueven nada. */
const ROCE = 4;
/** Segundos en los que se promedia la velocidad del dedo. */
const PULSO = 0.06;
/** Con menos segundos que estos ya no se vende repetir: no daría tiempo a corregir. */
const JUSTO = 3;
/** Al acabar: la nota, la tuya y las dos a la vez, que si no casan tiemblan. Luego se pasa sola; desde `SALTA`, con un toque. */
const SUYA = 0.15, MIA = 1, JUNTAS = 1.85, FINAL: [number, number][] = [[SUYA, 0.75], [MIA, 0.75], [JUNTAS, 1.5]], FIN = 3.5, SALTA = 0.35;
/** Lo que tardan en callar la fanfarria y el chasco. La nota siguiente los espera. */
const FIESTA = 1.3, FALLO = 0.4;
/** Ondas que hace en el cable la nota más grave. La más aguda hace cuatro veces más. */
const ONDAS = 2;
/** Los temblores más rápidos que esto, en hercios, no se siguen con la vista. */
const SE_VE = 8;
/** Lo que se aparta tu cable del de la nota al final, en el paisaje: lo menos y lo más. */
const CERCA = 50, ALTO = 180, DORADO = '#ffc533';

type Estado = 'llega' | 'escucha' | 'afina' | 'golpe';

let arte: HTMLImageElement;
export async function montar(): Promise<void> {
  await montarEscena();
  arte = (await laminas(urlPaisaje))[0]!;
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const programa = crearPrograma(op.semilla), jugadas: Jugada[] = [], coro = crearCoro();
  const marco = montarMarco(caja, 'tono', urlPaisaje, op, NOTAS_QUE_CUENTAN), { raiz, columna } = marco, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!, dice = crear('frase', columna, 'p');
  function boton(clase: string, alPulsar: () => void): HTMLButtonElement {
    const b = crear(clase, columna, 'button') as HTMLButtonElement;
    b.type = 'button';
    b.onclick = alPulsar;
    return b;
  }
  const oreja = boton('oreja', () => repetir()), fijar = boton('boton principal', () => { if (movido) parar(); });
  oreja.textContent = `−${COSTE}`;
  oreja.setAttribute('aria-label', `Volver a oír la nota: −${COSTE}`);
  fijar.textContent = '¡Ahí!';
  sonarEnSilencio(true);

  // ---- Medidas ----

  let w = 1, h = 1, ppp = 1, e = 1, ox = 0, oy = 0;
  function medir(): void {
    const mide = marco.medir();
    if (!mide) return;
    ({ w, h } = mide);
    ppp = Math.min(2.5, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    e = Math.max(w / PINTURA.ancho, h / PINTURA.alto);
    ox = (w - PINTURA.ancho * e) / 2;
    oy = (h - PINTURA.alto * e) * 0.4;
  }

  // ---- Estado de la partida ----

  let estado: Estado = 'llega', t = 0, tiro = 0, puntos = 0, reloj = 0;
  let nota = programa[0]!, altura = nota.salida, repeticiones = 0, queda = TIEMPO, gana = 0;
  /** `fina`: la altura con decimales, que es lo que mueve el dedo. Lo que suena y se fija es `altura`, siempre entera. */
  let fina = altura, dedos = 0, calla = 0;
  /** `sonadas`: las notas que ya han entrado en este estado. `movido`: ya se ha buscado. `visto`: ya se han dado los puntos. `fiesta`: lo que le queda a la fanfarria. */
  let sonadas = 0, suena = false, movido = false, visto = false, celebrado = false, fiesta = 0;
  /** Lo que se mueve el cable con tu tono y con la nota, y lo tenso que está, de 0 a 1. */
  let mia = 0, tiembla = 0, tensa = 0.5;

  const error = () => altura - nota.altura;
  function pasar(a: Estado): void {
    coro.callar();
    coro.cortar();
    suena = false;
    estado = a;
    t = sonadas = 0;
  }

  function cargar(): void {
    nota = programa[tiro]!;
    altura = fina = nota.salida;
    repeticiones = gana = 0;
    queda = TIEMPO;
    movido = visto = celebrado = false;
    marco.premiar('');
    pasar('llega');
    t = -fiesta;
    marco.rotular(tiro, puntos);
  }

  function repetir(): void {
    if (estado !== 'afina' || repeticiones === REPETICIONES || queda < JUSTO) return;
    repeticiones++;
    pasar('llega');
  }

  function siguiente(): void {
    if (tiro === NOTAS_QUE_CUENTAN) {
      cerrar();
      op.alTerminar({ puntos, jugadas });
      return;
    }
    tiro++;
    cargar();
  }

  function parar(): void {
    if (estado !== 'afina') return;
    const jugada: Jugada = [altura, repeticiones];
    gana = valorar(nota, jugada);
    if (tiro) {
      jugadas.push(jugada);
      puntos = Math.max(puntos, gana);
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    marco.apuntar(tiro, gana);
    marco.rotular(tiro, puntos);
    pasar('golpe');
  }

  /** Los puntos salen cuando ya se ha oído la nota y entra la tuya. */
  function puntuado(): void {
    visto = true;
    if (gana) marco.premiar(`+${gana}`, w / 2, sitio() - ALTO * e - 74, Math.abs(error()) <= CLAVADA);
  }

  // ---- Dedos ----

  const escuchas = new AbortController(), { signal } = escuchas;
  function tocar(): void {
    if (estado !== 'afina') return;
    suena = true;
    calla = SIGUE;
    coro.sonar(frecuencia(altura));
  }
  // El dedo mueve el tono desde donde esté, y solo cuando toca: uno que se quedó puesto de antes no pega un salto.
  // Encima de los botones también vale: si rueda, busca, y si no, pulsa.
  let previo = 0, quieto = true, rapidez = 0, cuando = 0, pulsado: HTMLButtonElement | undefined;
  const encima = (b: HTMLElement, x: number, y: number) => b.classList.contains('ver') && Math.abs(x - b.offsetLeft - b.offsetWidth / 2) <= b.offsetWidth / 2 && Math.abs(y - b.offsetTop - b.offsetHeight / 2) <= b.offsetHeight / 2;
  arrastrar(columna, signal, alTocar => {
    if (alTocar && estado === 'golpe' && t > SALTA) siguiente();
    return !signal.aborted && estado !== 'golpe';
  }, {
    empezar: (x, y) => {
      previo = rapidez = 0;
      quieto = true;
      cuando = performance.now();
      dedos++;
      pulsado = [oreja, fijar].find(b => encima(b, x, y));
      if (!pulsado) tocar();
    },
    llevar: (_, dy) => {
      if (quieto) {
        if (Math.abs(dy) <= ROCE) return;
        quieto = false;
        previo = Math.sign(dy) * ROCE;
      }
      const paso = dy - previo, va = performance.now(), dt = Math.max(1, va - cuando) / 1000;
      previo = dy;
      cuando = va;
      rapidez = mezclar(rapidez, Math.abs(paso) / dt, 1 - Math.exp(-dt / PULSO));
      if (estado !== 'afina' || !paso) return;
      movido = true;
      fina = limitar(fina - paso * ganancia(rapidez), 0, ALTURAS);
      altura = Math.round(fina);
      tocar();
    },
    acabar: suelta => {
      dedos--;
      calla = SIGUE;
      if (suelta && quieto) pulsado?.click();
    },
  });
  // iPhone calla la app al salir de ella: el siguiente toque la despierta, y lo que se estuviera oyendo empieza otra vez.
  columna.addEventListener('pointerup', despertarSonido, { signal });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { despertarSonido(); return; }
    if (estado !== 'golpe' || t < FIN) pasar(estado);
  }, { signal });

  // ---- Avance ----

  function mover(dt: number): void {
    reloj += dt;
    fiesta = Math.max(0, fiesta - dt);
    // Sin sonido no se escucha ni corre el tiempo: se espera al toque que lo despierte.
    const dormido = sonidoDormido();
    if (!dormido || estado === 'golpe') t += dt;
    if (estado === 'llega' && t > LLEGA) pasar('escucha');
    else if (estado === 'escucha') {
      if (!sonadas++) coro.notas([frecuencia(nota.altura)], ESCUCHA);
      if (t > ESCUCHA + SILENCIO) pasar('afina');
    } else if (estado === 'afina') {
      // En la de prueba no hay prisa.
      if (tiro && !dormido) queda = Math.max(0, queda - dt);
      if (suena && !dedos && (calla -= dt) <= 0) { suena = false; coro.callar(); }
      // En cada fotograma, por si el sonido acaba de despertar con el dedo puesto.
      if (suena) coro.sonar(frecuencia(altura));
      if (!queda) parar();
    } else if (estado === 'golpe') {
      const va = FINAL[sonadas], suya = frecuencia(nota.altura), tuya = frecuencia(altura);
      if (va && t >= va[0]) coro.notas([[suya], [tuya], [suya, tuya]][sonadas++]!, va[1]);
      if (!visto && t > MIA) puntuado();
      if (!celebrado && t > FIN) {
        celebrado = true;
        if (Math.abs(error()) <= CLAVADA) { fiesta = FIESTA; sonidos.fanfarria(); }
        else if (!gana) { fiesta = FALLO; sonidos.fallo(); }
        siguiente();
        if (signal.aborted) return;
      }
    }

    const k = 1 - Math.exp(-dt * 11);
    mia = mezclar(mia, estado === 'afina' && suena ? 1 : 0, k);
    tiembla = mezclar(tiembla, estado === 'escucha' && t < ESCUCHA ? 1 : 0, k);
    tensa = mezclar(tensa, estado === 'afina' ? altura / ALTURAS : 0.5, k);
  }

  // ---- Dibujo ----

  /** Cuánto se aparta un cable de su sitio en `u`, de 0 a 1, con una onda de esa altura. */
  const onda = (u: number, a: number, fase = 0) => Math.sin(u * Math.PI) ** 0.5 * Math.sin(u * Math.PI * 2 * ONDAS * frecuencia(a) / MAS_GRAVE + fase);

  const sitio = () => oy + PINTURA.cableY * e;
  /** El cable, con su halo. `x0` y `x1`, en el paisaje; `y`, `cuelga` y lo que se `aparta`, en la pantalla. */
  function cable(aparta: (u: number) => number, grueso: number, color: string, { y = sitio(), cuelga = 12 * e, x0 = PINTURA.cableX, x1 = PINTURA.cableFin, claro = 1 } = {}): void {
    c.beginPath();
    for (let p = 0; p <= 220; p++) { const u = p / 220; c.lineTo(ox + mezclar(x0, x1, u) * e, y + Math.sin(u * Math.PI) * cuelga + aparta(u)); }
    c.globalAlpha = claro;
    if (claro === 1) { c.lineWidth = grueso + 3.5; c.strokeStyle = 'rgb(255 246 222 / .9)'; c.stroke(); }
    c.lineWidth = grueso; c.strokeStyle = color; c.stroke();
    c.globalAlpha = 1;
  }
  /** Una cuerda que vibra: va y viene más deprisa cuanto más aguda, y deja el rastro de hasta dónde llega. */
  function vibrar(a: number, alto: number, grueso: number, color: string, mas = {}): void {
    if (alto < 0.4) { cable(() => 0, grueso, color, mas); return; }
    const va = calma ? 1 : Math.cos(reloj * (15 + 15 * a / ALTURAS));
    if (!calma) for (const j of [-1, 1]) cable(u => onda(u, a) * alto * j, grueso * 0.8, color, { ...mas, claro: 0.28 });
    cable(u => onda(u, a) * alto * va, grueso, color, mas);
  }
  const bulto = (a: number) => mezclar(66, 34, a / ALTURAS) * e;

  function pintarCable(): void {
    c.lineJoin = c.lineCap = 'round';
    if (estado === 'golpe') { pintarFinal(); return; }
    const grueso = mezclar(7.5, 2.6, tensa), cuelga = mezclar(56, 6, tensa) * e;
    // La nota lo hace temblar siempre igual, sea cual sea.
    if (tiembla > 0.02) {
      for (const j of [-1, -0.7, -0.35, 0.35, 0.7, 1]) cable(u => Math.sin(u * Math.PI) * j * tiembla * 34 * e, grueso, CORAL, { cuelga, claro: 0.3 });
      cable(() => 0, grueso, CORAL, { cuelga });
    } else vibrar(altura, mia * bulto(altura), grueso, TINTA, { cuelga });
  }

  /** La nota, en su sitio, y la tuya más arriba si te has ido a lo agudo y más abajo si a lo grave. Clavada, son el mismo cable. */
  function pintarFinal(): void {
    const desvio = error(), clavada = Math.abs(desvio) <= CLAVADA, y = sitio(), entra = calma ? +(t > MIA) : 1 - (1 - limitar((t - MIA) * 3)) ** 3;
    const lejos = clavada ? 0 : -Math.sign(desvio) * mezclar(CERCA, ALTO, Math.sqrt(limitar(Math.abs(desvio) / PERDIDA))) * e, va = lejos * entra;
    // A la vez, el temblor se ve: los dos cables se hinchan y se paran tantas veces por segundo como hercios se llevan.
    const temblor = Math.abs(frecuencia(altura) - frecuencia(nota.altura)), late = calma || temblor > SE_VE ? 1 : Math.abs(Math.cos(Math.PI * temblor * Math.max(0, t - JUNTAS)));
    const golpe = (desde: number, dura: number) => limitar((t - desde) * 8) * limitar((desde + dura - t) * 5), [[, a], [, b], [, ab]] = FINAL as [[number, number], [number, number], [number, number]];
    const junto = golpe(JUNTAS, ab) * late, s = Math.max(golpe(SUYA, a), junto), m = Math.max(golpe(MIA, b), junto);
    vibrar(nota.altura, s * 22 * e, 5, CORAL);
    if (t < MIA) return;
    vibrar(altura, m * 22 * e, 5, clavada ? DORADO : TINTA, clavada ? {} : { y: y + va, x0: PINTURA.paloX, x1: PINTURA.paloFin });
    if (clavada || entra < 0.6) return;
    const x = w / 2, u = Math.sign(va), de = y + 12 * e, a1 = de + va - u * 5;
    c.beginPath(); c.moveTo(x, de); c.lineTo(x, a1);
    for (const l of [-1, 1]) { c.moveTo(x, a1); c.lineTo(x + 11 * l, a1 - u * 12); }
    c.globalAlpha = limitar((entra - 0.6) * 4);
    c.lineWidth = 10; c.strokeStyle = 'rgb(255 246 224 / .95)'; c.stroke(); c.lineWidth = 5; c.strokeStyle = CORAL; c.stroke();
    c.globalAlpha = 1;
  }

  function guia(): Guia | null {
    if (estado !== 'afina') return null;
    if (!movido) return { de: [w * 0.7, h * 0.76], a: [w * 0.7, h * 0.54], ...!tiro && { frase: 'Súbela o bájala' } };
    return tiro ? null : { de: [w / 2 + 44, fijar.offsetTop + fijar.offsetHeight * 0.45], frase: '¿Suena igual?' };
  }

  function pintar(): void {
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.drawImage(arte, ox, oy, PINTURA.ancho * e, PINTURA.alto * e);
    pintarCable();

    const afina = estado === 'afina', dormido = sonidoDormido(), escucha = !tiro && (estado === 'llega' || estado === 'escucha');
    // Hasta que no se ha buscado no se puede contestar: nadie fija la nota sin querer.
    fijar.classList.toggle('ver', afina && movido);
    oreja.classList.toggle('ver', afina && repeticiones < REPETICIONES && queda >= JUSTO);
    marco.barra(afina && tiro ? queda / TIEMPO : null);
    marco.guiar(dormido ? null : guia(), !tiro);
    dice.classList.toggle('ver', dormido || escucha);
    if (dormido || escucha) poner(dice, dormido ? 'Toca para que suene' : 'Escucha');
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchas.abort();
    coro.cerrar();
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
