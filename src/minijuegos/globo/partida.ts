import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { TINTA, animar, arrastrar, calma, coma, crear, laminas, limitar, mezclar, montarEscena, montarTablero, papel, poner } from '../../nucleo/escena.ts';
import { sonidos } from '../../nucleo/sonido.ts';
import urlPaisaje from './arte/paisaje.webp';
import urlGlobo from './arte/globo.webp';
import urlPaca from './arte/paca.webp';
import './estilo.css';
import {
  ABRE, GIRO, GRADO, IDEAL, MILI, MUNDO, PACA, PASO, POR_ARO, POR_MUESTRA, PUNTOS_MAXIMOS, RADIO_ARO, TIRADAS,
  crearCondiciones, cuentas, flota, puntosDe, queda, radio, salir, seguir, sopla, type Aro, type Punto, type Vuelo,
} from './reglas.ts';
import { crearPedo, suena } from './sonidos.ts';

// Un pulgar gira la boquilla y el otro la abre. Los dos se miran 60 veces por segundo y se redondean antes de usarlos: se vuela con lo mismo que se guarda.

const MUESTRA = PASO * POR_MUESTRA * 1000;
/** Lo que recorre el pulgar de un tope al otro del giro y de cerrado a abierto, en puntos de pantalla. */
const ANCHO = 124, ALTO = 104;
/** Lo que mide la bola en su lámina. */
const BOLA = 125, CELDA = 300;

type Estado = 'lista' | 'corre' | 'golpe';
interface Soplo extends Punto { vx: number; vy: number; t: number; dura: number; r: number }
interface Rotulo extends Punto { texto: string; t: number }

let arte: Record<'campo' | 'globo' | 'paca', HTMLImageElement>;
export async function montar(): Promise<void> {
  await montarEscena();
  const [campo, globo, paca] = await laminas(urlPaisaje, urlGlobo, urlPaca) as [HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { campo, globo, paca };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const condiciones = crearCondiciones(op.semilla), { aros, viento } = condiciones, jugadas: number[][] = [], pedo = crearPedo();
  const tablero = montarTablero(caja, 'globo-pedorro', urlPaisaje, op, TIRADAS, ['', '']);
  const { raiz, columna, datos, premio, ayuda, letra } = tablero, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  // La ayuda va arriba, en el sitio de la marca a batir: abajo taparía los aros o la taparía un pulgar.
  datos.after(ayuda.parentElement!);
  const c = lienzo.getContext('2d', { alpha: false })!, familia = letra.slice(letra.indexOf('px') + 3);
  const verAire = crear('aire', datos, 'span'), verViento = crear('', datos, 'span');
  verViento.append('Viento ');
  crear(`veleta${viento < 0 ? ' izda' : ''}`, verViento, 'i');
  verViento.append(` ${coma(Math.abs(viento), 1)} m/s`);
  const girar = tablero.mando('girar', 'Girar'), abrir = tablero.mando('abrir', 'Abrir'), raya = crear('raya', abrir.carril);
  crear('retal', raya, 'span').textContent = 'flota';

  // ---- Medidas: el mundo mide lo mismo en todos los móviles y cabe entero ----

  let w = 1, h = 1, ppp = 1, m = 1, suelo = 0;
  const X = (x: number) => w / 2 + x * m, Y = (y: number) => suelo - y * m;
  function medir(): void {
    const mide = tablero.medir();
    if (!mide) return;
    ({ w, h } = mide);
    ppp = Math.min(3, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    const arriba = datos.offsetTop + datos.offsetHeight + 38, abajo = h * 0.757;
    m = Math.min(w / MUNDO.ancho, (abajo - arriba) / MUNDO.alto);
    suelo = abajo;
  }

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, tiro = 0, puntos = 0, g: Vuelo = salir(condiciones), jugada: number[] = [];
  /** Lo que piden los pulgares ahora mismo. */
  let giro = 0, mm = 0;
  /** Entre dos muestras se dibuja por el medio, para que en 120 Hz vaya igual de suave. */
  let antes: Punto = { x: g.x, y: g.y }, parte = 1, hora = 0;
  let camino: Punto[] = [], soplos: Soplo[] = [], rotulos: Rotulo[] = [], bamboleo = aros.map(() => 0), pendiente = 0, ladeo = 0, ficha = 0, avisos: string[] = [], gastado = 0;
  const vilanos = Array.from({ length: 6 }, (_, i) => ({ x: Math.random() * 2 - 1, y: 0.3 + i * 0.25, fase: Math.random() * 7 }));

  function cargar(): void {
    g = salir(condiciones);
    antes = { x: g.x, y: g.y };
    parte = 1; jugada = []; camino = []; rotulos = []; giro = mm = pendiente = 0;
    premio.classList.remove('ver');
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
    tablero.apuntar(tiro, gana);
    tablero.rotular(tiro, puntos);
    if (gana) {
      premio.textContent = `+${gana}`;
      premio.classList.toggle('oro', gana >= PUNTOS_MAXIMOS * 0.65);
      premio.classList.add('ver');
    }
    if (gana >= PUNTOS_MAXIMOS * 0.65) sonidos.fanfarria(); else if (gana < 150) sonidos.fallo();
    avisos = explicar();
    mm = giro = 0;
    estado = 'golpe'; t = 0;
  }

  /** La cuenta, y lo que más puntos ha costado con el número que hay que corregir. */
  function explicar(): string[] {
    const { aros: suma, centro, aire } = cuentas(g), dicho = `Aros ${Math.round(suma)}${g.centro === null ? '' : ` × ${coma(1 + centro + aire, 2)} de la paca`}`;
    const fallos: [number, string][] = [], quedan = g.vale.filter(n => !n).length, cm = (d: number) => Math.round(Math.abs(d) * 100);
    if (quedan) {
      // El que más cerca tuvo.
      const cerca = g.cerca.filter((d, i): d is number => d !== null && !g.vale[i]).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
      fallos.push([quedan * 60, cerca !== undefined && cm(cerca) < 45 ? `Un aro, por fuera: a ${cm(cerca)} cm del centro y caben ${RADIO_ARO * 100}` : `${quedan === 1 ? 'Queda un aro' : `Quedan ${quedan} aros`} por pasar`]);
    }
    const pasa = g.cerca.filter((_, i) => g.vale[i]).reduce<number>((a, d) => Math.max(a, Math.abs(d!)), 0);
    fallos.push([g.vale.reduce((s, n) => s + (n ? POR_ARO - n : 0), 0), `Más al centro de los aros: en uno ibas a ${cm(pasa)} cm`]);
    if (g.centro === null) fallos.push([suma * 0.6, g.seco ? `Sin gases a los ${coma(g.seco, 0)} s: guarda para la paca` : 'Pósalo en la paca y suelta']);
    else {
      fallos.push([suma * (0.5 - centro), `Caíste a ${cm(g.centro)} cm del centro de la paca, a la ${g.centro > 0 ? 'dcha.' : 'izda.'}`]);
      fallos.push([suma * (0.5 - aire), `Queda el ${coma(queda(g.v) * 100, 0)} % del aire y se puede el ${IDEAL * 100}: menos rodeos`]);
    }
    return [dicho, fallos.sort((a, b) => b[0] - a[0])[0]![1]];
  }

  // ---- Dedos ----

  const escuchar = new AbortController(), { signal } = escuchar;
  const puede = (alTocar: boolean) => {
    // Un toque tras el resultado pasa ya a la siguiente.
    if (alTocar && estado === 'golpe' && t > 0.6 && tiro < TIRADAS) siguiente();
    return estado !== 'golpe';
  };
  // Se puede apoyar el pulgar en cualquier sitio de su mitad: el mando sale de donde esté.
  arrastrar(girar.zona, signal, puede, { empezar() {}, llevar: dx => { giro = Math.round(limitar(dx / (ANCHO / 2), -1, 1) * GIRO * GRADO); }, acabar: () => { giro = 0; } });
  arrastrar(abrir.zona, signal, puede, {
    empezar() {},
    llevar: (_, dy) => {
      mm = Math.round(limitar(-dy / ALTO) * ABRE * MILI);
      if (estado === 'lista' && mm > 30) { estado = 'corre'; t = 0; hora = performance.now(); }
    },
    // Se calla aquí: si es que se ha salido de la aplicación, ya no hay más fotogramas.
    acabar: () => { mm = 0; pedo.poner(g.v, 0, 0); },
  });

  // ---- Avance ----

  function andar(): void {
    const ahora = performance.now();
    // Un tirón de la pantalla se recupera; si el móvil se ha parado, el vuelo se para con él.
    hora = Math.max(hora, ahora - 250);
    for (; hora + MUESTRA <= ahora && !g.fin; hora += MUESTRA) {
      const vale = [...g.vale], { seco } = g;
      antes = { x: g.x, y: g.y };
      gastado = g.v;
      g.golpe = 0;
      jugada.push(giro, mm);
      seguir(condiciones, g, giro, mm);
      camino.push({ x: g.x, y: g.y });
      gastado -= g.v;
      pendiente += gastado;
      if (g.golpe > 0.15) suena.bote(g.golpe, g.posado === 'paca');
      if (g.seco && !seco) suena.seco();
      g.vale.forEach((n, i) => {
        if (n <= vale[i]!) return;
        const o = aros[i]!;
        rotulos = rotulos.filter(r => r.x !== o.x || r.y !== o.y);
        rotulos.push({ x: o.x, y: o.y, texto: `+${Math.round(n)}`, t: 0 });
        bamboleo[i] = 1;
        // Repetir un aro no sube la escala.
        if (!vale[i]) suena.aro(g.vale.filter(Boolean).length - 1);
      });
      soplar();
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
    if (estado === 'corre') andar();
    else if (estado === 'golpe' && t > 5) siguiente();
    if (signal.aborted) return;
    ficha = estado === 'golpe' ? Math.min(1, ficha + dt * 4) : Math.max(0, ficha - dt * 6);
    for (const s of soplos) { s.t += dt; const f = Math.exp(-dt * 5); s.vx *= f; s.vy *= f; s.x += s.vx * dt; s.y += s.vy * dt; s.r += dt * 0.05; }
    soplos = soplos.filter(s => s.t < s.dura);
    for (const r of rotulos) r.t += dt;
    bamboleo = bamboleo.map(n => n * Math.exp(-dt * 1.8));
    ladeo += (giro / GRADO * (mm > 20 ? 0.3 : 0) - ladeo) * (1 - Math.exp(-dt * 14));
    for (const p of vilanos) {
      p.fase += dt * 1.3;
      p.x += sopla(condiciones, p.y) * dt; p.y += Math.sin(p.fase) * 0.02 * dt;
      if (Math.abs(p.x) > 1.05) p.x -= 2.1 * Math.sign(p.x);
    }
    pedo.poner(g.v, estado === 'corre' ? g.mm : 0, estado === 'corre' && g.seco ? g.t - g.seco : 0);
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

  /** Pelusas de cardo, que van con el viento. */
  function pintarVilanos(): void {
    c.strokeStyle = 'rgb(255 252 240 / .85)'; c.lineWidth = 1;
    c.beginPath();
    for (const p of vilanos) for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + p.fase * 0.2, x = X(p.x), y = Y(p.y); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 4.5, y + Math.sin(a) * 4.5); }
    c.stroke();
  }

  function decir(texto: string, x: number, y: number, tinte: string, cuerpo = 17): void {
    c.font = `800 ${cuerpo}px ${familia}`; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 5; c.strokeStyle = '#fffaf0'; c.fillStyle = tinte;
    c.strokeText(texto, x, y); c.fillText(texto, x, y);
  }

  /** Por dónde ha ido, y lo que ha sacado en cada aro. */
  function pintarFicha(): void {
    c.globalAlpha = ficha;
    aros.forEach((o, i) => { const n = g.vale[i]!; decir(n ? `+${Math.round(n)}` : '0', X(o.x), Y(o.y) + 6, n ? '#3c6b34' : '#a8412c'); });
    if (g.centro !== null) decir(`${Math.round(Math.abs(g.centro) * 100)} cm`, X(condiciones.paca), suelo - 8, TINTA, 14);
    const ancho = Math.min(350, w - 16), alto = 58, techo = suelo + Math.max(16, (h - suelo - alto) * 0.45);
    c.save();
    c.translate((w - ancho) / 2, techo);
    papel(c, ancho, alto);
    c.font = letra; c.textAlign = 'center';
    avisos.forEach((frase, i) => { c.fillStyle = i ? '#a8412c' : TINTA; c.fillText(frase, ancho / 2, 24 + i * 19, ancho - 20); });
    c.restore();
    c.globalAlpha = 1;
  }

  function pintarCamino(): void {
    c.globalAlpha = ficha * 0.9;
    c.strokeStyle = '#fffaf0'; c.lineWidth = 2.5; c.lineCap = 'round'; c.lineJoin = 'round'; c.setLineDash([1, 7]);
    c.beginPath(); for (const p of camino) c.lineTo(X(p.x), Y(p.y)); c.stroke();
    c.setLineDash([]); c.globalAlpha = 1;
  }

  function pintar(): void {
    const e = Math.max(w / 1080, h / 1920);
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.drawImage(arte.campo, (w - 1080 * e) / 2, (h - 1920 * e) / 2, 1080 * e, 1920 * e);
    for (const o of aros) sombra(o.x, 1.2, 0.12);
    sombra(condiciones.paca, 0, PACA.ancho * 0.56);
    sombra(mezclar(antes.x, g.x, parte), g.y - radio(g.v), radio(g.v));
    for (const o of aros) pintarCana(o);
    aros.forEach((o, i) => pintarAro(o, i, false));
    const k = PACA.ancho * m / 600;
    c.drawImage(arte.paca, X(condiciones.paca) - arte.paca.width / 2 * k, Y(PACA.alto) - 40 * k, arte.paca.width * k, arte.paca.height * k);
    if (ficha) pintarCamino();
    pintarVilanos();
    pintarSoplos();
    pintarGlobo();
    aros.forEach((o, i) => pintarAro(o, i, true));
    for (const r of rotulos) if (r.t < 1.1 && estado === 'corre') { c.globalAlpha = limitar(3.3 - r.t * 3); decir(r.texto, X(r.x), Y(r.y) - (calma ? 0 : r.t * 26), '#3c6b34', 22); c.globalAlpha = 1; }
    if (ficha) pintarFicha();

    const mandos = estado !== 'golpe';
    columna.classList.toggle('mandos', mandos);
    columna.classList.toggle('ensena', tiro === 0 && (estado === 'lista' || estado === 'corre' && t < 7));
    columna.classList.toggle('vuela', estado === 'corre');
    girar.pomo.style.left = `${50 + giro / GRADO / GIRO * 50}%`;
    abrir.pomo.style.top = abrir.relleno.style.top = `${100 - mm / MILI / ABRE * 100}%`;
    raya.style.top = `${100 - limitar(flota(g.v) / ABRE) * 100}%`;
    poner(verAire, `Aire ${coma(queda(g.v) * 100, 0)} %`);
    poner(ayuda, estado === 'lista' ? 'Sube el pomo a la raya y flota' : 'Con el otro pulgar, gira');
    if (!mandos) { premio.style.left = '50%'; premio.style.top = `${h * 0.42}px`; }
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchar.abort();
    pedo.cerrar();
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
