import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { TINTA, animar, arrastrar, calma, elegir, laminas, largo, limitar, mezclar, montarEscena, montarTablero, papel, poner } from '../../nucleo/escena.ts';
import { sonidos } from '../../nucleo/sonido.ts';
import urlNiebla from './arte/niebla.webp';
import urlPaisaje from './arte/paisaje.webp';
import urlPiedras from './arte/piedras.webp';
import urlTronco from './arte/tronco.webp';
import './estilo.css';
import {
  FUERA, HUECO, NIEBLA, PASO, POR_MUESTRA, TIRADAS, TRONCO,
  cauce, crearRio, empujar, enTronco, mirar, mitad, puntosDe, puntosEn, soltar, vale, type Bajada, type Paso, type Punto,
} from './reglas.ts';
import { crearRumor, suena } from './sonidos.ts';

// Visto desde arriba y quieto: se ve el río entero. Un carril por pulgar: lo que se aparta del centro es lo que empuja su gancho.

const MUESTRA = PASO * POR_MUESTRA;
/** Puntos de pantalla que hay que correr el dedo para empujar a tope. Los mismos en todos los móviles. */
const TOPE = 50;
/** Las láminas: puntos por metro del paisaje, y dónde cae su borde de arriba; lo que mide un tronco y una piedra. */
const CAMPO = { m: 54, y: -9.3 }, LAMINA = { tronco: 100, piedra: 84, celda: 216 };
/** Lo que se ve del río, de arriba abajo, y lo que asoma del banco de niebla por cada lado. */
const ARRIBA = -2, ABAJO = 19, ASOMA = 0.7;
const COLA = '#2d5fa6', PUNTA = '#d9553c', CREMA = '#fffaf0';
const TOCS = ['¡Toc!', '¡Cloc!', '¡Pumba!', '¡Tolón!'];
const MITAD = TRONCO.largo / 2;

type Estado = 'lista' | 'corre' | 'golpe';
interface Mota extends Punto { t: number; dura: number; r: number }

let arte: Record<'niebla' | 'campo' | 'piedras' | 'tronco', HTMLImageElement>;
export async function montar(): Promise<void> {
  await montarEscena();
  const [niebla, campo, piedras, tronco] = await laminas(urlNiebla, urlPaisaje, urlPiedras, urlTronco) as [HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { niebla, campo, piedras, tronco };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const rio = crearRio(op.semilla), jugadas: number[][] = [], rumor = crearRumor();
  const tablero = montarTablero(caja, 'gancheros', urlPaisaje, op, TIRADAS, ['', '']);
  const { raiz, columna, datos, globo, premio, ayuda, letra } = tablero, lienzo = document.createElement('canvas'), suelo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!, familia = letra.slice(letra.indexOf('px') + 3);
  const mandos = [tablero.mando('cola', 'Cola'), tablero.mando('punta', 'Punta')];

  // ---- Cámara: justo desde arriba ----

  let w = 1, h = 1, ppp = 1, m = 1, x0 = 0, y0 = 0, pie = 0;
  const X = (x: number) => x0 + x * m, Y = (y: number) => y0 + y * m;
  function medir(): void {
    const mide = tablero.medir();
    if (!mide) return;
    ({ w, h } = mide);
    ppp = Math.min(3, devicePixelRatio || 1);
    lienzo.width = suelo.width = Math.round(w * ppp);
    lienzo.height = suelo.height = Math.round(h * ppp);
    const techo = raiz.getBoundingClientRect().top, arriba = (op.marca ? datos.nextElementSibling! : datos.previousElementSibling!).getBoundingClientRect().bottom - techo + 6, abajo = mandos[0]!.zona.firstElementChild!.getBoundingClientRect().top - techo;
    m = Math.max(w / 20, Math.min(w / 14, (abajo - arriba) / (ABAJO - ARRIBA)));
    x0 = w / 2; pie = abajo;
    y0 = (arriba + abajo - (ABAJO + ARRIBA) * m) / 2;
    pintarSuelo();
  }

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, tiro = 0, puntos = 0, b: Bajada = soltar(), jugada: number[] = [];
  /** Entre dos muestras se dibuja por el medio, para que en 120 Hz vaya igual de suave. */
  let antes = b, resto = 0;
  /** Lo que piden los dedos, en tanto por ciento, y lo que ya asoma cada gancho en la pantalla. */
  const pide = { cola: 0, punta: 0 }, asoma = { cola: 0, punta: 0 };
  /** De 0, río abierto, a 1. */
  let bruma = 0, ficha = 0, aviso: string[] = [], quieto = false, reloj = 0, oido = -9, dichos = 0;
  let rastro: Punto[][] = [], previo: Punto[][] = [], letreros: (Punto & { texto: string; t: number })[] = [];
  const motas: Mota[] = Array.from({ length: calma ? 40 : 95 }, () => nacer({ x: 0, y: 0, t: 0, dura: 1, r: 1 }, true));

  function nacer(q: Mota, repartida = false): Mota {
    q.y = mezclar(-7, 24, Math.random());
    q.x = cauce(q.y) + (Math.random() * 2 - 1) * (mitad(q.y) - 0.15);
    q.dura = 2 + Math.random() * 3; q.t = repartida ? Math.random() * q.dura : 0; q.r = 0.6 + Math.random() * 0.9;
    return q;
  }

  function cargar(): void {
    antes = b = soltar();
    jugada = []; letreros = []; rastro = [[], []]; resto = dichos = 0; oido = -9;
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
    previo = rastro;
    tiro++;
    sonidos.recargar();
    cargar();
  }

  function parar(): void {
    const gana = puntosDe(rio, b);
    if (tiro) {
      jugadas.push(jugada);
      puntos = Math.max(puntos, gana);
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    tablero.apuntar(tiro, gana);
    tablero.rotular(tiro, puntos);
    if (gana) {
      premio.textContent = `+${gana}`;
      premio.classList.toggle('oro', gana >= 220);
      premio.classList.add('ver');
    }
    if (gana >= 220) sonidos.fanfarria(); else if (b.fin === 'atasco') sonidos.fallo();
    globo.classList.remove('ver');
    pide.cola = pide.punta = 0;
    aviso = explicar();
    estado = 'golpe'; t = 0;
  }

  /** Cómo ha ido y qué cambiar: el paso donde más se ha perdido, con el extremo que más se fue. */
  function explicar(): string[] {
    const suyo = (niebla: boolean) => Math.round(rio.pasos.reduce((s, p, i) => s + (p.niebla === niebla ? puntosEn(rio, b, i) : 0), 0));
    const total = `A la vista, ${suyo(false)} de 100. En la niebla, ${suyo(true)} de 200`;
    if (b.fin === 'atasco') return [total, `¡Tapón! Atravesado ${b.y > NIEBLA.de && b.y < NIEBLA.a ? 'en plena niebla' : 'entre las piedras'}: enfílalo antes`];
    const falta = rio.pasos.map((p, i) => vale(p) - puntosEn(rio, b, i)), i = falta.indexOf(Math.max(...falta)), p = rio.pasos[i]!, [a, z] = b.cruces[i]!.map(q => q?.e ?? 0) as [number, number];
    const donde = p.niebla ? 'En la niebla' : i ? 'En el último' : 'En el primero', lado = (n: number) => `${largo(n)} a la ${n > 0 ? 'derecha' : 'izquierda'}`;
    if (falta[i]! < vale(p) * 0.2) return [total, '¡Fino! Ni la corteza le has rozado'];
    if (Math.sign(a) === Math.sign(z) && Math.min(Math.abs(a), Math.abs(z)) > Math.abs(a - z)) return [total, `${donde} ibas ${lado((a + z) / 2)}`];
    return [total, Math.abs(a) > Math.abs(z) ? `${donde}, la punta iba ${lado(a)}` : `${donde}, la cola iba ${lado(z)}`];
  }

  // ---- Dedos: cada carril, el suyo ----

  const escuchar = new AbortController(), { signal } = escuchar;
  /** Un toque tras el resultado pasa ya a la siguiente. */
  const puede = (alTocar: boolean) => {
    if (alTocar && estado === 'golpe' && t > 0.5 && tiro < TIRADAS) { siguiente(); return false; }
    return estado !== 'golpe';
  };
  arrastrar(lienzo, signal, puede, { empezar: () => {}, llevar: () => {} });
  (['cola', 'punta'] as const).forEach((cual, i) => arrastrar(mandos[i]!.zona, signal, puede, {
    empezar: () => { quieto = false; },
    llevar: dx => {
      // El río se suelta con el primer empujón, no con el roce de apoyar el dedo.
      if (estado === 'lista' && Math.abs(dx) > 5) { estado = 'corre'; t = 0; suena.agua(); }
      if (estado === 'corre') { if (!pide[cual]) suena.gancho(); pide[cual] = Math.round(limitar(dx / TOPE, -1, 1) * 100); }
    },
    acabar: () => { pide[cual] = 0; },
  }));
  // Al volver de otra aplicación espera a que haya un dedo: el tronco no baja solo mientras se vuelve.
  document.addEventListener('visibilitychange', () => { quieto = estado === 'corre'; }, { signal });

  // ---- Avance ----

  function andar(): void {
    antes = { ...b };
    jugada.push(pide.punta, pide.cola);
    empujar(rio, b, pide.punta, pide.cola);
    if (jugada.length % 8 === 2) [MITAD, -MITAD].forEach((s, i) => rastro[i]!.push(enTronco(b, s)));
    if (b.golpe.t !== oido) {
      oido = b.golpe.t;
      suena.golpe(limitar(b.golpe.v / 1.2));
      // En la niebla se oye el golpe, pero no se dice dónde.
      const ciego = tapado(b.golpe.y);
      globo.textContent = elegir(TOCS);
      globo.style.left = `${limitar(X(ciego ? -1 : b.golpe.x) + 10, 8, w - 110)}px`;
      globo.style.top = `${Y(ciego ? (NIEBLA.de + NIEBLA.a) / 2 : b.golpe.y) - 8}px`;
      globo.classList.add('ver');
    }
    if (b.t > oido + 0.7) globo.classList.remove('ver');
    // Los de la niebla se callan hasta el final.
    const i = b.cruces.findIndex((q, k) => !(dichos & 1 << k) && q[0] && q[1]);
    if (i >= 0) {
      dichos |= 1 << i;
      const p = rio.pasos[i]!, gana = Math.round(puntosEn(rio, b, i));
      if (!p.niebla) { letreros.push({ x: p.x, y: p.y, texto: `+${gana}`, t: 0 }); suena.paso(gana / vale(p)); }
    }
    if (b.fin) parar();
  }
  const tapado = (y: number) => y > NIEBLA.de && y < NIEBLA.a;

  function mover(dt: number): void {
    if (quieto) return;
    t += dt; reloj += dt;
    if (estado === 'corre') for (resto += dt; resto >= MUESTRA && estado === 'corre'; resto -= MUESTRA) andar();
    else if (estado === 'golpe' && t > 5) siguiente();
    if (signal.aborted) return;
    for (const cual of ['cola', 'punta'] as const) asoma[cual] = mezclar(pide[cual] / 100, asoma[cual], Math.exp(-dt * 22));
    bruma = estado === 'corre' ? Math.min(1, bruma + dt / 1.3) : Math.max(0, bruma - dt / 0.7);
    ficha = estado === 'golpe' ? limitar((t - 0.5) * 4) : 0;
    for (const q of motas) {
      const [vx, vy] = mirar(rio.agua, q.x, q.y) as [number, number, number, number];
      q.x += vx * dt; q.y += vy * dt; q.t += dt;
      if (q.t > q.dura || q.y > 25) nacer(q);
    }
    letreros = letreros.filter(q => (q.t += dt) < 1.6);
    rumor.poner(1);
  }

  // ---- Dibujo ----

  /** El paisaje y las piedras de la semilla, pintados una vez. */
  function pintarSuelo(): void {
    const s = suelo.getContext('2d', { alpha: false })!, k = m / CAMPO.m;
    s.setTransform(ppp, 0, 0, ppp, 0, 0);
    s.imageSmoothingQuality = 'high';
    s.drawImage(arte.campo, X(0) - 540 * k, Y(CAMPO.y), 1080 * k, 1920 * k);
    rio.piedras.forEach((p, i) => {
      const l = LAMINA.celda * p.r * m / LAMINA.piedra;
      s.drawImage(arte.piedras, (i * 3 + op.semilla) % 4 * LAMINA.celda, 0, LAMINA.celda, LAMINA.celda, X(p.x) - l / 2, Y(p.y) - l / 2, l, l);
    });
  }

  /** La corriente de verdad: cada mota va donde la lleva el agua, y su raya es más larga cuanto más corre. */
  function pintarAgua(): void {
    c.lineCap = 'round'; c.strokeStyle = '#e4f6ee';
    for (const q of motas) {
      const [vx, vy] = mirar(rio.agua, q.x, q.y) as [number, number, number, number];
      c.globalAlpha = 0.34 * Math.sin(Math.PI * limitar(q.t / q.dura));
      c.lineWidth = q.r * m / 8;
      const mx = q.x - vx * 0.35, my = q.y - vy * 0.35, [ux, uy] = mirar(rio.agua, mx, my) as [number, number, number, number];
      c.beginPath(); c.moveTo(X(q.x), Y(q.y)); c.quadraticCurveTo(X(mx), Y(my), X(mx - ux * 0.35), Y(my - uy * 0.35)); c.stroke();
    }
    c.globalAlpha = 1;
  }

  const trazar = (l: Punto[]) => { c.beginPath(); for (const q of l) c.lineTo(X(q.x), Y(q.y)); };
  function rotulo(texto: string, x: number, y: number, tinte: string, talla = 15): void {
    c.font = `800 ${talla}px ${familia}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.lineWidth = 4.5; c.strokeStyle = CREMA; c.strokeText(texto, x, y);
    c.fillStyle = tinte; c.fillText(texto, x, y);
  }

  /** De piedra a piedra, con el centro marcado: por ahí hay que pasar. */
  function pintarPaso(p: Paso): void {
    const d = HUECO * m, k = (n: number): [number, number] => [X(p.x) + p.ty * n, Y(p.y) - p.tx * n];
    c.lineCap = 'round';
    for (const [tinte, ancho] of [['rgb(31 74 76 / .35)', 4], [CREMA, 2]] as const) {
      c.strokeStyle = tinte; c.lineWidth = ancho;
      c.setLineDash([5, 6]);
      c.beginPath(); c.moveTo(...k(-d + 3)); c.lineTo(...k(-5)); c.moveTo(...k(d - 3)); c.lineTo(...k(5)); c.stroke();
      c.setLineDash([]);
      c.beginPath(); c.arc(X(p.x), Y(p.y), 3.5, 0, 7); c.stroke();
    }
  }

  function pintarTronco(q: { x: number; y: number; giro: number }, fuera = 1): void {
    const k = m / LAMINA.tronco, { width, height } = arte.tronco;
    c.save();
    c.translate(X(q.x), Y(q.y)); c.rotate(Math.PI / 2 - q.giro);
    c.globalAlpha = fuera;
    c.drawImage(arte.tronco, -width / 2 * k, -height / 2 * k, width * k, height * k);
    c.restore();
  }

  /** Un palo largo desde la orilla de quien empuja hasta el extremo del tronco. */
  function pintarGancho(q: Punto, giro: number, fuerza: number, tinte: string): void {
    if (Math.abs(fuerza) < 0.02) return;
    const l = -Math.sign(fuerza), r = TRONCO.radio * m, sale = (1 - Math.min(1, Math.abs(fuerza) * 12)) * 60, larga = w;
    c.save();
    c.translate(X(q.x), Y(q.y)); c.rotate(-giro * 0.5); c.scale(l, 1); c.translate(r + sale, 0);
    for (const [a, trazo] of [[6.5, TINTA], [3.6, '#d9a765']] as const) { c.lineCap = 'butt'; c.lineWidth = a; c.strokeStyle = trazo; c.beginPath(); c.moveTo(9, 0); c.lineTo(larga, -larga * 0.12); c.stroke(); }
    // El regatón, del color de su mando.
    c.lineWidth = 1.6; c.strokeStyle = TINTA; c.fillStyle = tinte; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(0, 0); c.lineTo(9, -4.5); c.lineTo(24, -6); c.lineTo(24, 2); c.lineTo(9, 3.5); c.closePath(); c.fill(); c.stroke();
    c.restore();
  }

  function pintarNiebla(): void {
    if (!bruma) return;
    const { width, height } = arte.niebla, alto = NIEBLA.a - NIEBLA.de + 2 * ASOMA, k = alto * m / height, ancho = width * k, y = Y(NIEBLA.de - ASOMA);
    c.save();
    // Se cierra rodando y al final se abre donde está.
    const entra = estado === 'corre' ? (1 - bruma) ** 2 * w * 0.5 : 0, va = calma ? 0 : reloj * 3 % ancho;
    c.globalAlpha = bruma;
    for (let x = entra - va - ancho; x < w; x += ancho) c.drawImage(arte.niebla, x, y, ancho, alto * m);
    c.restore();
  }

  /** El recorrido de verdad, y dónde pasó cada extremo por cada paso. */
  function pintarRecorrido(): void {
    c.globalAlpha = ficha; c.lineJoin = 'round'; c.lineCap = 'round';
    for (const i of [1, 0]) for (const [tinte, ancho] of [[CREMA, 5], [i ? COLA : PUNTA, 2.5]] as const) { trazar(rastro[i]!); c.strokeStyle = tinte; c.lineWidth = ancho; c.stroke(); }
    rio.pasos.forEach((p, i) => {
      const gana = Math.round(puntosEn(rio, b, i)), cruces = b.cruces[i]!;
      if (!cruces[0]) return;
      cruces.forEach((q, cual) => {
        if (!q) return;
        const e = limitar(q.e, -FUERA * 2, FUERA * 2);
        c.beginPath(); c.arc(X(p.x + e * p.ty), Y(p.y - e * p.tx), 5, 0, 7); c.fillStyle = cual ? COLA : PUNTA; c.fill(); c.lineWidth = 2; c.strokeStyle = CREMA; c.stroke();
      });
      // Al otro lado de la piedra, donde sobra río.
      const l = p.x > 0 ? -1 : 1, r = rio.piedras[i * 2 + (l > 0 ? 1 : 0)]!.r;
      rotulo(`+${gana}`, limitar(X(p.x + l * (HUECO + 2 * r + 0.8)), 26, w - 26), Y(p.y), gana > vale(p) * 0.6 ? '#2f6a35' : '#a8412c', 18);
    });
    c.globalAlpha = 1;
  }

  function pintarFicha(): void {
    const ancho = Math.min(340, w - 16);
    c.save();
    c.globalAlpha = ficha; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.translate((w - ancho) / 2, pie + 4);
    papel(c, ancho, 56);
    c.font = letra;
    aviso.forEach((frase, i) => { c.fillStyle = i ? '#a8412c' : TINTA; c.fillText(frase, ancho / 2, 23 + i * 19, ancho - 20); });
    c.restore();
  }

  function pintar(): void {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(suelo, 0, 0);
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    pintarAgua();
    if (estado !== 'golpe') rio.pasos.forEach(pintarPaso);
    if (estado === 'lista') {
      // Por dónde bajó el anterior.
      c.globalAlpha = 0.7; c.setLineDash([1, 7]); c.lineCap = 'round';
      previo.forEach((l, i) => { trazar(l); c.lineWidth = 5; c.strokeStyle = CREMA; c.stroke(); c.lineWidth = 3; c.strokeStyle = i ? COLA : PUNTA; c.stroke(); });
      c.globalAlpha = 1; c.setLineDash([]);
      for (const p of rio.pasos) rotulo(String(vale(p)), X(p.x), Y(p.y) - 17, p.niebla ? '#8a4d12' : TINTA, p.niebla ? 18 : 15);
    }
    const k = resto / MUESTRA, q = { ...b, x: mezclar(antes.x, b.x, k), y: mezclar(antes.y, b.y, k), giro: mezclar(antes.giro, b.giro, k) };
    if (estado === 'lista' && !calma) { q.x += 0.03 * Math.sin(reloj * 1.7); q.giro += 0.025 * Math.sin(reloj * 1.1); }
    if (estado === 'golpe') pintarRecorrido();
    pintarTronco(q);
    pintarGancho(enTronco(q, -MITAD * 0.84), q.giro, asoma.cola, COLA);
    pintarGancho(enTronco(q, MITAD * 0.84), q.giro, asoma.punta, PUNTA);
    pintarNiebla();
    for (const l of letreros) { c.globalAlpha = limitar((1.6 - l.t) * 3) * (1 - ficha); rotulo(l.texto, X(l.x), Y(l.y) - 26 - l.t * 14, TINTA, 22); }
    c.globalAlpha = 1;
    if (estado === 'golpe') pintarFicha();

    columna.classList.toggle('mandos', estado !== 'golpe');
    columna.classList.toggle('espera', estado === 'lista' && tiro === 0);
    columna.classList.toggle('ensena', quieto || tiro === 0 && (estado === 'lista' || estado === 'corre' && b.t < 5));
    poner(ayuda, quieto ? 'Toca un gancho para seguir' : estado === 'lista' ? 'Un gancho por pulgar: llévalo entre las piedras' : 'Al mismo lado lo corres. Al contrario, gira');
    (['cola', 'punta'] as const).forEach((cual, i) => { mandos[i]!.pomo.style.left = `calc(50% + ${pide[cual] / 100 * TOPE}px)`; });
    premio.style.left = '50%'; premio.style.top = `${Y(-1)}px`;
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchar.abort();
    rumor.cerrar();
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
