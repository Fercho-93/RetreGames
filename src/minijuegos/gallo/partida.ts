import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { CORAL, TINTA, animar, arrastrar, calma, coma, crear, elegir, laminas, limitar, mezclar, montarEscena, montarTablero, papel, poner } from '../../nucleo/escena.ts';
import { crearCoro, despertarSonido, sonarEnSilencio, sonidoDormido, sonidos } from '../../nucleo/sonido.ts';
import urlCorral from './arte/corral.webp';
import urlGallo from './arte/gallo.webp';
import urlGorrion from './arte/gorrion.webp';
import './estilo.css';
import {
  ALTURAS, CLAVADA, COSTE, MAS_GRAVE, NOTAS_QUE_CUENTAN, PERDIDA, REPETICIONES, TIEMPO, crearPrograma, frecuencia, nombreDe, valorar, type Jugada,
} from './reglas.ts';

// El gallo canta una nota y quien juega la busca de oído. Los cables enseñan la onda de tu tono, tan apretada como aguda sea;
// la del gallo no se ve hasta el final, y entonces se pinta encima de la tuya.

/** Cómo está pintado el corral: los cables van de aislador a aislador, y el gallo pisa la paja. */
const PINTURA = { ancho: 1080, alto: 1920, cableX: 196, cableFin: 884, cableY: 700, salto: 62, galloX: 540, galloY: 1330, talla: 0.7 };
const GESTOS = { normal: 0, canta: 1, horror: 2, feliz: 3 };
/** Centésimas de semitono por punto de arrastre: un semitono son unos 30 puntos. */
const FINURA = 3.4;
/** Ki-ki-ri-kí: cuándo entra cada sílaba y lo que dura, en segundos. Todas a la misma altura. */
const CANTO: [number, number][] = [[0.1, 0.13], [0.3, 0.13], [0.5, 0.13], [0.72, 1.35]], FIN_DEL_CANTO = 2.2;
/** Al acabar: la del gallo, la tuya y las dos a la vez, que si no casan tiemblan. */
const SUYA = 0.25, MIA = 1.3, JUNTAS = 2.35, NOTA = 0.95, FIN = 4.9;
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

type Estado = 'llega' | 'canta' | 'afina' | 'golpe';
interface Gorrion { sitio: number; mira: number; x: number; y: number; vx: number; vy: number; vuela: boolean }

let arte: Record<'corral' | 'gallo' | 'gorrion', HTMLImageElement>;
export async function montar(): Promise<void> {
  await montarEscena();
  const [corral, gallo, gorrion] = await laminas(urlCorral, urlGallo, urlGorrion) as [HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { corral, gallo, gorrion };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const programa = crearPrograma(op.semilla), jugadas: Jugada[] = [], coro = crearCoro();
  const tablero = montarTablero(caja, 'gallo', urlCorral, op, NOTAS_QUE_CUENTAN, ['Tu nota', 'Hercios']);
  const { raiz, columna, datos, lecturas: [verNota, verHercios], globo, premio, ayuda, letra } = tablero, lienzo = document.createElement('canvas');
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
  let canto = programa[0]!, altura = canto.salida, desde = 0, repeticiones = 0, queda = TIEMPO, silaba = 0, gana = 0;
  let suena = false, tocado = false, avisado = false, antes = '', ficha = 0;
  /** Lo que se mueven los cables con tu tono, con el del gallo y por el puro estruendo, de 0 a 1. */
  let mia = 0, suya = 0, tiembla = 0;
  const gorriones: Gorrion[] = [0.16, 0.27, 0.8].map((sitio, i) => ({ sitio, mira: i ? -1 : 1, x: 0, y: 0, vx: 0, vy: 0, vuela: false }));

  const error = () => altura - canto.altura;
  function pasar(a: Estado): void { estado = a; t = 0; }
  function decir(texto: string): void { globo.textContent = texto; globo.classList.add('ver'); }

  function cargar(): void {
    canto = programa[tiro]!;
    altura = canto.salida;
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
    coro.nota(frecuencia(canto.altura), SUYA, NOTA);
    coro.nota(frecuencia(altura), MIA, NOTA);
    coro.nota(frecuencia(canto.altura), JUNTAS, NOTA * 1.5, 0.7);
    coro.nota(frecuencia(altura), JUNTAS, NOTA * 1.5, 0.7);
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
      sonidos.cacareo();
      gorriones.forEach((g, i) => { g.vuela = true; g.vx = (i - 1) * 90 + 40; g.vy = -150 - i * 30; });
    }
  }
  const OPINA = JUNTAS + NOTA * 1.5;

  // ---- Dedos ----

  const escuchas = new AbortController(), { signal } = escuchas;
  arrastrar(lienzo, signal, () => estado === 'afina', {
    empezar: () => { desde = altura; suena = tocado = true; globo.classList.remove('ver'); coro.sonar(frecuencia(altura)); },
    llevar: (_, dy) => {
      altura = Math.round(limitar(desde - dy * FINURA, 0, ALTURAS));
      if (suena) coro.sonar(frecuencia(altura));
    },
    acabar: () => { suena = false; coro.callar(); },
  });
  lienzo.addEventListener('pointerdown', () => { if (estado === 'golpe' && t > MIA + NOTA && tiro < NOTAS_QUE_CUENTAN) siguiente(); }, { signal });
  // iPhone calla la app al salir de ella: el siguiente toque la despierta, y si estaba cantando el gallo, empieza otra vez.
  columna.addEventListener('pointerup', despertarSonido, { signal });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { despertarSonido(); return; }
    coro.callar();
    coro.cortar();
    suena = false;
    if (estado === 'canta') cantar();
  }, { signal });

  // ---- Avance ----

  function mover(dt: number): void {
    reloj += dt;
    // Sin sonido no se canta: se espera al toque que lo despierte.
    if (!(sonidoDormido() && (estado === 'llega' || estado === 'canta'))) t += dt;
    if (estado === 'llega' && t > 1) cantar();
    else if (estado === 'canta') {
      const va = CANTO[silaba];
      if (va && t >= va[0]) { silaba++; coro.nota(frecuencia(canto.altura), 0, va[1]); }
      if (t > FIN_DEL_CANTO) { if (!repeticiones) decir(elegir(FRASES.afina)); pasar('afina'); }
    } else if (estado === 'afina') {
      queda -= dt;
      if (queda < PRISA && !avisado) { avisado = true; decir(elegir(FRASES.prisa)); }
      if (queda <= 0) { queda = 0; parar(); }
    } else if (estado === 'golpe') {
      if (t >= OPINA && t - dt < OPINA) opinar();
      if (t > OPINA + FIN - JUNTAS) siguiente();
    }
    if (signal.aborted) return;

    const golpe = estado === 'golpe', k = 1 - Math.exp(-dt * 11);
    mia = mezclar(mia, suena || golpe && t > MIA ? 1 : tocado && estado === 'afina' ? 0.45 : 0, k);
    suya = mezclar(suya, golpe && t > SUYA ? 1 : 0, k);
    tiembla = mezclar(tiembla, cantando() ? 1 : 0, k);
    for (const g of gorriones) {
      if (g.vuela) { g.x += g.vx * dt; g.y += g.vy * dt; g.vy -= 60 * dt; } else { g.x = mezclar(g.x, 0, 1 - Math.exp(-dt * 4)); g.y = mezclar(g.y, 0, 1 - Math.exp(-dt * 4)); g.vx = g.vy = 0; }
    }
    ficha = golpe && t > MIA + 0.3 ? Math.min(1, ficha + dt * 4) : Math.max(0, ficha - dt * 5);
  }

  /** Si el gallo tiene el pico abierto. */
  function cantando(): boolean {
    if (estado === 'golpe') return t > SUYA && t < SUYA + NOTA;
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
    const ancho = Math.min(w - 24, 340), alto = 124, desvio = error(), medio = ancho / 2, X = (d: number) => medio + limitar(d / PERDIDA, -1, 1) * (medio - 26), y = 62;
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
    const pie = (texto: string, x: number, color: string) => { c.fillStyle = color; c.fillText(texto, x, 107, medio - 16); };
    const cuenta = (a: number) => `${nombreDe(a)}, ${Math.round(frecuencia(a))} Hz`;
    pie(`Gallo: ${cuenta(canto.altura)}`, medio * 0.52, '#a83e28');
    pie(`Tú: ${cuenta(altura)}`, medio * 1.48, TINTA);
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
    poner(verNota.valor, tocado ? nombreDe(altura) : '—');
    poner(verNota.antes, antes || ' ');
    poner(verHercios.valor, tocado ? String(Math.round(frecuencia(altura))) : '—');
    poner(verHercios.antes, repeticiones ? `oído de más: ${repeticiones}` : ' ');
    poner(ayuda, sonidoDormido() ? 'Toca la pantalla para que suene' : !afina ? 'Escucha y quédate con la nota' : !tocado ? 'Arrastra: arriba, más agudo' : suena ? 'Busca la misma nota' : '¿Es esa? Pulsa «¡Ahí!»');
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
