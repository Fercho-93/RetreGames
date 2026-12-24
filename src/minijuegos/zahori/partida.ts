import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { CORAL, TINTA, animar, arrastrar, calma, coma, elegir, laminas, limitar, mezclar, montarMarco, type Guia } from '../../nucleo/escena.ts';
import { sonidos } from '../../nucleo/sonido.ts';
import urlCosas from './arte/cosas.webp';
import urlPaisaje from './arte/paisaje.webp';
import {
  ALTO, ANCHO, CAMPOS_QUE_CUENTAN, PUNTOS_MAXIMOS, VALOR, VARAS,
  anotar, cavar, cercana, crearCampos, distancia, leer, valorEn,
  type Hoyo, type Jugada, type Punto,
} from './reglas.ts';
import { suena } from './sonidos.ts';

// Tocar clava una vara; arrastrar saca la azada, que va por encima del dedo, y al soltar cava. El campo se ve desde arriba y un paso mide lo mismo en todas direcciones.

type Estado = 'lista' | 'cava' | 'muestra';
interface Vara { p: Punto; dice: number; olla: Punto; t: number; cae: number; viva: number }
interface Mota { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; gira: number; cual: number }
/** El dedo puesto: dónde empezó, dónde está, desde cuándo arrastra y qué lleva. */
interface Dedo { x0: number; y0: number; x: number; y: number; arrastra: number; que: 'azada' | 'vara' }

const PINTURA = { ancho: 1080, alto: 1920, horizonte: 402 };
/** Cada cosa en la lámina: x, y, ancho, alto y el punto con el que se apoya. Cien puntos son un paso. */
const COSAS = {
  hoyo: [0, 0, 280, 250, 140, 128], azada: [284, 0, 250, 215, 40, 200], vara: [538, 0, 100, 190, 50, 182],
  olla: [0, 252, 210, 190, 105, 150], bota: [214, 252, 200, 180, 100, 130], lata: [418, 252, 210, 170, 105, 105], orinal: [632, 252, 210, 170, 95, 100],
} as const;
const TERRON = [642, 0, 40] as const, MANGO = { x: 196, y: -184 }, TRASTOS: ('bota' | 'lata' | 'orinal')[] = ['bota', 'lata', 'orinal'];
/** Lo que separa un toque de un arrastre, lo que va la mano por encima del dedo y a cuánto de donde salió se arrepiente. */
const UMBRAL = 14, SUBE = 60, VUELVE = 26, TIRON = 0.2;
/** Cuándo cae cada golpe, cuándo sale lo que haya y lo que se queda a la vista, acertando y fallando. */
const GOLPES = [0.08, 0.26, 0.44], SALE = 0.52, VER = 1.3, VER_FALLO = 1.7;
/** El hoyo, en pasos. Si la olla cae dentro, sale; si no, sale otra cosa. */
const HOYO = 0.75;
/** Dos varas más juntas que esto dirían lo mismo. */
const JUNTAS = 0.4;
/** La onda se abre en un segundo hasta lo que dice la vara, se queda un momento y se apaga. */
const ABRE = 1, QUEDA = 0.4, APAGA = 0.6;

let campoPintado: HTMLImageElement, cosas: HTMLImageElement;
export async function montar(): Promise<void> {
  [campoPintado, cosas] = await laminas(urlPaisaje, urlCosas) as [HTMLImageElement, HTMLImageElement];
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const campos = crearCampos(op.semilla), jugadas: Jugada[] = [];
  const marco = montarMarco(caja, 'zahori', urlPaisaje, op, CAMPOS_QUE_CUENTAN, { suma: true });
  const { raiz, columna, letra } = marco, lienzo = document.createElement('canvas'), familia = letra.slice(letra.indexOf('px') + 3);
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!;

  // ---- Del campo a la pantalla ----

  /** `s`: escala de lo que está de pie, que en pantallas pequeñas no mengua tanto como el campo. `pie`: la fila de lo que queda. */
  let w = 1, h = 1, ppp = 1, e = 1, ox = 0, oy = 0, paso = 1, fx = 0, fy = 0, s = 1, pie = 1;
  function medir(): void {
    const mide = marco.medir();
    if (!mide) return;
    ({ w, h } = mide);
    ppp = Math.min(2.5, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    e = Math.max(w / PINTURA.ancho, h / PINTURA.alto);
    ox = (w - PINTURA.ancho * e) / 2;
    oy = (h - PINTURA.alto * e) * 0.4;
    pie = mide.pie - 14;
    const techo = Math.max(oy + e * PINTURA.horizonte, mide.techo) + 10, suelo = pie - 56;
    paso = Math.max(1, Math.min((w - 20) / ANCHO, (suelo - techo) / ALTO));
    s = Math.max(paso, 27) / 100;
    fx = (w - ANCHO * paso) / 2;
    fy = mezclar(techo, suelo - ALTO * paso, 0.6);
  }
  const X = (p: Punto) => fx + p.x * paso, Y = (p: Punto) => fy + p.y * paso;
  /** El sitio del campo que cae ahí, o null si es fuera. */
  function sitio(x: number, y: number): Punto | null {
    const p = { x: (x - fx) / paso, y: (y - fy) / paso }, q = { x: limitar(p.x, 0, ANCHO), y: limitar(p.y, 0, ALTO) };
    return distancia(p, q) < 0.6 ? q : null;
  }

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, reloj = 0, campo = 0, puntos = 0, ganado = 0;
  let quedan: Punto[] = [], varas: Vara[] = [], hoyos: (Hoyo & { trasto: typeof TRASTOS[number] | '' })[] = [], dedo: Dedo | null = null, golpe: Punto = { x: 0, y: 0 };
  /** Desde cuándo corre el reloj de esta olla. Es el del móvil: salir de la app no lo para. */
  let cero = 0, tarda = 0, acaba = 0, golpes = 0;
  /** `niega`: lo que le queda de sacudida a la azada de abajo cuando ya no hay varas. */
  let motas: Mota[] = [], sacudida = 0, niega = 0, inclina = 0, antes = 0;
  const lleva = () => Math.max(0, (Date.now() - cero) / 1000), sobran = () => VARAS[campo]! - varas.length;

  function pasar(a: Estado): void { estado = a; t = 0; }

  function plantar(p: Punto, espera = 0): void {
    // Una onda cada vez: si se vieran dos, el cruce saldría solo.
    if (campo) for (const v of varas) v.t = 99;
    varas.push({ p, dice: leer(quedan, p), olla: cercana(quedan, p), t: -espera, cae: (varas.length % 2 ? 1 : -1) * (0.05 + 0.02 * varas.length), viva: 1 });
  }
  function clavar(p: Punto): void {
    const pegada = varas.find(v => distancia(v.p, p) < JUNTAS);
    if (!sobran() || pegada) { niega = 0.5; return; }
    plantar({ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 });
    salta(p, 6, 0.6);
    suena.clavar();
  }

  function empezarCampo(): void {
    const { ollas, vara } = campos[campo]!;
    quedan = ollas; varas = []; hoyos = []; motas = []; ganado = 0;
    plantar(vara, 0.35);
    otraOlla(Date.now());
  }
  function otraOlla(cuando: number): void {
    cero = cuando;
    marco.premiar('');
    pasar('lista');
    marco.rotular(campo, puntos);
  }

  function siguiente(): void {
    // Quedarse mirando el hoyo ya enseñado también cuenta como tiempo.
    if (quedan.length) otraOlla(Math.min(Date.now(), acaba));
    else if (campo === CAMPOS_QUE_CUENTAN) { cerrar(); op.alTerminar({ puntos, jugadas }); } else { campo++; sonidos.recargar(); empezarCampo(); }
  }

  function destapar(): void {
    // Se cuenta con la jugada ya redondeada: así el recálculo da exactamente lo mismo.
    const jugada = anotar(golpe, tarda), hoyo = cavar(quedan, jugada), dentro = hoyo.lejos < HOYO, trasto = elegir(TRASTOS);
    hoyos.push({ ...hoyo, trasto: dentro ? '' : trasto });
    quedan = quedan.filter(o => o !== hoyo.olla);
    ganado += hoyo.puntos;
    if (campo) {
      jugadas.push(jugada);
      puntos = Math.min(PUNTOS_MAXIMOS, puntos + hoyo.puntos);
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    if (!quedan.length) marco.apuntar(campo, ganado);
    marco.rotular(campo, puntos);
    if (hoyo.puntos) marco.premiar(`+${hoyo.puntos}`, X(golpe), Y(golpe) - 3.2 * paso, dentro);
    if (dentro) { salta(hoyo.olla, 18, 1.1, true); suena.monedas(); sonidos.fanfarria(); } else { suena.trasto(trasto); sonidos.fallo(); }
    acaba = Date.now() + (dentro ? VER : VER_FALLO) * 1000;
    pasar('muestra');
  }

  // ---- Dedo ----

  const escuchar = new AbortController(), { signal } = escuchar;
  /** Dónde caería lo que se lleva, o null si al soltar no pasa nada: de vuelta donde salió, fuera del campo o un tirón sin querer. */
  function apunta(): Punto | null {
    if (!dedo?.arrastra || reloj - dedo.arrastra < TIRON || Math.hypot(dedo.x - dedo.x0, dedo.y - dedo.y0) < VUELVE) return null;
    return sitio(dedo.x, dedo.y - SUBE);
  }
  arrastrar(lienzo, signal, alTocar => {
    // Un toque tras el resultado pasa ya a lo siguiente.
    if (alTocar && estado === 'muestra' && t > 0.35) { siguiente(); return false; }
    return !signal.aborted && estado === 'lista';
  }, {
    deNuevas: true,
    // Quien coge una de las varas de abajo lleva una vara, no la azada.
    empezar: (x, y) => { dedo = { x0: x, y0: y, x, y, arrastra: 0, que: sobran() && y > pie - 56 && x < 22 + 24 * sobran() ? 'vara' : 'azada' }; antes = x; },
    llevar: (dx, dy, x, y) => {
      if (!dedo) return;
      dedo.x = x; dedo.y = y;
      if (!dedo.arrastra && Math.hypot(dx, dy) >= UMBRAL) dedo.arrastra = reloj || 1e-3;
    },
    acabar: suelta => {
      const d = dedo, p = d?.arrastra ? apunta() : d && sitio(d.x0, d.y0);
      dedo = null;
      if (!suelta || !p || estado !== 'lista') return;
      if (!d!.arrastra || d!.que === 'vara') { clavar(p); return; }
      golpe = p; tarda = lleva(); golpes = 0;
      pasar('cava');
    },
  });

  // ---- Avance ----

  /** Tierra o monedas que saltan. `z` es la altura, hacia quien mira. */
  function salta(p: Punto, cuantas: number, fuerza: number, oro = false): void {
    for (let i = 0; i < (calma ? cuantas / 3 : cuantas); i++) {
      const a = Math.random() * 6.28, v = (0.5 + Math.random() * 2) * fuerza;
      motas.push({ x: p.x, y: p.y, z: 0.1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: (1.5 + Math.random() * 2.5) * fuerza * (oro ? 1.6 : 1), r: oro ? 0.17 : 0.07 + Math.random() * 0.12, gira: Math.random() * 6, cual: oro ? -1 : i % 3 });
    }
  }

  function mover(dt: number): void {
    t += dt; reloj += dt;
    niega = Math.max(0, niega - dt);
    sacudida = Math.max(0, sacudida - dt * 3);
    if (dedo && dt) { inclina += (limitar((dedo.x - antes) / dt * 0.001, -0.35, 0.35) - inclina) * (1 - Math.exp(-dt * 12)); antes = dedo.x; }
    for (const v of varas) { v.t += dt; v.viva = limitar(v.viva + (quedan.includes(v.olla) || estado === 'muestra' ? 0 : -dt / 0.3), 0.3); }
    for (const m of motas) {
      m.vz -= 14 * dt;
      m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
    }
    motas = motas.filter(m => m.z > 0);
    if (estado === 'cava') {
      for (; golpes < GOLPES.length && t >= GOLPES[golpes]!; golpes++) { salta(golpe, 12, 1); suena.azada(golpes); if (!calma) sacudida = 0.7; }
      if (t >= SALE) destapar();
    } else if (estado === 'muestra' && Date.now() >= acaba) siguiente();
  }

  // ---- Dibujo ----

  function pon(cual: keyof typeof COSAS, x: number, y: number, k: number, giro = 0): void {
    const [sx, sy, sw, sh, ax, ay] = COSAS[cual];
    c.save();
    c.translate(x, y); c.rotate(giro); c.scale(k, k);
    c.drawImage(cosas, sx, sy, sw, sh, -ax, -ay, sw, sh);
    c.restore();
  }
  function cifra(texto: string, x: number, y: number, cuerpo: number): void {
    c.font = `800 ${Math.round(cuerpo)}px ${familia}`;
    c.lineWidth = cuerpo * 0.24; c.strokeStyle = TINTA; c.strokeText(texto, x, y);
    c.fillStyle = '#fff6e0'; c.fillText(texto, x, y);
  }

  /** Todos los sitios a esos pasos de la vara. */
  function corro(v: Vara, k: number, alfa: number): void {
    if (k <= 0 || alfa <= 0) return;
    c.globalAlpha = alfa;
    for (const [ancho, color] of [[6, 'rgb(112 62 40 / .45)'], [3, '#fff6e0']] as const) {
      c.beginPath(); c.arc(X(v.p), Y(v.p), v.dice * paso * k, 0, 7);
      c.lineWidth = ancho; c.strokeStyle = color; c.stroke();
    }
    c.globalAlpha = 1;
  }

  function sombra(x: number, y: number, largo: number): void {
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + largo * 0.8, y + largo * 0.28);
    c.lineCap = 'round'; c.lineWidth = 8 * s; c.strokeStyle = 'rgb(110 66 46 / .3)'; c.stroke();
  }

  function pintarVara(v: Vara): void {
    if (v.t < 0) return;
    const x = X(v.p), y = Y(v.p), vibra = !calma && v.t < 2 ? 0.24 * Math.exp(-v.t * 4.5) * Math.sin(v.t * 58) : 0, entra = calma ? 1 : Math.min(1, v.t / 0.07), a = v.cae + vibra, k = s * 0.95;
    c.globalAlpha = v.viva;
    sombra(x, y, 130 * k);
    c.beginPath(); c.ellipse(x, y, 15 * k, 8 * k, 0, 0, 7); c.fillStyle = '#6a412c'; c.fill();
    pon('vara', x, y - (1 - entra) * paso, k, a);
    c.globalAlpha = v.viva < 1 ? v.viva * 0.8 : 1;
    // El número no gira con ella: siempre derecho.
    const crece = calma ? 1 : v.t < 0.25 ? 0.6 + 0.4 * Math.min(1, v.t / 0.12) + 0.2 * Math.sin(limitar(v.t / 0.25) * 3.14) : 1;
    cifra(coma(v.dice, 1), limitar(x + Math.sin(a) * 142 * k, 22, w - 22), y - 142 * k, Math.max(23, 84 * s) * crece);
    c.globalAlpha = 1;
  }

  function terron(i: number, x: number, y: number, k: number, giro: number): void {
    c.save();
    c.translate(x, y); c.rotate(giro);
    c.drawImage(cosas, TERRON[0] + 40 * i, TERRON[1], TERRON[2], TERRON[2], -20 * k, -20 * k, 40 * k, 40 * k);
    c.restore();
  }

  /** El hoyo que se haría: si la olla queda dentro, sale. */
  function pintarMira(x: number, y: number): void {
    for (const [mas, color] of [[3, TINTA], [0, '#fff6e0']] as const) { c.beginPath(); c.arc(x, y, HOYO * paso, 0, 7); c.lineWidth = 3 + mas; c.strokeStyle = color; c.stroke(); }
    c.beginPath(); c.arc(x, y, 4, 0, 7); c.fillStyle = CORAL; c.fill(); c.lineWidth = 1.5; c.strokeStyle = TINTA; c.stroke();
  }

  /** La azada, girada por el cabo del mango: `alza` de 0, en el suelo, a 1. */
  function pintarAzada(x: number, y: number, alza: number, k = s, vuelta = false): void {
    c.save();
    c.translate(x, y); if (vuelta) c.scale(-1, 1);
    c.translate(MANGO.x * k, MANGO.y * k); c.rotate(alza * 0.95);
    pon('azada', -MANGO.x * k, -MANGO.y * k, k);
    c.restore();
  }
  function pintarMano(): void {
    if (estado === 'cava') {
      const g = GOLPES.find(a => a >= t);
      pintarAzada(X(golpe), Y(golpe), g === undefined ? limitar((t - GOLPES.at(-1)!) / 0.1) * 0.4 : limitar((g - t) / 0.1), s, golpe.x > ANCHO / 2);
    } else if (dedo?.arrastra) {
      const p = apunta(), x = p ? X(p) : dedo.x, y = p ? Y(p) : dedo.y - SUBE, k = s * (calma ? 1 : 0.6 + 0.4 * limitar((reloj - dedo.arrastra) / 0.12));
      c.globalAlpha = p ? 1 : 0.4;
      if (p && dedo.que === 'azada') pintarMira(x, y);
      if (dedo.que === 'azada') pintarAzada(x, y, 0.4 + (calma ? 0 : 0.03 * Math.sin(reloj * 3)), k, x > w / 2); else { sombra(x + 8, y + 3, 90 * k); pon('vara', x, y - 10 * k, k * 0.8, inclina); }
      c.globalAlpha = 1;
    }
  }

  function pintarHoyo(z: typeof hoyos[0], nuevo: boolean): void {
    // Lo que sale da un brinco y cae en el hoyo; en los fallos, luego se ve dónde estaba la olla.
    const sale = nuevo ? limitar(t / 0.3) : 1, brinco = calma ? 0 : Math.sin(sale * 3.14), tarde = nuevo && !calma ? limitar((t - 0.3) / 0.25) : 1;
    c.globalAlpha = nuevo ? 1 : 0.5;
    if (z.trasto) {
      if (tarde) {
        const x = X(z.p), y = Y(z.p), largo = distancia(z.p, z.olla) * paso, a = Math.atan2(z.olla.y - z.p.y, z.olla.x - z.p.x);
        c.lineCap = 'round';
        for (const [ancho, color] of [[8, TINTA], [5, '#fff6e0']] as const) {
          c.setLineDash([0.1, 11]); c.lineWidth = ancho; c.strokeStyle = color;
          c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * largo * tarde, y + Math.sin(a) * largo * tarde); c.stroke();
        }
        c.setLineDash([]);
        pon('olla', X(z.olla), Y(z.olla) + 10 * s, s * tarde);
      }
      pon(z.trasto, X(z.p), Y(z.p) - brinco * 1.5 * paso, s * 0.75 * (0.5 + 0.5 * sale + 0.3 * brinco), (calma ? 0 : (sale - 1) * 5) + 0.12);
    } else pon('olla', X(z.olla), Y(z.olla) - brinco * 0.9 * paso, s * (0.4 + 0.75 * sale + 0.35 * brinco));
    c.globalAlpha = 1;
  }

  /** Abajo, lo que queda: a un lado las varas, al otro las azadas. Y lo que vale la olla, cuando ya no vale entera. */
  function pintarQueda(): void {
    const lista = estado === 'lista', enMano = dedo?.arrastra ? dedo.que : estado === 'cava' ? 'azada' : '', vale = Math.round(valorEn(lista ? lleva() : tarda)), no = calma ? 0 : Math.sin(niega * 40) * niega * 10;
    for (let i = 0; i < sobran() - (enMano === 'vara' ? 1 : 0); i++) pon('vara', 24 + 24 * i, pie, 0.24, i % 2 ? 0.06 : -0.05);
    const cuantas = quedan.length - (enMano === 'azada' ? 1 : 0);
    for (let i = 0; i < cuantas; i++) pintarAzada(w - 62 - 40 * i + no, pie, 0, 0.21);
    if (vale < VALOR && estado !== 'muestra') cifra(String(vale), w / 2, pie - 18, 26);
  }

  function pintar(): void {
    const tiembla = sacudida ** 2 * 5, ultimo = hoyos.at(-1), muestra = estado === 'muestra';
    c.setTransform(ppp, 0, 0, ppp, Math.sin(reloj * 71) * tiembla * ppp, Math.cos(reloj * 83) * tiembla * ppp);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    // Unos puntos de más por cada lado, para que la sacudida no enseñe el borde.
    c.drawImage(campoPintado, ox - 4, oy - 4, PINTURA.ancho * e + 8, PINTURA.alto * e + 8);
    // El campo, algo más claro: de ahí no sale ninguna olla.
    c.save();
    c.beginPath(); c.roundRect(fx, fy, ANCHO * paso, ALTO * paso, 16); c.fillStyle = 'rgb(255 240 208 / .3)'; c.fill(); c.lineWidth = 2; c.strokeStyle = 'rgb(150 92 60 / .35)'; c.stroke(); c.clip();
    // En la prueba los corros se quedan. Al destapar una olla vuelven los de las varas que hablaban de ella.
    for (const v of varas) {
      const abre = calma ? 1 : 1 - (1 - limitar(v.t / ABRE)) ** 3, apaga = 1 - (v.t - ABRE - QUEDA) / APAGA, de = muestra && v.olla === ultimo!.olla ? limitar((t - 0.15) / 0.25) * 0.9 : 0;
      corro(v, v.t < 0 ? 0 : abre, Math.max(limitar(apaga, campo || v.viva < 1 ? 0 : 0.6), de));
    }
    c.restore();
    for (const z of hoyos) { c.globalAlpha = muestra && z === ultimo ? 1 : 0.5; pon('hoyo', X(z.p), Y(z.p), paso / 100); c.globalAlpha = 1; }
    if (estado === 'cava' && golpes) pon('hoyo', X(golpe), Y(golpe), paso / 100 * (0.4 + golpes * 0.2));
    // Lo que está de pie, de atrás hacia delante; lo recién sacado, por delante de todo.
    const piezas = [
      ...varas.map(v => ({ y: v.p.y, pinta: () => pintarVara(v) })),
      ...hoyos.map(z => { const nuevo = muestra && z === ultimo; return { y: nuevo ? ALTO + 1 : z.olla.y, pinta: () => pintarHoyo(z, nuevo) }; }),
    ];
    for (const z of piezas.sort((a, b) => a.y - b.y)) z.pinta();
    pintarQueda();
    pintarMano();
    for (const m of motas) {
      const x = X(m), y = Y(m) - m.z * paso, r = m.r * paso * (1 + m.z * 0.3);
      if (m.cual >= 0) { terron(m.cual, x, y, r / 14, m.gira + reloj * 5); continue; }
      c.beginPath(); c.ellipse(x, y, r, r * (0.35 + 0.65 * Math.abs(Math.sin(m.gira + reloj * 9))), 0.3, 0, 7); c.fillStyle = '#f2c14c'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = TINTA; c.stroke();
    }
    marco.guiar(campo || estado !== 'lista' ? null : guia(), true);
  }

  /** En la prueba, la mano clava donde los corros se cruzan bien y luego lleva la azada al cruce. */
  function guia(): Guia {
    const p = varas[0]!.p, olla = quedan[0]!;
    if (!sobran()) return { de: [w - 40, pie - 14], a: [X(olla), Y(olla) + SUBE], frase: 'Arrastra la azada al cruce' };
    const buenos: Punto[] = [{ x: p.x < 6 ? 10 : 2, y: p.y }, { x: p.x, y: p.y < 8 ? 14 : 2 }, { x: 6, y: 8 }], q = buenos.find(b => varas.every(v => distancia(v.p, b) >= 3)) ?? buenos[2]!;
    return { de: [X(q), Y(q)], frase: 'Toca para clavar una vara' };
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchar.abort();
    raiz.remove();
  }

  medir();
  mide.observe(caja);
  empezarCampo();
  animar(signal, dt => {
    mover(dt);
    if (!signal.aborted) pintar();
  });
  return { cerrar };
}
