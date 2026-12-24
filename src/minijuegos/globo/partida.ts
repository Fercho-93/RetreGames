import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { CORAL, TINTA, animar, arrastrar, calma, laminas, limitar, mezclar, montarMarco, type Guia } from '../../nucleo/escena.ts';
import { sonidos } from '../../nucleo/sonido.ts';
import urlPaisaje from './arte/paisaje.webp';
import urlGlobo from './arte/globo.webp';
import urlPaca from './arte/paca.webp';
import './estilo.css';
import {
  ABRE, GIRO, GRADO, MILI, MUNDO, PACA, PASO, POR_MUESTRA, PUNTOS_MAXIMOS, RADIO_ARO, TIRADAS,
  crearCondiciones, flota, puntosDe, queda, radio, salir, seguir, sopla, type Aro, type Punto, type Vuelo,
} from './reglas.ts';
import { crearPedo, suena } from './sonidos.ts';

// Un dedo en cualquier sitio: ponerlo abre la boquilla lo justo para flotar y arrastrarlo lleva el globo; soltar la cierra.
// Se mira 60 veces por segundo y se redondea antes de usarlo: se vuela con lo mismo que se guarda.

const MUESTRA = PASO * POR_MUESTRA * 1000;
/** Puntos de pantalla del centro al tope del giro, y los que cambian la abertura en `ABERTURA` milímetros. */
const LADO = 62, ALTO = 60, ABERTURA = 2.5;
/** A ras de suelo sopla algo más, para que despegue; se va quitando hasta esta altura. */
const DESPEGA = 0.06, RAS = 0.3;
/** Posado y sin dedo, los segundos que se espera; y lo que hay que subir para que cuente como vuelo. */
const ABANDONO = 1, VUELO = 0.12;
/** Lo que mide la bola en su lámina. */
const BOLA = 125, CELDA = 300;
const CREMA = '#fffaf0', ORO = '#ffd166', BUENA = PUNTOS_MAXIMOS * 0.65;

type Estado = 'lista' | 'corre' | 'golpe';
interface Soplo extends Punto { vx: number; vy: number; t: number; dura: number; r: number }
interface Marca extends Punto { bien: boolean }

let arte: Record<'campo' | 'globo' | 'paca', HTMLImageElement>;
export async function montar(): Promise<void> {
  const [campo, globo, paca] = await laminas(urlPaisaje, urlGlobo, urlPaca) as [HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { campo, globo, paca };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const condiciones = crearCondiciones(op.semilla), { aros } = condiciones, jugadas: number[][] = [], pedo = crearPedo();
  const marco = montarMarco(caja, 'globo-pedorro', urlPaisaje, op, TIRADAS), { raiz, columna } = marco, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!;

  // ---- Medidas: el mundo mide lo mismo en todos los móviles y cabe entero ----

  let w = 1, h = 1, ppp = 1, m = 1, suelo = 0;
  const X = (x: number) => w / 2 + x * m, Y = (y: number) => suelo - y * m;
  function medir(): void {
    const mide = marco.medir();
    if (!mide) return;
    ({ w, h } = mide);
    ppp = Math.min(3, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    // Bajo el suelo queda sitio para el pulgar.
    suelo = h * 0.77;
    m = Math.min(w / MUNDO.ancho, (suelo - mide.techo - 6) / MUNDO.alto);
  }

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, tiro = 0, puntos = 0, g: Vuelo = salir(condiciones), jugada: number[] = [];
  /** El dedo, desde donde se puso. Pasado el tope arrastra el centro: al volver responde enseguida. */
  let dedo = false, dx = 0, dy = 0, cx = 0, cy = 0;
  /** Lo que se le pide a la boquilla. */
  let giro = 0, mm = 0;
  /** Entre dos muestras se dibuja por el medio, para que en 120 Hz vaya igual de suave. */
  let antes: Punto = { x: g.x, y: g.y }, parte = 1, hora = 0, espera = false, solo = 0, alto = 0;
  /** Por dónde ha ido, por dónde cruzó cada aro y dónde cayó fuera, esta vez y la anterior. */
  let camino: Punto[] = [], marcas: Marca[] = [], previo: Punto[] = [], previas: Marca[] = [];
  let soplos: Soplo[] = [], bamboleo = aros.map(() => 0), pendiente = 0, ladeo = 0;
  const vilanos = Array.from({ length: 12 }, (_, i) => ({ x: Math.random() * 2.2 - 1.1, y: 0.25 + i * 0.14, fase: Math.random() * 7, r: 0.8 + Math.random() * 0.5 }));

  function cargar(): void {
    g = salir(condiciones);
    antes = { x: g.x, y: g.y };
    parte = 1; jugada = []; camino = []; marcas = []; giro = mm = pendiente = solo = alto = 0; dedo = false;
    marco.premiar('');
    estado = 'lista'; t = 0;
    marco.rotular(tiro, puntos);
  }

  function siguiente(): void {
    if (tiro === TIRADAS) {
      cerrar();
      op.alTerminar({ puntos, jugadas });
      return;
    }
    tiro++;
    previo = camino; previas = marcas;
    suena.hinchar();
    cargar();
  }

  function parar(): void {
    const gana = puntosDe(g);
    if (tiro) {
      jugadas.push(jugada);
      puntos = Math.max(puntos, gana);
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    marco.apuntar(tiro, gana);
    marco.rotular(tiro, puntos);
    aros.forEach((o, i) => { const d = g.cerca[i]!; if (d !== null && Math.abs(d) < 0.45) marcas.push({ x: o.x - o.ny * d, y: o.y + o.nx * d, bien: g.vale[i]! > 0 }); });
    if (g.centro === null) marcas.push({ x: g.x, y: g.y, bien: false });
    if (gana) marco.premiar(`+${gana}`, X(g.x), Y(g.y) - 100, gana >= BUENA);
    if (gana >= BUENA) sonidos.fanfarria(); else if (gana < 150) sonidos.fallo();
    dedo = false; mm = giro = 0;
    estado = 'golpe'; t = 0;
  }

  // ---- Dedo ----

  const escuchar = new AbortController(), { signal } = escuchar;
  arrastrar(lienzo, signal, alTocar => {
    // Un toque tras el resultado pasa ya a la siguiente, y no hace nada más.
    if (alTocar && estado === 'golpe') { if (t > 0.35) siguiente(); return false; }
    return !signal.aborted && estado !== 'golpe';
  }, {
    deNuevas: true,
    empezar() {
      dedo = true; dx = dy = cx = cy = 0;
      if (estado === 'lista') { estado = 'corre'; t = 0; }
      if (espera || !t) hora = performance.now();
      espera = false;
    },
    llevar(x, y) {
      cx = limitar(cx, x - LADO, x + LADO); cy = limitar(cy, y - ALTO * 1.25, y + ALTO * 1.25);
      dx = x - cx; dy = y - cy;
    },
    // Se calla aquí: si es que se ha salido de la aplicación, ya no hay más fotogramas.
    acabar() { dedo = false; mm = giro = 0; pedo.poner(g.v, 0, 0); },
  });
  // Al volver de otra aplicación espera a que haya un dedo: el globo no se cae solo mientras se vuelve.
  document.addEventListener('visibilitychange', () => { espera = estado === 'corre'; }, { signal });

  // ---- Avance ----

  function mandar(): void {
    giro = dedo ? Math.round(limitar(dx / LADO, -1, 1) * GIRO * GRADO) : 0;
    mm = dedo ? Math.round(limitar(flota(g.v) * (1 + DESPEGA * limitar(1 - (g.y - radio(g.v)) / RAS)) - dy / ALTO * ABERTURA, 0, ABRE) * MILI) : 0;
  }

  function andar(): void {
    const ahora = performance.now();
    // Un tirón de la pantalla se recupera; si el móvil se ha parado, el vuelo se para con él.
    hora = Math.max(hora, ahora - 250);
    for (; hora + MUESTRA <= ahora && !g.fin; hora += MUESTRA) {
      const vale = [...g.vale], { seco, v } = g;
      antes = { x: g.x, y: g.y };
      g.golpe = 0;
      mandar();
      jugada.push(giro, mm);
      seguir(condiciones, g, giro, mm);
      camino.push({ x: g.x, y: g.y });
      alto = Math.max(alto, g.y - radio(g.v));
      pendiente += v - g.v;
      if (g.golpe > 0.15) suena.bote(g.golpe, g.posado === 'paca');
      if (g.seco && !seco) suena.seco();
      g.vale.forEach((n, i) => {
        if (n <= vale[i]!) return;
        bamboleo[i] = 1;
        // Repetir un aro no sube la escala.
        if (!vale[i]) suena.aro(g.vale.filter(Boolean).length - 1);
      });
      soplar();
      // Posado y sin dedo no hay que esperar: el resto va solo, como en las reglas. Un toque que ni ha despegado no gasta la tirada.
      solo = dedo || g.posado === 'nada' ? 0 : solo + MUESTRA / 1000;
      if (solo < ABANDONO) continue;
      if (alto < VUELO && !g.vale.some(Boolean)) { cargar(); return; }
      while (!g.fin) { jugada.push(0, 0); seguir(condiciones, g, 0, 0); }
    }
    parte = limitar((ahora - hora) / MUESTRA);
    if (g.fin) parar();
  }

  /** Lo que sale por la boca, que se ve de refilón. */
  function soplar(): void {
    const a = g.giro * Math.PI / 180, dx = -Math.sin(a), dy = -Math.cos(a), r = radio(g.v) * 1.35;
    for (const cada = calma ? 0.0002 : 0.00007; pendiente > cada; pendiente -= cada) {
      const v = 0.9 + Math.random() * 0.8, b = (Math.random() - 0.5) * 0.5;
      soplos.push({ x: g.x + dx * r, y: g.y + dy * r, vx: g.vx + (dx - dy * b) * v, vy: g.vy + (dy + dx * b) * v, t: 0, dura: 0.35 + Math.random() * 0.25, r: 0.008 + Math.random() * 0.01 });
    }
  }

  function mover(dt: number): void {
    t += dt;
    if (estado === 'corre' && !espera) andar();
    else if (estado === 'golpe' && t > (puntosDe(g) ? 1.3 : 1.6)) siguiente();
    if (signal.aborted) return;
    for (const s of soplos) { s.t += dt; const f = Math.exp(-dt * 5); s.vx *= f; s.vy *= f; s.x += s.vx * dt; s.y += s.vy * dt; s.r += dt * 0.05; }
    soplos = soplos.filter(s => s.t < s.dura);
    bamboleo = bamboleo.map(n => n * Math.exp(-dt * 1.8));
    ladeo += (giro / GRADO * (mm > 20 ? 0.3 : 0) - ladeo) * (1 - Math.exp(-dt * 14));
    for (const p of vilanos) {
      p.fase += dt * 1.3;
      p.x += sopla(condiciones, p.y) * dt; p.y += Math.sin(p.fase) * 0.02 * dt;
      if (Math.abs(p.x) > 1.1) p.x -= 2.2 * Math.sign(p.x);
    }
    pedo.poner(g.v, estado === 'corre' ? mm / MILI : 0, estado === 'corre' && !espera && g.seco ? g.t - g.seco : 0);
  }

  // ---- Dibujo ----

  /** El aro de esparto: una elipse, porque se mira un poco de lado. `delante`: la mitad de acá. */
  function pintarAro(o: Aro, i: number, delante: boolean): void {
    const mece = calma ? 0 : bamboleo[i]! * Math.sin(t * 9) * 0.12, a = Math.atan2(-o.ny, o.nx) + mece, acerca = o.nx * 0.35 - o.ny > 0 ? 1 : -1;
    const grueso = Math.max(4, 0.024 * m), R = RADIO_ARO * m + grueso / 2, hecho = g.vale[i]! > 0;
    c.save();
    c.translate(X(o.x), Y(o.y));
    c.rotate(a);
    const trazo = () => { c.beginPath(); c.ellipse(0, 0, R * 0.3, R, 0, -Math.PI / 2, Math.PI / 2, (acerca > 0) !== delante); };
    c.lineCap = 'butt';
    trazo(); c.lineWidth = grueso + 2.4; c.strokeStyle = TINTA; c.stroke();
    trazo(); c.lineWidth = grueso; c.strokeStyle = hecho ? '#e8b23c' : '#c79a55'; c.stroke();
    // Las vueltas de la soga.
    c.setLineDash([grueso * 0.32, grueso * 0.5]);
    trazo(); c.lineWidth = grueso * 0.9; c.strokeStyle = hecho ? '#ffe08a' : '#eecb8b'; c.stroke();
    c.setLineDash([]);
    c.restore();
  }

  function pintarCana(o: Aro): void {
    const r = RADIO_ARO + 0.02, py = o.y - Math.abs(o.nx) * r, px = o.x + o.ny * Math.sign(o.nx || 1) * r;
    const ancho = Math.max(2.5, 0.014 * m);
    c.lineCap = 'round';
    for (const [mas, tinte] of [[2, TINTA], [0, '#c9b27a'], [-ancho * 0.6, '#efe0ac']] as const) { c.lineWidth = ancho + mas; c.strokeStyle = tinte; c.beginPath(); c.moveTo(X(px), Y(py)); c.lineTo(X(px) + 2, suelo + 3); c.stroke(); }
    c.strokeStyle = TINTA; c.lineWidth = 1.4; c.beginPath();
    for (let y = 0.13; y < py - 0.05; y += 0.21) { c.moveTo(X(px) - ancho * 0.8, Y(y)); c.lineTo(X(px) + ancho * 0.9, Y(y)); }
    c.stroke();
  }

  function sombra(x: number, y: number, r: number): void {
    const f = limitar(1 - y / 1.9);
    c.fillStyle = `rgb(92 52 34 / ${0.08 + 0.26 * f})`;
    c.beginPath(); c.ellipse(X(x), suelo + 2, r * m * (1.25 - 0.4 * f), Math.max(2, r * m * 0.2), 0, 0, 7); c.fill();
  }

  /** La bola encoge y se arruga; el cuello se tuerce hacia donde sopla. */
  function pintarGlobo(): void {
    const q = queda(g.v), r = Math.max(0.042, radio(g.v)) * m, x = X(mezclar(antes.x, g.x, parte)), y = Y(mezclar(antes.y, g.y, parte)), abierto = estado === 'corre' ? mm / MILI : 0;
    const tiembla = calma || !abierto ? 0 : Math.sin(performance.now() * 0.09) * abierto * 0.9, tumbado = !abierto && g.posado !== 'nada', cae = g.seco && !tumbado && !calma ? Math.sin(g.t * 17) * 50 : 0, cuerpo = tumbado ? -28 : ladeo + tiembla + cae, boca = tumbado ? 40 : cae ? -cae : abierto ? giro / GRADO - cuerpo : 0;
    const arruga = limitar((0.5 - q) / 0.42);
    c.save();
    c.translate(x, y);
    c.rotate(cuerpo * Math.PI / 180);
    // El cuello y la boca.
    const n = r * 0.16 + 1.5, largo = r * 0.42 + 3, a = boca * Math.PI / 180, qx = -Math.sin(a) * largo, qy = r * 0.98 + Math.cos(a) * largo, ab = n * (0.7 + 0.32 * abierto);
    const px = Math.cos(a), py = Math.sin(a);
    c.beginPath(); c.moveTo(-n * 1.5, r * 0.88); c.quadraticCurveTo(-n * 0.7, r * 1.06, qx - px * n * 0.7, qy - py * n * 0.7); c.lineTo(qx - px * ab - Math.sin(a) * n, qy - py * ab + Math.cos(a) * n); c.lineTo(qx + px * ab - Math.sin(a) * n, qy + py * ab + Math.cos(a) * n); c.lineTo(qx + px * n * 0.7, qy + py * n * 0.7); c.quadraticCurveTo(n * 0.7, r * 1.06, n * 1.5, r * 0.88); c.closePath();
    c.fillStyle = '#b8323a'; c.lineJoin = 'round'; c.lineWidth = 2.2; c.strokeStyle = TINTA; c.stroke(); c.fill();
    const k = r / BOLA, lado = CELDA * k;
    c.drawImage(arte.globo, 0, 0, CELDA, CELDA, -lado / 2, -lado / 2, lado, lado);
    if (arruga) { c.globalAlpha = arruga; c.drawImage(arte.globo, CELDA, 0, CELDA, CELDA, -lado / 2, -lado / 2, lado, lado); c.globalAlpha = 1; }
    c.beginPath(); c.ellipse(qx - Math.sin(a) * n, qy + Math.cos(a) * n, ab, Math.max(1, n * 0.3), a, 0, 7); c.fillStyle = '#5a1720'; c.fill(); c.lineWidth = 1.6; c.strokeStyle = '#e8606a'; c.stroke();
    c.restore();
  }

  function pintarSoplos(): void {
    for (const s of soplos) {
      const k = 1 - s.t / s.dura;
      c.fillStyle = `rgb(255 250 236 / ${0.75 * k})`;
      c.beginPath(); c.arc(X(s.x), Y(s.y), s.r * m, 0, 7); c.fill();
    }
  }

  /** Pelusas de cardo, que van con el viento, vencidas hacia donde sopla. */
  function pintarVilanos(): void {
    c.lineCap = 'round';
    for (const [tinte, ancho] of [['rgb(60 84 120 / .3)', 3.4], [CREMA, 1.5]] as const) {
      c.strokeStyle = tinte; c.lineWidth = ancho; c.beginPath();
      for (const p of vilanos) {
        const x = X(p.x), y = Y(p.y), r = p.r * Math.max(5, m * 0.03), vence = Math.sign(condiciones.viento) * 0.5 + Math.sin(p.fase) * 0.12;
        for (let i = -3; i <= 3; i++) { const a = vence + i * 0.42; c.moveTo(x, y); c.lineTo(x + Math.sin(a) * r, y - Math.cos(a) * r); }
        c.moveTo(x, y); c.lineTo(x - Math.sin(vence) * r * 1.5, y + Math.cos(vence) * r * 1.5);
      }
      c.stroke();
    }
  }

  /** Por dónde fue, con un punto donde cruzó cada aro; en coral, lo que se quedó fuera. */
  function pintarCamino(l: Punto[], cruces: Marca[], fuera: number): void {
    c.globalAlpha = fuera; c.strokeStyle = CREMA; c.lineWidth = 3; c.lineCap = c.lineJoin = 'round'; c.setLineDash([1, 7]);
    c.beginPath(); for (const p of l) c.lineTo(X(p.x), Y(p.y)); c.stroke();
    c.setLineDash([]);
    c.globalAlpha = Math.min(1, fuera * 1.5);
    for (const q of cruces) {
      c.beginPath(); c.arc(X(q.x), Y(q.y), q.bien ? 5 : 9, 0, 7);
      if (q.bien) { c.fillStyle = ORO; c.strokeStyle = TINTA; c.lineWidth = 1.6; c.fill(); } else { c.strokeStyle = CORAL; c.lineWidth = 4; }
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  function pintar(): void {
    const e = Math.max(w / 1080, h / 1920);
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.drawImage(arte.campo, (w - 1080 * e) / 2, (h - 1920 * e) / 2, 1080 * e, 1920 * e);
    for (const o of aros) sombra(o.x, 1.2, 0.12);
    sombra(condiciones.paca, 0, PACA.ancho * 0.56);
    sombra(mezclar(antes.x, g.x, parte), g.y - radio(g.v), radio(g.v));
    pintarVilanos();
    for (const o of aros) pintarCana(o);
    aros.forEach((o, i) => pintarAro(o, i, false));
    const k = PACA.ancho * m / 600;
    c.drawImage(arte.paca, X(condiciones.paca) - arte.paca.width / 2 * k, Y(PACA.alto) - 40 * k, arte.paca.width * k, arte.paca.height * k);
    if (estado === 'golpe') pintarCamino(camino, marcas, 0.9); else pintarCamino(previo, previas, 0.6);
    pintarSoplos();
    pintarGlobo();
    aros.forEach((o, i) => pintarAro(o, i, true));
    marco.guiar(guia(), !tiro);
  }

  /** En la prueba, primero a volar y, con los aros hechos o poco aire, a la paca. */
  function guia(): Guia | null {
    if (estado === 'golpe') return null;
    const p: [number, number] = [X(g.x), Y(g.y)], quedan = g.vale.filter(n => !n).length;
    if (estado === 'lista' || espera) return { de: p, a: [p[0] - Math.sign(g.x) * 40, p[1] - 70], frase: 'Mantén el dedo y arrastra' };
    if (tiro) return null;
    if (!quedan || queda(g.v) < 0.3) return { de: p, a: [X(condiciones.paca), Y(PACA.alto)], frase: 'Suéltalo sobre la paca' };
    return quedan === aros.length ? { de: p, a: [p[0], p[1] - 70], frase: 'Mantén el dedo y arrastra' } : null;
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchar.abort();
    pedo.cerrar();
    raiz.remove();
  }

  marco.rotular(0, 0);
  medir();
  mide.observe(caja);
  cargar();
  animar(signal, dt => {
    mover(dt);
    if (!signal.aborted) pintar();
  });
  return { cerrar };
}
