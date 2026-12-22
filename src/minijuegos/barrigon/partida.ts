import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { sonidos } from '../../nucleo/sonido.ts';
import urlRetal from '../../arte/retal.webp';
import urlArco from './arte/arco.webp';
import urlBarrigon from './arte/barrigon.webp';
import urlCaras from './arte/caras.webp';
import urlPaisaje from './arte/paisaje.webp';
import urlPalo from './arte/palo.webp';
import urlPluma from './arte/pluma.webp';
import urlVentosa from './arte/ventosa.webp';
import urlViento from './arte/viento.webp';
import { Barrigon, type Gesto } from './barrigon.ts';
import { ATRAS, Pintor, encuadrar, type Vista, type Zoom } from './pintor.ts';
import './estilo.css';
import {
  ALTURA_MAXIMA, ALTURA_MINIMA, ALZA_MAXIMA, ALZA_MINIMA, BARRIGA, CUERDA, GIRO_MAXIMO, ILUSTRACION, LARGO, PASO, RECORRIDO, SUELTA,
  TENSION_MINIMA, TIRADAS, VELOCIDAD, anotar, crearCondiciones, desvio, direccion, pulso, simular, volar, type Donde, type Jugada, type Punto, type Vuelo,
} from './reglas.ts';

// Tres mandos sueltos: la escena apunta, la izquierda sube y baja el arco, y la barra de la derecha tensa y dispara.
// Lo que se pone se queda puesto. La cámara no corta y el tiempo no se frena.

/** Grados que gira la puntería por punto de dedo, y lo que quedan los ojos por encima del arco. */
const GRADOS = 0.05, OJOS = 0.29;
const TINTA = '#4a382c', CORAL = '#d9674c';

const FRASES: Record<Donde | 'centro', string[]> = {
  ombligo: ['¡Mi ombligo!', '¡Hasta el fondo!', '¡Eso no es un timbre!'],
  centro: ['¡Uf, la cena!', '¡Casi me la desatascas!', '¡Qué puntería, bribón!'],
  barriga: ['¡Ay, el michelín!', '¡Cosquillas!', '¡Que rebota!'],
  cuerpo: ['¡Eso no cuenta!', '¡Fuera de la diana!'],
  cara: ['¡En la cara no!', '¡Mi bigote!'],
  suelo: ['¡Ja, ja, ja!', '¡Regando el césped!', 'Aquí te espero.'],
};

type Estado = 'lista' | 'tensa' | 'suelta' | 'vuela' | 'golpe';
interface Clavada { p: Punto; d: Punto; t: number; enCuerpo: boolean }

const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
const limitar = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const mezclar = (a: number, b: number, k: number) => a + (b - a) * k;
const elegir = <T>(l: T[]): T => l[Math.floor(Math.random() * l.length)]!;
const coma = (n: number, decimales?: number) => (decimales === undefined ? String(n) : n.toFixed(decimales)).replace('.', ',');
const redondo = (n: number, pasos: number) => Math.round(n * pasos) / pasos;
const lado = (n: number) => n ? (n > 0 ? ' dcha.' : ' izda.') : '';
const suma = (p: Punto, d: Punto, k: number): Punto => ({ x: p.x + d.x * k, y: p.y + d.y * k, z: p.z + d.z * k });

function crear(clase: string, padre: HTMLElement, etiqueta = 'div'): HTMLElement {
  const n = document.createElement(etiqueta);
  n.className = clase;
  padre.append(n);
  return n;
}

// ---- Lo que pesa se carga una vez y sirve para todas las partidas ----

/** Abajo, el cuadro, que pinta la tarjeta gráfica; encima irán el arco y las flechas. */
const cuadro = document.createElement('canvas'), gordo = new Barrigon();
let arte: Record<'arco' | 'palo' | 'ventosa' | 'pluma' | 'barrigon' | 'retal', HTMLImageElement>, pintor: Pintor | null = null;

export async function montar(): Promise<void> {
  if (pintor) return;
  const [paisaje, aire, barrigon, caras, arco, palo, ventosa, pluma, retal] = await Promise.all(
    [urlPaisaje, urlViento, urlBarrigon, urlCaras, urlArco, urlPalo, urlVentosa, urlPluma, urlRetal].map(async url => {
      const lamina = new Image();
      lamina.src = url;
      await lamina.decode();
      return lamina;
    }),
  ) as [HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { arco, palo, ventosa, pluma, barrigon, retal };
  pintor = new Pintor(cuadro, gordo, [paisaje, aire, barrigon, caras]);
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const condiciones = crearCondiciones(op.semilla), { distancia: lejos } = condiciones, jugadas: Jugada[] = [], { marca } = op;
  const raiz = crear('barrigon', caja), columna = crear('columna', raiz), lienzo = document.createElement('canvas');
  raiz.style.setProperty('--paisaje', `url(${urlPaisaje})`);
  columna.append(cuadro, lienzo);
  const c = lienzo.getContext('2d')!;

  const arriba = crear('arriba', columna), marcador = crear('marcador', arriba), cuenta = crear('cuenta', arriba), datos = crear('datos retal', arriba);
  /** La de prueba y las que cuentan: cada una se queda con sus puntos. */
  const casillas = Array.from({ length: 1 + TIRADAS }, () => crear('casilla', cuenta));
  const metros = crear('', datos, 'span'), veleta = crear('veleta', datos, 'span'), aire = crear('', datos, 'span');
  const batir = marca ? crear('batir etiqueta', arriba) : null;
  /** Un carril con su pomo, la marca del tiro anterior y el valor debajo. */
  const mando = (clase: string, rotulo: string) => {
    const zona = crear(`mando ${clase}`, columna);
    crear('rotulo retal', zona).textContent = rotulo;
    const carril = crear('carril', zona);
    return { zona, carril, relleno: crear('relleno', carril), previo: crear('previo', carril), pomo: crear('pomo', carril), valor: crear('valor retal', zona) };
  };
  const mandoAltura = mando('altura', 'Altura'), mandoFuerza = mando('fuerza', 'Fuerza'), velocidad = crear('velocidad', mandoFuerza.zona);
  const punteria = crear('punteria retal', columna), [verAlza, verGiro] = ['Inclinación', 'Giro'].map(rotulo => {
    const dato = crear('', punteria);
    crear('rotulo', dato).textContent = rotulo;
    return { valor: crear('valor', dato), antes: crear('antes', dato) };
  }) as [{ valor: HTMLElement; antes: HTMLElement }, { valor: HTMLElement; antes: HTMLElement }];
  const globo = crear('globo retal', columna), premio = crear('premio', columna), pista = crear('pista', columna);
  crear('dedo', columna);
  const ayuda = crear('retal', pista, 'p');

  let vista: Vista, ppp = 1;

  function medir(): void {
    // En pantallas anchas la partida va en una columna, como un móvil.
    const h = caja.clientHeight, w = Math.min(caja.clientWidth, Math.round(h * 0.6));
    if (!w) return;
    columna.style.width = `${w}px`;
    raiz.classList.toggle('ancha', w < caja.clientWidth);
    vista = encuadrar(w, h);
    ppp = Math.min(2.5, devicePixelRatio || 1);
    for (const l of [cuadro, lienzo]) { l.width = Math.round(w * ppp); l.height = Math.round(h * ppp); }
  }

  const P = (p: Punto): [number, number] => vista.P(p);

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, reloj = 0, tiro = 0;
  /** La mejor tirada hasta ahora. */
  let puntos = 0;
  /** Lo que marcan los mandos; `tension`, `giro`, `alza` y `altura` van detrás con suavidad. */
  const quiere = { giro: 0, alza: 4, altura: 1.6, tension: 0 };
  let tension = 0, { giro, alza, altura } = quiere, aguante = 0, crujido = 0, llega = 0;
  let vuelo: Vuelo | null = null, cima = 0, ficha = 0, aviso = '', estela = 0, clavadas: Clavada[] = [];
  let zoom = 0, sacudida = 0, vibra = 9, fuerzaSuelta = 0;
  let gesto: Gesto = 'normal', apuntado = false;
  let viento = 0, soplo = 0;

  function pasar(e: Estado): void { estado = e; t = 0; }

  function rotular(): void {
    const { viento: v } = condiciones;
    marcador.textContent = tiro ? String(puntos) : 'Prueba';
    marcador.classList.toggle('prueba', !tiro);
    metros.textContent = `${coma(lejos)} m`;
    aire.textContent = `${coma(Math.abs(v))} m/s`;
    veleta.style.transform = v < 0 ? 'scaleX(-1)' : '';
    casillas.forEach((n, i) => {
      n.classList.toggle('ahora', i === tiro);
      n.classList.toggle('mejor', i > 0 && puntos > 0 && n.textContent === String(puntos));
    });
    if (batir) batir.textContent = puntos > marca!.puntos ? `¡Superas a ${marca!.nombre}!` : `A batir: ${marca!.puntos} de ${marca!.nombre}`;
  }

  function cargar(): void {
    tension = 0;
    gesto = 'normal';
    globo.classList.toggle('ver', tiro === 1);
    if (tiro === 1) globo.textContent = '¡Ahora sí que cuenta!';
    premio.classList.remove('ver');
    llega = 0;
    pasar('lista');
    rotular();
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
    tension = redondo(tension, 100);
    if (tension < TENSION_MINIMA) { pasar('lista'); return; }
    // Se tira con la jugada ya redondeada: así el recálculo da exactamente lo mismo.
    const jugada = anotar(quiere.giro, quiere.alza, tension, aguante, quiere.altura), p = pulso(jugada[3] / 1000, jugada[2] / 1000, jugada[4] / 100);
    giro = quiere.giro + p.giro;
    alza = quiere.alza + p.alza;
    altura = quiere.altura;
    vuelo = simular(condiciones, jugada);
    if (tiro) {
      jugadas.push(jugada);
      op.alAvanzar({ puntos: Math.max(puntos, vuelo.puntos), jugadas: [...jugadas] });
    }
    globo.classList.remove('ver');
    estela = 1;
    fuerzaSuelta = tension;
    cima = Math.max(...vuelo.camino.map(e => e.p.y));
    columna.classList.add('repite');
    mandoFuerza.previo.style.top = `${tension * 100}%`;
    mandoAltura.previo.style.top = arribaDe(quiere.altura);
    verAlza.antes.textContent = `antes ${coma(quiere.alza, 1)}°`;
    verGiro.antes.textContent = `antes ${coma(Math.abs(quiere.giro), 1)}°${lado(quiere.giro)}`;
    sonidos.disparo(tension);
    sonidos.silbido(vuelo.camino.length * PASO, tension);
    gesto = 'susto';
    gordo.asustar();
    pasar('suelta');
  }

  /** Cuánto y hacia dónde ha fallado, para saber qué mando tocar. */
  function explicar(): string {
    if (vuelo!.donde === 'ombligo') return '¡En todo el ombligo!';
    const { x, y, corta } = desvio(vuelo!, lejos), largo = (n: number) => Math.abs(n) < 0.995 ? `${Math.round(Math.abs(n) * 100)} cm` : `${coma(Math.abs(n), 1)} m`;
    if (corta) return `Se queda corta por ${largo(corta)}`;
    const alta = Math.abs(y) >= 0.03 ? `${largo(y)} ${y > 0 ? 'alta' : 'baja'}` : '', ladeada = Math.abs(x) >= 0.03 ? `${largo(x)} a la ${x > 0 ? 'derecha' : 'izquierda'}` : '';
    return [alta, ladeada].filter(Boolean).join(' · ');
  }

  function impactar(): void {
    const { camino, donde, puntos: gana, dx, dy } = vuelo!, fin = camino.at(-1)!, enCuerpo = donde !== 'suelo';
    clavadas.push({ p: enCuerpo ? { x: dx, y: dy + BARRIGA.y, z: 0 } : fin.p, d: fin.d, t: 0, enCuerpo });
    if (tiro) puntos = Math.max(puntos, gana);
    casillas[tiro]!.textContent = String(gana);
    casillas[tiro]!.classList.add(gana ? 'dio' : 'nada');
    rotular();
    const centro = donde === 'barriga' && gana >= 60;
    globo.textContent = elegir(FRASES[centro ? 'centro' : donde]);
    globo.classList.add('ver');
    if (enCuerpo) {
      premio.textContent = String(gana);
      premio.classList.toggle('oro', donde === 'ombligo');
      premio.classList.add('ver');
      gordo.golpear(dx, dy + BARRIGA.y, mezclar(0.6, 1.2, fuerzaSuelta));
      sonidos.carne(fuerzaSuelta);
      sonidos.ventosa();
      if (donde === 'ombligo') sonidos.ombligo();
      sacudida = calma ? 0 : 1;
      gesto = 'dolor';
    } else {
      sonidos.seco();
      sonidos.fallo();
      gesto = 'risa';
    }
    aviso = explicar();
    pasar('golpe');
  }

  // ---- Dedos ----

  const escuchar = new AbortController(), { signal } = escuchar;
  const arribaDe = (y: number) => `${(ALTURA_MAXIMA - y) / (ALTURA_MAXIMA - ALTURA_MINIMA) * 100}%`;
  const seMueve = () => estado === 'lista' || estado === 'tensa';

  /** Cada mando sigue a su propio dedo: se puede apuntar con una mano mientras la otra tensa. */
  function arrastrar(zona: HTMLElement, empezar: (y: number) => void, llevar: (dx: number, dy: number) => void, acabar?: (suelta: boolean) => void): void {
    let id: number | null = null, x = 0, y = 0;
    zona.addEventListener('pointerdown', ev => {
      if (id !== null) return;
      if (estado === 'golpe' && t > 0.7 && tiro < TIRADAS) siguiente();
      if (!seMueve()) return;
      zona.setPointerCapture(ev.pointerId);
      id = ev.pointerId;
      x = ev.clientX;
      y = ev.clientY;
      empezar(y);
    }, { signal });
    zona.addEventListener('pointermove', ev => { if (id === ev.pointerId && seMueve()) llevar(ev.clientX - x, ev.clientY - y); }, { signal });
    const fin = (ev: PointerEvent) => {
      if (id !== ev.pointerId) return;
      id = null;
      if (estado === 'tensa') acabar?.(ev.type === 'pointerup');
    };
    zona.addEventListener('pointerup', fin, { signal });
    zona.addEventListener('pointercancel', fin, { signal });
  }

  let desde = { ...quiere }, recorrido = 1;
  arrastrar(lienzo, () => { desde = { ...quiere }; }, (dx, dy) => {
    quiere.giro = redondo(limitar(desde.giro + dx * GRADOS, -GIRO_MAXIMO, GIRO_MAXIMO), 10);
    quiere.alza = redondo(limitar(desde.alza - dy * GRADOS, ALZA_MINIMA, ALZA_MAXIMA), 10);
    if (Math.hypot(dx, dy) > 30) apuntado = true;
  });
  let suelo = 0;
  arrastrar(mandoAltura.zona, () => { suelo = quiere.altura; }, (_, dy) => {
    quiere.altura = redondo(limitar(suelo - dy / mandoAltura.carril.clientHeight * (ALTURA_MAXIMA - ALTURA_MINIMA), ALTURA_MINIMA, ALTURA_MAXIMA), 100);
  });
  arrastrar(mandoFuerza.zona, y => {
    // Si empieza muy abajo queda poco sitio: el mismo tirón en menos recorrido.
    recorrido = limitar(raiz.getBoundingClientRect().bottom - 24 - y, 70, mandoFuerza.carril.clientHeight);
    quiere.tension = aguante = crujido = 0;
    pasar('tensa');
  }, (_, dy) => { quiere.tension = redondo(limitar(dy / recorrido), 100); }, suelta => { if (suelta) soltar(); else pasar('lista'); });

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
      altura = mezclar(altura, quiere.altura, k);
    }
    if (estado === 'tensa') {
      tension = limitar(quiere.tension, tension - dt * 4, tension + dt * 3);
      if (tension >= TENSION_MINIMA) aguante += dt;
      if (tension < crujido) crujido = tension;
      if (tension - crujido > 0.09) { crujido = tension; sonidos.crujido(tension); }
    } else if (estado === 'lista') {
      tension = Math.max(0, tension - dt * 5);
      if (t > 2.4) globo.classList.remove('ver');
    }
    else if (estado === 'suelta' && t >= SUELTA) {
      tension = 0;
      vibra = 0;
      pasar('vuela');
    } else if (estado === 'vuela' && t >= (vuelo!.camino.length - 1) * PASO) impactar();
    else if (estado === 'golpe' && t > 1.7) siguiente();

    // Un parón brevísimo al dar, para que se note el golpe.
    const quieto = estado === 'golpe' && t < 0.05;
    if (!quieto) {
      gordo.mover(dt, gesto);
      for (const f of clavadas) f.t += dt;
    }
    if (estado === 'golpe' || estado === 'lista') estela = Math.max(0, estela - dt / 1.3);
    ficha = estado === 'vuela' || estado === 'golpe' || (estado === 'lista' && t < 2) ? 1 : Math.max(0, ficha - dt * 4);
    if (gesto === 'dolor' && estado === 'golpe' && t > 0.95) gesto = 'risa';
    sacudida = Math.max(0, sacudida - dt * 3.5);
    const cerca = calma ? 0 : estado === 'vuela' || (estado === 'golpe' && t < 1.25) ? 1 : estado === 'tensa' ? 0.12 * tension : 0;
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
    const centro = suma({ x: 0, y: altura, z: 0 }, d, empuje), [r] = ejes(d), dobla = 0.035 + 0.085 * tira - zumba * 0.018;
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

    const nudo = suma(centro, d, -(CUERDA + RECORRIDO * tira) + zumba * 0.04), [nx, ny] = P(nudo), gordura = Math.max(1.8, vista.w * 0.0065);
    for (const [ancho, color] of [[gordura * 1.9, 'rgb(60 42 28 / .4)'], [gordura, '#efe2c4']] as const) {
      c.lineWidth = ancho; c.strokeStyle = color; c.lineCap = 'round';
      c.beginPath(); c.moveTo(...P(punto(-0.42))); c.lineTo(nx, ny); c.lineTo(...P(punto(0.42))); c.stroke();
    }

    if (estado === 'lista' || estado === 'tensa' || estado === 'suelta') {
      const entra = 1 - (1 - llega) ** 3;
      c.globalAlpha = entra;
      flecha(suma(nudo, d, LARGO - (1 - entra) * 0.25), d);
      c.globalAlpha = 1;
    }
  }

  const petalos = Array.from({ length: 11 }, (_, i) => ({ x: i / 11, y: (i * 0.618) % 1, f: i * 2.4, r: 2 + (i % 4) * 0.7 }));
  function volarPetalos(dt: number): void {
    const { w, h } = vista;
    for (const p of petalos) {
      p.x = (p.x + (viento * 0.045 + Math.sin(reloj * 0.7 + p.f) * 0.01) * dt * 1.6 + 1.1) % 1.1;
      p.y = (p.y + (0.018 + Math.sin(reloj + p.f) * 0.012) * dt * 1.6 + 1) % 1;
      c.save();
      c.translate((p.x - 0.05) * w, h * (0.14 + p.y * 0.6));
      c.rotate(reloj * (0.6 + Math.abs(viento) * 0.4) + p.f);
      c.scale(1, 0.45 + 0.35 * Math.sin(reloj * 2.2 + p.f));
      c.beginPath(); c.ellipse(0, 0, p.r * 1.35, p.r, 0, 0, 7);
      c.fillStyle = p.f % 3 < 1.5 ? 'rgb(255 248 232 / .9)' : 'rgb(240 176 160 / .9)'; c.fill();
      c.restore();
    }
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

  /** El mismo vuelo visto de lado y a escala: aquí se aprecia toda la parábola. */
  function perfil(hasta: number): void {
    const ancho = 244, alto = 98, m = Math.min((ancho - 48) / (lejos + 1), (alto - 38) / Math.max(3.1, cima)), { camino } = vuelo!;
    const X = (z: number) => 22 + z * m, Y = (y: number) => alto - 10 - y * m;
    c.save();
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.translate((vista.w - ancho) / 2, punteria.offsetTop - alto - 8);
    c.globalAlpha = ficha * 0.95;
    // La lámina trae 7, 5, 8 y 18 puntos de sombra alrededor del papel.
    const kx = ancho / 299, ky = alto / 83;
    c.drawImage(arte.retal, -7 * kx, -5 * ky, 314 * kx, 106 * ky);
    c.beginPath(); c.roundRect(3, 3, ancho - 6, alto - 6, 14); c.clip();
    c.fillStyle = '#a9be6c'; c.fillRect(0, Y(0), ancho, alto);
    silueta(X(lejos) + 0.45 * m, Y(0), m);
    // Quien tira, con el arco a la altura elegida.
    c.lineWidth = 2.4; c.strokeStyle = c.fillStyle = TINTA; c.lineCap = c.lineJoin = 'round';
    c.beginPath(); c.moveTo(X(0) - 9, Y(0)); c.lineTo(X(0) - 9, Y(altura - 0.1)); c.lineTo(X(0), Y(altura)); c.stroke();
    c.beginPath(); c.arc(X(0) - 9, Y(altura + 0.2), 3.2, 0, 7); c.fill();
    c.strokeStyle = '#8a5a34';
    c.beginPath(); c.arc(X(0) - 6, Y(altura), 9, -1, 1); c.stroke();
    c.strokeStyle = CORAL;
    c.beginPath();
    for (let i = 0; i <= hasta; i += 3) c.lineTo(X(camino[i]!.p.z), Y(camino[i]!.p.y));
    c.stroke();
    const { p } = camino[hasta]!;
    c.fillStyle = TINTA;
    c.beginPath(); c.arc(X(p.z), Y(p.y), 3.2, 0, 7); c.fill();
    if (estado !== 'vuela') {
      c.font = letra;
      c.textAlign = 'center';
      c.fillText(aviso, ancho / 2, 19, ancho - 20);
    }
    c.restore();
  }

  function pintar(dt: number): void {
    const { w, h } = vista, temblor = sacudida ** 2 * 5;
    vista.ojo = altura + OJOS;
    // De lejos se acerca más, para ver igual de bien el golpe.
    const de = P({ x: 0, y: BARRIGA.y, z: lejos }), k = 1 + zoom * (0.42 + (lejos - 8) * 0.11);
    // El ombligo, algo por encima del centro, pero sin meter la cabeza debajo del marcador.
    const alto = Math.max(h * 0.45, (marca ? 164 : 130) + 1.43 * vista.escala(lejos) * k);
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

    for (const f of clavadas) if (!f.enCuerpo && detras(f.p.z)) clavar(f);
    if (enVuelo && detras(enVuelo.p.z)) suelta();
    // Lo que cae detrás de él lo tapa su silueta.
    c.globalCompositeOperation = 'destination-out';
    silueta(...P({ x: 0, y: 0, z: lejos }), vista.escala(lejos));
    c.globalCompositeOperation = 'source-over';
    for (const f of clavadas) if (f.enCuerpo || !detras(f.p.z)) clavar(f);
    const ultima = clavadas.at(-1);
    if (estado === 'golpe' && ultima?.enCuerpo) estallido(P({ ...ultima.p, z: lejos }), vista.escala(lejos), t);
    volarPetalos(dt);
    if (vuelo && estela > 0 && estado !== 'suelta') pintarEstela(i);
    if (enVuelo && !detras(enVuelo.p.z)) suelta();

    // El principio del vuelo en puntos: el resto y el viento los pone quien juega. Sin tensar, con la fuerza del tiro anterior.
    const tensa = estado === 'tensa' && tension >= TENSION_MINIMA;
    const p = estado === 'tensa' ? pulso(aguante, tension, altura) : { giro: 0, alza: estado === 'lista' ? Math.sin(reloj * 1.3) * 0.08 : 0 }, d = direccion(giro + p.giro, alza + p.alza);
    if (seMueve()) {
      const tope = lejos * 0.42, { camino } = volar(giro + p.giro, alza + p.alza, tensa ? tension : fuerzaSuelta || 1, altura, { distancia: lejos, viento: 0 });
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

    if (vuelo && ficha > 0 && estado !== 'suelta') perfil(i);

    // Rótulos que siguen al dibujo.
    columna.classList.toggle('mandos', seMueve());
    columna.classList.toggle('ensena', tiro === 0 && estado === 'lista');
    columna.classList.toggle('apuntado', apuntado);
    mandoFuerza.relleno.style.height = mandoFuerza.pomo.style.top = `${tension * 100}%`;
    mandoAltura.pomo.style.top = arribaDe(altura);
    poner(mandoAltura.valor, `${coma(quiere.altura, 2)} m`);
    poner(mandoFuerza.valor, `${Math.round(tension * 100)} %`);
    poner(velocidad, `${coma(tension * VELOCIDAD, 1)} m/s`);
    poner(verAlza.valor, `${coma(quiere.alza, 1)}°`);
    poner(verGiro.valor, `${coma(Math.abs(quiere.giro), 1)}°${lado(quiere.giro)}`);
    poner(ayuda, apuntado ? 'Tira de la barra y suelta' : 'Arrastra para apuntar');
    const [gx, gy] = enPantalla(P({ x: 0.27, y: 2.72, z: lejos }));
    globo.style.left = `${Math.min(gx, w - 142)}px`;
    globo.style.top = `${Math.max(gy, marca ? 218 : 182)}px`;
    if (ultima?.enCuerpo) {
      const [x, y] = enPantalla(P({ x: ultima.p.x, y: ultima.p.y, z: lejos }));
      premio.style.left = `${x}px`;
      // Sin pisar la ficha del vuelo, que en pantallas bajas queda cerca.
      premio.style.top = `${Math.min(y, punteria.offsetTop - 196)}px`;
    }
  }

  const poner = (n: HTMLElement, texto: string) => { if (n.textContent !== texto) n.textContent = texto; };
  const letra = `700 13px ${getComputedStyle(columna).fontFamily}`;

  let antes = performance.now(), cita = 0;
  function latir(ahora: number): void {
    const dt = limitar((ahora - antes) / 1000, 0, 0.05);
    antes = ahora;
    cita = requestAnimationFrame(latir);
    mover(dt);
    // Tras la última flecha ya no queda nada que pintar.
    if (!signal.aborted) pintar(dt);
  }

  const talla = new ResizeObserver(medir);
  function cerrar(): void {
    cancelAnimationFrame(cita);
    talla.disconnect();
    escuchar.abort();
    raiz.remove();
  }

  medir();
  talla.observe(caja);
  cargar();
  cita = requestAnimationFrame(latir);
  return { cerrar };
}
