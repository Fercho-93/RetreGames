import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { CORAL, TINTA, animar, arrastrar, calma, coma, crear, elegir, laminas, limitar, mezclar, montarEscena, montarTablero, papel, poner } from '../../nucleo/escena.ts';
import { crearCoro, despertarSonido, sonarEnSilencio, sonidoDormido, sonidos } from '../../nucleo/sonido.ts';
import urlPaisaje from './arte/paisaje.webp';
import urlGallo from './arte/gallo.webp';
import urlGorrion from './arte/gorrion.webp';
import './estilo.css';
import {
  ALTURAS, CLAVADA, COSTE, MAS_GRAVE, NOTAS_QUE_CUENTAN, PERDIDA, REPETICIONES, TIEMPO, centesimasPorPunto, crearPrograma, frecuencia, nombreDe, valorar, type Jugada,
} from './reglas.ts';

// El gallo canta una nota y quien juega la busca de oído. Los cables enseñan la onda de tu tono, tan apretada como aguda sea;
// la del gallo no se ve hasta el final, y entonces se pinta encima de la tuya.

/** Cómo está pintado el corral: los cables van de aislador a aislador, y el gallo pisa la paja. */
const PINTURA = { ancho: 1080, alto: 1920, cableX: 196, cableFin: 884, cableY: 700, salto: 62, galloX: 540, galloY: 1330, talla: 0.7 };
const GESTOS = { normal: 0, canta: 1, horror: 2, feliz: 3 };
/** Segundos que tu tono sigue sonando al levantar el dedo, para compararlo con calma con el que recuerdas. */
const SIGUE = 6;
/** Lo que tarda en contar un cambio de velocidad del dedo, en segundos: así el tono no pega tirones. */
const REPOSO = 0.05;
/** Ki-ki-ri-kí: cuándo entra cada sílaba y lo que dura, en segundos. Todas a la misma altura; la última se sostiene para que dé tiempo a cogerla. */
const CANTO: [number, number][] = [[0.1, 0.12], [0.28, 0.12], [0.46, 0.12], [0.68, 2]], FIN_DEL_CANTO = 2.9;
/** Al acabar: la del gallo, la tuya y las dos a la vez, que si no casan tiemblan. */
const SUYA = 0.25, MIA = 1.3, JUNTAS = 2.35, NOTA = 0.95, FINAL: [number, number][] = [[SUYA, NOTA], [MIA, NOTA], [JUNTAS, 2]];
/** Cuando ya se han oído, el gallo opina; y un rato después, la siguiente. */
const OPINA = JUNTAS + 2, FIN = OPINA + 2.55;
/** Ondas que hace en los cables la nota más grave. La más aguda hace cuatro veces más. */
const ONDAS = 2;
/** A partir de aquí, el gallo mete prisa. */
const PRISA = 6;

const FRASES = {
  empieza: ['¡Silencio, artista!', '¡Ejem, ejem!', '¡Atentos al do de pecho!'],
  afina: ['¡Búscala!', '¡Te toca, tenor!', '¡Venga, afina!'],
  prisa: ['¡Que se hace de día!', '¡Se me enfría la nota!'],
  clavada: ['¡Hijo mío!', '¡Eso es canela!', '¡Al Teatro Real!'],
  bien: ['¡Casi me engañas!', '¡Vas para corista!'],
  regular: ['Hum… de verbena.', 'En la ducha cuela.', '¡Eso lo canta mi primo!'],
  mal: ['¡Eso es una puerta!', '¡Has vaciado el corral!', '¡Mis gallinas!', '¡Llamo al veterinario!', '¡Un burro con anginas!'],
};

const semitonos = (error: number) => coma(Math.abs(error) / 100, 2);
const hercios = (altura: number) => coma(frecuencia(altura), 2);

type Estado = 'llega' | 'canta' | 'afina' | 'golpe';
interface Gorrion { sitio: number; mira: number; x: number; y: number; vx: number; vy: number; vuela: boolean }

let arte: Record<'corral' | 'gallo' | 'gorrion', HTMLImageElement>;
export async function montar(): Promise<void> {
  await montarEscena();
  const [corral, gallo, gorrion] = await laminas(urlPaisaje, urlGallo, urlGorrion) as [HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { corral, gallo, gorrion };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const programa = crearPrograma(op.semilla), jugadas: Jugada[] = [], coro = crearCoro();
  const tablero = montarTablero(caja, 'gallo', urlPaisaje, op, NOTAS_QUE_CUENTAN, ['Tu tono', 'Nota']);
  const { raiz, columna, datos, lecturas: [verTono, verNota], globo, premio, ayuda, letra } = tablero, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!;
  crear('', datos, 'span').textContent = 'Tiempo';
  const verTiempo = crear('', datos, 'span'), botones = crear('botones', columna);
  function boton(clase: string, alPulsar: () => void): HTMLButtonElement {
    const b = crear(`boton ${clase}`, botones, 'button') as HTMLButtonElement;
    b.type = 'button';
    b.onclick = alPulsar;
    return b;
  }
  const otra = boton('suave', repetir), fijar = boton('principal', parar);
  fijar.textContent = '¡Ahí!';
  // Una casilla fija por cifra: por deprisa que cambien, el número no baila.
  const cifras = Array.from({ length: 7 }, (_, i) => crear(i === 4 ? 'decimal' : '', verTono.valor, 'span'));
  crear('unidad', verTono.valor, 'span').textContent = 'Hz';
  sonarEnSilencio(true);

  // ---- Medidas ----

  let w = 1, h = 1, ppp = 1, e = 1, ox = 0, oy = 0;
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
  }

  // ---- Estado de la partida ----

  let estado: Estado = 'llega', t = 0, tiro = 0, puntos = 0, reloj = 0;
  let canto = programa[0]!, altura = canto.salida, repeticiones = 0, queda = TIEMPO, silaba = 0, gana = 0;
  /** `fina`: la altura con decimales, que es lo que mueve el dedo. Lo que suena, se lee y se fija es `altura`, siempre entera. */
  let fina = altura, ultimoDy = 0, ultima = 0, rapidez = 0, meneo = 0, dedo = false, calla = 0;
  let suena = false, tocado = false, avisado = false, antes = '', ficha = 0;
  /** Lo que se mueven los cables con tu tono, con el del gallo y por el puro estruendo, de 0 a 1. */
  let mia = 0, suya = 0, tiembla = 0;
  const gorriones: Gorrion[] = [0.16, 0.27, 0.8].map((sitio, i) => ({ sitio, mira: i ? -1 : 1, x: 0, y: 0, vx: 0, vy: 0, vuela: false }));

  const error = () => altura - canto.altura;
  function pasar(a: Estado): void { estado = a; t = 0; }
  function decir(texto: string): void { globo.textContent = texto; globo.classList.add('ver'); }

  function cargar(): void {
    canto = programa[tiro]!;
    altura = fina = canto.salida;
    repeticiones = gana = 0;
    queda = TIEMPO;
    tocado = avisado = false;
    for (const g of gorriones) g.vuela = false;
    premio.classList.remove('ver');
    decir(tiro === 1 ? '¡Ahora va en serio!' : elegir(FRASES.empieza));
    pasar('llega');
    tablero.rotular(tiro, puntos);
  }

  function cantar(): void {
    coro.callar();
    suena = false;
    silaba = 0;
    globo.classList.remove('ver');
    pasar('canta');
  }

  function repetir(): void {
    if (estado !== 'afina' || repeticiones === REPETICIONES) return;
    repeticiones++;
    cantar();
  }

  function siguiente(): void {
    if (tiro === NOTAS_QUE_CUENTAN) {
      cerrar();
      op.alTerminar({ puntos, jugadas });
      return;
    }
    coro.cortar();
    tiro++;
    cargar();
  }

  function parar(): void {
    if (estado !== 'afina') return;
    coro.callar();
    suena = false;
    silaba = 0;
    const jugada: Jugada = [altura, repeticiones], desvio = error();
    gana = valorar(canto, jugada);
    if (tiro) {
      jugadas.push(jugada);
      puntos = Math.max(puntos, gana);
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    tablero.apuntar(tiro, gana);
    tablero.rotular(tiro, puntos);
    antes = Math.abs(desvio) <= CLAVADA ? 'antes, clavada' : `antes ${semitonos(desvio)} ${desvio < 0 ? 'bajo' : 'alto'}`;
    globo.classList.remove('ver');
    pasar('golpe');
  }

  /** Cuando ya se han oído las dos notas, el gallo opina. */
  function opinar(): void {
    const lejos = Math.abs(error());
    decir(elegir(lejos <= CLAVADA * 2 ? FRASES.clavada : lejos <= 100 ? FRASES.bien : lejos <= 250 ? FRASES.regular : FRASES.mal));
    if (gana) {
      premio.textContent = `+${gana}`;
      premio.classList.toggle('oro', lejos <= CLAVADA * 2);
      premio.classList.add('ver');
    }
    if (lejos <= CLAVADA * 2) sonidos.fanfarria();
    else if (lejos > 250) {
      sonidos.fallo();
      gorriones.forEach((g, i) => { g.vuela = true; g.vx = (i - 1) * 90 + 40; g.vy = -150 - i * 30; });
    }
  }

  // ---- Dedos ----

  const escuchas = new AbortController(), { signal } = escuchas;
  arrastrar(lienzo, signal, () => estado === 'afina', {
    empezar: () => {
      fina = altura;
      ultimoDy = rapidez = 0;
      ultima = performance.now();
      suena = tocado = dedo = true;
      globo.classList.remove('ver');
      coro.sonar(frecuencia(altura));
    },
    llevar: (_, dy) => {
      const ahora = performance.now(), dt = Math.max(1, ahora - ultima) / 1000, paso = dy - ultimoDy;
      ultima = ahora;
      ultimoDy = dy;
      rapidez = mezclar(rapidez, Math.abs(paso) / dt, 1 - Math.exp(-dt / REPOSO));
      meneo = Math.max(meneo, Math.min(1, rapidez / 500));
      fina = limitar(fina - paso * centesimasPorPunto(rapidez), 0, ALTURAS);
      altura = Math.round(fina);
      if (suena) coro.sonar(frecuencia(altura));
    },
    acabar: () => { dedo = false; calla = SIGUE; },
  });
  lienzo.addEventListener('pointerdown', () => { if (estado === 'golpe' && t > MIA + NOTA && tiro < NOTAS_QUE_CUENTAN) siguiente(); }, { signal });
  // iPhone calla la app al salir de ella: el siguiente toque la despierta, y lo que se estuviera cantando empieza otra vez.
  columna.addEventListener('pointerup', despertarSonido, { signal });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { despertarSonido(); return; }
    coro.callar();
    coro.cortar();
    suena = false;
    if (estado === 'canta') cantar();
    else if (estado === 'golpe' && t < OPINA) t = silaba = 0;
  }, { signal });

  // ---- Avance ----

  function mover(dt: number): void {
    reloj += dt;
    // Sin sonido no se canta ni corre el tiempo: se espera al toque que lo despierte.
    const dormido = sonidoDormido();
    if (!dormido || estado === 'golpe' && t > OPINA) t += dt;
    if (estado === 'llega' && t > 1) cantar();
    else if (estado === 'canta') {
      const va = CANTO[silaba];
      if (va && t >= va[0]) { silaba++; coro.nota(frecuencia(canto.altura), 0, va[1]); }
      if (t > FIN_DEL_CANTO) { if (!repeticiones) decir(elegir(FRASES.afina)); pasar('afina'); }
    } else if (estado === 'afina') {
      if (!dormido) queda -= dt;
      if (suena && !dedo && (calla -= dt) <= 0) { suena = false; coro.callar(); }
      // En cada fotograma, por si el sonido acaba de despertar con el dedo puesto.
      if (suena) coro.sonar(frecuencia(altura));
      if (queda < PRISA && !avisado) { avisado = true; decir(elegir(FRASES.prisa)); }
      if (queda <= 0) { queda = 0; parar(); }
    } else if (estado === 'golpe') {
      const va = FINAL[silaba];
      if (va && t >= va[0]) {
        const volumen = silaba === 2 ? 0.6 : 1;
        if (silaba !== 1) coro.nota(frecuencia(canto.altura), 0, va[1], volumen);
        if (silaba) coro.nota(frecuencia(altura), 0, va[1], volumen);
        silaba++;
      }
      if (silaba === 3 && t >= OPINA) { silaba++; opinar(); }
      if (t > FIN) siguiente();
    }
    if (signal.aborted) return;

    const golpe = estado === 'golpe', k = 1 - Math.exp(-dt * 11);
    meneo *= Math.exp(-dt * 4);
    mia = mezclar(mia, golpe && t > MIA ? 1 : suena ? 0.72 + 0.4 * meneo : tocado && estado === 'afina' ? 0.45 : 0, k);
    suya = mezclar(suya, golpe && t > SUYA ? 1 : 0, k);
    tiembla = mezclar(tiembla, cantando() ? 1 : 0, k);
    for (const g of gorriones) {
      if (g.vuela) { g.x += g.vx * dt; g.y += g.vy * dt; g.vy -= 60 * dt; } else { g.x = mezclar(g.x, 0, 1 - Math.exp(-dt * 4)); g.y = mezclar(g.y, 0, 1 - Math.exp(-dt * 4)); g.vx = g.vy = 0; }
    }
    ficha = golpe && t > MIA + 0.3 ? Math.min(1, ficha + dt * 4) : Math.max(0, ficha - dt * 5);
  }

  /** Si el gallo tiene el pico abierto. */
  function cantando(): boolean {
    if (estado === 'golpe') return t > SUYA && t < SUYA + NOTA || t > JUNTAS && t < OPINA;
    return estado === 'canta' && CANTO.some(([a, dura]) => t >= a && t < a + dura);
  }

  // ---- Dibujo ----

  /** Cuánto se aparta un cable de su sitio en `u`, de 0 a 1, con una onda de esa altura. */
  const onda = (u: number, a: number, i: number) => Math.sin(u * Math.PI) ** 0.5 * Math.sin(u * Math.PI * 2 * ONDAS * frecuencia(a) / MAS_GRAVE - i * 0.16);
  const latido = () => calma ? 1 : 0.86 + 0.14 * Math.sin(reloj * 17);

  function pintarCables(): void {
    const x0 = ox + PINTURA.cableX * e, ancho = (PINTURA.cableFin - PINTURA.cableX) * e, alto = 29 * e, pasos = 150;
    /** `fuerza`: cuánto se mueve esa onda. El puro estruendo del gallo la agita sin decir su altura. */
    const cable = (i: number, a: number, fuerza: number) => {
      c.beginPath();
      for (let p = 0; p <= pasos; p++) {
        const u = p / pasos, ruido = tiembla * Math.sin(u * Math.PI) * Math.sin(reloj * 61 + i * 2 + p * 1.9) * 3.5 * e;
        c.lineTo(x0 + u * ancho, oy + (PINTURA.cableY + i * PINTURA.salto) * e + Math.sin(u * Math.PI) * 9 * e + onda(u, a, i) * alto * fuerza * latido() + ruido);
      }
    };
    c.lineJoin = c.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      cable(i, altura, mia);
      c.lineWidth = 5.4; c.strokeStyle = 'rgb(255 246 222 / .85)'; c.stroke();
      c.lineWidth = 2.4; c.strokeStyle = TINTA; c.stroke();
    }
    if (suya > 0.02) for (let i = 0; i < 5; i++) {
      cable(i, canto.altura, suya);
      c.globalAlpha = suya;
      c.lineWidth = 2.6; c.strokeStyle = CORAL; c.setLineDash([9, 6]); c.stroke(); c.setLineDash([]);
      c.globalAlpha = 1;
    }
    const k = 0.62 * e;
    gorriones.forEach((g, n) => {
      const bota = g.vuela ? 0 : (onda(g.sitio, altura, 0) * mia * latido() + tiembla * Math.sin(reloj * 40 + n) * 0.2) * alto;
      c.save();
      c.translate(x0 + g.sitio * ancho + g.x, oy + PINTURA.cableY * e + Math.sin(g.sitio * Math.PI) * 9 * e + bota + g.y - 1);
      c.scale(g.vuela ? Math.sign(g.vx) || 1 : g.mira, 1);
      const alas = g.vuela && Math.sin(reloj * 34 + n) > 0 || !g.vuela && Math.abs(g.y) > 4;
      c.drawImage(arte.gorrion, alas ? 140 : 0, 0, 140, 120, -70 * k, -104 * k, 140 * k, 120 * k);
      c.restore();
    });
  }

  function pintarGallo(): void {
    const k = PINTURA.talla * e, x = ox + PINTURA.galloX * e, y = oy + PINTURA.galloY * e, canta = cantando(), opina = estado === 'golpe' && t > OPINA, lejos = Math.abs(error());
    const gesto = canta ? 'canta' : opina ? lejos <= 100 ? 'feliz' : lejos > 250 ? 'horror' : 'normal' : 'normal';
    const salta = calma ? 0 : gesto === 'feliz' ? Math.abs(Math.sin(t * 9)) * 24 : 0;
    c.beginPath(); c.ellipse(x + 8 * k, y - 2 * k, (92 - salta) * k, 12 * k, 0, 0, 7); c.fillStyle = 'rgb(110 66 40 / .34)'; c.fill();
    c.save();
    c.translate(x, y - salta * k);
    // Respira, ladea la cabeza mientras te escucha y tiembla con lo que canta.
    c.rotate(calma ? 0 : canta ? Math.sin(reloj * 50) * 0.006 : gesto === 'horror' ? Math.sin(reloj * 46) * 0.03 * Math.exp((OPINA - t) * 1.2) : suena ? Math.sin(reloj * 5) * 0.022 : Math.sin(reloj * 1.5) * 0.01);
    c.scale(1, 1 + (calma ? 0 : canta ? 0.03 : Math.sin(reloj * 2.3) * 0.007));
    c.drawImage(arte.gallo, GESTOS[gesto] * 460, 0, 460, 580, -220 * k, -562 * k, 460 * k, 580 * k);
    c.restore();
    if (!canta) return;
    // El canto, que sale del pico.
    c.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const f = calma ? (i + 1) / 4 : (reloj * 1.8 + i / 3) % 1, r = (30 + f * 110) * k;
      for (const [g, color] of [[7, '#fff6dc'], [3.4, CORAL]] as const) { c.beginPath(); c.arc(x + 168 * k, y - 462 * k, r, -1.05, 0.05); c.globalAlpha = 1 - f; c.lineWidth = g; c.strokeStyle = color; c.stroke(); }
    }
    c.globalAlpha = 1;
  }

  /** Cuánto se ha ido y hacia dónde: las dos notas en una regla de semitonos, con el gallo en el centro. */
  function pintarFicha(): void {
    const ancho = Math.min(w - 24, 340), alto = 146, desvio = error(), medio = ancho / 2, X = (d: number) => medio + limitar(d / PERDIDA, -1, 1) * (medio - 26), y = 62;
    const clavada = Math.abs(desvio) <= CLAVADA;
    c.save();
    c.translate((w - ancho) / 2, botones.offsetTop + botones.offsetHeight - alto);
    c.globalAlpha = ficha * 0.98;
    papel(c, ancho, alto);
    c.fillStyle = c.strokeStyle = TINTA;
    c.font = letra; c.textAlign = 'center';
    c.fillText((clavada ? '¡Clavada!' : `${semitonos(desvio)} semitonos por ${desvio < 0 ? 'debajo' : 'arriba'}`) + (repeticiones ? `, y −${COSTE * repeticiones} por repetir` : ''), medio, 25, ancho - 24);
    c.lineWidth = 1.5; c.globalAlpha = ficha * 0.45;
    c.beginPath(); c.moveTo(X(-PERDIDA), y); c.lineTo(X(PERDIDA), y);
    for (let s = -6; s <= 6; s++) { c.moveTo(X(s * 100), y - 5); c.lineTo(X(s * 100), y + 5); }
    c.stroke();
    c.globalAlpha = ficha;
    // Del gallo a ti: el trecho que falta.
    const mio = X(desvio);
    c.lineWidth = 4; c.lineCap = 'round'; c.strokeStyle = CORAL; c.beginPath(); c.moveTo(medio, y); c.lineTo(mio, y); c.stroke();
    c.beginPath(); c.arc(medio, y, 8, 0, 7); c.fillStyle = CORAL; c.fill();
    c.beginPath(); c.moveTo(mio, y - 4); c.lineTo(mio - 8, y - 19); c.lineTo(mio + 8, y - 19); c.closePath(); c.fillStyle = TINTA; c.fill();
    c.font = letra.replace('700 13px', '600 12px'); c.globalAlpha = ficha * 0.7;
    c.textAlign = 'left'; c.fillText('grave', 16, y + 20); c.textAlign = 'right'; c.fillText('agudo', ancho - 16, y + 20);
    c.globalAlpha = ficha; c.font = letra; c.textAlign = 'center';
    const pie = (rotulo: string, texto: string, x: number, color: string) => {
      c.fillStyle = color;
      c.font = letra.replace('700 13px', '600 12px'); c.fillText(rotulo, x, 108, ancho / 3 - 8);
      c.font = letra.replace('700 13px', '800 16px'); c.fillText(texto, x, 128, ancho / 3 - 8);
    };
    pie(`Gallo, ${nombreDe(canto.altura)}`, `${hercios(canto.altura)} Hz`, ancho * 0.185, '#a83e28');
    pie('Diferencia', `${desvio < 0 ? '−' : desvio ? '+' : ''}${coma(Math.abs(frecuencia(altura) - frecuencia(canto.altura)), 2)} Hz`, medio, TINTA);
    pie(`Tú, ${nombreDe(altura)}`, `${hercios(altura)} Hz`, ancho * 0.815, TINTA);
    c.restore();
  }

  function pintar(): void {
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.drawImage(arte.corral, ox, oy, PINTURA.ancho * e, PINTURA.alto * e);
    pintarCables();
    pintarGallo();
    if (ficha > 0) pintarFicha();

    // Rótulos que siguen al dibujo.
    const afina = estado === 'afina';
    columna.classList.toggle('mandos', estado !== 'golpe');
    columna.classList.toggle('ensena', !tiro && estado !== 'golpe' || sonidoDormido());
    columna.classList.toggle('arrastra', !tiro && afina && !tocado);
    otra.disabled = !afina || repeticiones === REPETICIONES;
    fijar.disabled = !afina || !tocado;
    poner(otra, repeticiones === REPETICIONES ? 'No repito' : `Otra vez −${COSTE}`);
    poner(verTiempo, `${Math.ceil(queda)} s`);
    verTiempo.classList.toggle('prisa', queda < PRISA && estado !== 'golpe');
    poner(verNota.valor, tocado ? nombreDe(altura) : '');
    poner(verNota.antes, antes);
    const texto = tocado ? hercios(altura).padStart(7) : '   —   ';
    cifras.forEach((n, i) => poner(n, texto[i]!));
    poner(ayuda, sonidoDormido() ? 'Toca la pantalla para que suene' : !afina ? 'Escucha y quédate con la nota' : !tocado ? 'Arrastra: arriba, más agudo' : dedo ? 'Deprisa recorres, despacio afinas' : '¿Es esa? Pulsa «¡Ahí!»');
    const arriba = op.marca ? 218 : 182, gx = ox + (PINTURA.galloX + 130) * e, gy = oy + (PINTURA.galloY - 330) * e;
    globo.style.left = `${limitar(gx, 12, w - 146)}px`;
    globo.style.top = `${Math.max(gy, arriba + 40)}px`;
    premio.style.left = `${w * 0.22}px`;
    premio.style.top = `${oy + (PINTURA.galloY - 330) * e}px`;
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
