import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { animar, calma, laminas, limitar, mezclar, montarMarco } from '../../nucleo/escena.ts';
import { sonidos } from '../../nucleo/sonido.ts';
import { montarTiro } from '../../nucleo/tiro.ts';
import urlBola from './arte/bola.webp';
import urlBoliche from './arte/boliche.webp';
import urlPaisaje from './arte/paisaje.webp';
import {
  ALZA_MAXIMA, ALZA_MINIMA, BOLA, BOLICHE, FUERZA_MINIMA, GIRO_MAXIMO, PASO, PISTA, TIRADAS, anotar, crearCondiciones,
  lanzar, pulso, simular, type Estado as Foto, type Jugada, type Piedra, type Plano, type Punto, type Vuelo,
} from './reglas.ts';

// Arriba se apunta y de la bola se tira. Lo que se pone se queda puesto.
// La cámara sigue a la bola sin cortar y se acerca cuanto más se arrima.
/** Lo que se acerca la cámara cuando la bola llega al boliche: ahí se decide por centímetros. */
const ACERCA = 2.4;
/** Lo que tarda el brazo en pasar de atrás a adelante, y lo que tarda la bola en salir de la mano a la pista. */
const BRAZO = 0.13, SALE = 0.34;
/** Lo que se mira el resultado, en segundos. Si no hay puntos, algo más. */
const ESPERA = 1.2;
/** Cómo está pintado el paisaje: horizonte, distancia focal, altura de los ojos y metros que quedan por detrás del círculo. */
const PINTURA = { ancho: 1080, alto: 1920, horizonte: 690, focal: 2200, ojo: 1.9, atras: 0.8 };
type Estado = 'lista' | 'tensa' | 'suelta' | 'vuela' | 'golpe';
type V3 = [number, number, number];
interface Mota { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; dura: number; r: number }

/** Color que toma la pista según el suelo. Las piedras que estorban se dibujan aparte: son las de las reglas. Las chinas pintadas no cuentan. */
const TONOS = { tierra: 'rgb(176 98 52 / .2)', gravilla: 'rgb(128 128 134 / .26)', arena: 'rgb(255 236 190 / .3)' };

const suave = (k: number) => k * k * (3 - 2 * k);

let arte: Record<'paisaje' | 'bola' | 'boliche', HTMLImageElement>;
export async function montar(): Promise<void> {
  const [paisaje, bola, boliche] = await laminas(urlPaisaje, urlBola, urlBoliche) as [HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { paisaje, bola, boliche };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const condiciones = crearCondiciones(op.semilla), { boliche: sitio, suelo, caida } = condiciones, jugadas: Jugada[] = [];
  const marco = montarMarco(caja, 'petanca', urlPaisaje, op, TIRADAS), { raiz, columna } = marco, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!;

  // ---- Cámara: la misma con la que está pintado el paisaje ----

  let w = 1, h = 1, ppp = 1, e = 1, ox = 0, oy = 0, reposo = 0;
  function medir(): void {
    const talla = marco.medir();
    if (!talla) return;
    ({ w, h } = talla);
    ppp = Math.min(2.5, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    e = Math.max(w / PINTURA.ancho, h / PINTURA.alto);
    ox = (w - PINTURA.ancho * e) / 2;
    oy = (h - PINTURA.alto * e) * 0.4;
    reposo = h * 600 / 844;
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
  /** Lo que marca el dedo; la mano va detrás con suavidad. */
  const quiere = { giro: 0, alza: 30, fuerza: 0 };
  let fuerza = 0, { giro, alza } = quiere, aguante = 0, llega = 0;
  let vuelo: Vuelo | null = null, paso = 0, oidos = 0, china = 0, sale = false, prisa = false;
  /** La bola de antes se queda en gris donde paró, con su surco. */
  let anterior: { vuelo: Vuelo; fuerza: number } | null = null;
  let motas: Mota[] = [], huellas: { p: Plano; r: number }[] = [], zoom = 0, mira: [number, number] = [0, 0];
  /** Ejes de la bola, para que las estrías giren con ella. */
  let ejes: [V3, V3, V3] = [[0.55, 0.8, 0.24], [0.83, -0.56, 0], [0.13, 0.2, -0.97]];

  function pasar(a: Estado): void { estado = a; t = 0; }

  function cargar(): void {
    if (vuelo) anterior = { vuelo, fuerza };
    fuerza = quiere.fuerza = 0;
    vuelo = null;
    motas = [];
    huellas = [];
    marco.premiar('');
    llega = 0;
    pasar('lista');
    marco.rotular(tiro, puntos);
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

  function soltar(): void {
    fuerza = quiere.fuerza;
    // Se tira con la jugada ya redondeada: así el recálculo da exactamente lo mismo. Siempre sin retroceso.
    const jugada = anotar(quiere.giro, quiere.alza, fuerza, 0, aguante), p = pulso(jugada[4] / 1000, jugada[2] / 1000);
    giro = quiere.giro + p.giro;
    alza = quiere.alza + p.alza;
    vuelo = simular(condiciones, jugada);
    if (tiro) {
      jugadas.push(jugada);
      op.alAvanzar({ puntos: Math.max(puntos, vuelo.puntos), jugadas: [...jugadas] });
    }
    paso = oidos = 0;
    prisa = false;
    sonidos.brazo(fuerza);
    pasar('suelta');
  }

  function parar(): void {
    const { puntos: gana } = vuelo!;
    if (tiro) puntos = Math.max(puntos, gana);
    marco.apuntar(tiro, gana);
    marco.rotular(tiro, puntos);
    sale = gana > 0;
    if (gana >= 80) sonidos.fanfarria(); else if (!gana) sonidos.fallo();
    pasar('golpe');
  }

  // ---- Dedos ----

  const escuchar = new AbortController(), { signal } = escuchar;
  const seMueve = () => estado === 'lista' || estado === 'tensa';
  const tino = montarTiro(lienzo, signal, {
    quiere,
    giro: { min: -GIRO_MAXIMO, max: GIRO_MAXIMO, grados: 0.05, pasos: 10, tope: 0.3 },
    // La inclinación tiene más recorrido y va más deprisa.
    alza: { min: ALZA_MINIMA, max: ALZA_MAXIMA, grados: 0.12, pasos: 2, tope: 0.7 },
    fuerza: { minima: FUERZA_MINIMA, pasos: 1000, tope: 0.012 },
    medidas: () => ({ h, reposo }),
    jugando: seMueve,
    /** Mientras rueda, un toque la apura; ya parada, pasa a la siguiente. */
    tocar() {
      if (estado === 'suelta' || estado === 'vuela') return prisa = true;
      if (t < 0.35) return false;
      siguiente();
      return true;
    },
    tensar: () => { aguante = 0; pasar('tensa'); },
    soltar,
    aflojar: () => pasar('lista'),
  });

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
    }
    if (estado === 'tensa') {
      fuerza = mezclar(fuerza, quiere.fuerza, 1 - Math.exp(-dt * 26));
      if (quiere.fuerza >= FUERZA_MINIMA) aguante += dt;
    } else if (estado === 'lista') {
      fuerza = Math.max(0, fuerza - dt * 5);
    } else if (estado === 'suelta' && t >= BRAZO) pasar('vuela');
    else if (estado === 'vuela') { if (prisa) t += dt * 2; andar(dt); }
    else if (estado === 'golpe' && t > (vuelo!.puntos ? ESPERA : ESPERA + 0.4)) siguiente();
    if (signal.aborted) return;

    for (const m of motas) {
      m.t += dt;
      m.x += m.vx * dt; m.y = Math.max(0, m.y + m.vy * dt); m.z += m.vz * dt;
      if (m.r > 0) { const k = Math.exp(-dt * 3); m.vx *= k; m.vy *= k; m.vz *= k; } else m.vy -= 6 * dt;
    }
    motas = motas.filter(m => m.t < m.dura);

    // La cámara mira entre la bola y el boliche, y se acerca según se juntan.
    let cerca = 0, busca = P(sitio.x, 0, sitio.z);
    const frena = calma ? 0 : estado === 'golpe' && t > ESPERA * 0.7 ? 0 : 1;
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
    const r = Math.min(w, h * 0.5) * 0.085 * (1 + atras * 0.16);
    return [w / 2 + (giro * 0.0035 + p.giro * 0.008) * w, reposo + atras * tino.recorrido() + (1 - entra) * h * 0.3 - p.alza * h * 0.005 + Math.sin(reloj * 1.6) * 1.5 * (1 - fuerza), r];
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

  /** Lo que marca una bola al pasar: los hoyos donde cae y el surco, de un trazo por tramo rodado para que no se noten las juntas. */
  function surcar({ camino, sucesos }: Vuelo, hasta: number, k: number): void {
    c.fillStyle = `rgb(120 74 42 / ${k})`;
    let ida: [number, number][] = [], vuelta: [number, number][] = [];
    const cerrarSurco = () => {
      if (ida.length > 1) { c.beginPath(); for (const q of [...ida, ...vuelta.reverse()]) c.lineTo(...q); c.fill(); }
      ida = []; vuelta = [];
    };
    for (let i = sucesos[0]?.i ?? camino.length; i <= hasta; i += 4) {
      const { p, v } = camino[i]!, n = Math.hypot(v.x, v.z);
      if (p.y > BOLA + 0.004) { cerrarSurco(); continue; }
      if (n < 0.02) continue;
      const lx = v.z / n * BOLA * 0.5, lz = -v.x / n * BOLA * 0.5;
      ida.push(P(p.x + lx, 0, p.z + lz)); vuelta.push(P(p.x - lx, 0, p.z - lz));
    }
    cerrarSurco();
  }

  /** La pista, el boliche que llama y lo que queda escrito en la arena: por dónde fue la bola anterior y por dónde va esta. */
  function pintarSuelo(): void {
    c.beginPath();
    for (const [x, z] of [[-1, PISTA.fondo], [1, PISTA.fondo], [1, 0.4], [-1, 0.4]] as const) c.lineTo(...P(x * PISTA.ancho, 0, z));
    c.fillStyle = TONOS[suelo]; c.fill();
    // El lado al que cae el terreno queda en penumbra; más, cuanto más cae.
    const [izda] = P(-PISTA.ancho, 0, 4), [dcha] = P(PISTA.ancho, 0, 4), sube = c.createLinearGradient(caida > 0 ? izda : dcha, 0, caida > 0 ? dcha : izda, 0), f = Math.abs(caida) / 2;
    sube.addColorStop(0, `rgb(255 244 214 / ${0.3 * f})`); sube.addColorStop(0.5, 'rgb(120 74 60 / 0)'); sube.addColorStop(1, `rgb(96 58 62 / ${0.42 * f})`);
    c.fillStyle = sube; c.fill();
    if (seMueve()) {
      const late = (reloj * 0.6) % 1;
      for (const f of calma ? [0.6] : [late, (late + 0.5) % 1]) {
        llano(sitio.x, sitio.z, 0.1 + f * 0.36);
        c.lineWidth = 4; c.strokeStyle = `rgb(74 56 44 / ${0.35 * (1 - f)})`; c.stroke();
        c.lineWidth = 2.2; c.strokeStyle = `rgb(255 250 232 / ${1 - f * 0.9})`; c.stroke();
      }
    }
    if (anterior && estado !== 'golpe') surcar(anterior.vuelo, anterior.vuelo.camino.length - 1, 0.16);
    for (const { p, r } of huellas) {
      llano(p.x, p.z, r);
      c.fillStyle = 'rgb(140 92 56 / .38)'; c.fill();
      llano(p.x + r * 0.2, p.z - r * 0.25, r * 0.7);
      c.fillStyle = 'rgb(255 232 188 / .4)'; c.fill();
    }
    if (vuelo && estado !== 'suelta') surcar(vuelo, paso, suelo === 'tierra' ? 0.24 : 0.36);
  }

  /** La bola de la vez anterior, en gris donde paró. */
  function pintarAnterior({ x, z }: Plano): void {
    const r = Math.max(5.5, BOLA * escala(z)), [sx, sy] = P(x, 0, z);
    c.beginPath(); c.arc(sx, sy - r * 0.8, r, 0, 7);
    c.fillStyle = 'rgb(108 104 110 / .5)'; c.fill();
    c.lineWidth = 1.5; c.strokeStyle = 'rgb(255 250 232 / .6)'; c.stroke();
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
    const k = escala(b.z), px = Math.max(4.2 / (1 + zoom * ACERCA), BOLICHE * k), r = px / k, [x, y] = P(b.x, r, b.z);
    sombra(b.x, r, b.z, r);
    c.beginPath(); c.arc(x, y, px * 1.3, 0, 7); c.fillStyle = 'rgb(255 250 232 / .9)'; c.fill();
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
    const parada = anterior && !anterior.vuelo.fuera && estado !== 'golpe' ? anterior.vuelo.camino.at(-1)!.p : null;
    if (parada) cosas.push([parada.z, () => pintarAnterior(parada)]);
    for (const [, dibuja] of cosas.sort((m, n) => n[0] - m[0])) dibuja();
    pintarMotas();

    if (!foto) {
      // El principio del vuelo, en puntos: el bote, el suelo y la cuesta los pone quien juega. Sin tirar, con la fuerza de antes.
      const [x, y, r] = mano();
      if (seMueve()) {
        const tensa = estado === 'tensa' && fuerza >= FUERZA_MINIMA, p = estado === 'tensa' ? pulso(aguante, fuerza) : { giro: 0, alza: 0 };
        const { camino, sucesos } = lanzar(giro + p.giro, alza + p.alza, tensa ? fuerza : anterior?.fuerza ?? 0.5, 0, condiciones), tope = (sucesos[0]?.i ?? 1) * 0.62;
        for (let i = 12; i < tope; i += 7) {
          const [qx, qy, qr] = situar(camino[i]!, i * PASO);
          if (Math.hypot(qx - x, qy - y) < r + 4) continue;
          c.beginPath(); c.arc(qx, qy, limitar(qr * 0.18, 2.4, 4.5), 0, 7);
          const k = (tensa ? 1 : 0.7) * (1 - 0.8 * i / tope);
          c.lineWidth = 1.6; c.strokeStyle = `rgb(74 56 44 / ${0.55 * k})`; c.stroke();
          c.fillStyle = `rgb(255 250 232 / ${k})`; c.fill();
        }
      }
      if (estado === 'tensa' && anterior) tino.marcar(c, x, reposo + anterior.fuerza * tino.recorrido(), r * (1 + anterior.fuerza * 0.16));
      c.beginPath(); c.ellipse(x + r * 0.35, y + r * 1.25, r * 0.95, r * 0.26, 0, 0, 7);
      c.fillStyle = `rgb(96 66 62 / ${0.26 * llega})`; c.fill();
      pintarBola(x + tino.temblor(), y, r, [0, -0.55, 0.83], 0);
    }
    if (sale && foto) {
      sale = false;
      // A un lado de la bola, el contrario al boliche si cabe, para no tapar ninguno de los dos.
      const [x, y] = enPantalla(situar(foto, 9).slice(0, 2) as [number, number]), hueco = 74, izda = foto.p.x < foto.b.x ? x > hueco + 36 : x + hueco + 36 > w;
      marco.premiar(String(vuelo!.puntos), x + (izda ? -hueco : hueco), y - 24, vuelo!.puntos >= 80);
    }
    const [x, y] = mano();
    marco.guiar(tiro === 0 && estado === 'lista' ? tino.guia(w, x, y) : null, true);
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
