import { crearAzar } from '../../nucleo/azar.ts';
import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { CORAL, TINTA, animar, arrastrar, calma, coma, crear, elegir, laminas, limitar, mezclar, montarEscena, montarTablero, papel, poner } from '../../nucleo/escena.ts';
import { sonidos } from '../../nucleo/sonido.ts';
import urlPaisaje from './arte/paisaje.webp';
import urlCosas from './arte/cosas.webp';
import urlOrinal from './arte/orinal.webp';
import urlTierra from './arte/tierra.webp';
import './estilo.css';
import {
  BACHE, LIMITE, LOSA, MILI, MUNDO, PASO, PERIODO, POR_MUESTRA, RADIO, SIN_DEDO, TIRADAS,
  crearCondiciones, debido, libreDe, puntosDe, salir, seguir, type Carrera, type Derrame, type Punto,
} from './reglas.ts';
import { crearOleaje, suena } from './sonidos.ts';

// Se arrastra desde cualquier sitio y el orinal va detrás, como en una mano. El reloj echa a andar al mover el dedo.
// El dedo se mira 60 veces por segundo a su hora exacta y se redondea antes de usarlo: la partida se calcula con lo mismo que se guarda.

/** Milisegundos entre dos muestras, y lo que se espera a que llegue el toque que toca. */
const MUESTRA = PASO * POR_MUESTRA * 1000, ESPERA = 6;
/** Lo que mide el orinal en su lámina, en puntos por metro. */
const LAMINA = 1100;
const AVISA = 0.0025;
const GRITOS = ['¡Agua va!', '¡Agua va, vecina!', '¡Que salpica!', '¡Apártense!'];

type Estado = 'lista' | 'corre' | 'golpe';
interface Toque { t: number; x: number; y: number; suelta?: boolean }
interface Gota { x: number; y: number; vx: number; vy: number; t: number; r: number }

let arte: Record<'campo' | 'cosas' | 'orinal' | 'tierra', HTMLImageElement>;
export async function montar(): Promise<void> {
  await montarEscena();
  const [campo, cosas, orinal, tierra] = await laminas(urlPaisaje, urlCosas, urlOrinal, urlTierra) as [HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { campo, cosas, orinal, tierra };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const condiciones = crearCondiciones(op.semilla), { eje, baches, libre, ideal } = condiciones, meta = eje.at(-1)!, jugadas: number[][] = [];
  const tablero = montarTablero(caja, 'aguava', urlPaisaje, op, TIRADAS, ['Queda', 'Tiempo']);
  const { raiz, columna, datos, punteria, lecturas: [verAgua, verTiempo], globo, premio, ayuda, letra } = tablero, lienzo = document.createElement('canvas'), suelo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!, familia = letra.slice(letra.indexOf('px') + 3);
  crear('', datos, 'span').textContent = `Al borde ${coma(libre * 1000, 1)} mm`;
  crear('', datos, 'span').textContent = `La ola tarda ${coma(PERIODO, 1)} s`;

  // ---- Cámara: justo desde arriba, así que todo mide lo mismo hacia todos lados ----

  let w = 1, h = 1, ppp = 1, m = 1, y0 = 0;
  const X = (x: number) => w / 2 + x * m, Y = (y: number) => y0 - y * m;
  function medir(): void {
    const mide = tablero.medir();
    if (!mide) return;
    ({ w, h } = mide);
    ppp = Math.min(3, devicePixelRatio || 1);
    lienzo.width = suelo.width = Math.round(w * ppp);
    lienzo.height = suelo.height = Math.round(h * ppp);
    const arriba = datos.offsetTop + datos.offsetHeight + (op.marca ? 50 : 14), abajo = h - punteria.offsetTop - 2, alto = h - arriba - abajo;
    m = Math.min(w / MUNDO.ancho, alto / MUNDO.alto);
    y0 = arriba + MUNDO.alto * m + (alto - MUNDO.alto * m) * 0.35;
    pintarSuelo();
  }

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, tiro = 0, puntos = 0, g: Carrera = salir(condiciones), jugada: number[] = [];
  /** Entre dos muestras se dibuja por el medio, para que en 120 Hz vaya igual de suave. */
  let antes = { x: g.x, y: g.y, ola: g.ola }, parte = 1;
  /** La hora de la última muestra, y los toques que faltan por mirar. */
  let hora = 0, toques: Toque[] = [], lote: PointerEvent[] = [];
  let base: Punto | null = null;
  let manchas: (Punto & { r: number })[] = [], gotas: Gota[] = [], pendiente = 0, ficha = 0, aviso: string[] = [], curva: number[] = [], grito = 0, oidos = 0, enBache = false, enHierba = false, zancada = 0;
  const oleaje = crearOleaje();

  function cargar(): void {
    g = salir(condiciones);
    antes = { x: g.x, y: g.y, ola: g.ola };
    parte = 1; jugada = []; toques = []; manchas = []; gotas = []; curva = []; pendiente = oidos = grito = 0; base = null;
    premio.classList.remove('ver');
    globo.classList.remove('ver');
    estado = 'lista'; t = 0;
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

  function parar(): void {
    const gana = puntosDe(condiciones, g);
    if (tiro) {
      jugadas.push(jugada);
      puntos = Math.max(puntos, gana);
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    tablero.apuntar(tiro, gana);
    tablero.rotular(tiro, puntos);
    verAgua.antes.textContent = `antes ${coma(g.agua * 100, 0)} %`;
    verTiempo.antes.textContent = g.llega ? `antes ${coma(g.llega, 1)} s` : 'no llegó';
    if (gana) {
      premio.textContent = `+${gana}`;
      premio.classList.toggle('oro', gana >= 200);
      premio.classList.add('ver');
      if (gana >= 200) sonidos.fanfarria();
    } else sonidos.fallo();
    aviso = explicar();
    estado = 'golpe'; t = 0;
  }

  const peor = () => g.derrames.reduce<Derrame | null>((a, d) => !a || d.parte > a.parte ? d : a, null);

  /** Cómo ha ido y qué cambiar: el derrame más gordo, con lo que duró y lo que tarda la ola. */
  function explicar(): string[] {
    const d = peor(), llega = g.llega ? `Llega el ${coma(g.agua * 100, 0)} % en ${coma(g.llega, 1)} s` : `${LIMITE} s y no ha llegado`;
    if (!g.llega && Math.hypot(g.x - meta.x, g.y - meta.y) < LOSA * 2) return [llega, 'Párate del todo encima de la losa'];
    if (!d || d.parte < 0.005) return [llega, g.llega > ideal * 1.25 ? 'Ni gota: ahora, más ligero' : 'Ni gota. ¡Qué pulso!'];
    const pierde = `: −${coma(d.parte * 100, 0)} %`, dura = Math.max(0.1, d.tiron.hasta - d.tiron.desde), pide = debido(condiciones, d.tiron), que = d.causa === 'frenazo' ? 'Frenaste' : 'Arrancaste';
    if (d.tirones > 2 && pide < 0.6) return [llega, `A tirones crece la ola, llévalo seguido${pierde}`];
    if (d.causa === 'frenazo' || d.causa === 'arranque') return [llega, pide > dura + 0.1 ? `${que} en ${coma(dura, 1)} s y pedía ${coma(pide, 1)}${pierde}` : `Ya venía con ola: dale ${coma(PERIODO, 1)} s de calma${pierde}`];
    if (d.causa === 'curva') return [llega, `Curva a ${coma(d.v * 100, 0)} cm/s; a ${coma(d.tope * 100, 0)} no se cae${pierde}`];
    return [llega, d.causa === 'bache' ? `Pisaste el bache: pasa por el lado${pierde}` : `Te metiste en la hierba${pierde}`];
  }

  // ---- Dedo ----

  const escuchar = new AbortController(), { signal } = escuchar;
  const vivo = () => estado === 'lista' || estado === 'corre' && !g.llega;
  /** Todos los puntos por los que ha pasado el dedo desde el fotograma anterior, cada uno con su hora. */
  lienzo.addEventListener('pointermove', ev => { const l = ev.getCoalescedEvents?.() ?? []; lote = l.length ? l : [ev]; }, { signal });
  arrastrar(lienzo, signal, alTocar => {
    // Un toque tras el resultado pasa ya a la siguiente.
    if (alTocar && estado === 'golpe' && t > 0.5 && tiro < TIRADAS) siguiente();
    return vivo();
  }, {
    empezar: () => {
      base = { x: g.x, y: g.y };
      toques.push({ t: performance.now(), ...base });
    },
    llevar: (dx, dy) => {
      if (!base) return;
      const ahora = performance.now();
      const fin = lote.at(-1)!;
      for (const p of lote) toques.push({ t: limitar(p.timeStamp, toques.at(-1)?.t ?? 0, ahora), x: base.x + (dx + p.clientX - fin.clientX) / m, y: base.y - (dy + p.clientY - fin.clientY) / m });
      // El reloj sale con el dedo, pero contando desde que se movió: si no, el arranque suave se perdería.
      if (estado === 'lista' && Math.hypot(dx, dy) > 3) { estado = 'corre'; t = 0; hora = Math.max(toques[0]!.t, ahora - 250); }
    },
    acabar: () => {
      base = null;
      if (estado === 'lista') toques = [];
      else toques.push({ t: performance.now(), x: 0, y: 0, suelta: true });
    },
  });

  /** Dónde estaba el dedo a esa hora, en medios milímetros. */
  function mirar(cuando: number): [number, number] {
    while (toques.length > 1 && toques[1]!.t <= cuando) toques.shift();
    const a = toques[0], b = toques[1];
    if (!a || a.suelta) return [SIN_DEDO, SIN_DEDO];
    // Con el dedo quieto no llegan toques: el siguiente empieza a contar poco antes de llegar.
    const k = b && !b.suelta ? limitar(1 - (b.t - cuando) / Math.min(20, b.t - a.t || 1)) : 0, n = (de: number, al: number) => Math.round(limitar(mezclar(de, al, k), -4, 4) * MILI);
    return [n(a.x, b?.x ?? 0), n(a.y, b?.y ?? 0)];
  }

  // ---- Avance ----

  function andar(): void {
    const ahora = performance.now() - ESPERA;
    // Un tirón de la pantalla se recupera con el recorrido del dedo; si el móvil se ha parado, la carrera se para con él.
    hora = Math.max(hora, ahora - 300);
    for (; hora + MUESTRA <= ahora && !g.fin; hora += MUESTRA) {
      const llega = g.llega, [x, y] = mirar(hora + MUESTRA), agua = g.agua;
      antes = { x: g.x, y: g.y, ola: { ...g.ola } };
      if (!llega) jugada.push(x, y);
      seguir(condiciones, g, x, y);
      curva.push(Math.hypot(g.ola.x, g.ola.y) / libreDe(condiciones, g));
      zancada += Math.hypot(g.x - antes.x, g.y - antes.y);
      if (g.llega && !llega) suena.posar();
      rebosar(agua - g.agua);
    }
    parte = limitar((ahora - hora) / MUESTRA);
    const pisa = baches.some(b => Math.hypot(b.x - g.x, b.y - g.y) < BACHE * 0.8);
    if (pisa && !enBache) suena.bache(Math.hypot(g.vx, g.vy));
    if (zancada > 0.2 || (g.fuera && !enHierba)) { zancada = 0; suena.paso(Math.hypot(g.vx, g.vy), g.fuera); }
    enBache = pisa; enHierba = g.fuera;
    if (g.fin) parar();
  }

  /** Lo que se sale cae al otro lado del borde y deja mancha: a más líquido, más mancha. */
  function rebosar(sale: number): void {
    if (sale <= 0) return;
    if (oidos < g.derrames.length) { oidos = g.derrames.length; suena.derrame(limitar(Math.hypot(g.ola.x, g.ola.y) / libre - 1)); }
    pendiente += sale;
    const a = Math.atan2(g.ola.y, g.ola.x);
    for (; pendiente > 0.002; pendiente -= 0.002) {
      const b = a + (Math.random() - 0.5) * 1.3, v = 0.15 + Math.random() * 0.35;
      gotas.push({ x: g.x + Math.cos(b) * RADIO * 1.12, y: g.y + Math.sin(b) * RADIO * 1.12, vx: g.vx * 0.7 + Math.cos(b) * v, vy: g.vy * 0.7 + Math.sin(b) * v, t: 0.1 + Math.random() * 0.12, r: 0.004 + 0.012 * Math.random() ** 2 });
    }
    if (!grito && 1 - g.agua > 0.025) {
      grito = g.t;
      globo.textContent = elegir(GRITOS);
      globo.style.left = `${limitar(X(g.x) + m * 0.1, 8, w - 142)}px`;
      globo.style.top = `${Y(g.y) - m * 0.13}px`;
      globo.classList.add('ver');
    }
  }

  function mover(dt: number): void {
    t += dt;
    if (estado === 'corre') andar();
    else if (estado === 'golpe' && t > 4) siguiente();
    if (signal.aborted) return;
    if (grito && g.t > grito + 1.3 || estado === 'golpe') globo.classList.remove('ver');
    for (const q of gotas) {
      q.t -= dt; q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.t <= 0) for (let i = 0; i < 3; i++) manchas.push({ x: q.x + (Math.random() - 0.5) * 0.018 * i, y: q.y + (Math.random() - 0.5) * 0.018 * i, r: q.r * (1.25 - i * 0.35) });
    }
    gotas = gotas.filter(q => q.t > 0);
    ficha = estado === 'golpe' ? Math.min(1, ficha + dt * 4) : Math.max(0, ficha - dt * 6);
    oleaje.poner(estado === 'corre' ? Math.hypot(g.sube.x, g.sube.y) : 0);
  }

  // ---- Dibujo ----

  /** El sendero de la semilla, pintado una vez encima del campo. */
  function pintarSuelo(): void {
    const s = suelo.getContext('2d', { alpha: false })!, e = Math.max(w / 1080, h / 1920), k = m / LAMINA;
    s.setTransform(ppp, 0, 0, ppp, 0, 0);
    s.drawImage(arte.campo, (w - 1080 * e) / 2, (h - 1920 * e) * 0.4, 1080 * e, 1920 * e);
    // El borde ondula menos de medio centímetro: la hierba empieza donde se ve.
    const orilla = (mas: number) => {
      s.beginPath();
      for (const l of [1, -1]) for (let n = 0; n < eje.length; n++) {
        const i = l > 0 ? n : eje.length - 1 - n, q = eje[i]!, d = l * (q.medio + mas + 0.003 * Math.sin(i * 0.9 + l) + 0.002 * Math.sin(i * 2.3));
        s.lineTo(X(q.x - q.ty * d), Y(q.y + q.tx * d));
      }
      s.closePath();
    };
    const cabos = (mas: number) => { for (const q of [eje[0]!, meta]) { s.moveTo(X(q.x) + q.medio * m, Y(q.y)); s.arc(X(q.x), Y(q.y), (q.medio + mas) * m, 0, 7); } };
    s.lineJoin = 'round';
    for (const [mas, tinte] of [[0.022, 'rgb(150 132 62 / .35)'], [0.011, 'rgb(128 98 52 / .55)'], [0, '#d8b078']] as const) { orilla(mas); cabos(mas); s.fillStyle = tinte; s.fill(); }
    s.save(); orilla(0); cabos(0); s.clip();
    const tierra = s.createPattern(arte.tierra, 'repeat')!;
    tierra.setTransform(new DOMMatrix([k, 0, 0, k, X(0), Y(0)]));
    s.fillStyle = tierra; s.fillRect(0, 0, w, h);
    // Lo más pisado, por el centro, más claro.
    s.lineCap = 'round'; s.strokeStyle = 'rgb(255 236 196 / .09)';
    for (const ancho of [0.2, 0.16, 0.12, 0.08]) { s.lineWidth = ancho * m; s.beginPath(); for (const q of eje) s.lineTo(X(q.x), Y(q.y)); s.stroke(); }
    s.restore();
    for (const b of baches) s.drawImage(arte.cosas, 0, 120, 200, 200, X(b.x) - 100 * k, Y(b.y) - 100 * k, 200 * k, 200 * k);
    const l = 180 * LOSA * LAMINA / 132 * k;
    s.drawImage(arte.cosas, 210, 120, 300, 300, X(meta.x) - l * 150 / 180, Y(meta.y) - l * 150 / 180, l * 300 / 180, l * 300 / 180);
    // Las matas nacen fuera del sendero, las del fondo primero.
    const azar = crearAzar(op.semilla + 1), matas: (Punto & { n: number; e: number })[] = [];
    for (let i = 2; i < eje.length; i += 2) for (const lado of [1, -1]) {
      const q = eje[i]!, d = lado * (q.medio + 0.008 + 0.03 * azar() ** 2);
      if (azar() < 0.62) matas.push({ x: q.x - q.ty * d, y: q.y + q.tx * d, n: Math.floor(azar() * 6), e: 0.45 + 0.4 * azar() });
      else azar();
    }
    const libre = (p: Punto) => eje.every(q => Math.hypot(p.x - q.x, p.y - q.y) > q.medio + 0.004);
    for (const q of matas.filter(libre).sort((a, b) => b.y - a.y)) s.drawImage(arte.cosas, q.n * 100, 0, 100, 80, X(q.x) - 50 * k * q.e, Y(q.y) - 66 * k * q.e, 100 * k * q.e, 80 * k * q.e);
  }

  function pintarManchas(): void {
    c.fillStyle = 'rgb(116 70 18 / .48)';
    c.beginPath();
    for (const q of manchas) { c.moveTo(X(q.x) + q.r * m, Y(q.y)); c.arc(X(q.x), Y(q.y), q.r * m, 0, 7); }
    c.fill();
  }

  /** Las gotas, con su cola: primero el filo de todas y encima el color, para que las que se tocan hagan un solo chorro. */
  function pintarGotas(): void {
    for (const [tinte, mas] of [['#a8701f', 0.9], ['#efc152', 0], ['#fbe9ae', -1]] as const) {
      c.fillStyle = tinte; c.beginPath();
      for (const q of gotas) {
        const r = q.r * m * (mas < 0 ? 0.28 : 1) + Math.max(0, mas), x = X(q.x) - (mas < 0 ? r : 0), y = Y(q.y) - (mas < 0 ? r : 0);
        c.moveTo(x + r, y); c.arc(x, y, r, 0, 7);
        if (mas >= 0) for (const n of [1, 2]) { const e = r * (1 - n * 0.28), u = X(q.x - q.vx * 0.014 * n), v = Y(q.y - q.vy * 0.014 * n); c.moveTo(u + e, v); c.arc(u, v, e, 0, 7); }
      }
      c.fill();
    }
  }

  /** El líquido sube por la pared hacia donde va la ola: donde no se ve porcelana, está en el borde. */
  function pintarOrinal(): void {
    const x = mezclar(antes.x, g.x, parte), y = mezclar(antes.y, g.y, parte), ox = mezclar(antes.ola.x, g.ola.x, parte), oy = mezclar(antes.ola.y, g.ola.y, parte), queda = libreDe(condiciones, g), px = X(x), py = Y(y), R = RADIO * m, k = m / LAMINA;
    c.save();
    c.translate(px, py);
    c.beginPath(); c.ellipse(R * 0.2, R * 0.26, R * 1.24, R * 1.22, 0, 0, 7); c.fillStyle = 'rgb(74 48 30 / .34)'; c.fill();
    c.drawImage(arte.orinal, -arte.orinal.width / 2 * k, -arte.orinal.height / 2 * k, arte.orinal.width * k, arte.orinal.height * k);
    const falta = (a: number) => queda - ox * Math.cos(a) - oy * Math.sin(a), agita = Math.hypot(g.sube.x, g.sube.y);
    c.beginPath();
    for (let i = 0; i < 60; i++) {
      const a = i / 60 * Math.PI * 2, d = falta(a), rizo = calma ? 0 : Math.min(0.02, agita * 0.05) * Math.sin(a * 5 + t * 17) * Math.sin(a * 3 - t * 11);
      const r = R * (d > 0 ? 1 - 0.36 * d / (d + 0.009) + rizo : 1 + Math.min(0.14, -d * 14));
      c.lineTo(Math.cos(a) * r, -Math.sin(a) * r);
    }
    c.closePath();
    const alto = Math.hypot(ox, oy) || 1e-9, nx = ox / alto, ny = -oy / alto || 1e-9, f = Math.min(1, alto / 0.012), luz = c.createLinearGradient(-nx * R, -ny * R, nx * R, ny * R);
    luz.addColorStop(0, f > 0.1 ? '#c98a2a' : '#dda23a'); luz.addColorStop(1, f > 0.1 ? '#f6cf62' : '#e6b247');
    c.fillStyle = luz; c.fill();
    c.lineWidth = Math.max(1.2, R * 0.045); c.strokeStyle = '#fbe6a4'; c.stroke();
    c.beginPath(); c.ellipse(-R * 0.22 + nx * R * 0.2 * f, -R * 0.26 + ny * R * 0.2 * f, R * 0.26, R * 0.1, -0.7, 0, 7); c.fillStyle = 'rgb(255 248 214 / .55)'; c.fill();
    // El borde avisa por donde está a punto de salirse.
    c.lineCap = 'round'; c.lineWidth = Math.max(3.5, R * 0.17); c.strokeStyle = CORAL;
    for (let i = 0; i < 40; i++) {
      const a = i / 40 * Math.PI * 2, cerca = 1 - falta(a) / AVISA;
      if (cerca <= 0) continue;
      c.globalAlpha = limitar(cerca + 0.25);
      c.beginPath(); c.arc(0, 0, R * 1.1, -a - 0.08, -a + 0.08); c.stroke();
    }
    c.restore();
  }

  /** Dónde se ha ido más, y la altura de la ola a lo largo de la carrera, con el borde en medio. */
  function pintarFicha(): void {
    const peores = [...g.derrames].filter(d => d.parte > 0.005).sort((a, b) => b.parte - a.parte).slice(0, 3);
    // Si debajo del sendero no cabe la gráfica, va solo la frase: el sendero y sus marcas no se tapan.
    const ancho = Math.min(330, w - 20), cabe = h - y0 > 118, alto = cabe ? 118 : 52, techo = h - alto - Math.max(12, h - punteria.offsetTop - punteria.offsetHeight);
    c.globalAlpha = ficha;
    c.textAlign = 'center'; c.lineJoin = 'round';
    peores.forEach((d, i) => {
      const x = limitar(X(d.x), 24, w - 24), y = Y(d.y);
      c.beginPath(); c.arc(x, y, i ? 9 : 14, 0, 7); c.lineWidth = i ? 2 : 3; c.strokeStyle = CORAL; c.stroke();
      c.font = `800 ${i ? 12 : 15}px ${familia}`; c.lineWidth = 4; c.strokeStyle = '#fffaf0'; c.fillStyle = '#a8412c';
      const texto = `−${coma(d.parte * 100, 0)} %`, bajo = i ? 24 : 31, ty = y + (y + bajo < techo - 4 ? bajo : 11 - bajo);
      c.strokeText(texto, x, ty); c.fillText(texto, x, ty);
    });
    c.save();
    c.translate((w - ancho) / 2, techo);
    papel(c, ancho, alto);
    c.font = letra;
    aviso.forEach((frase, i) => { c.fillStyle = i ? '#a8412c' : TINTA; c.fillText(frase, ancho / 2, 21 + i * 17, ancho - 20); });
    if (cabe) pintarCurva(ancho, alto);
    c.restore();
    c.globalAlpha = 1;
  }

  function pintarCurva(ancho: number, alto: number): void {
    const x0 = 16, x1 = ancho - 16, borde = 68, pie = alto - 16, k = (x1 - x0) / Math.max(1, curva.length - 1), tapa = (n: number) => pie - Math.min(1.75, n) * (pie - borde);
    const trazo = () => { c.beginPath(); c.moveTo(x0, pie); curva.forEach((n, i) => c.lineTo(x0 + i * k, tapa(n))); c.lineTo(x1, pie); c.closePath(); };
    trazo(); c.fillStyle = '#e6b247'; c.fill();
    c.save(); c.beginPath(); c.rect(x0, 40, x1 - x0, borde - 40); c.clip(); trazo(); c.fillStyle = CORAL; c.fill(); c.restore();
    c.lineWidth = 1.5; c.strokeStyle = TINTA; c.beginPath(); c.moveTo(x0, borde); c.lineTo(x1, borde); c.stroke();
    c.font = `600 10px ${familia}`; c.textAlign = 'right'; c.fillStyle = TINTA; c.fillText('borde', x1, borde - 4);
  }

  function pintar(): void {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(suelo, 0, 0);
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    pintarManchas();
    pintarGotas();
    pintarOrinal();
    if (ficha > 0 && estado === 'golpe') pintarFicha();

    columna.classList.toggle('mandos', estado !== 'golpe');
    columna.classList.toggle('ensena', tiro === 0 && estado === 'lista');
    poner(verAgua.valor, `${coma(g.agua * 100, 0)} %`);
    poner(verTiempo.valor, `${coma(g.llega || g.t, 1)} s`);
    poner(ayuda, 'Arrastra: el orinal va detrás del dedo');
    if (estado === 'golpe') { premio.style.left = '50%'; premio.style.top = `${h * 0.5}px`; }
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchar.abort();
    oleaje.cerrar();
    raiz.remove();
  }

  tablero.rotular(0, 0);
  medir();
  mide.observe(caja);
  cargar();
  animar(signal, dt => {
    mover(dt);
    if (!signal.aborted) pintar();
  });
  return { cerrar };
}
