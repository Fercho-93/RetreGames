import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { CORAL, TINTA, animar, arrastrar, calma, coma, crear, elegir, laminas, limitar, mezclar, montarEscena, montarTablero, papel, poner } from '../../nucleo/escena.ts';
import { despertarSonido, sonidos } from '../../nucleo/sonido.ts';
import urlBrazo from './arte/brazo.webp';
import urlPaisaje from './arte/paisaje.webp';
import urlPiezas from './arte/piezas.webp';
import urlTripode from './arte/tripode.webp';
import './estilo.css';
import {
  CAIDA, GRAVEDAD, LEJOS, PALMO, PESADAS_QUE_CUENTAN, PUNTA, SALIDA, TIEMPO, balancear, crearPrograma, encajar, valorar, type Balanceo, type Cesta, type Jugada,
} from './reglas.ts';
import { suena } from './sonidos.ts';

// La romana cuelga frenada. Quien juega corre el pilón por el brazo y suelta el freno, una sola vez: lo que hace el hierro sale de las reglas.
// Se dibuja en palmos, con la misma cuenta que reparte los puntos: donde está el pilón pintado es donde pesa.

const PINTURA = { ancho: 1080, alto: 1920 };
/** Las láminas van a 60 puntos por palmo. De cada pieza: su recorte y el punto por el que se coloca. */
const LAMINA = 60, PIEZAS = {
  cestaDetras: [0, 371, 214, 61, 107, 35],
  cestaDelante: [269, 0, 214, 140, 107, 16],
  melon: [173, 281, 94, 71, 43, 35],
  sandia: [79, 281, 92, 80, 41, 40],
  granada: [0, 281, 77, 88, 38, 51],
  pera: [136, 0, 131, 145, 65, 79],
  vastago: [485, 0, 41, 118, 20, 17],
  gancho: [528, 0, 46, 109, 23, 39],
  horquilla: [0, 0, 134, 279, 67, 250],
  pasador: [269, 281, 186, 66, 122, 33],
  brazo: [0, 0, 1191, 298, 428, 163],
  tripode: [0, 0, 809, 1186, 389, 312],
} as const, FRUTAS = ['melon', 'sandia', 'granada'] as const;
type Pieza = keyof typeof PIEZAS;
/** Palmos que se ven a cada lado del cuchillo: el ancho de la pantalla, sea la que sea. */
const IZQUIERDA = 8, DERECHA = 12.7;
/** Palmos que cuelga cada cesta, corta o larga, y lo que cuelga el pilón. Todo se mece desde la anilla de su gancho, `ANILLA` por debajo del brazo. */
const CUERDA = [3.3, 7.3] as const, CADENA = 2.9, ANILLA = 0.78;
/** Palmos del cuchillo a la hierba. */
const SUELO = 14;
/** Con el dedo despacio, el pilón anda a un tercio: medio palmo pide unos 28 puntos de pantalla en vez de 10. En puntos por segundo. */
const FINO = 0.35, DESPACIO = 20, DEPRISA = 130;
/** El paso de la física, igual en todos los móviles. */
const PASO = 1 / 240;
/** Segundos: hasta que se cantan los puntos y hasta que se pasa solo, si se clava y si no. */
const VEREDICTO = 0.6, BIEN = 2.2, LEER = 5, APRENDER = 9;
/** Con menos segundos que estos, el reloj se pone rojo. */
const PRISA = 5;
/** Velocidad con que tiene que dar en el tope para que salte la fruta, en radianes por segundo. */
const VUELCO = 0.5;
/** La gravedad en palmos, para lo que se mece y lo que rueda. */
const G = GRAVEDAD / PALMO;

const CLAVA = ['¡Peso de boticario!', '¡Ni un gramo!', '¡Como un reloj!'], ROZA = ['¡Uy, por un pelo!', '¡Ahí, ahí!'], TIRA = ['¡Macedonia!', '¡Gazpacho de melón!', '¡A recoger fruta!'];
const palmos = (n: number) => `${coma(Math.round(n * 100) / 100)} palmo${n === 1 ? '' : 's'}`;

type Estado = 'pone' | 'cae';
interface Colgada extends Cesta { cuerda: number; angulo: number; giro: number; vuelca: number; x: number; y: number; vx: number; vy: number; clase: Pieza; frutas: [number, number][] }
interface Suelta { x: number; y: number; vx: number; vy: number; a: number; suelo: number; clase: Pieza }

/** Las frutas de una cesta, una por kilo, apiladas de tres en tres. */
function apilar(kilos: number): [number, number][] {
  const filas = [[], [], [2], [2, 1], [3, 1], [3, 2], [3, 2, 1], [3, 3, 1], [3, 3, 2], [3, 3, 2, 1]][kilos]!;
  return filas.flatMap((n, f) => Array.from({ length: n }, (_, i): [number, number] => [(i - (n - 1) / 2) * 0.98 + (n === 3 && f % 2 ? 0.1 : 0), -0.24 - f * 0.74]));
}

let arte: Record<'paisaje' | 'piezas' | 'brazo' | 'tripode', HTMLImageElement>;
export async function montar(): Promise<void> {
  await montarEscena();
  const [paisaje, piezas, brazo, tripode] = await laminas(urlPaisaje, urlPiezas, urlBrazo, urlTripode) as [HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { paisaje, piezas, brazo, tripode };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const programa = crearPrograma(op.semilla), jugadas: Jugada[] = [];
  const tablero = montarTablero(caja, 'romana', urlPaisaje, op, PESADAS_QUE_CUENTAN, ['', ''], true), { raiz, columna, datos, globo, premio, ayuda, letra } = tablero, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!, familia = letra.slice(letra.indexOf('px') + 3);
  crear('', datos, 'span').textContent = 'Tiempo';
  const verTiempo = crear('', datos, 'span'), freno = crear('boton principal', columna, 'button') as HTMLButtonElement;
  freno.type = 'button';
  freno.onclick = () => { if (estado === 'pone') soltar(); else if (visto) siguiente(); };

  // ---- Medidas ----

  let w = 1, h = 1, ppp = 1, e = 1;
  /** `u`: puntos de pantalla por palmo. `px`, `py`: el cuchillo. */
  let u = 1, px = 0, py = 0;
  function medir(): void {
    const mide = tablero.medir();
    if (!mide) return;
    ({ w, h } = mide);
    ppp = Math.min(2.5, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    e = Math.max(w / PINTURA.ancho, h / PINTURA.alto);
    u = w / (IZQUIERDA + DERECHA);
    px = IZQUIERDA * u;
    const cielo = datos.parentElement!.offsetTop + datos.parentElement!.offsetHeight, pie = freno.offsetTop;
    // Lo que sobra de alto se reparte: más por debajo, donde ruedan los melones y sale la cuenta.
    py = cielo + 5.3 * u + Math.max(0, pie - cielo - 20 * u) * 0.3;
  }

  // ---- Estado de la partida ----

  let estado: Estado = 'pone', t = 0, tiro = 0, puntos = 0, reloj = 0, resto = 0;
  let pesada = programa[0]!, cestas: Colgada[] = [], sueltas: Suelta[] = [], b: Balanceo = { angulo: 0, giro: 0, choque: 0 };
  /** `crudo`: lo que marca el dedo. Lo que se ve, se lee y pesa es `lugar`, ya encajado en su muesca. */
  let lugar = SALIDA, crudo = SALIDA, desde = 0, gana = 0, vaiven = 0, ultimo = 0, visto = false, volcada = false;
  const colgante = { angulo: 0, giro: 0, x: 0, vx: 0 };

  const error = () => lugar - pesada.solucion;
  const segundos = () => tiro ? Math.min(TIEMPO, (performance.now() - desde) / 1000) : 0;
  /** Dónde está un punto del brazo, en palmos desde el cuchillo y con la inclinación que lleve. */
  const punto = (d: number): [number, number] => [d * Math.cos(b.angulo) - CAIDA * Math.sin(b.angulo), d * Math.sin(b.angulo) + CAIDA * Math.cos(b.angulo)];
  function decir(texto: string): void { if (texto) globo.textContent = texto; globo.classList.toggle('ver', !!texto); }

  function cargar(): void {
    pesada = programa[tiro]!;
    let cortas = 0;
    // En el brazo corto, si son dos, una cuelga alta y la otra baja; la del pilón, siempre baja, para que él pase por encima.
    cestas = pesada.cestas.map((q, i) => ({ ...q, cuerda: CUERDA[q.lugar > 0 || cortas++ ? 1 : 0], angulo: calma ? 0 : 0.12 * Math.sign(q.lugar), giro: 0, vuelca: 0, x: q.lugar, y: CAIDA, vx: 0, vy: 0, clase: FRUTAS[(tiro + i) % 3]!, frutas: apilar(q.kilos) }));
    sueltas = [];
    b = { angulo: 0, giro: 0, choque: 0 };
    lugar = crudo = colgante.x = SALIDA;
    colgante.angulo = colgante.giro = colgante.vx = 0;
    visto = volcada = false;
    estado = 'pone';
    t = resto = vaiven = 0;
    desde = performance.now();
    premio.classList.remove('ver');
    decir(tiro === 1 ? '¡Ahora va en serio!' : '');
    tablero.rotular(tiro, puntos);
  }

  function siguiente(): void {
    if (tiro === PESADAS_QUE_CUENTAN) {
      cerrar();
      op.alTerminar({ puntos, jugadas });
      return;
    }
    tiro++;
    cargar();
  }

  function soltar(): void {
    const jugada: Jugada = [Math.round(lugar * 100), Math.round(segundos() * 1000)];
    gana = valorar(pesada, jugada);
    if (tiro) {
      jugadas.push(jugada);
      puntos += gana;
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    estado = 'cae';
    t = 0;
    decir('');
    suena.pasador();
    suena.mimbre(0.6);
  }

  function cantar(): void {
    visto = true;
    const lejos = Math.abs(error());
    tablero.apuntar(tiro, gana);
    tablero.rotular(tiro, puntos);
    premio.textContent = `+${gana}`;
    premio.classList.toggle('oro', !lejos);
    premio.classList.toggle('ver', gana > 0);
    if (!lejos) { decir(elegir(CLAVA)); sonidos.fanfarria(); }
    else { decir(volcada ? elegir(TIRA) : lejos <= 0.5 ? elegir(ROZA) : ''); if (!gana) sonidos.fallo(); }
  }

  /** La fruta de una cesta salta con lo que esta llevaba. */
  function volcar(): void {
    volcada = true;
    for (const q of cestas) {
      const lado = Math.sign(q.x);
      for (const [fx, fy] of q.frutas) sueltas.push({ x: q.x + q.cuerda * Math.sin(-q.angulo) + fx, y: q.y + q.cuerda + fy, vx: q.vx + lado * (1 + Math.random() * 5), vy: Math.min(0, q.vy) - 4 - Math.random() * 12, a: Math.random() * 7, suelo: SUELO + Math.random() * 2.6, clase: q.clase });
      q.frutas = [];
    }
  }

  // ---- Dedos ----

  const escuchas = new AbortController(), { signal } = escuchas;
  let previo = 0, cuando = 0, rapidez = 0;
  arrastrar(lienzo, signal, () => estado === 'pone', {
    // Se coge desde donde esté, toque el dedo donde toque: así nunca tapa la marca.
    empezar: () => { previo = 0; cuando = performance.now(); rapidez = DEPRISA; crudo = lugar; despertarSonido(); },
    llevar: dx => {
      const ahora = performance.now(), ms = Math.max(1, ahora - cuando), da = dx - previo;
      rapidez = mezclar(rapidez, Math.abs(da) / ms * 1000, 1 - Math.exp(-ms / 60));
      crudo = limitar(crudo + da / u * mezclar(FINO, 1, limitar((rapidez - DESPACIO) / (DEPRISA - DESPACIO))), SALIDA, PUNTA);
      previo = dx; cuando = ahora;
      const antes = Math.round(lugar * 2);
      lugar = encajar(crudo);
      if (Math.round(lugar * 2) !== antes) suena.muesca();
    },
  });
  // Un toque en cualquier sitio también pasa a la siguiente.
  lienzo.addEventListener('click', () => { if (estado === 'cae' && visto && t > VEREDICTO + 0.4) siguiente(); }, { signal });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) despertarSonido(); }, { signal });

  // ---- Avance ----

  /** Lo que cuelga de un punto que se mueve: un péndulo empujado por su gancho. */
  function mecer(q: { angulo: number; giro: number; vx: number }, larga: number, vx: number, roce: number, dt: number): void {
    const ax = (vx - q.vx) / dt;
    q.vx = vx;
    q.giro += (-(G * Math.sin(q.angulo) + ax * Math.cos(q.angulo)) / larga - q.giro * roce) * dt;
    q.angulo = limitar(q.angulo + q.giro * dt, -1.2, 1.2);
  }

  function dar(dt: number): void {
    if (estado === 'cae') {
      const antes = b.giro;
      b = balancear(pesada, lugar, b, dt);
      vaiven = Math.max(vaiven, Math.abs(b.giro));
      if (b.choque > 0.08) suena.tope(limitar(b.choque / 1.2));
      else if (antes * b.giro < 0 && vaiven > 0.06) { suena.chirrido(limitar(vaiven / 0.6)); suena.mimbre(limitar(vaiven)); }
      if (antes * b.giro < 0) vaiven = 0;
      if (b.choque > VUELCO && !volcada) volcar();
    }
    for (const q of cestas) {
      const [x, y] = punto(q.lugar);
      q.vy = (y - q.y) / dt;
      const vx = (x - q.x) / dt;
      q.x = x; q.y = y;
      mecer(q, q.cuerda - ANILLA, vx, 1.6, dt);
      if (volcada) q.vuelca = mezclar(q.vuelca, 0.75 * Math.sign(q.x), 1 - Math.exp(-dt * 14));
    }
    // El dedo mueve el pilón a saltos, uno por fotograma: se le suaviza el tirón.
    const x = mezclar(colgante.x, punto(lugar)[0], 1 - Math.exp(-dt * 30));
    mecer(colgante, CADENA - ANILLA, (x - colgante.x) / dt, 4, dt);
    colgante.x = x;
    for (const f of sueltas) {
      f.vy += G * dt;
      f.x += f.vx * dt; f.y += f.vy * dt;
      f.a += f.vx / 0.5 * dt;
      if (f.y > f.suelo) {
        f.y = f.suelo;
        // Caen casi juntas: con un golpe cada poco se oyen todas.
        if (f.vy > 6 && reloj - ultimo > 0.05) { ultimo = reloj; suena.melon(limitar(f.vy / 50)); }
        f.vy = f.vy > 6 ? -f.vy * 0.36 : 0;
        f.vx *= f.vy ? 0.8 : Math.exp(-dt * 2);
      }
    }
  }

  function mover(dt: number): void {
    reloj += dt;
    t += dt;
    if (estado === 'pone' && tiro && segundos() >= TIEMPO) { soltar(); poner(verTiempo, 'agotado'); }
    resto += dt;
    while (resto >= PASO) { dar(PASO); resto -= PASO; }
    if (estado !== 'cae') return;
    if (!visto && t > VEREDICTO) cantar();
    if (t > (!tiro ? APRENDER : error() ? LEER : BIEN)) siguiente();
  }

  // ---- Dibujo ----

  const X = (x: number) => px + x * u, Y = (y: number) => py + y * u;
  function rotulo(texto: string, x: number, y: number, tam: number, color = '#fffaf0', borde = TINTA): void {
    c.font = `800 ${tam}px ${familia}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.lineWidth = tam * 0.28; c.strokeStyle = borde; c.strokeText(texto, x, y); c.fillStyle = color; c.fillText(texto, x, y);
    c.textBaseline = 'alphabetic';
  }
  /** Una pieza, a su tamaño, en el origen de ahora. */
  function pieza(n: Pieza, talla = 1): void {
    const [x, y, an, al, ox, oy] = PIEZAS[n], k = u / LAMINA * talla;
    c.drawImage(n === 'brazo' || n === 'tripode' ? arte[n] : arte.piezas, x, y, an, al, -ox * k, -oy * k, an * k, al * k);
  }
  /** Dibuja en palmos corridos: el origen en (x, y) y girado. */
  function en(x: number, y: number, a: number, dibujar: () => void): void { c.save(); c.translate(X(x), Y(y)); c.rotate(a); dibujar(); c.restore(); }
  function sombra(x: number, y: number, ancho: number, fuerza: number): void {
    c.fillStyle = `rgb(58 66 24 / ${fuerza})`; c.beginPath(); c.ellipse(X(x), Y(y), ancho * u, ancho * 0.2 * u, 0, 0, 7); c.fill();
  }
  /** Soga: contorno, cuerpo y la vuelta de los cabos. */
  function soga(x0: number, y0: number, x1: number, y1: number): void {
    c.beginPath(); c.moveTo(x0 * u, y0 * u); c.lineTo(x1 * u, y1 * u);
    for (const [color, g] of [[TINTA, 0.21], ['#d2ae72', 0.12]] as const) { c.strokeStyle = color; c.lineWidth = g * u; c.stroke(); }
    c.setLineDash([0.07 * u, 0.1 * u]); c.strokeStyle = '#94713f'; c.stroke(); c.setLineDash([]);
  }

  function pintarBrazo(): void {
    en(0, 0, b.angulo, () => {
      pieza('brazo');
      for (let d = -6; d < PUNTA; d++) {
        if (d > -2 && d < 1) continue;
        const cuelga = cestas.some(q => q.lugar === d), y = (CAIDA - 0.86) * u;
        if (cuelga) { c.beginPath(); c.arc(d * u, y, 0.52 * u, 0, 7); c.fillStyle = '#fff6e0'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = TINTA; c.stroke(); }
        if (cuelga) { c.font = `800 ${0.78 * u}px ${familia}`; c.textAlign = 'center'; c.fillStyle = TINTA; c.fillText(String(Math.abs(d)), d * u, y + 0.27 * u); } else rotulo(String(Math.abs(d)), d * u, y, 0.66 * u);
      }
    });
  }

  /** El gancho va con el brazo; lo que lleva, a plomo. */
  function colgar(x: number, y: number, a: number, dibujar: () => void): void {
    en(x, y, b.angulo, () => pieza('gancho'));
    en(x - ANILLA * Math.sin(b.angulo), y + ANILLA * Math.cos(b.angulo), a, dibujar);
  }
  function pintarCesta(q: Colgada): void {
    colgar(q.x, q.y, q.angulo, () => {
      const y = q.cuerda - ANILLA;
      c.save(); c.translate(0, y * u); c.rotate(q.vuelca); pieza('cestaDetras'); c.restore();
      const bx = 1.5 * Math.cos(q.vuelca), by = 1.5 * Math.sin(q.vuelca);
      soga(0, 0.05, -bx, y - by); soga(0, 0.05, bx, y + by);
      for (const [fx, fy] of q.frutas) { c.save(); c.translate(fx * u, (y + fy) * u); c.rotate(fx * 0.5); pieza(q.clase); c.restore(); }
      c.translate(0, y * u); c.rotate(q.vuelca); pieza('cestaDelante');
      c.font = `800 ${0.86 * u}px ${familia}`; c.textAlign = 'center'; c.fillStyle = TINTA; c.fillText(`${q.kilos} kg`, 0, 1.36 * u);
    });
  }

  function pintarPilon(): void {
    const talla = 1.1 * Math.cbrt(pesada.pilon / 4);
    colgar(...punto(lugar), colgante.angulo, () => {
      pieza('vastago');
      c.translate(0, (CADENA - ANILLA) * u);
      pieza('pera', talla);
      rotulo(`${pesada.pilon} kg`, 0, 0, 0.86 * u, '#ffd766');
    });
  }

  /** Por encima del brazo, donde el dedo no llega: los palmos del pilón y, al acabar, dónde equilibraba. */
  function pintarMarca(d: number, texto: string, color: string, alto: number): void {
    const [x, y] = punto(d), ancho = 20 + texto.length * 9;
    c.save(); c.translate(X(x), Y(y) - 21);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(-6, -9); c.lineTo(6, -9); c.closePath(); c.fillStyle = color; c.fill();
    c.fillRect(-1, -alto, 2, alto - 8);
    c.beginPath(); c.roundRect(limitar(-ancho / 2, 4 - X(x), w - 4 - ancho - X(x)), -alto - 24, ancho, 27, 9); c.fill();
    c.lineWidth = 1.5; c.strokeStyle = TINTA; c.stroke();
    c.font = `800 19px ${familia}`; c.textAlign = 'center'; c.fillStyle = '#fff6e0'; c.fillText(texto, limitar(0, 4 - X(x) + ancho / 2, w - 4 - ancho / 2 - X(x)), -alto - 4);
    c.restore();
  }

  function pintarFicha(): void {
    const mal = error(), ancho = Math.min(w - 16, 350), alto = 78, { cestas: todas, pilon, solucion } = pesada, total = solucion * pilon;
    const cuenta = [...todas].sort((p, q) => p.lugar - q.lugar).map((q, i) => `${i ? (q.lugar < 0 ? ' + ' : ' − ') : ''}${q.kilos}×${Math.abs(q.lugar)}`).join('') + ` = ${total}   ·   ${total} : ${pilon} = ${coma(solucion)}`;
    c.save(); c.translate((w - ancho) / 2, freno.offsetTop - alto - 14);
    c.globalAlpha = limitar((t - VEREDICTO) * 6);
    papel(c, ancho, alto);
    c.fillStyle = TINTA; c.textAlign = 'center';
    c.font = `800 15px ${familia}`;
    c.fillText(mal ? `Te has ido ${palmos(Math.abs(mal))} hacia ${mal > 0 ? 'fuera' : 'dentro'}. Era ${coma(solucion)}.` : `¡Clavada! ${palmos(solucion)}, ni más ni menos.`, ancho / 2, 32, ancho - 28);
    c.font = `700 14px ${familia}`; c.globalAlpha *= 0.85;
    c.fillText(cuenta, ancho / 2, 56, ancho - 28);
    c.restore();
  }

  function pintar(): void {
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.drawImage(arte.paisaje, (w - PINTURA.ancho * e) / 2, (h - PINTURA.alto * e) * 0.4, PINTURA.ancho * e, PINTURA.alto * e);
    for (const q of cestas) sombra(q.x + 0.5, SUELO + 0.5, 2, 0.2);
    sombra(colgante.x + 0.5, SUELO + 0.5, 1.3, 0.2);
    sombra(-4.8, SUELO + 0.2, 1, 0.24); sombra(6.4, SUELO + 0.3, 1, 0.24);
    en(0, 0, 0, () => { pieza('tripode'); soga(0, -4.1, 0, -3.5); pieza('horquilla'); });
    pintarBrazo();
    // El pasador que frena el fiel: al soltar, sale por un lado y cae a la hierba.
    const cae = estado === 'cae' ? t : 0;
    if (cae < 1.5) en(-9 * cae, Math.min(-1.5 + G / 2 * cae * cae, SUELO + 1), -7 * Math.min(cae, 0.48), () => pieza('pasador'));
    // La que cuelga alta, delante: que ninguna cuerda le tape los kilos.
    for (const q of [...cestas].reverse()) pintarCesta(q);
    pintarPilon();
    for (const f of sueltas) { sombra(f.x + 0.2, f.suelo + 0.5, 0.6, 0.22); en(f.x, f.y, f.a, () => pieza(f.clase)); }
    pintarMarca(lugar, coma(lugar), CORAL, visto && Math.abs(error()) < LEJOS ? 44 : 12);
    if (visto && error()) pintarMarca(pesada.solucion, coma(pesada.solucion), '#4f7f3a', 12);
    if (visto) pintarFicha();

    const pone = estado === 'pone', movido = lugar !== SALIDA, queda = TIEMPO - segundos();
    columna.classList.toggle('ensena', pone && !tiro);
    columna.classList.toggle('apuntado', movido);
    freno.disabled = pone ? !movido : !visto;
    poner(freno, pone ? 'Soltar el freno' : tiro === PESADAS_QUE_CUENTAN ? 'Resultado' : 'Siguiente');
    poner(ayuda, movido ? '¿Equilibra? Suelta el freno' : 'Arrastra el pilón por el brazo');
    if (pone) poner(verTiempo, tiro ? `${Math.ceil(queda)} s` : 'sin prisa');
    verTiempo.classList.toggle('prisa', pone && queda < PRISA);
    premio.style.left = `${w / 2}px`; premio.style.top = `${Math.min(Y(12.4), freno.offsetTop - 220)}px`;
    globo.style.left = `${w / 2}px`; globo.style.top = `${freno.offsetTop - (visto ? 100 : 60)}px`;
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchas.abort();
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
