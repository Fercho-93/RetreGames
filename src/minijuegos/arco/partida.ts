import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import {
  CORAL, TINTA, animar, arrastrar, calma, coma, crear, lado, laminas, largo, limitar, mezclar, montarEscena, montarTablero, papel, poner, redondo,
} from '../../nucleo/escena.ts';
import { sonidos } from '../../nucleo/sonido.ts';
import urlArco from './arte/arco.webp';
import urlDiana from './arte/diana.webp';
import urlPaisaje from './arte/paisaje.webp';
import urlPalo from '../../arte/palo.webp';
import urlPluma from './arte/pluma.webp';
import urlPunta from './arte/punta.webp';
import {
  ALTURA, ALZA_MAXIMA, ALZA_MINIMA, CUERDA, DIANA, FLECHA, FUERZA_BUENA, GIRO_MAXIMO, PASO, RECORRIDO, SUELTA, TENSION_MINIMA, TIRADAS, VELOCIDAD,
  anotar, corregir, crearCondiciones, desvio, direccion, mira, pulso, simular, type Donde, type Jugada, type Punto, type Vuelo,
} from './reglas.ts';

// Dos mandos sueltos: la escena apunta y la barra de la derecha tensa y dispara. Lo que se apunta se queda puesto.

/** Grados que gira la puntería por punto de dedo: la mira va con él, casi uno a uno. */
const GRADOS = 1 / 80;
/** Puntos de dedo para tensar del todo, si caben: más que el carril, para afinar de uno en uno por ciento. */
const TIRON = 240;
/** Dónde cae la mira con la fuerza buena. */
const PISTA: Record<number, string> = { 30: 'al pie de la diana', 40: 'al centro', 50: 'por encima de la diana' };
/** Lo que tarda el dedo en despegarse, en ms: lo que ruede entretanto no cuenta. */
const DESPEGA = 60;

type Estado = 'lista' | 'tensa' | 'suelta' | 'vuela' | 'golpe';
/** `hondo`: lo que ha entrado, según la energía con la que llega. */
interface Clavada { p: Punto; d: Punto; t: number; hondo: number; donde: Donde }

const suma = (p: Punto, d: Punto, k: number): Punto => ({ x: p.x + d.x * k, y: p.y + d.y * k, z: p.z + d.z * k });

/** El valor que marcaba el dedo justo antes de despegarse. Si en ese rato ha cambiado mucho es que era adrede. */
function firme(tope: number) {
  let rastro: [number, number][] = [];
  return {
    empezar(v: number): void { rastro = [[-Infinity, v]]; },
    llevar(v: number): void { rastro.push([performance.now(), v]); },
    acabar(v: number): number {
      const limite = performance.now() - DESPEGA, antes = rastro.filter(([t]) => t <= limite).at(-1)?.[1] ?? v;
      return Math.abs(antes - v) <= tope ? antes : v;
    },
  };
}

// ---- Lo que pesa se carga una vez y sirve para todas las partidas ----

let arte: Record<'paisaje' | 'diana' | 'arco' | 'palo' | 'pluma' | 'punta', HTMLImageElement> | null = null;

export async function montar(): Promise<void> {
  if (arte) return;
  await montarEscena();
  const [paisaje, diana, arco, palo, pluma, punta] = await laminas(urlPaisaje, urlDiana, urlArco, urlPalo, urlPluma, urlPunta);
  arte = { paisaje: paisaje!, diana: diana!, arco: arco!, palo: palo!, pluma: pluma!, punta: punta! };
}

// ---- Encuadre ----

/** El paisaje mide 720 × 1280, con el horizonte a 520, y se mira desde 80 cm por detrás del arco y 29 por encima. */
const ANCHO = 720, ALTO = 1280, HORIZONTE = 520, CENTRO = 373, ATRAS = 0.8, OJO = ALTURA + 0.29;
/** La diana, en su lámina: puntos por metro y dónde caen su eje y el suelo. */
const LAMINA = { metro: 760, x: 653, suelo: 1600 };

function encuadrar(w: number, h: number) {
  const s = Math.max(w / 2 / (ANCHO - CENTRO), h / ALTO), y0 = (h - ALTO * s) * 0.4, horizonte = y0 + HORIZONTE * s;
  // El fondo se acerca, como con teleobjetivo: si no, a 50 m la diana mediría 25 puntos. Todo pasa por la misma cuenta.
  const escala = (z: number) => 1958 * s * (ATRAS / Math.max(0.06, z + ATRAS)) ** 0.64;
  return { w, h, s, x0: w / 2 - CENTRO * s, y0, escala, P: (p: Punto): [number, number] => { const e = escala(p.z); return [w / 2 + p.x * e, horizonte + (OJO - p.y) * e]; } };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const condiciones = crearCondiciones(op.semilla), { distancia: lejos, viento } = condiciones, jugadas: Jugada[] = [], { paisaje, diana, arco: madera, palo, pluma: plumas, punta: acero } = arte!;
  const tablero = montarTablero(caja, 'arco', urlPaisaje, op, TIRADAS, ['Inclinación', 'Giro']);
  const { raiz, columna, datos, punteria, lecturas: [verAlza, verGiro], premio, ayuda, letra } = tablero, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d')!, mando = tablero.mando('fuerza', 'Fuerza'), velocidad = crear('velocidad', mando.zona);
  crear('', datos, 'span').textContent = `${lejos} m`;
  crear('veleta', datos, 'span').style.transform = viento < 0 ? 'scaleX(-1)' : '';
  crear('', datos, 'span').textContent = `${coma(Math.abs(viento))} m/s`;

  // «antes 0,44° dcha.» no cabe en la mitad de la columna.
  punteria.style.width = 'max-content';

  let vista: ReturnType<typeof encuadrar>, ppp = 1;
  function medir(): void {
    const talla = tablero.medir();
    if (!talla) return;
    vista = encuadrar(talla.w, talla.h);
    ppp = Math.min(2.5, devicePixelRatio || 1);
    lienzo.width = Math.round(talla.w * ppp); lienzo.height = Math.round(talla.h * ppp);
  }
  const P = (p: Punto) => vista.P(p);

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, reloj = 0, tiro = 0;
  /** La mejor tirada hasta ahora. */
  let puntos = 0;
  /** Lo que marca cada mando. La `tension` va detrás: un brazo no abre el arco de golpe. */
  const quiere = { giro: 0, alza: 6, tension: 0 };
  let tension = 0, aguante = 0, crujido = 0, llega = 0;
  let vuelo: Vuelo | null = null, ficha = 0, aviso: string[] = [], estela = 0, clavadas: Clavada[] = [];
  let zoom = 0, arrima = 0, vibra = 9, fuerzaSuelta = 0, apuntado = false;

  function pasar(e: Estado): void { estado = e; t = 0; }

  function cargar(): void {
    tension = quiere.tension = llega = 0;
    premio.classList.remove('ver');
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

  /** Sin disparar: la cuerda vuelve a su sitio. */
  function aflojar(): void {
    quiere.tension = 0;
    pasar('lista');
  }

  function soltar(): void {
    // Cuenta lo que marca el dedo, aunque el arco aún venga detrás: un tirón rápido vale lo mismo que uno lento.
    if (quiere.tension < TENSION_MINIMA) { aflojar(); return; }
    tension = fuerzaSuelta = quiere.tension;
    // Se tira con la jugada ya redondeada: así el recálculo da exactamente lo mismo.
    const jugada = anotar(quiere.giro, quiere.alza, tension, aguante);
    vuelo = simular(condiciones, jugada);
    if (tiro) {
      jugadas.push(jugada);
      op.alAvanzar({ puntos: Math.max(puntos, vuelo.puntos), jugadas: [...jugadas] });
    }
    aviso = explicar(jugada);
    estela = 1;
    columna.classList.add('repite');
    mando.previo.style.top = `${tension * 100}%`;
    verAlza.antes.textContent = `antes ${coma(quiere.alza, 2)}°`;
    verGiro.antes.textContent = `antes ${coma(Math.abs(quiere.giro), 2)}°${lado(quiere.giro)}`;
    sonidos.disparo(tension);
    sonidos.silbido(vuelo.camino.length * PASO, tension);
    pasar('suelta');
  }

  /** Cuánto y hacia dónde ha fallado, y con qué fuerza y cuánto hay que mover para dar en el centro. */
  function explicar(jugada: Jugada): string[] {
    const { x, y, corta } = desvio(vuelo!, lejos), falta = corregir(condiciones, jugada);
    const junta = (l: string[], nada: string) => l.filter(Boolean).join(' · ') || nada, giro = redondo((falta[0] - jugada[0]) / 100, 50), alza = redondo((falta[1] - jugada[1]) / 100, 50);
    return [
      corta ? `Se queda corta por ${largo(corta)}` : junta([Math.abs(y) >= 0.005 ? `${largo(y)} ${y > 0 ? 'alta' : 'baja'}` : '', Math.abs(x) >= 0.005 ? `${largo(x)} a la ${x > 0 ? 'derecha' : 'izquierda'}` : ''], 'En el mismo centro'),
      // La corrección solo vale con esa fuerza: va delante.
      `Al ${falta[2] / 10} %: ` + junta([alza ? `${alza > 0 ? 'sube' : 'baja'} ${coma(Math.abs(alza), 2)}°` : '', giro ? `gira ${coma(Math.abs(giro), 2)}°${lado(giro)}` : ''], 'no toques nada'),
    ];
  }

  function impactar(): void {
    const { camino, donde, puntos: gana } = vuelo!, { p, d, v } = camino.at(-1)!, rapidez = Math.hypot(v.x, v.y, v.z);
    // La paja prensada la frena con unos 127 N; la tierra, algo más; la madera casi no la deja entrar.
    const hondo = donde === 'madera' ? 0.03 : 0.5 * FLECHA.masa * rapidez ** 2 / (donde === 'suelo' ? 150 : 127);
    // La lámina de la diana es plana: en ella el golpe va a la profundidad del centro.
    clavadas.push({ p: donde === 'suelo' ? p : { ...p, z: lejos }, d, t: 0, hondo, donde });
    if (tiro) puntos = Math.max(puntos, gana);
    tablero.apuntar(tiro, gana);
    tablero.rotular(tiro, puntos);
    if (gana) {
      premio.textContent = String(gana);
      premio.classList.toggle('oro', gana >= 1000);
      premio.classList.add('ver');
      if (gana >= 1000) sonidos.fanfarria();
    } else sonidos.fallo();
    if (donde === 'diana' || donde === 'paja') sonidos.clavar(rapidez / VELOCIDAD, lejos / 343);
    else sonidos.seco();
    pasar('golpe');
  }

  // ---- Dedos ----

  const escuchar = new AbortController(), { signal } = escuchar, seMueve = () => estado === 'lista' || estado === 'tensa';

  /** Un toque tras el golpe pasa ya a la siguiente. */
  const puede = (alTocar: boolean) => {
    if (alTocar && estado === 'golpe' && t > 0.5 && tiro < TIRADAS) siguiente();
    return seMueve();
  };

  let desde = { ...quiere, tiro }, recorrido = 1;
  const quedaGiro = firme(0.08), quedaAlza = firme(0.08), quedaFuerza = firme(0.02);
  arrastrar(lienzo, signal, puede, {
    empezar: () => { desde = { ...quiere, tiro }; quedaGiro.empezar(quiere.giro); quedaAlza.empezar(quiere.alza); },
    llevar: (dx, dy) => {
      // Un dedo que venía apuntando desde antes del tiro ya no manda: daría un salto.
      if (desde.tiro !== tiro) return;
      quedaGiro.llevar(quiere.giro = redondo(limitar(desde.giro + dx * GRADOS, -GIRO_MAXIMO, GIRO_MAXIMO), 50));
      quedaAlza.llevar(quiere.alza = redondo(limitar(desde.alza - dy * GRADOS, ALZA_MINIMA, ALZA_MAXIMA), 50));
      if (Math.hypot(dx, dy) > 30) apuntado = true;
    },
    acabar: () => {
      if (!seMueve() || desde.tiro !== tiro) return;
      quiere.giro = quedaGiro.acabar(quiere.giro);
      quiere.alza = quedaAlza.acabar(quiere.alza);
    },
  });
  arrastrar(mando.zona, signal, puede, {
    empezar: y => {
      // Si empieza muy abajo queda poco sitio: el mismo tirón en menos recorrido.
      recorrido = limitar(raiz.getBoundingClientRect().bottom - 24 - y, 70, TIRON);
      quiere.tension = aguante = crujido = 0;
      quedaFuerza.empezar(0);
      pasar('tensa');
    },
    llevar: (_, dy) => { if (estado === 'tensa') quedaFuerza.llevar(quiere.tension = redondo(limitar(dy / recorrido), 100)); },
    acabar: suelta => {
      if (estado !== 'tensa') return;
      quiere.tension = quedaFuerza.acabar(quiere.tension);
      if (suelta) soltar(); else aflojar();
    },
  });
  // Si la aplicación pasa a segundo plano a medio tirar, no se dispara al volver.
  document.addEventListener('visibilitychange', () => { if (document.hidden && estado === 'tensa') aflojar(); }, { signal });

  // ---- Avance ----

  function mover(dt: number): void {
    reloj += dt;
    t += dt;
    vibra += dt;
    llega = Math.min(1, llega + dt * 4);
    for (const f of clavadas) f.t += dt;

    if (estado === 'tensa') {
      tension = limitar(quiere.tension, tension - dt * 4, tension + dt * 3);
      // El brazo no se cansa hasta que la flecha puede salir.
      if (quiere.tension >= TENSION_MINIMA) aguante += dt;
      if (tension < crujido) crujido = tension;
      if (tension - crujido > 0.09) { crujido = tension; sonidos.crujido(tension); }
    } else if (estado === 'lista') tension = Math.max(0, tension - dt * 5);
    else if (estado === 'suelta' && t >= SUELTA) {
      t -= SUELTA;
      tension = vibra = 0;
      estado = 'vuela';
    }
    if (estado === 'vuela' && t >= (vuelo!.camino.length - 1) * PASO) impactar();
    else if (estado === 'golpe' && t > 2.6) siguiente();

    if (seMueve()) estela = Math.max(0, estela - dt / 1.3);
    // Se queda mientras se apunta: es lo que hay que corregir.
    ficha = estado !== 'tensa' && estado !== 'suelta' ? 1 : Math.max(0, ficha - dt * 4);
    // En el vuelo cabe el papel entero, y al dar se arrima hasta el golpe, sin perder de vista el centro. Si acaba en la hierba, se aparta para verla.
    const cerca = (estado === 'golpe' && vuelo!.donde !== 'suelo') || (estado === 'vuela' && !calma) ? 1 : 0, llegar = (v: number, a: number, prisa: number) => calma ? a : v + (a - v) * (1 - Math.exp(-dt * prisa));
    zoom = llegar(zoom, cerca, cerca ? 5 : 7);
    arrima = llegar(arrima, estado === 'golpe' ? 1 : 0, cerca ? 6 : 7);
  }

  // ---- Dibujo ----

  /** Derecha y arriba de algo que apunta hacia `d`. */
  function ejes(d: Punto): [Punto, Punto] {
    const n = Math.hypot(d.z, d.x) || 1, r = { x: d.z / n, y: 0, z: -d.x / n };
    return [r, { x: d.y * r.z, y: d.z * r.x - d.x * r.z, z: -d.y * r.x }];
  }

  /** `oculta`: lo que ya no se ve por la punta. `cimbrea`: lo que se aparta la cola, con la flecha sujeta por delante. */
  function flecha(punta: Punto, d: Punto, oculta = 0, cimbrea = 0): void {
    const k = 1 + zoom * (acerca - 1), cola = suma(punta, d, -FLECHA.largo), [r, u] = ejes(d);
    // De lejos el astil no llega a un punto de grueso: se le da el justo para no perderlo de vista.
    const grueso = (z: number) => Math.max(1.9 / k, vista.escala(z) * 0.011), agranda = limitar(grueso(punta.z) / vista.escala(punta.z) / 0.011, 1, 2.2);
    const en = (m: number) => suma(suma(cola, d, m), u, cimbrea * (1 - m / (FLECHA.largo - oculta)) ** 2);
    const tira = (de: number, a: number, dibuja: (ancho: number, alto: number) => void, veces = 1) => {
      const p = en(de), q = en(a), [ax, ay] = P(p), [bx, by] = P(q);
      if (Math.min(ay, by) > vista.h + 20) return;
      c.save();
      c.translate(bx, by);
      c.rotate(Math.atan2(bx - ax, ay - by));
      dibuja(grueso((p.z + q.z) / 2) * veces, Math.hypot(ax - bx, ay - by));
      c.restore();
    };
    const pluma = (angulo: number) => {
      const o = en(0.03), [ox, oy] = P(o), [fx, fy] = P(en(0.03 + 0.11 * agranda)), [px, py] = P(suma(suma(o, r, Math.cos(angulo) * 0.02 * agranda), u, Math.sin(angulo) * 0.02 * agranda));
      c.save();
      c.transform((fx - ox) / 192, (fy - oy) / 192, (px - ox) / 96, (py - oy) / 96, ox, oy);
      c.drawImage(plumas, 0, 0);
      c.restore();
      // De frente no se ve más que el canto.
      c.beginPath(); c.moveTo(ox, oy); c.lineTo(px, py);
      c.lineWidth = Math.max(1 / k, vista.escala(cola.z) * 0.002); c.strokeStyle = '#2f5fa8'; c.stroke();
    };
    pluma(Math.PI * 7 / 6);
    pluma(-Math.PI / 6);
    const PUNTA = 0.035, fin = FLECHA.largo - Math.max(PUNTA, oculta), n = punta.z < 3 ? 30 : 4;
    for (let i = 0; i < n; i++) tira(fin * i / n, fin * (i + 1) / n, (g, l) => c.drawImage(palo, 5, (1 - (i + 1) / n) * 511, 52, 511 / n, -g / 2, -0.4, g, l + 0.9));
    if (!oculta) tira(fin, FLECHA.largo, (g, l) => c.drawImage(acero, -g / 2, 0, g, Math.max(l, g)), 1.12);
    // Culatín.
    const [x, y] = P(en(0)), g = grueso(cola.z) * 0.62;
    c.beginPath(); c.arc(x, y, g, 0, 7); c.fillStyle = '#c4503c'; c.fill();
    c.lineWidth = g * 0.4; c.strokeStyle = '#8f3226'; c.stroke();
    pluma(Math.PI / 2);
  }

  /** Empuñadura quieta y dos palas que se doblan hacia el jugador cuanto más se tira. */
  function arco(d: Punto): void {
    // Al soltar, la cuerda pasa de largo y zumba hasta pararse.
    const zumba = Math.exp(-vibra * 7) * Math.sin(vibra * Math.PI * 2 * 24) * fuerzaSuelta;
    const tira = estado === 'suelta' ? tension * Math.cos(limitar(t / SUELTA) * Math.PI / 2) : tension;
    const centro = { x: 0, y: ALTURA, z: 0 }, [r] = ejes(d), dobla = 0.035 + 0.085 * tira - zumba * 0.018;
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
      c.drawImage(madera, Math.min(x0, x1) * 2, 3, Math.abs(x1 - x0) * 2, 122, -0.4, -g / 2, Math.hypot(bx - ax, by - ay) + 1, g);
      c.restore();
    }

    const nudo = suma(centro, d, -(CUERDA + RECORRIDO * tira) + zumba * 0.04), [nx, ny] = P(nudo), gordura = Math.max(1.6, vista.w * 0.005);
    for (const [ancho, color] of [[gordura * 1.9, 'rgb(60 42 28 / .4)'], [gordura, '#efe2c4']] as const) {
      c.lineWidth = ancho; c.strokeStyle = color; c.lineCap = 'round';
      c.beginPath(); c.moveTo(...P(punto(-0.42))); c.lineTo(nx, ny); c.lineTo(...P(punto(0.42))); c.stroke();
    }
    if (estado === 'golpe' || estado === 'vuela') return;
    const entra = 1 - (1 - llega) ** 3;
    c.globalAlpha = entra;
    flecha(suma(nudo, d, FLECHA.largo - (1 - entra) * 0.25), d);
    c.globalAlpha = 1;
  }

  function blanco(): void {
    const k = vista.escala(lejos) / LAMINA.metro, [x, y] = P({ x: 0, y: 0, z: lejos });
    c.drawImage(diana, x - LAMINA.x * k, y - LAMINA.suelo * k, diana.width * k, diana.height * k);
  }

  function pintarEstela(hasta: number, k: number): void {
    const { camino } = vuelo!;
    c.lineCap = 'butt';
    for (let i = 3; i <= hasta; i += 3) {
      const p = camino[i]!.p, viejo = (hasta - i) / camino.length;
      c.strokeStyle = `rgb(255 250 232 / ${estela * 0.55 * Math.max(0, 1 - viejo * 1.3)})`;
      c.lineWidth = limitar(vista.escala(p.z) * 0.012, 1.5 / k, 4 / k);
      c.beginPath(); c.moveTo(...P(camino[i - 3]!.p)); c.lineTo(...P(p)); c.stroke();
    }
  }

  /** A donde se mira por encima de la punta. Si queda fuera del cuadro, una cuña en el borde dice por dónde. */
  function pintarMira(giro: number, alza: number): void {
    const [mx, my] = P(mira(giro, alza, lejos)), x = limitar(mx, 18, vista.w - 18), y = Math.max(my, datos.offsetTop + datos.offsetHeight + 18), hacia = x === mx && y === my ? null : Math.atan2(my - y, mx - x);
    for (const [ancho, color] of [[4, 'rgb(60 42 28 / .75)'], [1.8, '#fff6dc']] as const) {
      c.lineWidth = ancho; c.strokeStyle = color; c.lineCap = c.lineJoin = 'round';
      c.beginPath();
      if (hacia !== null) for (const g of [2.4, 0, -2.4]) c.lineTo(x + (g ? 13 * Math.cos(hacia + g) : 0), y + (g ? 13 * Math.sin(hacia + g) : 0)); else {
        c.arc(x, y, 9, 0, 7);
        for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { c.moveTo(x + i * 6, y + j * 6); c.lineTo(x + i * 13, y + j * 13); }
        c.moveTo(x, y); c.lineTo(x, y + 0.01);
      }
      c.stroke();
    }
  }

  /** El mismo vuelo visto de lado y a escala, y qué corregir. */
  function perfil(hasta: number): void {
    const ancho = Math.min(236, vista.w - 8), alto = estado === 'vuela' ? 42 : 82, { camino } = vuelo!, m = Math.min((ancho - 40) / (lejos + 3), 24 / Math.max(...camino.map(e => e.p.y))), X = (z: number) => 18 + z * m, Y = (y: number) => alto - 13 - y * m;
    c.save();
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    // En un móvil estrecho se aparta de la barra.
    c.translate(Math.max(4, Math.min((vista.w - ancho) / 2, vista.w - 78 - ancho)), punteria.offsetTop - alto - 6);
    c.globalAlpha = ficha * 0.95;
    papel(c, ancho, alto);
    c.beginPath(); c.rect(0, 0, ancho, alto); c.clip();
    c.fillStyle = '#a9be6c'; c.fillRect(0, Y(0), ancho, alto);
    c.lineCap = 'round';
    const inclina = (y: number) => X(lejos + (y - DIANA.y) * Math.tan(DIANA.inclina));
    for (const [gordo, color, a, b] of [[1.5, '#8a6238', 0, 1.3], [4, '#cfa24c', 0.64, 1.96]] as const) {
      c.lineWidth = gordo; c.strokeStyle = color;
      c.beginPath(); c.moveTo(inclina(a), Y(a)); c.lineTo(inclina(b), Y(b)); c.stroke();
    }
    c.lineWidth = 2; c.strokeStyle = CORAL;
    c.beginPath();
    for (let i = 0; i < hasta; i += 3) c.lineTo(X(camino[i]!.p.z), Y(camino[i]!.p.y));
    const { p } = camino[hasta]!;
    c.lineTo(X(p.z), Y(p.y)); c.stroke();
    c.fillStyle = TINTA;
    c.beginPath(); c.arc(X(p.z), Y(p.y), 2.6, 0, 7); c.fill();
    if (estado !== 'vuela') {
      c.font = letra;
      c.textAlign = 'center';
      aviso.forEach((linea, i) => c.fillText(linea, ancho / 2, 22 + i * 18, ancho - 14));
    }
    c.restore();
  }

  /** Lo que se acerca el encuadre para ver el golpe. */
  let acerca = 1;
  function pintar(): void {
    const { w, h, s, x0, y0 } = vista, de = P({ x: 0, y: DIANA.y, z: lejos }), dio = vuelo?.puntos ? Math.hypot(vuelo.dx, vuelo.dy) : 1;
    acerca = Math.min(w * 0.375, h * 0.2) / mezclar(DIANA.radio, limitar(dio * 1.2, 0.28, DIANA.radio), arrima) / vista.escala(lejos);
    const k = 1 + zoom * (acerca - 1), ax = mezclar(de[0], w / 2, zoom), ay = mezclar(de[1], h * 0.45, zoom);
    c.setTransform(ppp * k, 0, 0, ppp * k, ppp * (ax - de[0] * k), ppp * (ay - de[1] * k));
    c.drawImage(paisaje, x0, y0, ANCHO * s, ALTO * s);

    const i = estado === 'vuela' ? Math.min(vuelo!.camino.length - 1, Math.floor(t / PASO)) : vuelo ? vuelo.camino.length - 1 : 0, enVuelo = estado === 'vuela' ? vuelo!.camino[i]! : null;
    const suelta = () => {
      if (!enVuelo) return;
      // Su sombra en la hierba dice por dónde va.
      const [x, y] = P({ ...enVuelo.p, y: 0 }), e = vista.escala(enVuelo.p.z);
      c.beginPath(); c.ellipse(x, y, Math.max(2, e * 0.05), Math.max(0.8, e * 0.02), 0, 0, 7); c.fillStyle = 'rgb(38 58 40 / .35)'; c.fill();
      flecha(enVuelo.p, enVuelo.d);
    };
    const clavar = ({ p, d, t, hondo, donde }: Clavada) => {
      // El astil queda como una viga sujeta por la punta: cuanto menos asoma, más deprisa vibra.
      const asoma = FLECHA.largo - hondo, tiembla = donde === 'suelo' ? 0 : 0.03 * fuerzaSuelta * Math.exp(-t * 9) * Math.sin(t * 2 * Math.PI * 5.2 / asoma ** 2);
      flecha(suma(p, d, hondo), d, hondo, tiembla);
    };
    const detras = (z: number) => z > lejos + 0.2;
    for (const f of clavadas) if (detras(f.p.z)) clavar(f);
    if (enVuelo && detras(enVuelo.p.z)) suelta();
    blanco();
    if (vuelo && estela > 0 && estado !== 'suelta') pintarEstela(i, k);
    for (const f of clavadas) if (!detras(f.p.z)) clavar(f);
    if (enVuelo && !detras(enVuelo.p.z)) suelta();

    const p = estado === 'tensa' || estado === 'suelta' ? pulso(aguante, tension) : { giro: 0, alza: 0, fuerza: 0 };
    const giro = quiere.giro + p.giro, alza = quiere.alza + p.alza;
    arco(direccion(giro, alza));
    if (vuelo && ficha > 0 && estado !== 'suelta') perfil(i);
    if (seMueve()) pintarMira(giro, alza);

    // Rótulos que siguen al dibujo.
    columna.classList.toggle('mandos', seMueve());
    columna.classList.toggle('ensena', tiro === 0 && estado === 'lista');
    columna.classList.toggle('apuntado', apuntado);
    const marcada = tension * (1 + p.fuerza);
    mando.relleno.style.height = mando.pomo.style.top = `${limitar(marcada) * 100}%`;
    poner(mando.valor, `${Math.round(quiere.tension * 100)} %`);
    poner(velocidad, `${coma(quiere.tension * (1 + p.fuerza) * VELOCIDAD, 1)} m/s`);
    poner(verAlza.valor, `${coma(quiere.alza, 2)}°`);
    poner(verGiro.valor, `${coma(Math.abs(quiere.giro), 2)}°${lado(quiere.giro)}`);
    poner(ayuda, apuntado ? `Tira de la barra al ${FUERZA_BUENA * 100} % y suelta` : `Arrastra y apunta ${PISTA[lejos]}`);
    const ultima = clavadas.at(-1);
    if (ultima && estado === 'golpe') {
      const [x, y] = P(ultima.p);
      premio.style.left = `${ax + (x - de[0]) * k}px`;
      // Por encima de la flecha, que no tape el golpe.
      premio.style.top = `${Math.max(h * 0.2, ay + (y - de[1]) * k - 170)}px`;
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
    // Tras la última flecha ya no queda nada que pintar.
    if (!signal.aborted) pintar();
  });
  return { cerrar };
}
