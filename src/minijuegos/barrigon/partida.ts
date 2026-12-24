import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { TINTA, animar, calma, laminas, limitar, mezclar, montarMarco } from '../../nucleo/escena.ts';
import { sonidos } from '../../nucleo/sonido.ts';
import { montarTiro } from '../../nucleo/tiro.ts';
import urlArco from './arte/arco.webp';
import urlBarrigon from './arte/barrigon.webp';
import urlCaras from './arte/caras.webp';
import urlPaisaje from './arte/paisaje.webp';
import urlPalo from '../../arte/palo.webp';
import urlPluma from './arte/pluma.webp';
import urlVentosa from './arte/ventosa.webp';
import urlViento from './arte/viento.webp';
import { Barrigon, type Gesto } from './barrigon.ts';
import { ATRAS, Pintor, encuadrar, type Vista, type Zoom } from './pintor.ts';
import {
  ALZA_MAXIMA, ALZA_MINIMA, BARRIGA, CUERDA, GIRO_MAXIMO, ILUSTRACION, LARGO, PASO, SUELTA, TENSION_MINIMA, TIRADAS,
  anotar, crearCondiciones, direccion, pulso, simular, volar, type Jugada, type Punto, type Vuelo,
} from './reglas.ts';

// Arriba se apunta y de la ventosa se tira. Lo que se pone se queda puesto.
// La cámara no corta y el tiempo no se frena.

/** A qué altura se dispara, y lo que quedan los ojos por encima del arco. */
const ALTURA = 1.6, OJOS = 0.29;
type Estado = 'lista' | 'tensa' | 'suelta' | 'vuela' | 'golpe';
interface Clavada { p: Punto; d: Punto; t: number; enCuerpo: boolean }

const suma = (p: Punto, d: Punto, k: number): Punto => ({ x: p.x + d.x * k, y: p.y + d.y * k, z: p.z + d.z * k });

// ---- Lo que pesa se carga una vez y sirve para todas las partidas ----

/** Abajo, el cuadro, que pinta la tarjeta gráfica; encima irán el arco y las flechas. */
const cuadro = document.createElement('canvas'), gordo = new Barrigon();
let arte: Record<'arco' | 'palo' | 'ventosa' | 'pluma' | 'barrigon', HTMLImageElement>, pintor: Pintor | null = null;

export async function montar(): Promise<void> {
  if (pintor) return;
  const [paisaje, aire, barrigon, caras, arco, palo, ventosa, pluma] = await laminas(
    urlPaisaje, urlViento, urlBarrigon, urlCaras, urlArco, urlPalo, urlVentosa, urlPluma,
  ) as [HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { arco, palo, ventosa, pluma, barrigon };
  pintor = new Pintor(cuadro, gordo, [paisaje, aire, barrigon, caras]);
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const condiciones = crearCondiciones(op.semilla), { distancia: lejos } = condiciones, jugadas: Jugada[] = [];
  const marco = montarMarco(caja, 'barrigon', urlPaisaje, op, TIRADAS), { raiz, columna } = marco, lienzo = document.createElement('canvas');
  columna.prepend(cuadro, lienzo);
  const delante = lienzo.getContext('2d')!, velo = document.createElement('canvas').getContext('2d')!;
  let c = delante;

  let vista: Vista, ppp = 1, techo = 0;

  function medir(): void {
    const talla = marco.medir();
    if (!talla) return;
    const { w, h } = talla;
    techo = talla.techo;
    vista = encuadrar(w, h);
    ppp = Math.min(2.5, devicePixelRatio || 1);
    for (const l of [cuadro, lienzo, velo.canvas]) { l.width = Math.round(w * ppp); l.height = Math.round(h * ppp); }
  }

  const P = (p: Punto): [number, number] => vista.P(p);

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, reloj = 0, tiro = 0;
  /** La mejor tirada hasta ahora. */
  let puntos = 0;
  /** Lo que marca el dedo; `giro` y `alza` van detrás con suavidad. */
  const quiere = { giro: 0, alza: 4, fuerza: 0 };
  let tension = 0, { giro, alza } = quiere, aguante = 0, crujido = 0, llega = 0;
  let vuelo: Vuelo | null = null, estela = 0, sale = false, clavada: Clavada | null = null, anterior: Clavada | null = null;
  let zoom = 0, sacudida = 0, vibra = 9, fuerzaSuelta = 0;
  let gesto: Gesto = 'normal';
  let viento = 0, soplo = 0;

  function pasar(e: Estado): void { estado = e; t = 0; }

  function cargar(): void {
    tension = quiere.fuerza = 0;
    gesto = 'normal';
    if (clavada) anterior = clavada;
    clavada = null;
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
    tension = quiere.fuerza;
    // Se tira con la jugada ya redondeada: así el recálculo da exactamente lo mismo. Siempre a la misma altura.
    const jugada = anotar(quiere.giro, quiere.alza, tension, aguante, ALTURA), p = pulso(jugada[3] / 1000, jugada[2] / 1000, ALTURA);
    giro = quiere.giro + p.giro;
    alza = quiere.alza + p.alza;
    vuelo = simular(condiciones, jugada);
    if (tiro) {
      jugadas.push(jugada);
      op.alAvanzar({ puntos: Math.max(puntos, vuelo.puntos), jugadas: [...jugadas] });
    }
    estela = 1;
    fuerzaSuelta = tension;
    sonidos.disparo(tension);
    sonidos.silbido(vuelo.camino.length * PASO, tension);
    gesto = 'susto';
    gordo.asustar();
    pasar('suelta');
  }

  function impactar(): void {
    const { camino, donde, puntos: gana, dx, dy } = vuelo!, fin = camino.at(-1)!, enCuerpo = donde !== 'suelo';
    clavada = { p: enCuerpo ? { x: dx, y: dy + BARRIGA.y, z: 0 } : fin.p, d: fin.d, t: 0, enCuerpo };
    if (tiro) puntos = Math.max(puntos, gana);
    marco.apuntar(tiro, gana);
    marco.rotular(tiro, puntos);
    if (enCuerpo) {
      sale = gana > 0;
      gordo.golpear(dx, dy + BARRIGA.y, mezclar(0.6, 1.2, fuerzaSuelta));
      sonidos.carne(fuerzaSuelta);
      sonidos.ventosa();
      if (donde === 'ombligo') sonidos.fanfarria();
      sacudida = calma ? 0 : 1;
      gesto = 'dolor';
    } else {
      sonidos.seco();
      sonidos.fallo();
      gesto = 'risa';
    }
    pasar('golpe');
  }

  // ---- Dedos ----

  const escuchar = new AbortController(), { signal } = escuchar;
  const seMueve = () => estado === 'lista' || estado === 'tensa';
  /** Dónde está la ventosa en la pantalla antes de tirar de ella, y el arco, de donde no pasa. */
  let objeto: [number, number] = [0, 0], fondo = 0;
  const tino = montarTiro(lienzo, signal, {
    quiere,
    giro: { min: -GIRO_MAXIMO, max: GIRO_MAXIMO, grados: 0.05, pasos: 10, tope: 0.15 },
    alza: { min: ALZA_MINIMA, max: ALZA_MAXIMA, grados: 0.05, pasos: 10, tope: 0.15 },
    fuerza: { minima: TENSION_MINIMA, pasos: 200, tope: 0.015 },
    medidas: () => ({ h: vista.h, reposo: objeto[1], fondo }),
    jugando: seMueve,
    tocar() {
      if (estado !== 'golpe' || t < 0.35) return false;
      siguiente();
      return true;
    },
    tensar: () => { aguante = crujido = 0; pasar('tensa'); },
    soltar,
    aflojar: () => pasar('lista'),
  });

  // ---- Avance ----

  function mover(dt: number): void {
    reloj += dt;
    t += dt;
    vibra += dt;
    llega = Math.min(1, llega + dt * 4);
    viento += (condiciones.viento - viento) * (1 - Math.exp(-dt * 2));
    soplo += dt * (viento < 0 ? -1 : 1) * (0.6 + Math.abs(viento) * 0.35);

    if (seMueve()) {
      const k = 1 - Math.exp(-dt * 20);
      giro = mezclar(giro, quiere.giro, k);
      alza = mezclar(alza, quiere.alza, k);
    }
    if (estado === 'tensa') {
      tension = quiere.fuerza;
      if (tension >= TENSION_MINIMA) aguante += dt;
      if (tension < crujido) crujido = tension;
      if (tension - crujido > 0.09) { crujido = tension; sonidos.crujido(tension); }
    } else if (estado === 'lista') tension = Math.max(0, tension - dt * 5);
    else if (estado === 'suelta' && t >= SUELTA) {
      tension = 0;
      vibra = 0;
      pasar('vuela');
    } else if (estado === 'vuela' && t >= (vuelo!.camino.length - 1) * PASO) impactar();
    else if (estado === 'golpe' && t > (vuelo!.puntos ? 1.2 : 1.6)) siguiente();

    // Un parón brevísimo al dar, para que se note el golpe.
    const quieto = estado === 'golpe' && t < 0.05;
    if (!quieto) {
      gordo.mover(dt, gesto);
      if (clavada) clavada.t += dt;
      if (anterior) anterior.t += dt;
    }
    if (estado === 'golpe' || estado === 'lista') estela = Math.max(0, estela - dt / 1.3);
    if (gesto === 'dolor' && estado === 'golpe' && t > 0.8) gesto = 'risa';
    sacudida = Math.max(0, sacudida - dt * 3.5);
    const cerca = calma ? 0 : estado === 'vuela' || (estado === 'golpe' && t < 0.85 && clavada!.enCuerpo) ? 1 : estado === 'tensa' ? 0.12 * tension : 0;
    zoom += (cerca - zoom) * (1 - Math.exp(-dt * (cerca === 1 ? 5.5 : 7)));
  }

  // ---- Dibujo ----

  /** Derecha y arriba de algo que apunta hacia `d`. */
  function ejes(d: Punto): [Punto, Punto] {
    const n = Math.hypot(d.z, d.x) || 1, r = { x: d.z / n, y: 0, z: -d.x / n };
    return [r, { x: d.y * r.z, y: d.z * r.x - d.x * r.z, z: -d.y * r.x }];
  }

  /** De lejos se dibuja algo mayor, para no perderla de vista. `aplasta`: la ventosa contra la piel. */
  function flecha(punta: Punto, d: Punto, { flexion = 0, aplasta = 0 } = {}): void {
    const agranda = 1 + limitar(punta.z, 0, 8) * 0.075, largo = LARGO * Math.min(agranda, 1.25), cola = suma(punta, d, -largo);
    const [ax, ay] = P(cola), [bx, by] = P(punta), tramo = Math.hypot(bx - ax, by - ay), giro = Math.atan2(bx - ax, ay - by);
    const e = vista.escala(punta.z) * agranda;

    // Ventosa. La lámina la enseña algo de lado: de frente, el cuello se va al centro.
    const [cx, cy] = P(suma(punta, d, 0.06)), sesgo = limitar(Math.hypot(cx - bx, cy - by) / (0.06 * vista.escala(punta.z)) / 0.25, 0, 1.15);
    c.save();
    c.translate(bx, by);
    c.rotate(giro);
    c.scale((e * 0.0923 / 130) * (1 + aplasta * 0.22), (e * 0.0923 / 130) * (1 - aplasta * 0.12));
    c.drawImage(arte.ventosa, -72.5, -61 - 33 * sesgo, 144, 122);
    c.restore();

    const [r, u] = ejes(d), pluma = (angulo: number, fila: number) => {
      const o = suma(suma(cola, d, 0.035 * largo), r, flexion), lado = suma({ x: 0, y: 0, z: 0 }, r, Math.cos(angulo)), hacia = suma(lado, u, Math.sin(angulo));
      const [ox, oy] = P(o), [fx, fy] = P(suma(o, d, 0.2 * largo)), [px, py] = P(suma(o, hacia, 0.037 * agranda));
      c.save();
      c.beginPath(); c.moveTo(ox, oy); c.lineTo(px, py);
      c.lineWidth = Math.max(1, vista.escala(cola.z) * 0.0035);
      c.strokeStyle = fila ? '#e4d6b8' : '#b54f3a'; c.stroke();
      c.transform((fx - ox) / 192, (fy - oy) / 192, (px - ox) / 96, (py - oy) / 96, ox, oy);
      c.drawImage(arte.pluma, 0, fila * 96, 192, 96, 0, 0, 192, 96);
      c.restore();
    };
    pluma(Math.PI * 7 / 6, 0);
    pluma(-Math.PI / 6, 0);

    // Palo a rebanadas: más ancho cuanto más cerca.
    const n = Math.ceil(limitar(tramo / 4, 2, 80)), za = cola.z + ATRAS, zb = punta.z + ATRAS;
    for (let i = 0; i < n; i++) {
      const en = (s: number) => {
        const z = 1 / ((1 - s) / za + s / zb), f = Math.abs(zb - za) < 0.01 ? s : (z - za) / (zb - za), dobla = flexion * Math.cos(f * Math.PI * 2);
        const [x, y] = P(suma(suma(cola, d, largo * f), r, dobla));
        return { f, x, y, g: Math.max(2.2, vista.escala(z - ATRAS) * 0.027 * agranda) };
      };
      const a = en(i / n), b = en((i + 1) / n), g = (a.g + b.g) / 2;
      if (Math.min(a.y, b.y) > vista.h + 20) continue;
      c.save();
      c.translate(b.x, b.y);
      c.rotate(giro);
      c.drawImage(arte.palo, 5, (1 - b.f) * 511, 52, Math.max(1, (b.f - a.f) * 511), -g / 2, -0.4, g, Math.hypot(a.x - b.x, a.y - b.y) + 0.9);
      c.restore();
    }
    // Culatín, con su muesca.
    const g = Math.max(1.1, vista.escala(cola.z) * 0.0135 * agranda);
    c.beginPath(); c.arc(...P(suma(cola, r, flexion)), g, 0, 7); c.fillStyle = '#c99c63'; c.fill();
    c.lineWidth = g * 0.35; c.strokeStyle = '#7b5433';
    c.beginPath(); c.moveTo(ax - g * 0.8, ay); c.lineTo(ax + g * 0.8, ay); c.stroke();
    pluma(Math.PI / 2, 1);
  }

  /** Empuñadura quieta y dos palas que se doblan hacia el jugador cuanto más se tira. */
  function arco(d: Punto): void {
    // Al soltar, la cuerda pasa de largo y zumba hasta pararse.
    const zumba = Math.exp(-vibra * 7) * Math.sin(vibra * Math.PI * 2 * 24) * fuerzaSuelta;
    const tira = estado === 'suelta' ? tension * Math.cos(limitar(t / SUELTA) * Math.PI / 2) : tension;
    const empuje = Math.exp(-vibra * 9) * Math.sin(Math.min(vibra, 0.35) * 9) * 0.06 * fuerzaSuelta;
    const centro = suma({ x: 0, y: ALTURA, z: 0 }, d, empuje), [r] = ejes(d), dobla = 0.035 + 0.085 * tira - zumba * 0.018;
    const punto = (m: number): Punto => { const s = Math.abs(m) / 0.16; return suma(suma(centro, r, m), d, -dobla * (s < 1 ? s * s : 1.6 * s - 0.6)); };

    // La lámina llega hasta 18 cm por lado; de ahí a la punta se repite la madera en espejo.
    const N = 34, PALA = 0.27;
    for (let i = -N; i < N; i++) {
      const m0 = (i / N) * PALA, m1 = ((i + 1) / N) * PALA, medio = (m0 + m1) / 2, a = punto(m0), b = punto(m1), [ax, ay] = P(a), [bx, by] = P(b);
      if (Math.max(ax, bx) < -20 || Math.min(ax, bx) > vista.w + 20) continue;
      const g = vista.escala((a.z + b.z) / 2) * 0.052 * (1 - Math.max(0, Math.abs(medio) - 0.15) * 1.2);
      const px = (m: number) => { const q = Math.abs(m) * 1960; return 360 + Math.sign(m) * (q > 350 ? 700 - q : q); }, x0 = px(m0), x1 = px(m1);
      c.save();
      c.translate(ax, ay);
      c.rotate(Math.atan2(by - ay, bx - ax));
      c.drawImage(arte.arco, Math.min(x0, x1) * 2, 3, Math.abs(x1 - x0) * 2, 122, -0.4, -g / 2, Math.hypot(bx - ax, by - ay) + 1, g);
      c.restore();
    }

    const punta = suma(centro, d, LARGO - CUERDA), [mx] = P(punta), seSuelta = estado === 'suelta' ? Math.cos(limitar(t / SUELTA) * Math.PI / 2) : 1;
    // La ventosa espera debajo de él, para no taparlo por alto que se apunte, y baja en la pantalla lo mismo que el dedo.
    objeto = [mx, Math.max(P(punta)[1], vista.h * 0.61)];
    fondo = P(centro)[1] - 8;
    const sitio = CUERDA + atras(centro, d, objeto[1] + (estado === 'suelta' ? fuerzaSuelta : tension) * tino.recorrido()) * seSuelta - zumba * 0.04, nudo = suma(centro, d, -sitio), [nx, ny] = P(nudo), gordura = Math.max(1.8, vista.w * 0.0065);
    for (const [ancho, color] of [[gordura * 1.9, 'rgb(60 42 28 / .4)'], [gordura, '#efe2c4']] as const) {
      c.lineWidth = ancho; c.strokeStyle = color; c.lineCap = 'round';
      c.beginPath(); c.moveTo(...P(punto(-0.42))); c.lineTo(nx, ny); c.lineTo(...P(punto(0.42))); c.stroke();
    }

    if (estado === 'lista' || estado === 'tensa' || estado === 'suelta') {
      const entra = 1 - (1 - llega) ** 3, gorda = vista.escala(punta.z) * 0.05;
      if (estado === 'tensa' && fuerzaSuelta) tino.marcar(c, objeto[0], objeto[1] + fuerzaSuelta * tino.recorrido(), gorda * (1 + fuerzaSuelta * 0.5));
      c.save();
      c.globalAlpha = entra;
      c.translate(tino.temblor(), 0);
      flecha(suma(nudo, d, LARGO - (1 - entra) * 0.25), d);
      c.restore();
    }
  }

  /** Cuánto echar atrás la flecha para que la ventosa quede a esa altura de la pantalla. */
  function atras(centro: Punto, d: Punto, meta: number): number {
    let a = 0, b = LARGO + ATRAS - CUERDA - 0.2;
    for (let i = 0; i < 16; i++) { const m = (a + b) / 2; if (P(suma(centro, d, LARGO - CUERDA - m))[1] < meta) a = m; else b = m; }
    return a;
  }

  /** Pétalos y hojas que van con el viento, más deprisa cuanto más sopla. */
  const petalos = Array.from({ length: 16 }, (_, i) => ({ x: i / 16, y: (i * 0.618) % 1, f: i * 2.4, r: 2.8 + (i % 4) * 0.8, color: ['#fff3dc', '#ef9f8f', '#7f9a4a'][i % 3]! }));
  function volarPetalos(dt: number): void {
    const { w, h } = vista;
    for (const p of petalos) {
      p.x = (p.x + (viento * 0.075 + Math.sin(reloj * 0.7 + p.f) * 0.01) * dt * (0.8 + p.r * 0.1) + 1.1) % 1.1;
      p.y = (p.y + (0.018 + Math.sin(reloj + p.f) * 0.012) * dt * 1.6 + 1) % 1;
      c.save();
      c.translate((p.x - 0.05) * w, h * (0.16 + p.y * 0.6));
      c.rotate(reloj * (0.6 + Math.abs(viento) * 0.4) + p.f);
      c.scale(1, 0.45 + 0.35 * Math.sin(reloj * 2.2 + p.f));
      c.beginPath(); c.ellipse(0, 0, p.r * 1.45, p.r, 0, 0, 7);
      c.fillStyle = p.color; c.fill();
      c.lineWidth = 0.8; c.strokeStyle = 'rgb(74 56 44 / .35)'; c.stroke();
      c.restore();
    }
  }

  /** Clavado en la hierba, algo más atrás que él. Con poco viento cuelga; con mucho se estira. */
  function banderin(): void {
    const z = lejos + 0.4, k = vista.escala(z), [, pie] = P({ x: 0, y: 0, z }), x = vista.w * 0.15, alto = pie - 2.5 * k, sopla = Math.abs(viento), va = Math.sign(viento) || 1;
    c.beginPath(); c.ellipse(x + k * 0.1, pie, k * 0.12, k * 0.03, 0, 0, 7); c.fillStyle = 'rgb(38 58 40 / .28)'; c.fill();
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (const [ancho, color] of [[Math.max(4, k * 0.045), TINTA], [Math.max(2, k * 0.022), '#d9b27c']] as const) {
      c.beginPath(); c.moveTo(x, pie); c.lineTo(x, alto); c.lineWidth = ancho; c.strokeStyle = color; c.stroke();
    }
    const N = 10, largo = Math.min(0.62 * k, x - 6), borde: [number, number, number][] = [];
    let px = x, py = alto + 0.15 * k;
    for (let i = 0; i <= N; i++) {
      const f = i / N, cae = 1.25 / (1 + (sopla / 1.5) ** 2) + (calma ? 0 : 0.32 * f * Math.sin(reloj * (3 + sopla * 2.2) - f * 5));
      borde.push([px, py, 0.15 * k * (1 - f)]);
      px += va * Math.cos(cae) * largo / N;
      py += Math.sin(cae) * largo / N;
    }
    c.beginPath();
    for (const [bx, by, g] of borde) c.lineTo(bx, by - g);
    for (const [bx, by, g] of borde.reverse()) c.lineTo(bx, by + g);
    c.closePath();
    c.lineWidth = Math.max(3, k * 0.03); c.strokeStyle = TINTA; c.stroke();
    c.fillStyle = '#d9674c'; c.fill();
  }

  function pintarEstela(hasta: number): void {
    const { camino } = vuelo!, tope = Math.min(hasta, camino.length - 1);
    c.lineCap = 'butt';
    for (let i = 3; i <= tope; i += 3) {
      const p = camino[i]!.p, viejo = (tope - i) / camino.length;
      c.strokeStyle = `rgb(255 250 232 / ${estela * 0.6 * Math.max(0, 1 - viejo * 1.3)})`;
      c.lineWidth = limitar(vista.escala(p.z) * 0.02, 1.5, 4.5) * (1 - viejo * 0.6);
      c.beginPath(); c.moveTo(...P(camino[i - 3]!.p)); c.lineTo(...P(p)); c.stroke();
    }
    c.lineCap = 'round';
  }

  /** Rayitas de golpe alrededor de la ventosa. */
  function estallido([x, y]: [number, number], e: number, s: number): void {
    if (s > 0.3) return;
    const f = s / 0.3, sale = 1 - (1 - f) ** 3;
    c.lineCap = 'round';
    c.strokeStyle = `rgb(255 246 224 / ${1 - f * f})`;
    for (let i = 0; i < 9; i++) {
      const a = i * 0.698 + 0.3, r0 = e * (0.12 + 0.2 * sale), r1 = r0 + e * (i % 2 ? 0.13 : 0.08) * (1 - f);
      c.lineWidth = e * 0.024 * (1 - f * 0.6);
      c.beginPath(); c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); c.stroke();
    }
  }

  /** Rectángulo que ocupa el recorte del barrigón, a `e` puntos por metro y con los pies en `x`, `y`. */
  function silueta(x: number, y: number, e: number): void {
    const k = e / ILUSTRACION.metro;
    c.drawImage(arte.barrigon, x + (168 - ILUSTRACION.x) * k, y - (ILUSTRACION.pies - 308) * k, 369 * k, 569 * k);
  }

  function pintar(dt: number): void {
    const { w, h } = vista, temblor = sacudida ** 2 * 5;
    vista.ojo = ALTURA + OJOS;
    // De lejos se acerca más, para ver igual de bien el golpe.
    const de = P({ x: 0, y: BARRIGA.y, z: lejos }), k = 1 + zoom * (0.42 + (lejos - 8) * 0.11);
    // El ombligo, algo por encima del centro, pero sin meter la cabeza debajo del marcador.
    const alto = Math.max(h * 0.45, techo + 30 + 1.43 * vista.escala(lejos) * k);
    const foco: Zoom = { de, a: [mezclar(de[0], w / 2, zoom) + Math.sin(reloj * 71) * temblor, mezclar(de[1], alto, zoom) + Math.cos(reloj * 83) * temblor], k };
    const enPantalla = ([x, y]: [number, number]): [number, number] => [foco.a[0] + (x - de[0]) * k, foco.a[1] + (y - de[1]) * k];

    pintor!.pintar(vista, foco, lejos, { t: reloj, soplo, fuerza: calma ? 0.25 : 0.8 + Math.abs(viento) * 0.3 });

    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.clearRect(0, 0, w, h);
    c.translate(...foco.a);
    c.scale(k, k);
    c.translate(-de[0], -de[1]);

    const i = estado === 'vuela' ? Math.min(vuelo!.camino.length - 1, Math.floor(t / PASO)) : vuelo ? vuelo.camino.length - 1 : 0;
    const enVuelo = estado === 'vuela' ? vuelo!.camino[i]! : null, detras = (z: number) => z > lejos + 0.3;
    const suelta = () => {
      if (!enVuelo) return;
      // Su sombra en la hierba dice por dónde va.
      const [x, y] = P({ ...enVuelo.p, y: 0 }), e = vista.escala(enVuelo.p.z);
      c.beginPath(); c.ellipse(x, y, e * 0.1, e * 0.035, 0, 0, 7); c.fillStyle = 'rgb(38 58 40 / .32)'; c.fill();
      flecha(enVuelo.p, enVuelo.d, { flexion: 0.022 * fuerzaSuelta * Math.exp(-t * 6) * Math.sin(t * Math.PI * 2 * 16) });
    };
    const clavar = (f: Clavada) => {
      // Al frenar en seco, la cola cabecea; la ventosa cede después y la flecha queda colgando.
      const cabeceo = Math.exp(-f.t * 4.5) * Math.sin(f.t * 40) * 0.24, posa = 1 - Math.exp(-f.t * 5);
      const y = mezclar(f.d.y, f.enCuerpo ? 0.24 : -0.42, posa) + cabeceo, x = f.d.x + cabeceo * 0.35;
      const d = { x, y, z: Math.sqrt(Math.max(0.1, 1 - x * x - y * y)) };
      if (!f.enCuerpo) { flecha(f.p, d); return; }
      const [px, py] = gordo.situar(f.p.x, f.p.y);
      flecha({ x: px, y: py, z: lejos - 0.03 }, d, { aplasta: 0.5 + Math.exp(-f.t * 9) * Math.cos(f.t * 30) });
    };

    // La de la vez anterior sigue clavada, tenue: en un lienzo aparte, para que se transparente entera y no a trozos.
    const recuerdo = (atras: boolean) => {
      if (!anterior || estado === 'golpe' || (!anterior.enCuerpo && detras(anterior.p.z)) !== atras) return;
      const m = c.getTransform();
      c = velo;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, lienzo.width, lienzo.height);
      c.setTransform(m);
      clavar(anterior);
      c = delante;
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 0.45;
      c.drawImage(velo.canvas, 0, 0);
      c.restore();
    };
    const ahora = estado === 'golpe' ? clavada : null;

    banderin();
    recuerdo(true);
    if (ahora && !ahora.enCuerpo && detras(ahora.p.z)) clavar(ahora);
    if (enVuelo && detras(enVuelo.p.z)) suelta();
    // Lo que cae detrás de él lo tapa su silueta.
    c.globalCompositeOperation = 'destination-out';
    silueta(...P({ x: 0, y: 0, z: lejos }), vista.escala(lejos));
    c.globalCompositeOperation = 'source-over';
    recuerdo(false);
    if (ahora && (ahora.enCuerpo || !detras(ahora.p.z))) clavar(ahora);
    if (ahora?.enCuerpo) estallido(P({ ...ahora.p, z: lejos }), vista.escala(lejos), t);
    volarPetalos(dt);
    if (vuelo && estela > 0 && estado !== 'suelta') pintarEstela(i);
    if (enVuelo && !detras(enVuelo.p.z)) suelta();

    // El principio del vuelo en puntos: el resto y el viento los pone quien juega. Sin tensar, con la fuerza del tiro anterior.
    const tensa = estado === 'tensa' && tension >= TENSION_MINIMA;
    const p = estado === 'tensa' ? pulso(aguante, tension, ALTURA) : { giro: 0, alza: estado === 'lista' ? Math.sin(reloj * 1.3) * 0.08 : 0 }, d = direccion(giro + p.giro, alza + p.alza);
    if (seMueve()) {
      const tope = lejos * 0.42, { camino } = volar(giro + p.giro, alza + p.alza, tensa ? tension : fuerzaSuelta || 1, ALTURA, { distancia: lejos, viento: 0 });
      let toca = 0.95;
      for (const { p: q } of camino) {
        if (q.z > tope) break;
        if (q.z < toca) continue;
        const [x, y] = P(q);
        c.beginPath(); c.arc(x, y, Math.max(1.8, vista.escala(q.z) * 0.011), 0, 7);
        c.fillStyle = `rgb(255 250 232 / ${(tensa ? 0.95 : 0.55) * (1 - q.z / (tope * 1.15))})`; c.fill();
        toca *= 1.22;
      }
    }
    arco(d);
    if (sale) {
      sale = false;
      const [x, y] = enPantalla(P({ ...clavada!.p, z: lejos }));
      marco.premiar(String(vuelo!.puntos), x + 92, y - 40, vuelo!.donde === 'ombligo');
    }
    const [x, y] = objeto;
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
    // Tras la última flecha ya no queda nada que pintar.
    if (!signal.aborted) pintar(dt);
  });
  return { cerrar };
}
