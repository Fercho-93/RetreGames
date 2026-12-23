import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { CORAL, TINTA, animar, arrastrar, calma, coma, crear, elegir, laminas, limitar, mezclar, montarEscena, montarTablero, poner } from '../../nucleo/escena.ts';
import { sonidos } from '../../nucleo/sonido.ts';
import urlCosas from './arte/cosas.webp';
import urlPaisaje from './arte/paisaje.webp';
import './estilo.css';
import {
  ALTO, ANCHO, CAMPOS_QUE_CUENTAN, PUNTOS_MAXIMOS, SALIDA, VARAS,
  anotar, cavar, cercana, crearCampos, distancia, leer, valorEn,
  type Hoyo, type Jugada, type Punto,
} from './reglas.ts';
import { suena } from './sonidos.ts';

// Arrastrar lleva la vara, un botón la clava y otro, mantenido, cava. El campo se ve desde arriba y un paso mide lo mismo en todas direcciones:
// los corros, la cuerda, el hoyo y las cuentas usan la misma escala.

type Estado = 'lista' | 'alza' | 'cava' | 'muestra';
interface Vara { p: Punto; dice: number; olla: Punto; t: number; cae: number }
interface Mota { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; gira: number; cual: number }

const PINTURA = { ancho: 1080, alto: 1920, horizonte: 402 };
/** Cada cosa en la lámina: x, y, ancho, alto y el punto con el que se apoya. Cien puntos son un paso. */
const COSAS = {
  cuerda: [0, 0, 1100, 78, 50, 40], hoyo: [0, 80, 280, 250, 140, 128], azada: [284, 80, 250, 215, 40, 200], vara: [538, 80, 100, 190, 50, 182], tabla: [642, 80, 150, 90, 75, 45],
  olla: [0, 332, 210, 190, 105, 150], bota: [214, 332, 200, 180, 100, 130], lata: [418, 332, 210, 170, 105, 105], orinal: [632, 332, 210, 170, 95, 100],
} as const;
const TERRON = [796, 80, 40] as const, MANGO = { x: 196, y: -184 };
/** Lo que hay que mantener el botón, y cuándo da cada azadonazo. */
const MANTENER = 0.5, GOLPES = [0.12, 0.42, 0.72], SALE = 0.86;
/** Lo que se queda a la vista un hoyo acertado y uno fallado. */
const VER = 2.6, VER_FALLO = 3.6;
/** El hoyo, en pasos. Si la olla cae dentro, sale; si no, sale otra cosa. */
const HOYO = 0.75;
/** Dos varas más juntas que esto dirían lo mismo. */
const JUNTAS = 0.4;
/** Pasos que se dejan encima del campo, para las tablillas, y debajo, para la cuerda. */
const ENCIMA = 0.8, DEBAJO = 0.9;
const TRASTOS: ['bota' | 'lata' | 'orinal', string[]][] = [
  ['bota', ['Una bota. La izquierda.', 'Una bota con vistas.']],
  ['lata', ['Una lata de sardinas. Sin sardinas.', 'Una lata. Caducó en el 74.']],
  ['orinal', ['Un orinal. Con solera.', 'El orinal de la abuela.']],
];

let campoPintado: HTMLImageElement, cosas: HTMLImageElement;
export async function montar(): Promise<void> {
  [[campoPintado, cosas]] = await Promise.all([laminas(urlPaisaje, urlCosas) as Promise<[HTMLImageElement, HTMLImageElement]>, montarEscena()]);
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const campos = crearCampos(op.semilla), jugadas: Jugada[] = [];
  const tablero = montarTablero(caja, 'zahori', urlPaisaje, op, CAMPOS_QUE_CUENTAN, ['', ''], true);
  const { raiz, columna, premio, ayuda, letra } = tablero, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  for (const n of [tablero.datos, tablero.punteria, tablero.globo]) n.remove();
  const c = lienzo.getContext('2d', { alpha: false })!, familia = letra.slice(letra.indexOf('px') + 3);
  const arriba = columna.querySelector<HTMLElement>('.arriba')!, pista = ayuda.parentElement!, botones = crear('botones', columna);
  function boton(clase: string, rotulo: string) {
    const b = crear(`boton ${clase}`, botones, 'button') as HTMLButtonElement;
    b.type = 'button';
    const avance = crear('avance', b);
    crear('', b, 'span').textContent = rotulo;
    return { b, avance, dato: crear('', b, 'span') };
  }
  const clavar = boton('', 'Medir'), azada = boton('principal', 'Cavar');

  // ---- Del campo a la pantalla ----

  let w = 1, h = 1, ppp = 1, e = 1, ox = 0, oy = 0, paso = 1, fx = 0, fy = 0;
  /** Escala de lo que está de pie: en pantallas pequeñas no mengua tanto como el campo. */
  let s = 1, encima = false;
  function medir(): void {
    const mide = tablero.medir();
    if (!mide) return;
    ({ w, h } = mide);
    ppp = Math.min(2.5, devicePixelRatio || 1);
    lienzo.width = Math.round(w * ppp);
    lienzo.height = Math.round(h * ppp);
    e = Math.max(w / PINTURA.ancho, h / PINTURA.alto);
    ox = (w - PINTURA.ancho * e) / 2;
    oy = (h - PINTURA.alto * e) * 0.4;
    // Entre el horizonte, o el marcador si baja más, y los botones.
    const marcador = arriba.offsetTop + arriba.offsetHeight, techo = Math.max(oy + e * PINTURA.horizonte, marcador) + 8, suelo = botones.offsetTop - 6, alto = ENCIMA + ALTO + DEBAJO;
    paso = Math.max(1, Math.min((w - 20) / ANCHO, (suelo - techo) / alto));
    s = Math.max(paso, 26) / 100;
    fx = (w - ANCHO * paso) / 2;
    fy = mezclar(techo, suelo - alto * paso, 0.4) + ENCIMA * paso;
    // El papel va en el cielo. Si no cabe, en el sitio de la marca a batir: nunca delante de las tablillas.
    encima = !!op.marca && techo - marcador < 50;
    pista.style.top = `${marcador + (encima ? -36 : 8)}px`;
  }
  const X = (p: Punto) => fx + p.x * paso, Y = (p: Punto) => fy + p.y * paso;

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, reloj = 0, campo = 0, puntos = 0, ganado = 0;
  let quedan: Punto[] = [], varas: Vara[] = [], hoyos: (Hoyo & { trasto: typeof TRASTOS[0][0] | '' })[] = [], frase = '';
  /** Dónde está la vara de la mano. */
  let mano: Punto = SALIDA, desde: Punto = SALIDA, sigue = false, movida = false, recien = false, aviso = 0;
  /** Desde cuándo corre el reloj de esta olla. Es el del móvil: salir de la app no lo para. */
  let cero = 0, tarda = 0, acaba = 0, golpes = 0;
  let motas: Mota[] = [], sacudida = 0, antes = SALIDA.x, inclina = 0;
  const lleva = () => Math.max(0, (Date.now() - cero) / 1000);
  const sobran = () => VARAS[campo]! - varas.length, libre = () => varas.every(v => distancia(v.p, mano) >= JUNTAS);

  // El dedo que siga puesto al cambiar de estado cuenta desde donde esté al volver.
  function pasar(a: Estado): void { estado = a; t = 0; if (a !== 'lista') sigue = true; }

  function plantar(p: Punto): void {
    varas.push({ p, dice: leer(quedan, p), olla: cercana(quedan, p), t: calma ? 9 : 0, cae: (varas.length % 2 ? 1 : -1) * (0.05 + 0.02 * varas.length) });
  }

  function empezarCampo(): void {
    const { ollas, vara } = campos[campo]!;
    quedan = ollas; varas = []; hoyos = []; motas = []; ganado = 0;
    mano = SALIDA;
    antes = mano.x;
    movida = recien = false;
    sigue = true;
    plantar(vara);
    otraOlla(Date.now());
  }
  function otraOlla(cuando: number): void {
    cero = cuando;
    aviso = 0;
    premio.classList.remove('ver');
    pasar('lista');
    tablero.rotular(campo, puntos);
  }

  function siguiente(): void {
    // Quedarse mirando el hoyo ya enseñado también cuenta como tiempo.
    if (quedan.length) otraOlla(Math.min(Date.now(), acaba));
    else if (campo === CAMPOS_QUE_CUENTAN) { cerrar(); op.alTerminar({ puntos, jugadas }); } else { campo++; sonidos.recargar(); empezarCampo(); }
  }

  function destapar(): void {
    // Se cuenta con la jugada ya redondeada: así el recálculo da exactamente lo mismo.
    const jugada = anotar(mano, tarda), hoyo = cavar(quedan, jugada), dentro = hoyo.lejos < HOYO, [trasto, frases] = elegir(TRASTOS);
    hoyos.push({ ...hoyo, trasto: dentro ? '' : trasto });
    quedan = quedan.filter(o => o !== hoyo.olla);
    ganado += hoyo.puntos;
    if (campo) {
      jugadas.push(jugada);
      puntos = Math.min(PUNTOS_MAXIMOS, puntos + hoyo.puntos);
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    if (!quedan.length) tablero.apuntar(campo, ganado);
    tablero.rotular(campo, puntos);
    frase = dentro ? (hoyo.lejos < 0.25 ? '¡De lleno! Pagas tú.' : '¡Rico! Pagas tú.') : `${elegir(frases)}\nA ${coma(hoyo.lejos, 1)} pasos de ser rico`;
    if (hoyo.puntos) {
      premio.textContent = `+${hoyo.puntos}`;
      premio.classList.toggle('oro', dentro);
      premio.classList.add('ver');
      premio.style.left = `${limitar(X(mano), 60, w - 60)}px`;
      premio.style.top = `${Math.max(Y(mano) - 2.6 * paso, fy + 40)}px`;
    }
    if (dentro) { salta(hoyo.olla, 18, 1.1, true); suena.monedas(); sonidos.fanfarria(); } else { suena.trasto(trasto); sonidos.fallo(); }
    acaba = Date.now() + (dentro ? VER : VER_FALLO) * 1000;
    pasar('muestra');
  }

  // ---- Dedos ----

  const escuchar = new AbortController(), { signal } = escuchar;
  /** Dónde estaba antes de cada cambio. El dedo rueda un poco al levantarse: si apenas ha movido, vale lo de antes. */
  let huella: { t: number; p: Punto }[] = [];
  arrastrar(lienzo, signal, alTocar => {
    // Un toque con el hoyo ya enseñado pasa a lo siguiente.
    if (alTocar && estado === 'muestra' && t > 0.9) siguiente();
    return estado === 'lista' && !signal.aborted;
  }, {
    empezar: () => { desde = mano; sigue = false; },
    llevar: (dx, dy) => {
      if (sigue) { desde = { x: mano.x - dx / paso, y: mano.y - dy / paso }; sigue = false; }
      huella = [...huella.filter(o => o.t > performance.now() - 200), { t: performance.now(), p: mano }];
      mano = { x: limitar(desde.x + dx / paso, 0, ANCHO), y: limitar(desde.y + dy / paso, 0, ALTO) };
      recien = false;
      if (Math.hypot(dx, dy) > 24) movida = true;
    },
    acabar: () => {
      const previa = huella.find(o => o.t > performance.now() - 70);
      if (previa && estado === 'lista' && distancia(previa.p, mano) * paso < 3) mano = previa.p;
      huella = [];
    },
  });
  clavar.b.addEventListener('pointerdown', () => {
    if (estado !== 'lista' || !sobran() || !libre()) return;
    plantar({ x: Math.round(mano.x * 100) / 100, y: Math.round(mano.y * 100) / 100 });
    if (!calma) sacudida = 0.5;
    salta(mano, 6, 0.6);
    recien = true;
    suena.clavar();
  }, { signal });
  arrastrar(azada.b, signal, alTocar => !alTocar || estado === 'lista', {
    empezar: () => { tarda = lleva(); pasar('alza'); },
    llevar: () => { /* se cava donde estaba la vara */ },
    acabar: () => { if (estado === 'alza') { pasar('lista'); aviso = 1.6; } },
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
    aviso = Math.max(0, aviso - dt);
    sacudida = Math.max(0, sacudida - dt * 3);
    if (dt) inclina += (limitar((mano.x - antes) / dt * 0.03, -0.35, 0.35) - inclina) * (1 - Math.exp(-dt * 12));
    antes = mano.x;
    for (const v of varas) v.t += dt;
    for (const m of motas) {
      m.vz -= 14 * dt;
      m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
    }
    motas = motas.filter(m => m.z > 0);
    if (estado === 'alza' && t >= MANTENER) { golpes = 0; pasar('cava'); }
    if (estado === 'cava') {
      for (; golpes < GOLPES.length && t >= GOLPES[golpes]!; golpes++) { salta(mano, 14, 1); suena.azada(golpes); if (!calma) sacudida = 0.8; }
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

  /** El corro de una vara, como un surco en la tierra: todos los sitios a esos pasos. */
  function corro(v: Vara, k: number, alfa: number): void {
    if (k <= 0) return;
    for (const [baja, ancho, color] of [[1.4, 3, '255 240 208'], [0, 2.6, '112 62 40']] as const) {
      c.beginPath(); c.arc(X(v.p), Y(v.p) + baja, v.dice * paso, -1.57, -1.57 + 6.283 * k);
      c.lineWidth = ancho; c.strokeStyle = `rgb(${color} / ${alfa})`; c.stroke();
    }
  }

  function sombra(x: number, y: number, largo: number): void {
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + largo * 0.8, y + largo * 0.28);
    c.lineCap = 'round'; c.lineWidth = 8 * s; c.strokeStyle = 'rgb(110 66 46 / .3)'; c.stroke();
  }

  function pintarVara(v: Vara): void {
    const x = X(v.p), y = Y(v.p), vibra = v.t < 2 ? 0.24 * Math.exp(-v.t * 4.5) * Math.sin(v.t * 58) : 0, entra = Math.min(1, v.t / 0.07);
    sombra(x, y, 130 * s);
    c.beginPath(); c.ellipse(x, y, 15 * s, 8 * s, 0, 0, 7); c.fillStyle = '#6a412c'; c.fill();
    pon('vara', x, y - (1 - entra) * paso, s, v.cae + vibra);
    for (const [i, dx, dy] of [[0, -11, 3], [2, 8, 5]] as const) terron(i, x + dx * s, y + dy * s, 0.5 * s, 0);
    // La tablilla va clavada donde se abre la horquilla y no gira con ella: el número siempre derecho.
    const a = v.cae + vibra, crece = calma ? 1 : v.t < 0.25 ? 0.6 + 0.4 * Math.min(1, v.t / 0.12) + 0.15 * Math.sin(limitar(v.t / 0.25) * 3.14) : 1;
    c.save();
    c.translate(x + Math.sin(a) * 112 * s, y - Math.cos(a) * 112 * s - (1 - entra) * paso);
    c.rotate(vibra * 0.4); c.scale(crece, crece);
    pon('tabla', 0, 0, s);
    c.font = `800 ${Math.round(58 * s)}px ${familia}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = TINTA;
    c.fillText(coma(v.dice, 1), 0, 2 * s);
    c.restore();
  }

  function terron(i: number, x: number, y: number, k: number, giro: number): void {
    c.save();
    c.translate(x, y); c.rotate(giro);
    c.drawImage(cosas, TERRON[0] + 40 * i, TERRON[1], TERRON[2], TERRON[2], -20 * k, -20 * k, 40 * k, 40 * k);
    c.restore();
  }

  function pintarMira(): void {
    const x = X(mano), y = Y(mano), r = 0.3 * paso;
    c.lineCap = 'round';
    for (const [ancho, color] of [[5, 'rgb(74 56 44 / .6)'], [2.6, '#fff6e0']] as const) {
      c.lineWidth = ancho; c.strokeStyle = color;
      c.beginPath(); c.arc(x, y, r, 0, 7);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { c.moveTo(x + a * r * 1.5, y + b * r * 1.5); c.lineTo(x + a * r * 0.7, y + b * r * 0.7); }
      c.stroke();
    }
    c.beginPath(); c.arc(x, y, 2.4, 0, 7); c.fillStyle = CORAL; c.fill();
    if (estado === 'alza') { c.beginPath(); c.arc(x, y, r * 2, -1.57, -1.57 + 6.283 * limitar(t / MANTENER)); c.lineWidth = 5; c.strokeStyle = CORAL; c.stroke(); }
  }

  /** Lo que se lleva en la mano: la vara mientras queden, y si no, la azada. */
  function pintarMano(): void {
    const x = X(mano), y = Y(mano), mece = calma || estado !== 'lista' ? 0 : Math.sin(reloj * 2.6);
    if (estado === 'lista' && sobran()) {
      const alto = (34 + 4 * mece) * s;
      sombra(x + alto * 0.8, y + alto * 0.28, 110 * s);
      return pon('vara', x, y - alto, s, inclina + 0.03 * mece);
    }
    // Sube mientras se mantiene y cae en cada golpe, girando por el cabo del mango.
    let alza = 0.35 + 0.03 * mece;
    if (estado === 'alza') alza = mezclar(0.35, 1, Math.sin(limitar(t / MANTENER) * 1.57));
    if (estado === 'cava') { const g = GOLPES.find(a => a >= t); alza = g === undefined ? limitar((t - GOLPES.at(-1)!) / 0.14) * 0.4 : limitar((g - t) / 0.1); }
    c.save();
    c.translate(x, y); if (mano.x > ANCHO / 2) c.scale(-1, 1);
    c.translate(MANGO.x * s, MANGO.y * s); c.rotate(alza * 0.95);
    pon('azada', -MANGO.x * s, -MANGO.y * s, s);
    c.restore();
  }

  function pintarHoyo(z: typeof hoyos[0], nuevo: boolean): void {
    // Lo que sale da un brinco y cae en el hoyo.
    const sale = nuevo ? limitar(t / 0.42) : 1, brinco = Math.sin(sale * 3.14), tarde = nuevo && !calma ? limitar((t - 0.8) / 0.3) : 1;
    if (z.trasto) {
      if (tarde) {
        const x = X(z.p), y = Y(z.p), largo = distancia(z.p, z.olla) * paso, a = Math.atan2(z.olla.y - z.p.y, z.olla.x - z.p.x);
        pon('hoyo', X(z.olla), Y(z.olla), paso / 100 * 0.72 * tarde);
        c.lineCap = 'round';
        for (const [ancho, color] of [[7, 'rgb(74 56 44 / .7)'], [4, '#ffd9a8']] as const) {
          c.setLineDash([0.1, 10]); c.lineWidth = ancho; c.strokeStyle = color;
          c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * largo * tarde, y + Math.sin(a) * largo * tarde); c.stroke();
        }
        c.setLineDash([]);
        pon('olla', X(z.olla), Y(z.olla), s * 0.85 * tarde);
      }
      pon(z.trasto, X(z.p), Y(z.p) - brinco * 1.5 * paso, s * 0.8 * (0.5 + 0.5 * sale + 0.3 * brinco), (calma ? 0 : (sale - 1) * 5) + 0.12);
    } else pon('olla', X(z.olla), Y(z.olla) - brinco * 0.9 * paso, s * (0.4 + 0.6 * sale + 0.35 * brinco));
  }

  function pintar(): void {
    const tiembla = sacudida ** 2 * 5;
    c.setTransform(ppp, 0, 0, ppp, Math.sin(reloj * 71) * tiembla * ppp, Math.cos(reloj * 83) * tiembla * ppp);
    // Unos puntos de más por cada lado, para que la sacudida no enseñe el borde.
    c.drawImage(campoPintado, ox - 4, oy - 4, PINTURA.ancho * e + 8, PINTURA.alto * e + 8);
    pon('cuerda', X({ x: (ANCHO - 10) / 2, y: 0 }), Y({ x: 0, y: ALTO + 0.3 }), paso / 100);
    const ultimo = hoyos.at(-1), muestra = estado === 'muestra', lista = estado === 'lista';
    c.save();
    c.beginPath(); c.rect(0, oy + e * PINTURA.horizonte + 6, w, h); c.clip();
    // En la prueba los corros se ven; en los que cuentan, al destapar la olla, y solo los de las varas que hablaban de ella.
    varas.forEach((v, i) => {
      const k = !campo ? limitar(v.t / 0.6) : muestra && v.olla === ultimo!.olla ? limitar((t - 0.5 - i * 0.12) / 0.5) : 0;
      corro(v, calma ? Math.ceil(k) : 1 - (1 - k) ** 3, campo ? 0.95 : 0.75);
    });
    c.restore();
    c.font = `800 12px ${familia}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#6a3f2b'; c.lineWidth = 4; c.strokeStyle = 'rgb(232 190 148 / .9)'; c.lineJoin = 'round';
    for (const escribe of ['strokeText', 'fillText'] as const) c[escribe]('10 pasos', X({ x: ANCHO / 2, y: 0 }), Y({ x: 0, y: ALTO + 0.3 }) + Math.max(12, 0.42 * paso));
    for (const z of hoyos) pon('hoyo', X(z.p), Y(z.p), paso / 100);
    if (estado === 'cava' && golpes) pon('hoyo', X(mano), Y(mano), paso / 100 * (0.4 + golpes * 0.2));
    if (lista && !recien || estado === 'alza') pintarMira();
    // Lo que está de pie, de atrás hacia delante.
    const piezas = [
      ...varas.map(v => ({ y: v.p.y, pinta: () => pintarVara(v) })),
      // Lo recién sacado, por delante de todo: aunque se cave al pie de una vara.
      ...hoyos.map(z => { const nuevo = muestra && z === ultimo; return { y: nuevo ? ALTO : z.olla.y, pinta: () => pintarHoyo(z, nuevo) }; }),
    ];
    for (const z of piezas.sort((a, b) => a.y - b.y)) z.pinta();
    // Recién clavada, no vuelve a la mano hasta que se mueve: taparía el número.
    if (!muestra && !(lista && recien)) pintarMano();
    for (const m of motas) {
      const x = X(m), y = Y(m) - m.z * paso, r = m.r * paso * (1 + m.z * 0.3);
      if (m.cual >= 0) { terron(m.cual, x, y, r / 14, m.gira + reloj * 5); continue; }
      c.beginPath(); c.ellipse(x, y, r, r * (0.35 + 0.65 * Math.abs(Math.sin(m.gira + reloj * 9))), 0.3, 0, 7); c.fillStyle = '#f2c14c'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = TINTA; c.stroke();
    }

    columna.classList.toggle('mandos', lista || estado === 'alza');
    columna.classList.toggle('ensena', !campo && lista);
    columna.classList.toggle('apuntado', movida);
    clavar.b.disabled = !lista || !sobran() || !libre();
    poner(clavar.dato, sobran() === 1 ? 'queda 1' : sobran() ? `quedan ${sobran()}` : 'no quedan');
    poner(azada.dato, `vale ${Math.round(valorEn(lista ? lleva() : tarda))}`);
    azada.avance.style.transform = `scaleX(${estado === 'alza' ? limitar(t / MANTENER) : 0})`;
    poner(ayuda, muestra ? (t > 0.15 ? frase : '') : estado === 'cava' ? '' : aviso ? 'Mantén pulsado para cavar' : guia());
    columna.classList.toggle('tapa', encima && !!ayuda.textContent);
  }

  /** Qué hacer ahora. En la prueba, paso a paso; luego, solo lo que cambia. */
  function guia(): string {
    if (!campo) {
      if (varas.length === 1) return movida ? 'Pulsa «Medir» donde quieras' : `Esa vara dice que la olla\nestá a ${coma(varas[0]!.dice, 1)} pasos`;
      return sobran() ? '¿En cuál de los dos cruces? Mide otra vez' : 'Ve al cruce y mantén pulsado «Cavar»';
    }
    if (lleva() > 5) return '';
    return hoyos.length ? 'Queda la otra olla' : quedan.length > 1 ? 'Dos ollas: cada vara\ndice la más cercana' : campo === 1 ? 'Ahora sin corros: a ojo de zahorí' : '';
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
