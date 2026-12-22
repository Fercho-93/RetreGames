import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import {
  CORAL, TINTA, animar, arrastrar, calma, coma, crear, lado, laminas, largo, limitar, mezclar, montarEscena, montarTablero, papel, poner, redondo,
} from '../../nucleo/escena.ts';
import { sonidos } from '../../nucleo/sonido.ts';
import urlBola from './arte/bola.webp';
import urlBoliche from './arte/boliche.webp';
import urlPaisaje from './arte/paisaje.webp';
import './estilo.css';
import {
  ALZA_MAXIMA, ALZA_MINIMA, BOLA, BOLICHE, FUERZA_MINIMA, GIRO_MAXIMO, PASO, PEGADA, PISTA, SUELOS, TIRADAS, aconsejar, anotar, crearCondiciones, desvio,
  lanzar, pulso, simular, velocidadDe, type Estado as Foto, type Jugada, type Piedra, type Plano, type Punto, type Vuelo,
} from './reglas.ts';

// La escena apunta, la izquierda da retroceso y la barra de la derecha lanza. Lo que se pone se queda puesto.
// La cámara sigue a la bola sin cortar y se acerca cuanto más se arrima.

/** Grados que se mueve la puntería por punto de dedo. La inclinación tiene más recorrido y va más deprisa. */
const GRADOS = 0.05, GRADOS_ALZA = 0.12;
/** Puntos de dedo, como poco, para la fuerza entera: en pantallas bajas el carril mide la mitad y no dejaría afinar. */
const TIRON = 190;
/**
 * La fuerza sigue al dedo hasta que frena. Desde ahí, si va despacio anda a la quinta parte: unos 3 cm de pista por punto en vez de 13.
 * Tirar despacio desde el principio no la encoge, que en pantallas bajas no daría la mano. En puntos por segundo.
 */
const FINO = 0.2, QUIETO = 12, DESPACIO = 20, DEPRISA = 130;
/** Lo que tarda el dedo en despegarse, en ms: lo que ruede entretanto no cuenta. */
const DESPEGA = 70;
/** Lo que se acerca la cámara cuando la bola llega al boliche: ahí se decide por centímetros. */
const ACERCA = 2.4;
/** Lo que tarda el brazo en pasar de atrás a adelante, y lo que tarda la bola en salir de la mano a la pista. */
const BRAZO = 0.13, SALE = 0.34;
/** Cómo está pintado el paisaje: horizonte, distancia focal, altura de los ojos y metros que quedan por detrás del círculo. */
const PINTURA = { ancho: 1080, alto: 1920, horizonte: 690, focal: 2200, ojo: 1.9, atras: 0.8 };
type Estado = 'lista' | 'tensa' | 'suelta' | 'vuela' | 'golpe';
type V3 = [number, number, number];
interface Mota { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; dura: number; r: number }

/** Color que toma la pista según el suelo. Las piedras que estorban se dibujan aparte: son las de las reglas, y no hay otras. */
const TONOS = { tierra: 'rgb(176 98 52 / .2)', gravilla: 'rgb(128 128 134 / .26)', arena: 'rgb(255 236 190 / .3)' };

const suave = (k: number) => k * k * (3 - 2 * k);
/** Por debajo del centímetro, en milímetros: ahí aún hay once puntos. */
const medida = (n: number) => n < 0.0095 ? `${Math.round(n * 1000)} mm` : largo(n);

/** El valor que marcaba el dedo justo antes de despegarse. Si en ese rato ha cambiado mucho es que era adrede. */
function firme(tope: number) {
  let rastro: [number, number][] = [];
  return {
    empezar(v: number): void { rastro = [[-Infinity, v]]; },
    llevar(v: number): number { rastro.push([performance.now(), v]); return v; },
    acabar(v: number): number {
      const limite = performance.now() - DESPEGA, antes = rastro.filter(([ms]) => ms <= limite).at(-1)?.[1] ?? v;
      return Math.abs(antes - v) <= tope ? antes : v;
    },
  };
}

let arte: Record<'paisaje' | 'bola' | 'boliche', HTMLImageElement>;
export async function montar(): Promise<void> {
  await montarEscena();
  const [paisaje, bola, boliche] = await laminas(urlPaisaje, urlBola, urlBoliche) as [HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { paisaje, bola, boliche };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const condiciones = crearCondiciones(op.semilla), { boliche: sitio, suelo, caida } = condiciones, jugadas: Jugada[] = [];
  const tablero = montarTablero(caja, 'petanca', urlPaisaje, op, TIRADAS, ['Inclinación', 'Giro']);
  const { raiz, columna, datos, punteria, lecturas: [verAlza, verGiro], premio, ayuda, letra } = tablero, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!;
  crear('', datos, 'span').textContent = `${coma(redondo(Math.hypot(sitio.x, sitio.z), 10), 1)} m`;
  crear('', datos, 'span').textContent = SUELOS[suelo].nombre;
  crear(caida < 0 ? 'veleta izda' : 'veleta', datos, 'span');
  crear('', datos, 'span').textContent = `${coma(Math.abs(caida))} %`;
  const mandoEfecto = tablero.mando('retroceso izquierda', 'Retroceso'), mandoFuerza = tablero.mando('fuerza', 'Fuerza'), velocidad = crear('velocidad', mandoFuerza.zona);

  // ---- Cámara: la misma con la que está pintado el paisaje ----

  let w = 1, h = 1, ppp = 1, e = 1, ox = 0, oy = 0, reposo = 0;
  function medir(): void {
    const talla = tablero.medir();
    if (!talla) return;
    ({ w, h } = talla);
    ppp = Math.min(2.5, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    e = Math.max(w / PINTURA.ancho, h / PINTURA.alto);
    ox = (w - PINTURA.ancho * e) / 2;
    oy = (h - PINTURA.alto * e) * 0.4;
    // La bola en la mano deja sitio a la ayuda que sale debajo.
    reposo = Math.min(h * 0.795, punteria.offsetTop - w * 0.098 - 60);
  }
  /** Puntos por metro a esa distancia. */
  const escala = (z: number) => e * PINTURA.focal / Math.max(0.3, z + PINTURA.atras);
  const P = (x: number, y: number, z: number): [number, number] => {
    const k = escala(z);
    return [ox + e * PINTURA.ancho / 2 + x * k, oy + e * PINTURA.horizonte + (PINTURA.ojo - y) * k];
  };

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, reloj = 0, tiro = 0;
  /** La mejor tirada hasta ahora. */
  let puntos = 0;
  /** Lo que marcan los mandos; los demás van detrás con suavidad. */
  const quiere = { giro: 0, alza: 30, fuerza: 0, retroceso: 0 };
  let fuerza = 0, { giro, alza, retroceso } = quiere, aguante = 0, llega = 0, fuerzaSuelta = 0.5;
  let tirada: Jugada = [0, 0, 0, 0, 0];
  let vuelo: Vuelo | null = null, paso = 0, oidos = 0, cima = 0, ficha = 0, aviso = '', consejo = '', china = 0;
  let motas: Mota[] = [], huellas: { p: Plano; r: number }[] = [], marcas: Plano[] = [];
  let zoom = 0, mira: [number, number] = [0, 0], apuntado = false, prisa = false;
  /** Ejes de la bola, para que las estrías giren con ella. */
  let ejes: [V3, V3, V3] = [[0.55, 0.8, 0.24], [0.83, -0.56, 0], [0.13, 0.2, -0.97]];

  function pasar(a: Estado): void { estado = a; t = 0; }

  function cargar(): void {
    fuerza = quiere.fuerza = 0;
    vuelo = null;
    motas = [];
    huellas = [];
    premio.classList.remove('ver');
    llega = 0;
    pasar('lista');
    tablero.rotular(tiro, puntos);
  }

  function siguiente(): void {
    if (tiro === TIRADAS) {
      cerrar();
      op.alTerminar({ puntos, jugadas });
      return;
    }
    tiro++;
    sonidos.recargar();
    cargar();
  }

  /** Sin lanzar: el brazo vuelve a su sitio. */
  function aflojar(): void {
    quiere.fuerza = 0;
    pasar('lista');
  }

  function soltar(): void {
    if (quiere.fuerza < FUERZA_MINIMA) { aflojar(); return; }
    fuerza = quiere.fuerza;
    // Se tira con la jugada ya redondeada: así el recálculo da exactamente lo mismo.
    const jugada = anotar(quiere.giro, quiere.alza, fuerza, quiere.retroceso, aguante), p = pulso(jugada[4] / 1000, jugada[2] / 1000);
    giro = quiere.giro + p.giro;
    alza = quiere.alza + p.alza;
    vuelo = simular(condiciones, tirada = jugada);
    if (tiro) {
      jugadas.push(jugada);
      op.alAvanzar({ puntos: Math.max(puntos, vuelo.puntos), jugadas: [...jugadas] });
    }
    fuerzaSuelta = fuerza;
    paso = oidos = 0;
    prisa = false;
    cima = Math.max(...vuelo.camino.map(f => f.p.y));
    columna.classList.add('repite');
    mandoFuerza.previo.style.top = `${fuerza * 100}%`;
    mandoEfecto.previo.style.top = `${quiere.retroceso * 100}%`;
    verAlza.antes.textContent = `antes ${coma(quiere.alza, 1)}°`;
    verGiro.antes.textContent = `antes ${coma(Math.abs(quiere.giro), 1)}°${lado(quiere.giro)}`;
    sonidos.brazo(fuerza);
    pasar('suelta');
  }

  /** A cuánto se ha quedado, por qué, y qué números poner en la siguiente. */
  function explicar(): [string, string] {
    const { fuera, distancia, sucesos } = vuelo!;
    if (distancia <= PEGADA && !fuera) return ['¡Pegada al boliche!', ''];
    const d = desvio(vuelo!, condiciones), a = Math.abs(d.largo), b = Math.abs(d.lado), hubo = (tipo: string) => sucesos.some(s => s.tipo === tipo), hacia: string[] = [];
    if (a > Math.max(0.015, b / 4)) hacia.push(d.largo > 0 ? 'larga' : 'corta');
    if (b > Math.max(0.015, a / 4)) hacia.push(`a la ${d.lado > 0 ? 'derecha' : 'izquierda'}`);
    const causa = hubo('choque') ? 'ha movido el boliche' : hubo('piedra') ? 'tropezó en una piedra' : hacia.join(' y '), dicho = fuera ? 'Se ha salido de la pista' : `A ${[medida(distancia), causa].filter(Boolean).join(' · ')}`;
    const otra = tiro < TIRADAS && aconsejar(condiciones, tirada), toca: string[] = [];
    if (!otra) return [dicho, ''];
    if (otra[2] !== tirada[2]) toca.push(`fuerza ${coma(otra[2] / 10)} %`);
    if (otra[0] !== tirada[0]) toca.push(`giro ${coma(Math.abs(otra[0]) / 100)}°${lado(otra[0])}`);
    // Con la inclinación son tres números: en el papel no cabe además «Prueba».
    return [dicho, otra[1] !== tirada[1] ? [`Inclina a ${coma(otra[1] / 100)}°`, ...toca].join(' · ') : `Prueba ${toca.join(' · ')}`];
  }

  function parar(): void {
    const { camino, puntos: gana } = vuelo!, { p } = camino.at(-1)!;
    marcas.push({ x: p.x, z: p.z });
    if (tiro) puntos = Math.max(puntos, gana);
    tablero.apuntar(tiro, gana);
    tablero.rotular(tiro, puntos);
    if (gana) {
      premio.textContent = String(gana);
      premio.classList.toggle('oro', gana >= 80);
      premio.classList.add('ver');
      if (gana >= 80) sonidos.fanfarria();
    } else sonidos.fallo();
    [aviso, consejo] = explicar();
    pasar('golpe');
  }

  // ---- Dedos ----

  const escuchar = new AbortController(), { signal } = escuchar;
  const seMueve = () => estado === 'lista' || estado === 'tensa';
  /** Un toque mientras rueda la apura, y tras pararse pasa ya a la siguiente. */
  const puede = (alTocar: boolean) => {
    if (alTocar && estado === 'vuela' && oidos) prisa = true;
    if (alTocar && estado === 'golpe' && t > 0.5 && tiro < TIRADAS) siguiente();
    return seMueve();
  };

  // Cada dedo lleva su propia cuenta. Uno que venía de antes del tiro ya no manda: daría un salto.
  let desde = { ...quiere, tiro }, gesto = { ...quiere, tiro }, recorrido = 1, bruta = 0, ultimo = 0, cuando = 0, rapidez = 0, afina = false;
  const quedaGiro = firme(0.3), quedaAlza = firme(0.7), quedaFuerza = firme(0.012);
  arrastrar(lienzo, signal, puede, {
    empezar: () => { desde = { ...quiere, tiro }; quedaGiro.empezar(quiere.giro); quedaAlza.empezar(quiere.alza); },
    llevar: (dx, dy) => {
      if (desde.tiro !== tiro) return;
      quiere.giro = quedaGiro.llevar(redondo(limitar(desde.giro + dx * GRADOS, -GIRO_MAXIMO, GIRO_MAXIMO), 10));
      quiere.alza = quedaAlza.llevar(redondo(limitar(desde.alza - dy * GRADOS_ALZA, ALZA_MINIMA, ALZA_MAXIMA), 2));
      if (Math.hypot(dx, dy) > 30) apuntado = true;
    },
    acabar: () => {
      if (!seMueve() || desde.tiro !== tiro) return;
      quiere.giro = quedaGiro.acabar(quiere.giro);
      quiere.alza = quedaAlza.acabar(quiere.alza);
    },
  });
  arrastrar(mandoEfecto.zona, signal, puede, {
    empezar: () => { gesto = { ...quiere, tiro }; },
    llevar: (_, dy) => { if (gesto.tiro === tiro) quiere.retroceso = redondo(limitar(gesto.retroceso + dy / mandoEfecto.carril.clientHeight), 20); },
  });
  arrastrar(mandoFuerza.zona, signal, puede, {
    empezar: y => {
      // Si empieza muy abajo queda poco sitio: el mismo tirón en menos recorrido.
      recorrido = limitar(raiz.getBoundingClientRect().bottom - 24 - y, 70, Math.max(TIRON, mandoFuerza.carril.clientHeight));
      quiere.fuerza = aguante = bruta = ultimo = 0;
      rapidez = DEPRISA;
      afina = false;
      cuando = performance.now();
      quedaFuerza.empezar(0);
      pasar('tensa');
    },
    llevar: (_, dy) => {
      if (estado !== 'tensa') return;
      const ahora = performance.now(), ms = Math.max(1, ahora - cuando), da = dy - ultimo;
      rapidez = mezclar(rapidez, Math.abs(da) / ms * 1000, 1 - Math.exp(-ms / 60));
      afina ||= bruta > FUERZA_MINIMA && rapidez < QUIETO;
      // De vuelta al principio siempre queda en nada: es la manera de arrepentirse.
      bruta = limitar(bruta + da / recorrido * (afina ? mezclar(FINO, 1, limitar((rapidez - DESPACIO) / (DEPRISA - DESPACIO))) : 1), 0, limitar(dy / 40));
      ultimo = dy; cuando = ahora;
      quiere.fuerza = quedaFuerza.llevar(redondo(bruta, 1000));
    },
    acabar: suelta => {
      if (estado !== 'tensa') return;
      quiere.fuerza = quedaFuerza.acabar(quiere.fuerza);
      if (suelta) soltar(); else aflojar();
    },
  });
  // Si la aplicación pasa a segundo plano a medio tirar, no se lanza al volver.
  document.addEventListener('visibilitychange', () => { if (document.hidden && estado === 'tensa') aflojar(); }, { signal });

  // ---- Avance ----

  /** Gira la bola lo que recorre su superficie. */
  function rodar(g: Plano, dt: number): void {
    const a = Math.hypot(g.x, g.z) / BOLA * dt;
    if (a < 1e-5) return;
    const n = Math.hypot(g.x, g.z), u: V3 = [g.z / n, 0, -g.x / n], s = Math.sin(a), k = Math.cos(a);
    ejes = ejes.map(([x, y, z]) => {
      const d = (u[0] * x + u[2] * z) * (1 - k);
      return [x * k - u[2] * y * s + u[0] * d, y * k + (u[2] * x - u[0] * z) * s, z * k + u[0] * y * s + u[2] * d];
    }) as [V3, V3, V3];
  }

  /** Nubecilla y chinas que saltan al caer. */
  function polvo(p: Punto, golpe: number): void {
    const f = limitar(golpe / 6, 0.15, 1), cuantas = calma ? 4 : Math.round(6 + 12 * f);
    for (let i = 0; i < cuantas; i++) {
      const a = Math.random() * Math.PI * 2, v = (0.15 + Math.random() * 0.5) * f, nube = i % 2 === 0;
      motas.push({
        x: p.x, y: 0.01, z: p.z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: nube ? 0.1 + 0.25 * f * Math.random() : (0.6 + Math.random()) * f,
        t: 0, dura: nube ? 0.5 + 0.5 * f : 0.4, r: nube ? 0.05 + 0.07 * f * Math.random() : -0.008,
      });
    }
    huellas.push({ p: { x: p.x, z: p.z }, r: 0.03 + 0.045 * f });
  }

  function andar(dt: number): void {
    const { camino, sucesos } = vuelo!, antes = paso;
    paso = Math.min(camino.length - 1, Math.floor(t / PASO));
    for (let i = antes; i < paso; i++) rodar(camino[i]!.g, PASO);
    for (; oidos < sucesos.length && sucesos[oidos]!.i <= paso; oidos++) {
      const { tipo, p, golpe } = sucesos[oidos]!;
      if (tipo === 'bote') {
        sonidos.bote(golpe, suelo === 'arena' ? 1 : suelo === 'gravilla' ? 0.5 : 0);
        if (golpe > 0.5) polvo(p, golpe);
      } else if (tipo === 'piedra') { sonidos.bote(golpe + 1, 0); polvo(p, golpe); } else if (tipo === 'choque') sonidos.toque(golpe);
      else sonidos.tabla(golpe);
    }
    const { p, v } = camino[paso]!, corre = Math.hypot(v.x, v.z);
    china -= dt * (0.4 + corre);
    if (p.y <= BOLA + 0.001 && corre > 0.12 && china <= 0) { china = 0.09; sonidos.china(corre); }
    if (paso === camino.length - 1) parar();
  }

  function mover(dt: number): void {
    reloj += dt;
    t += dt;
    llega = Math.min(1, llega + dt * 3);
    if (seMueve()) {
      const k = 1 - Math.exp(-dt * 20);
      giro = mezclar(giro, quiere.giro, k);
      alza = mezclar(alza, quiere.alza, k);
      retroceso = mezclar(retroceso, quiere.retroceso, k);
      // En la mano ya gira despacio hacia atrás: se ve lo que va a hacer.
      rodar({ x: 0, z: -0.1 * retroceso }, dt);
    }
    if (estado === 'tensa') {
      fuerza = mezclar(fuerza, quiere.fuerza, 1 - Math.exp(-dt * 26));
      if (quiere.fuerza >= FUERZA_MINIMA) aguante += dt;
    } else if (estado === 'lista') {
      fuerza = Math.max(0, fuerza - dt * 5);
    } else if (estado === 'suelta' && t >= BRAZO) pasar('vuela');
    else if (estado === 'vuela') { if (prisa) t += dt * 2; andar(dt); }
    else if (estado === 'golpe' && t > 3) siguiente();
    if (signal.aborted) return;

    for (const m of motas) {
      m.t += dt;
      m.x += m.vx * dt; m.y = Math.max(0, m.y + m.vy * dt); m.z += m.vz * dt;
      if (m.r > 0) { const k = Math.exp(-dt * 3); m.vx *= k; m.vy *= k; m.vz *= k; } else m.vy -= 6 * dt;
    }
    motas = motas.filter(m => m.t < m.dura);
    // El recuadro espera a que la bola haya pasado por donde va a salir.
    ficha = estado === 'golpe' || estado === 'vuela' && t > SALE && vuelo!.camino[paso]!.p.z > 3.2 ? Math.min(1, ficha + dt * 4) : Math.max(0, ficha - dt * 5);

    // La cámara mira entre la bola y el boliche, y se acerca según se juntan.
    let cerca = 0, busca = P(sitio.x, 0, sitio.z);
    const frena = calma ? 0 : estado === 'golpe' && t > 2.2 ? 0 : 1;
    if (vuelo && frena && (estado === 'vuela' || estado === 'golpe')) {
      const { p, b } = vuelo.camino[paso]!, [bx, by] = P(b.x, 0, b.z), [px, py] = P(p.x, 0, Math.max(1.5, p.z)), lejos = Math.hypot(px - bx, py - by);
      cerca = limitar((0.3 * w / (lejos + w * 0.05) - 1) / ACERCA);
      busca = [mezclar(bx, px, 0.45), mezclar(by, py, 0.45)];
    }
    const k = 1 - Math.exp(-dt * 4);
    zoom += (cerca - zoom) * k;
    mira = mira[0] ? [mezclar(mira[0], busca[0], k), mezclar(mira[1], busca[1], k)] : busca;
  }

  // ---- Dibujo ----

  const mano = (): [number, number, number] => {
    const entra = 1 - (1 - llega) ** 3, atras = estado === 'suelta' ? fuerza * (1 - suave(limitar(t / BRAZO)) * 1.5) : estado === 'vuela' ? -fuerza / 2 : fuerza, p = estado === 'tensa' ? pulso(aguante, fuerza) : { giro: 0, alza: 0 };
    const r = w * 0.098 * (1 + atras * 0.16);
    return [w / 2 + (giro * 0.0035 + p.giro * 0.008) * w, reposo + h * (atras * 0.055 + (1 - entra) * 0.3) - p.alza * h * 0.005 + Math.sin(reloj * 1.6) * 1.5, r];
  };
  /** Dónde se ve la bola `s` segundos después de soltarla, y con qué radio: sale de la mano y se une a la perspectiva del paisaje. */
  function situar({ p }: Foto, s: number): [number, number, number] {
    const [x, y] = P(p.x, p.y, p.z), r = BOLA * escala(p.z);
    if (s >= SALE) return [x, y, r];
    const [mx, my, mr] = mano(), k = suave(limitar(s / SALE));
    return [mezclar(mx, x, k), mezclar(my, Math.min(y, my), k), mezclar(mr, Math.min(r, mr), k)];
  }

  function pintarBola(x: number, y: number, r: number, hacia: V3, giraDeprisa: number): void {
    c.drawImage(arte.bola, x - r * 1.017, y - r * 1.017, r * 2.034, r * 2.034);
    // Las estrías: círculos en la esfera, y de cada uno solo la mitad que mira hacia aquí. Si gira muy deprisa, se funden.
    const nitida = limitar(1.25 - giraDeprisa / 45, 0.12, 1), n = Math.hypot(...hacia), [fx, fy, fz] = [hacia[0] / n, hacia[1] / n, hacia[2] / n];
    const m = Math.hypot(fx, fz) || 1, dx = fz / m, dz = -fx / m, ax = -fy * fx / m, ay = m, az = -fy * fz / m;
    const [eje, u, v] = ejes, grueso = Math.max(0.5, r * 0.035);
    c.lineCap = 'round';
    for (const [corre, color] of [[grueso * 0.7, `rgb(255 255 255 / ${0.45 * nitida})`], [0, `rgb(52 58 70 / ${0.75 * nitida})`]] as const) {
      c.lineWidth = grueso; c.strokeStyle = color;
      c.beginPath();
      for (const alto of r < 16 ? [-0.42, 0.42] : [-0.5, -0.36, 0.36, 0.5]) {
        const ancho = Math.sqrt(1 - alto * alto);
        let sigue = false;
        for (let i = 0; i <= 40; i++) {
          const a = i / 40 * Math.PI * 2, k = Math.cos(a) * ancho, s = Math.sin(a) * ancho;
          const qx = eje[0] * alto + u[0] * k + v[0] * s, qy = eje[1] * alto + u[1] * k + v[1] * s, qz = eje[2] * alto + u[2] * k + v[2] * s;
          if (qx * fx + qy * fy + qz * fz > -0.12) { sigue = false; continue; }
          const sx = x + (qx * dx + qz * dz) * r + corre, sy = y - (qx * ax + qy * ay + qz * az) * r + corre;
          if (sigue) c.lineTo(sx, sy); else c.moveTo(sx, sy);
          sigue = true;
        }
      }
      c.stroke();
    }
  }

  /** Justo debajo, que dice por dónde va: más ancha y más tenue cuanto más alta. */
  function sombra(x: number, y: number, z: number, r: number): void {
    const k = escala(z), alto = Math.max(0, y - r), [sx, sy] = P(x + r * 0.3, 0, z), ancho = r * k * (1.05 + alto * 0.25);
    c.beginPath(); c.ellipse(sx, sy, ancho, ancho * limitar(PINTURA.ojo / (z + PINTURA.atras) * 1.3, 0.25, 0.6), 0, 0, 7);
    c.fillStyle = `rgb(96 66 62 / ${0.5 / (1 + alto * 0.6)})`; c.fill();
  }

  const llano = (x: number, z: number, r: number) => {
    const k = escala(z), [sx, sy] = P(x, 0, z);
    c.beginPath(); c.ellipse(sx, sy, r * k, Math.max(0.6, r * k * PINTURA.ojo / (z + PINTURA.atras)), 0, 0, 7);
  };

  /** Lo que queda escrito en la arena: el surco, los hoyos y dónde pararon las otras. */
  function pintarSuelo(): void {
    c.beginPath();
    for (const [x, z] of [[-1, PISTA.fondo], [1, PISTA.fondo], [1, 0.4], [-1, 0.4]] as const) c.lineTo(...P(x * PISTA.ancho, 0, z));
    c.fillStyle = TONOS[suelo]; c.fill();
    if (seMueve()) {
      const late = (reloj * 0.6) % 1;
      c.lineWidth = 1.6;
      for (const f of [late, (late + 0.5) % 1]) {
        llano(sitio.x, sitio.z, 0.08 + f * 0.24);
        c.strokeStyle = `rgb(255 246 224 / ${0.85 * (1 - f)})`; c.stroke();
      }
    }
    const antiguas = estado === 'golpe' ? marcas.slice(0, -1) : marcas;
    antiguas.forEach((m, i) => {
      if (Math.abs(m.x) > PISTA.ancho || m.z > PISTA.fondo) return;
      llano(m.x, m.z, 0.075);
      c.fillStyle = 'rgb(140 92 56 / .3)'; c.fill();
      c.lineWidth = 1.3; c.strokeStyle = i ? 'rgb(74 56 44 / .6)' : 'rgb(74 56 44 / .35)'; c.stroke();
    });
    for (const { p, r } of huellas) {
      llano(p.x, p.z, r);
      c.fillStyle = 'rgb(140 92 56 / .38)'; c.fill();
      llano(p.x + r * 0.2, p.z - r * 0.25, r * 0.7);
      c.fillStyle = 'rgb(255 232 188 / .4)'; c.fill();
    }
    if (!vuelo || estado === 'suelta') return;
    const { camino, sucesos } = vuelo;
    // El surco, de un trazo por cada tramo rodado, para que no se noten las juntas.
    c.fillStyle = `rgb(140 92 56 / ${suelo === 'tierra' ? 0.2 : 0.32})`;
    let ida: [number, number][] = [], vuelta: [number, number][] = [];
    const cerrarSurco = () => {
      if (ida.length > 1) { c.beginPath(); for (const q of [...ida, ...vuelta.reverse()]) c.lineTo(...q); c.fill(); }
      ida = []; vuelta = [];
    };
    for (let i = sucesos[0]?.i ?? camino.length; i <= paso; i += 4) {
      const { p, v } = camino[i]!, n = Math.hypot(v.x, v.z);
      if (p.y > BOLA + 0.004) { cerrarSurco(); continue; }
      if (n < 0.02) continue;
      const lx = v.z / n * BOLA * 0.5, lz = -v.x / n * BOLA * 0.5;
      ida.push(P(p.x + lx, 0, p.z + lz)); vuelta.push(P(p.x - lx, 0, p.z - lz));
    }
    cerrarSurco();
  }

  function pintarMotas(): void {
    for (const m of motas) {
      const [x, y] = P(m.x, m.y, m.z), k = escala(m.z), f = m.t / m.dura;
      c.beginPath();
      if (m.r > 0) { c.arc(x, y, m.r * k * (0.5 + f), 0, 7); c.fillStyle = `rgb(236 206 156 / ${0.5 * (1 - f) ** 1.5})`; } else {
        c.arc(x, y, Math.max(1, -m.r * k), 0, 7); c.fillStyle = `rgb(150 112 76 / ${1 - f})`;
      }
      c.fill();
    }
  }

  function pintarBoliche(b: Plano): void {
    // A tamaño real, salvo que de lejos no baja de lo que se distingue.
    const k = escala(b.z), px = Math.max(2.6 / (1 + zoom * ACERCA), BOLICHE * k), r = px / k, [x, y] = P(b.x, r, b.z);
    sombra(b.x, r, b.z, r);
    c.save();
    c.translate(x, y);
    c.rotate((b.x - sitio.x + b.z - sitio.z) / BOLICHE % (Math.PI * 2));
    c.drawImage(arte.boliche, -px * 1.04, -px * 1.04, px * 2.08, px * 2.08);
    c.restore();
  }

  /** Media esfera clavada, del tamaño con que tropieza la bola. */
  function pintarPiedra({ x, z, r }: Piedra): void {
    const [sx, sy] = P(x, 0, z), a = r * escala(z), plano = a * PINTURA.ojo / (z + PINTURA.atras);
    c.beginPath(); c.ellipse(sx + a * 0.45, sy + plano * 0.2, a * 1.15, plano * 1.1, 0, 0, 7); c.fillStyle = 'rgb(84 58 50 / .4)'; c.fill();
    c.beginPath(); c.arc(sx, sy, a, Math.PI, 0); c.ellipse(sx, sy, a, plano, 0, 0, Math.PI); c.fillStyle = '#7c7a80'; c.fill();
    c.beginPath(); c.ellipse(sx - a * 0.25, sy - a * 0.5, a * 0.5, a * 0.3, -0.4, 0, 7); c.fillStyle = '#b4b1b0'; c.fill();
  }

  /** El rastro en el aire. */
  function pintarEstela(): void {
    const { camino, sucesos } = vuelo!, tope = Math.min(paso, sucesos[0]?.i ?? paso), viejo = Math.max(0, (paso - tope) * PASO);
    for (let i = 24; i <= tope; i += 4) {
      const a = situar(camino[i - 4]!, (i - 4) * PASO), b = situar(camino[i]!, i * PASO), k = 1 - (tope - i) * PASO * 3.2 - viejo * 3;
      if (k <= 0) continue;
      c.strokeStyle = `rgb(255 250 232 / ${0.45 * k})`; c.lineWidth = Math.max(1, b[2] * 0.8 * k); c.lineCap = 'butt';
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    }
  }

  /** A la izquierda, el tiro visto de lado y a escala; a la derecha, el boliche visto desde arriba. */
  function pintarFicha(): void {
    const ancho = 256, alto = 122, corte = 166, { camino, sucesos, distancia } = vuelo!, { p, b } = camino[paso]!, suelto = alto - 20;
    const final = camino.at(-1)!.p.z, m = Math.min((corte - 26) / (Math.max(final, sitio.z) + 0.4), (suelto - 45) / Math.max(1.6, cima)), X = (z: number) => 14 + z * m, Y = (y: number) => suelto - y * m;
    c.save();
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.translate((w - ancho) / 2, punteria.offsetTop + punteria.offsetHeight - alto);
    c.globalAlpha = ficha * 0.97;
    papel(c, ancho, alto);
    c.fillStyle = '#e6c28a'; c.fillRect(0, suelto, corte, alto);
    c.lineCap = c.lineJoin = 'round';
    c.fillStyle = CORAL;
    c.beginPath(); c.arc(X(b.z), Y(0) - 2.4, 2.4, 0, 7); c.fill();
    c.strokeStyle = '#7d8793'; c.lineWidth = 2;
    c.beginPath();
    for (let i = 0; i <= paso; i += 4) c.lineTo(X(camino[i]!.p.z), Y(camino[i]!.p.y) - 2);
    c.stroke();
    c.fillStyle = TINTA;
    c.beginPath(); c.arc(X(p.z), Y(p.y) - 2.6, 3.4, 0, 7); c.fill();

    // Desde arriba: la escala se elige una vez, según dónde vaya a parar. De cerca, bola y boliche van a su tamaño y se ve el hueco.
    const lado = ancho - corte, cx = corte + lado / 2 - 3, cy = 80, radio = 33, alcance = distancia < 0.1 ? 0.18 : distancia < 0.3 ? 0.4 : distancia < 0.8 ? 1 : 2.2, f = radio / alcance;
    c.save();
    c.beginPath(); c.arc(cx, cy, radio, 0, 7); c.fillStyle = '#e6c28a'; c.fill(); c.clip();
    c.strokeStyle = 'rgb(74 56 44 / .28)'; c.lineWidth = 1;
    for (const r of [0.1, 0.25, 0.5, 1, 2]) { c.beginPath(); c.arc(cx, cy, r * f, 0, 7); c.stroke(); }
    // Lo que cae más lejos se queda asomando por el borde, en su dirección.
    const punto = (q: Plano, r: number, color: string) => {
      const qx = (q.x - b.x) * f, qy = (b.z - q.z) * f, k = Math.min(1, (radio - 3) / (Math.hypot(qx, qy) || 1));
      c.beginPath(); c.arc(cx + qx * k, cy + qy * k, r, 0, 7); c.fillStyle = color; c.fill();
    };
    for (const q of estado === 'golpe' ? marcas.slice(0, -1) : marcas) punto(q, 2.5, 'rgb(74 56 44 / .35)');
    punto(b, Math.max(2.6, BOLICHE * f), CORAL);
    if (p.y < 0.3) punto(p, Math.max(4, BOLA * f), TINTA);
    c.restore();

    c.fillStyle = TINTA;
    c.font = letra;
    c.textAlign = 'center';
    if (estado === 'golpe') {
      c.fillText(aviso, ancho / 2, 21, ancho - 20);
      c.font = letra.replace('13px', '12px');
      c.fillText(consejo, ancho / 2, 37, ancho - 20);
      // Desde el círculo, como los metros del boliche.
      const lejos = (q: Plano) => Math.hypot(q.x, q.z), bota = lejos(sucesos[0]!.p), rueda = lejos(camino.at(-1)!.p) - bota;
      c.font = letra.replace('13px', '11px');
      c.fillText(rueda < 0.05 ? `Bota a ${coma(bota, 1)} m` : `Bota a ${coma(bota, 1)} m · rueda ${coma(rueda, 1)}`, corte / 2 + 2, alto - 6, corte - 14);
    }
    c.restore();
  }

  function pintar(): void {
    const k = 1 + zoom * ACERCA, PA = PINTURA.ancho * e, PH = PINTURA.alto * e;
    // Lo que se mira queda algo por encima del centro, y la pintura siempre llena la pantalla.
    const tx = limitar(mezclar(mira[0], w / 2, zoom) - mira[0] * k, w - (ox + PA) * k, -ox * k);
    const ty = limitar(mezclar(mira[1], h * 0.5, zoom) - mira[1] * k, h - (oy + PH) * k, -oy * k);
    const enPantalla = ([x, y]: [number, number]): [number, number] => [tx + x * k, ty + y * k];
    c.setTransform(ppp * k, 0, 0, ppp * k, tx * ppp, ty * ppp);
    c.drawImage(arte.paisaje, ox, oy, PA, PH);
    pintarSuelo();

    const foto = vuelo && estado !== 'suelta' ? vuelo.camino[paso]! : null, b = foto?.b ?? sitio;
    const bola = () => {
      if (!foto) return;
      const { p, g } = foto, s = estado === 'vuela' ? t : 9, [x, y, r] = situar(foto, s);
      c.save();
      // Al otro lado de la tabla del fondo solo asoma lo que pasa por encima.
      if (p.z > PISTA.fondo) { c.beginPath(); c.rect(ox, oy, PA, P(0, PISTA.tabla, PISTA.fondo)[1] - oy); c.clip(); } else if (p.z > 0.9) sombra(p.x, p.y, p.z, BOLA);
      if (estado === 'vuela') pintarEstela();
      pintarBola(x, y, r, [p.x, p.y - PINTURA.ojo, p.z + PINTURA.atras], Math.hypot(g.x, g.z) / BOLA);
      c.restore();
    };
    // De lejos a cerca, que cada cosa tape lo que tiene detrás.
    const cosas: [number, () => void][] = [...condiciones.piedras.map(s => [s.z, () => pintarPiedra(s)] as [number, () => void]), [b.z, () => pintarBoliche(b)], [foto?.p.z ?? 0, bola]];
    for (const [, dibuja] of cosas.sort((m, n) => n[0] - m[0])) dibuja();
    pintarMotas();

    if (!foto) {
      // El principio del vuelo, en puntos: el bote, el suelo y la cuesta los pone quien juega. Sin tirar, con la fuerza de antes.
      const [x, y, r] = mano();
      if (seMueve()) {
        const tensa = estado === 'tensa' && fuerza >= FUERZA_MINIMA, p = estado === 'tensa' ? pulso(aguante, fuerza) : { giro: 0, alza: 0 };
        const { camino, sucesos } = lanzar(giro + p.giro, alza + p.alza, tensa ? fuerza : fuerzaSuelta, 0, condiciones), tope = (sucesos[0]?.i ?? 1) * 0.62;
        for (let i = 12; i < tope; i += 11) {
          const [qx, qy, qr] = situar(camino[i]!, i * PASO);
          if (Math.hypot(qx - x, qy - y) < r + 4) continue;
          c.beginPath(); c.arc(qx, qy, limitar(qr * 0.2, 2.2, 4.5), 0, 7);
          const k = (tensa ? 1 : 0.7) * (1 - 0.8 * i / tope);
          c.lineWidth = 1.6; c.strokeStyle = `rgb(74 56 44 / ${0.55 * k})`; c.stroke();
          c.fillStyle = `rgb(255 250 232 / ${k})`; c.fill();
        }
      }
      c.beginPath(); c.ellipse(x + r * 0.35, reposo + r * 1.75, r * 0.95, r * 0.26, 0, 0, 7);
      c.fillStyle = `rgb(96 66 62 / ${0.26 * llega})`; c.fill();
      pintarBola(x, y, r, [0, -0.55, 0.83], 0);
    }
    if (vuelo && ficha > 0 && estado !== 'suelta') pintarFicha();

    // Rótulos que siguen al dibujo.
    columna.classList.toggle('mandos', seMueve());
    columna.classList.toggle('ensena', tiro === 0 && estado === 'lista');
    columna.classList.toggle('apuntado', apuntado);
    mandoFuerza.relleno.style.height = mandoFuerza.pomo.style.top = `${fuerza * 100}%`;
    mandoEfecto.pomo.style.top = `${retroceso * 100}%`;
    poner(mandoEfecto.valor, quiere.retroceso ? `${Math.round(quiere.retroceso * 100)} %` : 'Sin');
    poner(mandoFuerza.valor, `${coma(redondo(quiere.fuerza * 100, 10), 1)} %`);
    poner(velocidad, tirada[2] ? `antes ${coma(tirada[2] / 10, 1)}` : `${coma(velocidadDe(quiere.fuerza), 1)} m/s`);
    poner(verAlza.valor, `${coma(quiere.alza, 1)}°`);
    poner(verGiro.valor, `${coma(Math.abs(quiere.giro), 1)}°${lado(quiere.giro)}`);
    poner(ayuda, apuntado ? 'Tira de la barra y suelta' : 'Arrastra para apuntar');
    if (foto && estado === 'golpe') {
      // A un lado de la bola, el contrario al boliche si cabe, para no tapar ninguno de los dos.
      const [x, y] = enPantalla(situar(foto, 9).slice(0, 2) as [number, number]), medio = premio.offsetWidth / 2 + 8, hueco = 36 + medio;
      const izda = foto.p.x < foto.b.x ? x - hueco > medio : x + hueco > w - medio;
      premio.style.left = `${x + (izda ? -hueco : hueco)}px`;
      premio.style.top = `${limitar(y - premio.offsetHeight, op.marca ? 208 : 172, punteria.offsetTop - 110)}px`;
    }
  }

  const talla = new ResizeObserver(medir);
  function cerrar(): void {
    talla.disconnect();
    escuchar.abort();
    raiz.remove();
  }

  medir();
  talla.observe(caja);
  cargar();
  animar(signal, dt => {
    mover(dt);
    // Tras la última bola ya no queda nada que pintar.
    if (!signal.aborted) pintar();
  });
  return { cerrar };
}
