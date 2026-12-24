import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { CORAL, TINTA, animar, arrastrar, calma, laminas, limitar, mezclar, montarMarco, type Guia } from '../../nucleo/escena.ts';
import urlPaisaje from './arte/paisaje.webp';
import urlRoca from './arte/roca.webp';
import urlCaño from './arte/cano.webp';
import urlTeja from './arte/teja.webp';
import './estilo.css';
import {
  CORTINA, HUECOS, LABIO, PASO, PERFILES, QUIETO, RONDAS, TEJA, TIEMPO, TOPE, VIDRIOS,
  acabada, avanzar, crearRondas, echar, labioEn, nivel, radio, resonancia, valorar,
  type Jugada, type Vidrio,
} from './reglas.ts';
import { crearAgua, sonar } from './sonidos.ts';

// El modelo a la izquierda y el tuyo bajo la teja, a la misma escala y sobre la misma roca. El agua que se ve es la que se cuenta.
// Con el dedo puesto en cualquier sitio cae agua, cada vez más; al dejar de tocar, un aro se cierra alrededor del tuyo y la ronda se da por buena.

/** Con menos que esta parte del modelo ha sido un toque escapado: la ronda vuelve a empezar. */
const ESCAPE = 0.04;
/** Los últimos segundos de la ronda son los únicos que se ven. */
const APURA = 4;
/** Dónde va cada cosa, en metros desde la izquierda, y lo que ocupa todo: de ancho y del suelo a lo alto del caño. */
const MODELO = 0.108, TUYO = 0.322, CUADRO = { ancho: 0.5, alto: 0.45 }, CHORRO = TUYO + LABIO.x + TEJA.largo;
/** Lo que se ven desde arriba las bocas y el agua, y lo que tarda el modelo en vaciarse en el tuyo. */
const VISTA = 0.13, VUELCO = 0.7;
/** Puntos por metro en las láminas. Los vidrios van centrados y apoyados a `BAJO` del borde; las demás cosas, por su punto. */
const LAMINA = 2400, BAJO = 40, EN_ROCA = { x: 300, y: 130 }, EN_CAÑO = { x: 340, y: 1200 }, EN_TEJA = { x: 60, y: 110 };
const CLARA = '#a5e0d6', HONDA = '#1f7f8c';

type Estado = 'lista' | 'echa' | 'golpe' | 'cambia';
interface Mota { x: number; y: number; vx: number; vy: number; t: number; dura: number; r: number }

let arte: Record<'campo' | 'roca' | 'caño' | 'teja', HTMLImageElement> & { vidrios: Record<Vidrio, HTMLImageElement> };
export async function montar(): Promise<void> {
  const urls = import.meta.glob<string>('./arte/vidrio-*.webp', { eager: true, import: 'default', query: '?url' });
  const [campo, roca, caño, teja, ...vidrios] = await laminas(urlPaisaje, urlRoca, urlCaño, urlTeja, ...VIDRIOS.map(n => urls[`./arte/vidrio-${n.normalize('NFD').replace(/[^a-z]/g, '')}.webp`]!)) as [HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement, ...HTMLImageElement[]];
  arte = { campo, roca, caño, teja, vidrios: Object.fromEntries(VIDRIOS.map((n, i) => [n, vidrios[i]!])) as Record<Vidrio, HTMLImageElement> };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const rondas = crearRondas(op.semilla), jugadas: Jugada[] = [], agua = crearAgua();
  const marco = montarMarco(caja, 'cubero', urlPaisaje, op, RONDAS, { suma: true });
  const { raiz, columna } = marco, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!;

  // ---- Medidas ----

  let w = 1, h = 1, ppp = 1, S = 1, ox = 0, suelo = 0, pie = 0;
  function medir(): void {
    const mide = marco.medir();
    if (!mide) return;
    ({ w, h, pie } = mide);
    ppp = Math.min(3, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    S = Math.min(w / CUADRO.ancho, (pie - 70 - mide.techo) / CUADRO.alto);
    ox = (w - CUADRO.ancho * S) / 2;
    // Más bien abajo, pero con sitio para el pulgar.
    suelo = mide.techo + CUADRO.alto * S + (pie - 70 - mide.techo - CUADRO.alto * S) * 0.6;
  }
  const X = (m: number) => ox + m * S, Y = (m: number) => suelo - m * S;

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, tiro = 0, puntos = 0, resto = 0, corrido = 0;
  let mano = echar(rondas[0]!), toca = false, contada = false;
  /** De adorno: lo que se balancea el agua, lo que hierve donde cae y lo que rebosa. */
  let vaiven = 0, empuje = 0, hierve = 0, rebosa = 0, motas: Mota[] = [], cuenta = 0, antesEchado = 0;

  const ronda = () => rondas[tiro]!, hueco = () => HUECOS[ronda().tuyo];
  const dentro = () => Math.min(mano.e.echado, TOPE[ronda().tuyo]);
  function pasar(a: Estado): void { estado = a; t = 0; }

  function cargar(): void {
    mano = echar(ronda());
    contada = false;
    antesEchado = vaiven = empuje = hierve = rebosa = 0;
    marco.premiar('');
    marco.rotular(tiro, puntos);
  }

  function siguiente(): void {
    if (!contada) contar();
    marco.premiar('');
    if (tiro === RONDAS) {
      cerrar();
      op.alTerminar({ puntos, jugadas });
      return;
    }
    pasar('cambia');
    sonar.vidrio();
  }

  function parar(): void {
    const { puntos: gana } = valorar(mano.total(), ronda());
    // Lo que moja la teja se queda en ella, y lo que va por el aire termina de caer.
    mano.e.tramos.fill(0);
    if (tiro) {
      puntos += gana;
      jugadas.push(mano.jugada);
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    // Con el dedo aún puesto no se empieza la siguiente: hay que volver a tocar.
    toca = false;
    cuenta = gana;
    pasar('golpe');
  }
  /** Los puntos salen cuando el modelo ya se ha vaciado en el tuyo. */
  function contar(): void {
    contada = true;
    marco.apuntar(tiro, cuenta);
    marco.rotular(tiro, puntos);
    if (cuenta) marco.premiar(`+${cuenta}`, X(MODELO), Y(0.17), cuenta >= 85);
    sonar.resultado(cuenta);
  }

  // ---- Dedo ----

  const escuchar = new AbortController(), { signal } = escuchar;
  arrastrar(lienzo, signal, alTocar => {
    if (estado !== 'golpe') return !signal.aborted;
    // El toque que pasa a la siguiente no echa.
    if (alTocar && t > 0.35) siguiente();
    return false;
  }, { deNuevas: true, empezar: () => { toca = true; }, llevar: () => {}, acabar: () => { toca = false; } });

  // ---- Avance ----

  function salpicar(x: number, y: number, cuantas: number, fuerza: number): void {
    for (let i = 0; i < cuantas; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.5, v = fuerza * (0.4 + Math.random());
      motas.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, dura: 0.25 + Math.random() * 0.2, r: 0.7 + Math.random() * 1.3 });
    }
  }

  function andar(): void {
    mano.andar(toca);
    if (estado === 'lista' && mano.jugada.length) pasar('echa');
    if (estado !== 'echa' || !acabada(mano.e)) return;
    if (mano.total() < ronda().ml * ESCAPE) { cargar(); pasar('lista'); } else parar();
  }

  function mover(dt: number): void {
    t += dt;
    corrido += dt;
    resto += dt;
    while (resto >= PASO) {
      resto -= PASO;
      if (estado === 'lista' || estado === 'echa') andar();
      else if (mano.e.gotas.length) avanzar(mano.e, ronda(), false);
    }
    if (estado === 'golpe' && t > VUELCO && !contada) contar();
    if (estado === 'golpe' && t > VUELCO + (cuenta ? 1.2 : 1.6)) siguiente();
    if (signal.aborted) return;
    if (estado === 'cambia') {
      if (t > 0.3 && mano.e.echado) { tiro++; cargar(); }
      if (t > 0.62) pasar('lista');
    }
    const { e } = mano, cae = Math.max(0, e.echado - antesEchado) / Math.max(dt, 0.004), tope = TOPE[ronda().tuyo];
    antesEchado = e.echado;
    hierve = mezclar(hierve, cae / 200, limitar(dt * 14));
    rebosa = mezclar(rebosa, e.echado > tope && cae > 4 ? 1 : 0, limitar(dt * 7));
    // El agua se mece como un muelle que empuja el chorro: ω² = g·k·tanh(k·hondo), con k = 1,84/r.
    const r = radio(hueco(), nivel(hueco(), dentro())), k = 1.84 / Math.max(0.015, r), w2 = 9.81 * k * Math.tanh(k * nivel(hueco(), dentro()));
    empuje += (-w2 * vaiven - 2.4 * empuje + (calma ? 0 : (Math.random() - 0.35) * hierve * 34)) * dt;
    vaiven = limitar(vaiven + empuje * dt, -0.05, 0.05);
    if (cae > 5 && Math.random() < dt * (calma ? 6 : 26)) salpicar(X(TUYO), Y(hueco().pie + nivel(hueco(), dentro())), 1, 55);
    if (rebosa > 0.3 && Math.random() < dt * 20) salpicar(X(TUYO + (Math.random() - 0.5) * 0.12), suelo, 1, 45);
    for (const m of motas) { m.t += dt; m.vy += 520 * dt; m.x += m.vx * dt; m.y += m.vy * dt; }
    motas = motas.filter(m => m.t < m.dura);
    // Al vaciarse el modelo en el tuyo se oye lo que tendría que haber sonado.
    const v = estado === 'golpe' ? limitar(t / VUELCO) : 0, { ml } = ronda();
    agua.poner(v ? 6 * v * (1 - v) * ml / VUELCO : hierve * 200, resonancia(hueco(), nivel(hueco(), v ? ml * v * v * (3 - 2 * v) : dentro())), rebosa);
  }

  // ---- Dibujo ----

  /** El perfil por dentro, en puntos desde el centro del suelo de dentro, hasta la altura `z`. Es también lo que recorta el agua. */
  function perfil(n: Vidrio, z: number, espejo: number): void {
    const u = HUECOS[n], N = 40;
    for (let i = 0; i <= N; i++) c.lineTo(-radio(u, z * i / N) * S, -z * i / N * S);
    for (let i = N; i >= 0; i--) c.lineTo(radio(u, z * i / N) * S, -z * i / N * S);
    // El culo se ve redondo, por mirarse un poco desde arriba.
    c.ellipse(0, 0, u.r[0]! * S, u.r[0]! * S * VISTA, 0, 0, Math.PI);
    c.closePath();
    if (n !== 'porrón') return;
    const { de, a, r: [gordo, fino] } = PERFILES.porrón.pico, mm = S / 1000, largo = Math.hypot(a[0] - de[0], a[1] - de[1]), nx = (a[1] - de[1]) / largo, ny = (a[0] - de[0]) / largo;
    const p = ([x, y]: readonly number[], r: number, l: number): [number, number] => [-espejo * (x! + nx * r * l) * mm, -(y! - ny * r * l) * mm];
    c.moveTo(...p(de, gordo, 1)); c.lineTo(...p(a, fino, 1)); c.lineTo(...p(a, fino, -1)); c.lineTo(...p(de, gordo, -1)); c.closePath();
  }

  /** El agua de un vidrio y su superficie. `mece`: cuánto se inclina. */
  function pintarAgua(n: Vidrio, ml: number, espejo: number, mece: number, cayendo: number): void {
    const u = HUECOS[n], z = nivel(u, Math.min(ml, TOPE[n])), y = -z * S;
    if (ml < 0.5) return;
    c.save();
    c.beginPath(); perfil(n, u.alto, espejo); c.clip();
    const r = radio(u, z) * S, tinte = c.createLinearGradient(0, y, 0, 0);
    tinte.addColorStop(0, 'rgb(72 176 176 / .74)'); tinte.addColorStop(1, 'rgb(31 122 138 / .86)');
    // El cuerpo, con el borde de arriba redondo por delante.
    c.save();
    c.beginPath(); c.moveTo(-0.2 * S, 30); c.lineTo(-0.2 * S, y); c.lineTo(-r, y - mece * r); c.ellipse(0, y, r, r * VISTA, Math.atan(mece), Math.PI, 0, true); c.lineTo(0.2 * S, y); c.lineTo(0.2 * S, 30); c.closePath();
    c.fillStyle = tinte; c.fill();
    c.clip();
    if (cayendo > 0.02) {
      // Las burbujas que mete el chorro, que suben y se abren.
      const hondo = Math.min(z * S * 0.85, (18 + 26 * Math.min(1.4, cayendo)) * S / 780), ancho = Math.min(r * 0.7, 0.013 * S);
      for (let i = 0; i < 22; i++) {
        const v = (i * 0.618 + corrido * (0.9 + i % 5 * 0.13)) % 1, x = Math.sin(i * 2.4 + corrido * 3) * ancho * (0.4 + v), a = Math.min(1, cayendo * 1.5) * (1 - v) * 0.75;
        c.beginPath(); c.arc(x, y + hondo * (1 - (1 - v) ** 2) + 2, (1 + i % 4 * 0.55) * S / 780, 0, 7); c.fillStyle = `rgb(236 255 250 / ${a})`; c.fill();
      }
    }
    c.restore();
    // La superficie: un óvalo claro con las ondas que salen de donde cae.
    c.beginPath();
    c.ellipse(0, y, r, r * VISTA, Math.atan(mece), 0, 7);
    c.fillStyle = CLARA; c.fill();
    c.save(); c.clip();
    if (cayendo > 0.02) for (let i = 0; i < 4; i++) {
      const v = (corrido * 1.5 + i / 4) % 1;
      c.beginPath(); c.ellipse(0, y, r * v, r * v * VISTA, 0, 0, 7); c.strokeStyle = `rgb(31 127 140 / ${(1 - v) * Math.min(1, cayendo * 2) * 0.75})`; c.lineWidth = 1.4; c.stroke();
    }
    c.beginPath(); c.ellipse(-r * 0.35, y - r * VISTA * 0.3, r * 0.4, r * VISTA * 0.22, 0, 0, 7); c.fillStyle = 'rgb(255 255 250 / .5)'; c.fill();
    c.restore();
    c.beginPath(); c.ellipse(0, y, r, r * VISTA, Math.atan(mece), 0, Math.PI); c.strokeStyle = HONDA; c.lineWidth = 1.3; c.stroke();
    c.restore();
  }

  /** La lámina de un vidrio, por detrás o por delante de lo que cae: se parte por el centro de la boca. */
  function pintarVidrio(n: Vidrio, espejo: number, delante: boolean): void {
    const l = arte.vidrios[n], k = S / LAMINA, u = HUECOS[n], corte = Math.round(l.height - BAJO - (u.pie + u.alto) * LAMINA), y = delante ? corte : 0, alto = delante ? l.height - corte : corte;
    c.save();
    c.scale(espejo, 1);
    c.drawImage(l, 0, y, l.width, alto, -l.width / 2 * k, (y - l.height + BAJO) * k + u.pie * S, l.width * k, alto * k);
    c.restore();
  }

  function pintarRaya(ml: number, n: Vidrio): void {
    const z = nivel(HUECOS[n], ml), r = radio(HUECOS[n], z) * S + 7, y = -z * S;
    for (const [color, ancho] of [['#fffaf0', 7], [CORAL, 3.6]] as const) {
      c.strokeStyle = color; c.lineWidth = ancho; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-r, y); c.lineTo(r, y); c.stroke();
    }
  }

  /** De la boca para abajo, lo que rebosa por fuera; el porrón, por el pico. */
  function pintarRebose(): void {
    const n = ronda().tuyo, u = HUECOS[n];
    c.strokeStyle = 'rgb(120 208 204 / .8)'; c.lineWidth = 4 * S / 780; c.lineCap = 'round'; c.globalAlpha = limitar(rebosa);
    c.setLineDash([26, 7]); c.lineDashOffset = -corrido * 260;
    c.beginPath();
    if (n === 'porrón') { const [x, y] = PERFILES.porrón.pico.a, mm = S / 1000; c.moveTo(-x * mm, -y * mm); c.quadraticCurveTo(-(x + 9) * mm, -(y - 10) * mm, -(x + 12) * mm, u.pie * S); }
    else for (const l of [-1, 1, -0.45, 0.6]) {
      const lejos = Math.abs(l) === 1;
      for (let i = 0; i <= 24; i++) { const z = u.alto * (1 - i / 24), x = l * (radio(u, z) + (lejos ? 0.002 : 0)) * S, y = -z * S + (lejos ? 0 : radio(u, z) * S * VISTA * 0.85); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
    }
    c.stroke();
    c.setLineDash([]); c.globalAlpha = 1;
  }

  /** Lo que cae del caño. Por debajo de la teja falta justo lo que ella coge. */
  function pintarCortina(): void {
    const arriba = Y(0.418), abajo = suelo + 0.05 * S, teja = Math.max(0, mano.e.teja), corta = Y(LABIO.alto + TEJA.largo * TEJA.cuesta + 0.008);
    const tira = (de: number, a: number, y0: number, y1: number) => {
      const x = X(CHORRO + de), ancho = (a - de) * S;
      if (ancho < 0.4) return;
      c.save();
      c.beginPath(); c.rect(x, y0, ancho, y1 - y0); c.clip();
      c.fillStyle = 'rgb(118 204 200 / .82)'; c.fillRect(x, y0, ancho, y1 - y0);
      for (let i = 0; i < 9; i++) {
        const hx = X(CHORRO + CORTINA * (i + 0.5) / 9), largo = 50 + i % 4 * 26;
        c.strokeStyle = i % 3 ? 'rgb(244 255 250 / .85)' : 'rgb(36 134 146 / .6)'; c.lineWidth = i % 3 ? 1.5 : 1.1;
        c.lineCap = 'round'; c.setLineDash([largo * 0.6, largo * 0.4]); c.lineDashOffset = -(corrido * (calma ? 120 : 420) + i * 37);
        c.beginPath(); c.moveTo(hx + Math.sin(i + corrido * 2) * 0.6, arriba); c.lineTo(hx, abajo); c.stroke();
      }
      c.setLineDash([]);
      c.restore();
    };
    tira(0, CORTINA, arriba, corta);
    tira(teja, CORTINA, corta, abajo);
  }

  /** La teja, lo hondo que va el agua en cada tramo y el chorro que suelta. */
  function pintarTeja(): void {
    const { e } = mano, k = S / LAMINA, x = X(TUYO + labioEn(e.teja)), y = Y(LABIO.alto), l = arte.teja, medio = l.height / 2;
    const pinta = (desde: number) => c.drawImage(l, 0, desde, l.width, medio, x - EN_TEJA.x * k, y - EN_TEJA.y * k, l.width * k, medio * k);
    pinta(0);
    const hondo = (ml: number) => ml * 1e-6 / (TEJA.ancho * TEJA.largo / e.tramos.length) * S, N = e.tramos.length;
    if (e.tramos.some(ml => ml > 0.05)) {
      c.beginPath(); c.moveTo(x + TEJA.largo * S, y - TEJA.largo * TEJA.cuesta * S + 3); c.lineTo(x, y + 3);
      for (let i = N - 1; i >= 0; i--) { const lejos = (N - i - 0.5) / N * TEJA.largo; c.lineTo(x + (i === N - 1 ? 0 : lejos * S), y - lejos * TEJA.cuesta * S - hondo(e.tramos[i]!) - 0.004 * S * limitar(e.tramos[i]! * 2) + Math.sin(corrido * 22 + i * 1.7) * 0.5); }
      c.lineTo(x + (TEJA.largo + 0.002) * S, y - TEJA.largo * TEJA.cuesta * S - hondo(e.tramos[0]!) - 0.004 * S); c.closePath();
      c.fillStyle = '#7fd0cb'; c.fill(); c.strokeStyle = HONDA; c.lineWidth = 1; c.stroke();
    }
    pinta(medio);
  }
  function pintarChorro(): void {
    const { gotas } = mano.e, hondo = 0.012 * S;
    c.lineCap = 'round';
    for (const [mas, color, corre] of [[2, HONDA, 0], [0, '#6cc6c4', 0], [-1, '#effffa', -0.17]] as const) {
      c.strokeStyle = color;
      for (let i = 0; i < gotas.length; i++) {
        const g = gotas[i]!, b = gotas[i + 1], sigue = b && b.i - g.i === 1, ancho = Math.min(hondo, Math.sqrt(4e-6 * g.ml / PASO / Math.PI / Math.max(0.4, g.vy)) * S) * (1 + 0.1 * Math.sin(g.i * 0.9));
        // Con tan poca agua el hilo se rompe en gotas: se ve que ya no cae chorro.
        if (mas < 0 && ancho < 3.4 || g.ml < 16 * PASO && g.i % 14 > 2) continue;
        c.lineWidth = mas < 0 ? ancho * 0.26 : Math.max(1.6, ancho) + mas;
        const x = X(TUYO + g.x) + corre * ancho, y = Y(g.y);
        c.beginPath(); c.moveTo(x, y); c.lineTo(sigue ? X(TUYO + b.x) + corre * ancho : x + 0.01, sigue ? Y(b.y) : y); c.stroke();
      }
    }
  }

  /** El aro que se cierra alrededor del tuyo mientras no se toca. */
  function pintarAro(): void {
    const { alto, r, pie: alza } = HUECOS[ronda().tuyo], va = (mano.e.suelto * PASO - 0.25) / (QUIETO - 0.25);
    if (va <= 0) return;
    c.lineCap = 'round';
    for (const [color, ancho] of [[TINTA, 9], ['#fff6e0', 5.5]] as const) {
      c.strokeStyle = color; c.lineWidth = ancho;
      c.beginPath(); c.ellipse(X(TUYO), Y(alza + alto / 2), (Math.max(...r) + 0.022) * S, (alto / 2 + 0.03) * S, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * limitar(va)); c.stroke();
    }
  }

  function pintar(): void {
    const e = Math.max(w / 1080, h / 1920), k = S / LAMINA, { modelo, tuyo, ml } = ronda();
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.drawImage(arte.campo, (w - 1080 * e) / 2, (h - 1920 * e) * 0.4, 1080 * e, 1920 * e);
    pintarCortina();
    const pone = (l: HTMLImageElement, en: { x: number; y: number }, x: number, y: number) => c.drawImage(l, x - en.x * k, y - en.y * k, l.width * k, l.height * k);
    pone(arte.roca, EN_ROCA, X(0), suelo);
    pone(arte.caño, EN_CAÑO, X(CHORRO), suelo);
    // Al cambiar, los vidrios se van por la izquierda y vuelven otros.
    const va = estado !== 'cambia' ? 0 : t < 0.3 ? (t / 0.3) ** 2 : (1 - limitar((t - 0.3) / 0.3)) ** 2, corre = -va * (0.55 * S + ox);
    const vuelca = estado === 'golpe' ? limitar(t / VUELCO) : 0, pasa = vuelca * vuelca * (3 - 2 * vuelca), oyA = suelo - HUECOS[modelo].pie * S, oyB = suelo - HUECOS[tuyo].pie * S;
    c.save();
    c.translate(X(MODELO) + corre, oyA);
    pintarVidrio(modelo, -1, false);
    pintarAgua(modelo, ml * (1 - pasa), -1, 0, 0);
    pintarVidrio(modelo, -1, true);
    c.restore();
    c.save();
    c.translate(X(TUYO) + corre, oyB);
    pintarVidrio(tuyo, 1, false);
    pintarAgua(tuyo, dentro(), 1, vaiven, hierve);
    if (estado === 'golpe') {
      // Lo que sobra o lo que falta, entre tu agua y la raya.
      const a = nivel(HUECOS[tuyo], ml * pasa), b = nivel(HUECOS[tuyo], dentro());
      if (pasa === 1) {
        c.save(); c.beginPath(); perfil(tuyo, HUECOS[tuyo].alto, 1); c.clip();
        c.fillStyle = b > a ? 'rgb(217 103 76 / .62)' : 'rgb(255 246 224 / .72)'; c.fillRect(-0.12 * S, -Math.max(a, b) * S, 0.24 * S, Math.abs(a - b) * S);
        c.restore();
      }
    }
    c.restore();
    pintarChorro();
    c.save();
    c.translate(X(TUYO) + corre, oyB);
    pintarVidrio(tuyo, 1, true);
    if (rebosa > 0.02) pintarRebose();
    if (estado === 'golpe') pintarRaya(ml * pasa, tuyo);
    c.restore();
    pintarTeja();
    for (const m of motas) { c.globalAlpha = Math.min(1, (1 - m.t / m.dura) * 2); c.beginPath(); c.arc(m.x, m.y, m.r, 0, 7); c.fillStyle = '#d9fbf3'; c.fill(); }
    c.globalAlpha = 1;
    if (estado === 'echa' && !mano.e.fin) pintarAro();
    const quedan = TIEMPO - mano.e.i * PASO;
    marco.barra(estado === 'echa' && !mano.e.fin && quedan < APURA ? quedan / APURA : null);
    marco.guiar(estado === 'lista' ? guia() : null, !tiro);
  }

  /** La mano, bajo la roca: donde llega el pulgar y no tapa los vidrios. */
  function guia(): Guia { return { de: [X(TUYO), mezclar(suelo, pie, 0.42)], manten: true, frase: 'Echa la misma agua' }; }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchar.abort();
    agua.cerrar();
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
