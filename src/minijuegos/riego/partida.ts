import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { CORAL, TINTA, animar, calma, laminas, limitar, mezclar, montarMarco, type Guia } from '../../nucleo/escena.ts';
import { sonidos } from '../../nucleo/sonido.ts';
import urlCosas from './arte/cosas.webp';
import urlPaisaje from './arte/paisaje.webp';
import {
  HUERTAS_QUE_CUENTAN, SUELTAS,
  crearHuertas, repartir, soltar,
  type Jugada, type Reparto, type Suelta,
} from './reglas.ts';
import { crearCorriente, suena } from './sonidos.ts';

// La huerta se ve desde arriba: la acequia madre cruza la pantalla, de ella baja la red y al pie están los bancales.
// Tocar una compuerta la abre o la cierra; tocar la rueda suelta el agua. El agua que se ve es la que reparten las reglas.

type Estado = 'lista' | 'corre' | 'acierta' | 'ensena';
interface Punto { x: number; y: number }
/** Agua que se suma: `q` litros desde el segundo `t`. */
interface Golpe { t: number; q: number }
interface Agua extends Reparto { pasan: Golpe[][]; entran: Golpe[][]; viaje: number[]; t: number; alfa: number }
interface Cauce { puntos: Punto[]; hasta: number[]; largo: number; puerta: Punto }

/** Lo que tarda el agua en llegar al último bancal y en llenarlo. */
const LLEGA = 1.4, LLENA = 0.5, CORRE = LLEGA + LLENA;
/** Lo que se queda a la vista una huerta bien regada, y cuándo se enseña cómo era y cuánto dura. */
const VER = 1.3, ANTES = 1, ENSENA = 4;
/** Lo ancho del cauce y del agua que lo llena, el cerco de una compuerta y la rueda. */
const CAUCE = 19, GORDO = 15, CERCO = 25, RUEDA = 35;
const CREMA = '#fff6e0', ARENA = '#ead3a2', LECHO = '#9d7552', AGUA = '#3f9fd0', ESPUMA = '#d3ecef', HUERTO = '#b87545', SURCO = '#935733', BARBECHO = '#d9bf8c', VERDE = '#6fa344', FALTA = '#c93f2b', SOBRA = '#1f6fae';
const suma = (l: number[]) => l.reduce((a, b) => a + b, 0);

/** Los naranjos en su lámina, de 150 de lado, y el punto por el que se colocan. */
const ARBOLES = { uno: 0, otro: 158, seco: 316 }, PIE = [68, 66] as const;
let campo: HTMLImageElement, cosas: HTMLImageElement;
export async function montar(): Promise<void> {
  [campo, cosas] = await laminas(urlPaisaje, urlCosas) as [HTMLImageElement, HTMLImageElement];
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const huertas = crearHuertas(op.semilla), jugadas: Jugada[] = [];
  const marco = montarMarco(caja, 'riego', urlPaisaje, op, HUERTAS_QUE_CUENTAN, { suma: true });
  const { raiz, columna, letra } = marco, lienzo = document.createElement('canvas'), familia = letra.slice(letra.indexOf('px') + 3);
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!;

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, reloj = 0, n = 0, h = huertas[0]!, puntos = 0, mejor = 0;
  let abiertas = 0, sueltas = 0, agua: Agua | null = null, llego: number[] | null = null, suelta: Suelta;
  /** Cómo está cada compuerta, de 0 cerrada a 1 abierta, camino de donde toque; y lo que ha girado la rueda. */
  let alza: number[] = [], giro = 0;
  /** `vista`: desde que se suelta el agua hasta que se toca algo, lo que se ve sigue siendo lo que pasó. `malas`: las que no eran así. */
  let vista = false, malas = 0, tiemblan = 0;
  /** El dedo que está en la rueda, y si sigue encima. */
  let pulsa: number | null = null, encima = false;
  const corriente = crearCorriente();
  /** Es el reloj del móvil: salir de la app no lo para. */
  let cero = 0;
  const lleva = () => Math.max(0, (Date.now() - cero) / 1000), puede = () => estado === 'lista' && !vista && abiertas > 0;

  // ---- La red en la pantalla ----

  let w = 1, h0 = 1, ppp = 1, u = 1, techo = 0, pie = 1;
  let nudos: Punto[] = [], cauces: Cauce[] = [], yMadre = 0, rueda: Punto = { x: 0, y: 0 }, bancal = { w: 1, h: 1 };
  const base = document.createElement('canvas'), b = base.getContext('2d', { alpha: false })!;
  function medir(): void {
    const mide = marco.medir();
    if (!mide) return;
    ({ w, h: h0, techo, pie } = mide);
    ppp = Math.min(2.5, devicePixelRatio || 1);
    for (const l of [lienzo, base]) { l.width = Math.round(w * ppp); l.height = Math.round(h0 * ppp); }
    trazar();
  }
  function trazar(): void {
    const capas = h.capas, saltos = capas.length - 1, alto = pie - techo;
    // Todo mengua con la pantalla, pero no tanto como ella: las compuertas y los números tienen que verse. La red se apoya abajo, donde llega el pulgar.
    u = limitar(Math.min(w / 390, alto / 560), 0.78, 1.25);
    bancal = { w: Math.min(150 * u, (w - 12) / capas.at(-1)! - 7), h: limitar(alto * 0.2, 88, 132) };
    const suelo = pie - 16 - bancal.h, tramo = Math.min(170 * u, (suelo - techo - (26 + 100) * u) / saltos), y0 = suelo - tramo * saltos;
    yMadre = y0 - 100 * u;
    rueda = { x: w / 2, y: yMadre + 45 * u };
    nudos = capas.flatMap((k, i) => Array.from({ length: k }, (_, j) => ({ x: w * (j + 0.5) / k, y: y0 + tramo * i })));
    // Cada compuerta, lo más cerca que pueda de la línea recta entre sus dos nudos, sin pegarse a la de al lado.
    const sitio: number[] = h.tramos.map(z => mezclar(nudos[z.de]!.x, nudos[z.a]!.x, 0.45));
    for (let k = 0, primero = 0; k < saltos; primero += capas[k++]!) {
      const fila = h.tramos.flatMap((z, i) => z.de >= primero && z.de < primero + capas[k]! ? [i] : []), hueco = Math.min(58 * u, (w - 12) / fila.length), orilla = 6 + hueco / 2;
      for (let v = 0; v < 60; v++) {
        for (let j = 1; j < fila.length; j++) {
          const falta = (hueco - sitio[fila[j]!]! + sitio[fila[j - 1]!]!) / 2;
          if (falta > 0) { sitio[fila[j]!]! += falta; sitio[fila[j - 1]!]! -= falta; }
        }
        for (const i of fila) sitio[i] = limitar(sitio[i]!, orilla, w - orilla);
      }
    }
    cauces = h.tramos.map((z, i) => {
      const a = nudos[z.de]!, d = nudos[z.a]!, puerta = { x: sitio[i]!, y: mezclar(a.y, d.y, 0.47) }, puntos: Punto[] = [], hasta = [0];
      const curva = (p: Punto, q: Punto, r: Punto, s: Punto) => {
        for (let k = puntos.length ? 1 : 0; k <= 14; k++) {
          const v = k / 14, m = 1 - v, A = m * m * m, B = 3 * m * m * v, C = 3 * m * v * v, D = v * v * v;
          puntos.push({ x: A * p.x + B * q.x + C * r.x + D * s.x, y: A * p.y + B * q.y + C * r.y + D * s.y });
        }
      };
      const cae = d.y - a.y;
      curva(a, { x: mezclar(a.x, puerta.x, 0.7), y: a.y + cae * 0.06 }, { x: puerta.x, y: puerta.y - cae * 0.3 }, puerta);
      curva(puerta, { x: puerta.x, y: puerta.y + cae * 0.32 }, { x: mezclar(d.x, puerta.x, 0.45), y: d.y - cae * 0.1 }, d);
      for (let k = 1; k < puntos.length; k++) hasta.push(hasta[k - 1]! + Math.hypot(puntos[k]!.x - puntos[k - 1]!.x, puntos[k]!.y - puntos[k - 1]!.y));
      return { puntos, hasta, largo: hasta.at(-1)!, puerta };
    });
    pintarBase();
  }

  // ---- El agua ----

  /** Qué agua pasa por cada sitio y desde cuándo. Con más caudal corre más, como en una acequia de verdad: a la raíz cuarta. */
  function echar(cuales: number): Agua {
    const r = repartir(h, cuales), entran: Golpe[][] = nudos.map(() => []), viaje = h.tramos.map((_, i) => r.tramos[i] ? cauces[i]!.largo / (r.tramos[i]! / h.caudal) ** 0.25 : 0);
    entran[0]!.push({ t: 0, q: h.caudal });
    const pasan = h.tramos.map((z, i) => {
      if (!r.tramos[i]) return [];
      const parte = r.tramos[i]! / r.nudos[z.de]!, l = entran[z.de]!.sort((p, q) => p.t - q.t).map(g => ({ t: g.t, q: g.q * parte }));
      entran[z.a]!.push(...l.map(g => ({ t: g.t + viaje[i]!, q: g.q })));
      return l;
    });
    const k = LLEGA / Math.max(1, ...entran.flat().map(g => g.t));
    for (const g of [...pasan.flat(), ...entran.flat()]) g.t *= k;
    return { ...r, pasan, entran, viaje: viaje.map(v => v * k), t: calma ? CORRE : 0, alfa: 1 };
  }
  /** Lo que ha entrado ya en un nudo: en un bancal, lo que lo va llenando. */
  const lleno = (a: Agua, i: number) => suma(a.entran[i]!.map(g => g.q * limitar((a.t - g.t) / LLENA)));

  // ---- Reglas del juego ----

  function pasar(a: Estado): void { estado = a; t = 0; }

  function empezar(): void {
    h = huertas[n]!;
    abiertas = sueltas = mejor = malas = 0;
    alza = Array<number>(h.puertas).fill(0);
    agua = llego = null;
    vista = false; pulsa = null;
    marco.premiar('');
    marco.rotular(n, puntos);
    cero = Date.now();
    pasar('lista');
    trazar();
  }
  function siguiente(): void {
    if (n === HUERTAS_QUE_CUENTAN) { cerrar(); op.alTerminar({ puntos, jugadas }); } else { n++; sonidos.recargar(); empezar(); }
  }

  function levantar(tarda: number): void {
    // Se cuenta con la jugada ya redondeada: así el recálculo da exactamente lo mismo.
    const jugada: Jugada = [n, abiertas, Math.round(tarda * 1000)];
    suelta = soltar(h, abiertas, jugada[2] / 1000, sueltas++);
    if (n) jugadas.push(jugada);
    agua = echar(abiertas);
    llego = null; vista = true;
    suena.madre();
    pasar('corre');
  }

  /** Lo que cambia respecto a la buena, sin contar las compuertas a las que no llega el agua. */
  function corregir(): void {
    const { nudos: van } = repartir(h, h.solucion);
    malas = h.tramos.reduce((m, z) => z.puerta >= 0 && van[z.de] ? m | (abiertas ^ h.solucion) & 1 << z.puerta : m, 0);
    pasar('ensena');
  }

  /** Ya ha llegado todo: se cuenta, y se sigue, se celebra o se enseña cómo era. */
  function asentar(): void {
    const { exacta, llega, fuera } = suelta, gana = Math.max(0, suelta.puntos - mejor), acaba = exacta || sueltas === SUELTAS || lleva() >= h.segundos;
    llego = llega;
    mejor += gana;
    if (n) { puntos += gana; op.alAvanzar({ puntos, jugadas: [...jugadas] }); }
    if (acaba) marco.apuntar(n, mejor);
    marco.rotular(n, puntos);
    if (gana) marco.premiar(`+${gana}`, w / 2, Math.max(techo + 34, yMadre - 62 * u), exacta);
    if (exacta) sonidos.fanfarria(); else {
      sonidos.fallo();
      if (suma(fuera) || llega.some((q, i) => q > h.pide[i]!)) suena.ahoga();
      if (llega.some((q, i) => q < h.pide[i]!)) suena.agrieta();
    }
    if (exacta) pasar('acierta'); else if (acaba) corregir(); else pasar('lista');
  }

  // ---- Dedos ----

  const escuchar = new AbortController(), { signal } = escuchar;
  const enRueda = (x: number, y: number, r: number) => Math.hypot(rueda.x - x, rueda.y - y) < r * u;
  const donde = (ev: PointerEvent): [number, number] => { const r = lienzo.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
  lienzo.addEventListener('pointerdown', ev => {
    // Un toque tras el resultado pasa ya a la siguiente.
    if (estado === 'acierta' || estado === 'ensena') { if (t > 0.35) siguiente(); return; }
    if (estado !== 'lista') return;
    const [x, y] = donde(ev);
    if (enRueda(x, y, RUEDA + 10)) {
      if (!puede()) { tiemblan = 0.5; return; }
      try { lienzo.setPointerCapture(ev.pointerId); } catch { return; /* ya se ha levantado */ }
      pulsa = ev.pointerId; encima = true;
      return;
    }
    let cual = -1, cerca = 46 * Math.max(1, u);
    h.tramos.forEach((z, i) => {
      const d = z.puerta < 0 ? Infinity : Math.hypot(cauces[i]!.puerta.x - x, (cauces[i]!.puerta.y - y) * 0.8);
      if (d < cerca) { cerca = d; cual = z.puerta; }
    });
    if (cual < 0) return;
    abiertas ^= 1 << cual;
    vista = false;
    suena.compuerta(!!(abiertas >> cual & 1));
  }, { signal });
  // Soltar el agua no tiene vuelta atrás: vale al levantar el dedo, y apartándolo se cancela.
  lienzo.addEventListener('pointermove', ev => { if (ev.pointerId === pulsa) encima = enRueda(...donde(ev), RUEDA + 30); }, { signal });
  lienzo.addEventListener('pointerup', ev => {
    if (ev.pointerId !== pulsa) return;
    pulsa = null;
    if (encima && puede()) levantar(Math.min(lleva(), h.segundos));
  }, { signal });
  const olvidar = () => { pulsa = null; };
  lienzo.addEventListener('pointercancel', ev => { if (ev.pointerId === pulsa) olvidar(); }, { signal });
  document.addEventListener('visibilitychange', olvidar, { signal });
  window.addEventListener('blur', olvidar, { signal });

  // ---- Avance ----

  function mover(dt: number): void {
    t += dt; reloj += dt;
    tiemblan = Math.max(0, tiemblan - dt);
    const paso = calma ? 1 : dt / 0.16;
    alza = alza.map((a, i) => a + limitar((abiertas >> i & 1) - a, -paso, paso));
    giro += limitar((agua && vista ? 1 : 0) - giro, calma ? -1 : -dt / 0.5, calma ? 1 : dt / 0.5);
    if (agua) {
      agua.t += dt * (estado === 'ensena' ? 1.25 : 1);
      if (!vista) { agua.alfa -= dt / 0.25; if (agua.alfa <= 0 || calma) agua = null; }
    }
    // Ruge mientras se reparte y luego se queda corriendo por lo bajo.
    corriente.poner(!agua || !vista ? 0 : agua.t < CORRE ? 0.34 * limitar(agua.t / 0.3) : mezclar(0.34, 0.1, limitar((agua.t - CORRE) / 0.6)), agua && agua.t < CORRE ? 1.05 : 0.95);
    if (estado === 'lista' && lleva() >= h.segundos) {
      // Se acabó el turno: el agua sale como estén las compuertas, salvo que ya se haya visto.
      if (vista) { marco.apuntar(n, mejor); corregir(); } else levantar(h.segundos);
    } else if (estado === 'corre' && t >= (calma ? 0.4 : CORRE)) asentar();
    else if (estado === 'acierta' && t >= VER) siguiente();
    else if (estado === 'ensena') {
      if (t >= ANTES && abiertas !== h.solucion) { abiertas = h.solucion; agua = echar(abiertas); vista = true; llego = null; suena.madre(); }
      if (abiertas === h.solucion && agua && agua.t >= CORRE) llego = h.pide;
      if (t >= ENSENA) siguiente();
    }
  }

  // ---- Dibujo ----

  /** Doble de agua no se ve doble de ancha: también va más honda y más deprisa. */
  const ancho = (q: number) => Math.max(4, GORDO * (q / h.caudal) ** 0.375) * u;
  function linea(p: CanvasRenderingContext2D, puntos: Punto[]): void {
    p.beginPath();
    puntos.forEach((q, i) => i ? p.lineTo(q.x, q.y) : p.moveTo(q.x, q.y));
  }
  function arbol(p: CanvasRenderingContext2D, cual: keyof typeof ARBOLES, x: number, y: number, k: number): void {
    p.drawImage(cosas, ARBOLES[cual], 0, 150, 150, x - PIE[0] * k, y - PIE[1] * k, 150 * k, 150 * k);
  }
  /** Todos los números del juego, iguales. */
  function numero(texto: string, x: number, y: number, cuerpo: number, tinte = CREMA, filo = TINTA): void {
    c.font = `800 ${Math.round(cuerpo)}px ${familia}`;
    c.lineWidth = cuerpo * 0.24; c.strokeStyle = filo; c.strokeText(texto, x, y);
    c.fillStyle = tinte; c.fillText(texto, x, y);
  }
  /** Las medidas de un bancal y por dónde bajan sus surcos. */
  function parcela(i: number) {
    const p = nudos[nudos.length - h.pide.length + i]!, { w: a, h: al } = bancal, x = p.x - a / 2, y = p.y - 5 * u, orilla = 15 * u, calles = Math.max(2, Math.round((a - 2 * orilla) / (26 * u)));
    return { p, x, y, a, al, dentro: y + 13 * u, fondo: y + al - 13 * u, surcos: Array.from({ length: calles + 1 }, (_, j) => x + orilla + (a - 2 * orilla) / calles * j) };
  }

  /** Lo que no cambia en toda la huerta: el campo, y los cauces y bancales en seco. Todo en plano. */
  function pintarBase(): void {
    const e = Math.max(w / 1080, h0 / 1920), red = nudos.slice(0, -h.pide.length), entrada = [{ x: w / 2, y: yMadre }, nudos[0]!];
    b.setTransform(ppp, 0, 0, ppp, 0, 0);
    b.imageSmoothingQuality = 'high';
    b.drawImage(campo, (w - 1080 * e) / 2, (h0 - 1920 * e) * 0.4, 1080 * e, 1920 * e);
    b.lineCap = b.lineJoin = 'round';
    /** Toda la red de una pasada, con `mas` de sobra a cada cauce. */
    const cavar = (color: string, mas: number, baja = 0) => {
      b.save(); b.translate(0, baja * u);
      b.strokeStyle = b.fillStyle = color;
      b.lineWidth = (CAUCE + mas + 7) * u; linea(b, [{ x: -20, y: yMadre }, { x: w + 20, y: yMadre }]); b.stroke();
      b.lineWidth = (CAUCE + mas) * u; linea(b, entrada); b.stroke();
      for (const { puntos } of cauces) { linea(b, puntos); b.stroke(); }
      for (const p of red) { b.beginPath(); b.arc(p.x, p.y, (CAUCE * 0.7 + mas / 2) * u, 0, 7); b.fill(); }
      h.tramos.forEach((z, i) => { if (z.puerta < 0 || mas < 5) return; const p = cauces[i]!.puerta; b.beginPath(); b.arc(p.x, p.y, (CERCO + mas / 2 - 5) * u, 0, 7); b.fill(); });
      b.restore();
    };
    for (const [x, y, cual] of [[0.05, 62, 'uno'], [0.17, 78, 'otro'], [0.94, 70, 'otro'], [0.83, 58, 'uno']] as const) if (yMadre - y * u > techo + 24 * u) arbol(b, cual, w * x, yMadre - y * u, 0.4 * u);
    cavar('rgb(74 96 44 / .28)', 11, 4);
    cavar(ARENA, 10); cavar(LECHO, -1);
    h.pide.forEach((pide, i) => {
      const { x, y, a, al, dentro, fondo, surcos } = parcela(i);
      b.fillStyle = 'rgb(74 96 44 / .28)'; b.beginPath(); b.roundRect(x, y + 4 * u, a, al, 14 * u); b.fill();
      b.fillStyle = ARENA; b.beginPath(); b.roundRect(x, y, a, al, 14 * u); b.fill();
      b.fillStyle = pide ? HUERTO : BARBECHO; b.beginPath(); b.roundRect(x + 5 * u, y + 5 * u, a - 10 * u, al - 10 * u, 10 * u); b.fill();
      if (!pide) return;
      b.strokeStyle = SURCO; b.lineWidth = 6 * u;
      linea(b, [{ x: surcos[0]!, y: dentro }, { x: surcos.at(-1)!, y: dentro }]); b.stroke();
      for (const s of surcos) { linea(b, [{ x: s, y: dentro }, { x: s, y: fondo }]); b.stroke(); }
    });
  }

  /** Los cauces que ahora mismo tienen paso desde la rueda se ven mojados: por dónde iría el agua, sin decir cuánta. */
  function pintarPaso(): void {
    const llega = nudos.map((_, i) => !i);
    c.strokeStyle = c.fillStyle = 'rgb(150 205 224 / .75)'; c.lineWidth = 7 * u;
    h.tramos.forEach((z, i) => {
      if (!llega[z.de] || z.puerta >= 0 && !(abiertas >> z.puerta & 1)) return;
      llega[z.a] = true;
      linea(c, cauces[i]!.puntos); c.stroke();
    });
    c.beginPath(); c.arc(nudos[0]!.x, nudos[0]!.y, 6 * u, 0, 7); c.fill();
  }

  function pintarAgua(a: Agua): void {
    c.globalAlpha = limitar(a.alfa);
    /** Primero la orilla clara y encima el agua. */
    const chorro = (puntos: Punto[], largo: number, golpes: Golpe[], viaje: number, mas: number, color: string) => {
      let q = 0;
      c.strokeStyle = color;
      for (const g of golpes) {
        const va = limitar((a.t - g.t) / viaje);
        q += g.q;
        if (va <= 0) break;
        c.setLineDash([largo * va, 1e4]); c.lineWidth = ancho(q) + mas * u; linea(c, puntos); c.stroke();
      }
      c.setLineDash([]);
    };
    for (const [mas, color] of [[4, ESPUMA], [0, AGUA]] as const) {
      nudos.slice(0, -h.pide.length).forEach((p, i) => {
        const q = suma(a.entran[i]!.filter(g => g.t <= a.t).map(g => g.q));
        if (!q) return;
        c.fillStyle = color; c.beginPath(); c.arc(p.x, p.y, ancho(q) * 0.62 + mas * u / 2, 0, 7); c.fill();
        // Sin salida, se desborda ahí mismo.
        if (a.fuera[i]) { const k = Math.sqrt(lleno(a, i) / h.caudal), m = mas * u / 2; for (const [dx, dy, r] of [[0, 4, 1], [-0.6, 10, 0.6], [0.62, 13, 0.55]] as const) { c.beginPath(); c.ellipse(p.x + dx * 60 * k * u, p.y + dy * u * k, (16 + 44 * k) * r * u + m, (11 + 25 * k) * r * u + m, 0, 0, 7); c.fill(); } }
      });
      chorro([{ x: w / 2, y: yMadre }, nudos[0]!], 100 * u, [{ t: -0.2, q: h.caudal }], 0.2, mas, color);
      cauces.forEach((z, i) => chorro(z.puntos, z.largo, a.pasan[i]!, a.viaje[i]!, mas, color));
    }
    // Que corre: rayas claras, más deprisa cuanta más agua lleva.
    c.strokeStyle = 'rgb(240 250 250 / .75)'; c.lineWidth = 2 * u; c.setLineDash([8, 30]);
    cauces.forEach((z, i) => {
      if (!a.tramos[i] || a.t < a.pasan[i]![0]!.t + a.viaje[i]!) return;
      c.lineDashOffset = calma ? 0 : -reloj * 90 * (a.tramos[i]! / h.caudal) ** 0.25;
      linea(c, z.puntos); c.stroke();
    });
    c.setLineDash([]); c.lineDashOffset = 0;
    c.globalAlpha = 1;
  }

  /** Dos hojas entre dos postes. `a`: de 0, cruzadas en el cauce y rojas, a 1, apartadas a los lados y verdes. */
  function pintarPuerta(p: Punto, a: number, mala: boolean): void {
    const tiembla = tiemblan && !calma ? Math.sin(tiemblan * 45) * tiemblan * 6 * u : 0;
    c.save(); c.translate(p.x + tiembla, p.y);
    if (mala) { c.beginPath(); c.arc(0, 0, (CERCO + 2) * u, 0, 7); c.lineWidth = 5 * u; c.strokeStyle = CORAL; c.stroke(); }
    for (const l of [-1, 1]) {
      c.save(); c.translate(l * 15.5 * u, 0); c.rotate(l * a * Math.PI / 2);
      c.beginPath(); c.roundRect(l < 0 ? 0 : -15.5 * u, -6.5 * u, 15.5 * u, 13 * u, 3 * u);
      c.fillStyle = a < 0.5 ? CORAL : VERDE; c.fill(); c.lineWidth = 2.2 * u; c.strokeStyle = TINTA; c.stroke();
      c.restore();
      c.beginPath(); c.arc(l * 15.5 * u, 0, 6 * u, 0, 7); c.fillStyle = CREMA; c.fill(); c.lineWidth = 2.2 * u; c.strokeStyle = TINTA; c.stroke();
    }
    c.restore();
  }

  /** La compuerta madre: una rueda grande con lo que trae la acequia. Late cuando ya se puede soltar. */
  function pintarRueda(): void {
    const listo = puede(), late = listo && !calma && pulsa === null ? 0.045 * Math.sin(reloj * 4.5) : 0, k = u * (pulsa !== null && encima ? 0.92 : 1 + late), v = mezclar(0, 2.4, giro * giro * (3 - 2 * giro));
    c.save(); c.translate(rueda.x, rueda.y); c.scale(k, k);
    c.beginPath(); c.arc(0, 5, RUEDA + 2, 0, 7); c.fillStyle = 'rgb(74 56 44 / .3)'; c.fill();
    if (listo) { c.beginPath(); c.arc(0, 0, RUEDA + 6, 0, 7); c.fillStyle = CREMA; c.fill(); }
    c.save(); c.rotate(v);
    c.strokeStyle = c.fillStyle = TINTA;
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; c.beginPath(); c.arc(Math.cos(a) * RUEDA, Math.sin(a) * RUEDA, 7, 0, 7); c.fill(); }
    c.beginPath(); c.arc(0, 0, RUEDA, 0, 7); c.fill();
    c.fillStyle = estado === 'lista' && !listo ? '#c98a72' : CORAL;
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; c.beginPath(); c.arc(Math.cos(a) * RUEDA, Math.sin(a) * RUEDA, 4.6, 0, 7); c.fill(); }
    c.beginPath(); c.arc(0, 0, RUEDA - 2.5, 0, 7); c.fill();
    c.fillStyle = 'rgb(74 56 44 / .28)';
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) * Math.PI / 3; c.beginPath(); c.arc(0, 0, RUEDA - 7, a - 0.36, a + 0.36); c.arc(0, 0, 17, a + 0.3, a - 0.3, true); c.closePath(); c.fill(); }
    c.restore();
    numero(String(h.caudal), 0, 1, 28);
    c.restore();
    // Las veces que queda por soltarla.
    for (let i = 0; i < SUELTAS; i++) {
      const x = rueda.x + (RUEDA + 24 + 23 * i) * u, y = rueda.y + 6 * u, r = 7.5 * u;
      c.beginPath(); c.moveTo(x, y - 2.1 * r); c.bezierCurveTo(x + 0.5 * r, y - 1.1 * r, x + r, y - 0.6 * r, x + r, y); c.arc(x, y, r, 0, Math.PI); c.bezierCurveTo(x - r, y - 0.6 * r, x - 0.5 * r, y - 1.1 * r, x, y - 2.1 * r); c.closePath();
      c.fillStyle = i < SUELTAS - sueltas ? AGUA : 'rgb(255 246 224 / .3)'; c.fill(); c.lineWidth = 2.4 * u; c.strokeStyle = i < SUELTAS - sueltas ? TINTA : 'rgb(74 56 44 / .45)'; c.stroke();
    }
  }

  function pintarBancal(i: number): void {
    const { p, x, y, a, al, dentro, fondo, surcos } = parcela(i), pide = h.pide[i]!, q = agua ? lleno(agua, nudos.length - h.pide.length + i) * limitar(agua.alfa) : 0, d = llego ? llego[i]! - pide : 0;
    /** Hasta dónde baja el agua por los surcos, y cuánta va por encima. */
    const k = pide ? Math.min(1, q / pide) : 0, sobra = q > pide + 1e-6 ? limitar(0.45 + (q - pide) / Math.max(12, pide)) * limitar((q - pide) * 2) : 0;
    if (sobra) for (const [mas, color] of [[3, ESPUMA], [0, AGUA]] as const) { const m = (mas + 7 * sobra) * u; c.beginPath(); c.roundRect(x - m, y - m * 0.3, a + 2 * m, al + 1.3 * m, 18 * u); c.fillStyle = color; c.fill(); }
    else if (k) for (const [mas, color] of [[2.5, ESPUMA], [0, AGUA]] as const) {
      const lado = Math.min(1, k * 9) * (surcos.at(-1)! - surcos[0]!) / 2;
      c.strokeStyle = color; c.lineWidth = (6 + mas) * u;
      linea(c, [{ x: p.x - lado, y: dentro }, { x: p.x + lado, y: dentro }]); c.stroke();
      for (const s of surcos) if (Math.abs(s - p.x) <= lado + 0.5) { linea(c, [{ x: s, y: dentro }, { x: s, y: dentro + (fondo - dentro) * k }]); c.stroke(); }
    }
    const bota = estado === 'acierta' && !calma ? Math.abs(Math.sin(t * 7)) * Math.max(0, 1 - t / 1.1) : 0, abajo = y + al * 0.73;
    if (pide && !d) for (const l of a > 84 * u ? [-1, 1] : [0]) arbol(c, l < 0 ? 'otro' : 'uno', p.x + l * a * 0.23, abajo - bota * 6 * u, 0.33 * u * (1 + bota * 0.1));
    else if (pide && a > 100 * u) arbol(c, d < 0 ? 'seco' : 'otro', p.x + a * 0.27, abajo, 0.3 * u);
    numero(String(pide), p.x, y + al * 0.33, 36 * u);
    // Lo que le ha faltado o le ha sobrado; y si está justo, bien.
    if (d) numero(`${d < 0 ? '−' : '+'}${Math.abs(d)}`, a > 100 * u && pide ? p.x - a * 0.13 : p.x, abajo + 2, 29 * u, d < 0 ? FALTA : SOBRA, CREMA);
    else if (llego) for (const [g, color] of [[11, CREMA], [6, '#3f8a2c']] as const) { c.lineWidth = g * u; c.strokeStyle = color; linea(c, [{ x: p.x - 13 * u, y: abajo }, { x: p.x - 4 * u, y: abajo + 9 * u }, { x: p.x + 14 * u, y: abajo - 11 * u }]); c.stroke(); }
  }

  function pintar(): void {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(base, 0, 0);
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineCap = c.lineJoin = 'round';
    if (!agua || !vista) pintarPaso();
    if (agua) pintarAgua(agua);
    const madre = [{ x: -20, y: yMadre }, { x: w + 20, y: yMadre }];
    c.strokeStyle = AGUA; c.lineWidth = 21 * u; linea(c, madre); c.stroke();
    c.strokeStyle = 'rgb(240 250 250 / .7)'; c.lineWidth = 2 * u; c.setLineDash([12, 46]); c.lineDashOffset = calma ? 0 : -reloj * 36; linea(c, madre); c.stroke();
    c.setLineDash([]); c.lineDashOffset = 0;
    for (let i = 0; i < h.pide.length; i++) pintarBancal(i);
    h.tramos.forEach((z, i) => { if (z.puerta >= 0) pintarPuerta(cauces[i]!.puerta, alza[z.puerta]!, estado === 'ensena' && (malas >> z.puerta & 1) === 1); });
    pintarRueda();
    // Cuánta ha ido por cada acequia, cuando ya ha pasado toda.
    if (agua && agua.alfa === 1) cauces.forEach((z, i) => {
      const { pasan, viaje, tramos } = agua!;
      if (tramos[i] && agua!.t > pasan[i]!.at(-1)!.t + viaje[i]!) numero(String(tramos[i]!), z.puerta.x, z.puerta.y + 24 * u, 17 * Math.max(1, u));
    });
    const juega = estado === 'lista' || estado === 'corre';
    marco.barra(n && juega ? 1 - lleva() / h.segundos : null);
    marco.guiar(!n && estado === 'lista' ? guia() : null, true);
  }

  /** En la prueba, la mano abre lo que hace falta y luego va a la rueda. */
  function guia(): Guia {
    const { nudos: van } = repartir(h, abiertas), falta = h.tramos.findIndex(z => (abiertas ^ h.solucion) >> z.puerta & 1);
    if (falta < 0 || h.pide.every((q, i) => van[van.length - h.pide.length + i] === q)) return { de: [rueda.x, rueda.y], frase: 'Suelta el agua' };
    const { x, y } = cauces[falta]!.puerta;
    return { de: [x, y], frase: 'A cada bancal, su número' };
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchar.abort();
    corriente.cerrar();
    raiz.remove();
  }

  medir();
  mide.observe(caja);
  empezar();
  animar(signal, dt => {
    mover(dt);
    if (!signal.aborted) pintar();
  });
  return { cerrar };
}
