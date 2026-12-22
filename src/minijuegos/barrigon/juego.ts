import type { Minijuego, OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { sonidos } from '../../nucleo/sonido.ts';
import {
  ALTO, ANCHO, BARRA, PANEL_ALTO,
  arco, barraFuerza, barrigon, desatascador, estela, fondo, globo, guia, inclinometro, proyectar, rosaViento, rotulo, ventolera, vistaLateral,
  type Cara,
} from './dibujo.ts';
import {
  BARRIGA_ALTO, DISPAROS, FUERZA_MINIMA, GIRO_MAXIMO, INCLINACION_MAXIMA, MS_POR_DISPARO, PASO, PUNTOS_MAXIMOS, TANDAS, TIROS_POR_TANDA,
  VELOCIDAD_MAXIMA, avanzar, crearTandas, lanzar, posicionBarriga, simular, tandaDe, temblor,
  type Estado, type Impacto, type Jugada, type Punto, type Tipo, type Vuelo,
} from './reglas.ts';

const MS_RESULTADO = 2000;
const MS_AVISO = 1500;
/** Tensar cuesta: como mucho, esta parte de la fuerza por segundo. */
const RITMO_TENSAR = 1.6;
const MS_MINIMO_TENSO = 200;
/** Grados por punto de pantalla al apuntar. */
const GIRO_POR_PUNTO = 0.06;
const INCLINACION_POR_PUNTO = 0.08;
const SEGUNDOS_GUIA = 0.16;

const FRASES: Record<Tipo, string[]> = {
  ombligo: ['¡El ombligo no!', '¡Me has desatascado!', '¡Por ahí nací yo!'],
  barriga: ['¡Uf, la lasaña!', '¡Que estoy digiriendo!', '¡Eso es músculo!', '¡Ay, mi flotador!', '¡Je, cosquillas!'],
  rebote: ['¡Boing! ¿Eso es todo?', '¡Rebota, rebota!', '¡Tira con ganas!'],
  cara: ['¡La cara no, que como de ella!', '¡Eh, el bigote!'],
  cuerpo: ['¡Ahí no hay diana!', '¡Apunta a lo gordo!'],
  pared: ['¡Pero si soy enorme!', '¿A qué apuntas?', '¡Los azulejos no!'],
  suelo: ['¡Ni con esta barriga!', '¡Mi abuela tira mejor!', '¡Friega, ya que estás!'],
  tarde: ['¡Que se me enfría la ducha!', '¿Te has dormido?'],
};

const metros = (n: number) => `${Math.abs(n).toFixed(1).replace('.', ',')} m`;

/** Qué ha pasado con el tiro, para poder corregir el siguiente. */
function explicar({ tipo, puntos, dx, dy, corto }: Impacto): string {
  if (tipo === 'ombligo') return `¡OMBLIGO! +${puntos}`;
  if (tipo === 'rebote') return `REBOTE +${puntos}`;
  if (puntos) return `+${puntos}`;
  if (tipo === 'tarde') return '¡TARDE!';
  if (tipo === 'cara') return '¡EN LA CARA!';
  if (corto) return `CORTO por ${metros(corto)}`;
  if (Math.abs(dy) >= Math.abs(dx)) return `${dy > 0 ? 'ALTO' : 'BAJO'} por ${metros(dy)}`;
  return `${metros(dx)} a la ${dx > 0 ? 'DERECHA' : 'IZQUIERDA'}`;
}

function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const lienzo = document.createElement('canvas');
  lienzo.className = 'lienzo';
  caja.append(lienzo);
  const c = lienzo.getContext('2d')!;
  const decorado = document.createElement('canvas');
  const tandas = crearTandas(op.semilla);
  const jugadas: Jugada[] = [];
  const enBarriga: { p: Punto; d: Punto }[] = [];
  let enSala: { p: Punto; d: Punto }[] = [];

  let escala = 1, margenX = 0, margenY = 0;
  let fase: 'apuntar' | 'volar' | 'resultado' = 'apuntar';
  let turno = 0, puntos = 0;
  // La cuenta empieza cuando se quita el aviso de la tanda.
  let inicio = performance.now() + MS_AVISO, salida = 0, cambio = 0, antes = performance.now();
  let vuelo: Vuelo | null = null;
  let frase = '';
  // La puntería se conserva entre tiros: así se corrige en vez de empezar de cero.
  let giro = 0, inclinacion = 2;
  let tension = 0, desdeTenso = 0;
  let punteria: { id: number; x: number; y: number } | null = null;
  let cuerda: { id: number; y: number; pide: number } | null = null;
  let anterior: { inclinacion: number; tension: number; camino: Estado[] } | null = null;
  let cuadro = 0, cerrada = false;

  const medir = () => {
    const { width, height } = caja.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 3);
    lienzo.width = decorado.width = Math.round(width * dpr);
    lienzo.height = decorado.height = Math.round(height * dpr);
    escala = Math.min(width / ANCHO, height / ALTO) || 1;
    margenX = (width / escala - ANCHO) / 2;
    margenY = (height / escala - ALTO) / 2;
    const d = decorado.getContext('2d')!;
    for (const capa of [c, d]) capa.setTransform(escala * dpr, 0, 0, escala * dpr, margenX * escala * dpr, margenY * escala * dpr);
    fondo(d, margenX, margenY);
  };
  const observador = new ResizeObserver(medir);
  observador.observe(caja);
  medir();

  const cerrar = () => {
    cerrada = true;
    cancelAnimationFrame(cuadro);
    observador.disconnect();
    lienzo.remove();
  };

  const disparar = (ahora: number, tarde = false) => {
    const jugada: Jugada = [
      tarde ? MS_POR_DISPARO : Math.min(MS_POR_DISPARO - 1, Math.max(0, Math.round(ahora - inicio))),
      Math.round(giro * 100), Math.round(inclinacion * 100), Math.round(tension * 1000), Math.round(ahora - desdeTenso),
    ];
    jugadas.push(jugada);
    vuelo = simular(tandas[tandaDe(turno)]!, jugada);
    puntos += vuelo.impacto.puntos;
    punteria = cuerda = null;
    salida = ahora;
    // Se apunta al soltar: cerrar la app durante el vuelo no borra el tiro.
    op.alAvanzar({ puntos, jugadas });
    if (tarde) aterrizar();
    else { fase = 'volar'; sonidos.disparo(); }
  };

  const aterrizar = () => {
    const { tipo } = vuelo!.impacto;
    fase = 'resultado';
    cambio = performance.now();
    const lista = FRASES[tipo];
    frase = lista[Math.floor(Math.random() * lista.length)]!;
    if (tipo === 'tarde') sonidos.pedo();
    else if (tipo === 'rebote' || tipo === 'cuerpo') sonidos.rebote();
    else if (vuelo!.pegado) sonidos.ventosa();
    if (tipo === 'ombligo') sonidos.ombligo();
    if (tipo === 'pared' || tipo === 'suelo') sonidos.fallo();
  };

  /** Dirección del desatascador: la de su velocidad; tras rebotar, cae dando vueltas. */
  const rumbo = (camino: Estado[], i: number): Punto => {
    const choque = Math.min(camino.length - 1, Math.round(vuelo!.impacto.t / PASO) - 1);
    const { v } = camino[Math.max(0, Math.min(i, choque))]!;
    const n = Math.hypot(v.x, v.y, v.z) || 1;
    if (i <= choque || vuelo!.pegado) return { x: v.x / n, y: v.y / n, z: v.z / n };
    if (i >= camino.length - 1) return { x: 0.8, y: 0, z: 0.6 };
    const a = Math.atan2(v.y, v.z) + (i - choque) * PASO * 8;
    return { x: v.x / n, y: Math.sin(a), z: Math.cos(a) };
  };

  const siguiente = () => {
    const { camino, pegado } = vuelo!;
    const jugada = jugadas[turno]!;
    if (camino.length) {
      const p = camino.at(-1)!.p, d = rumbo(camino, camino.length);
      if (pegado === 'cuerpo') {
        const b = posicionBarriga(tandas[tandaDe(turno)]!, jugada[0] + vuelo!.impacto.t * 1000);
        enBarriga.push({ p: { x: p.x - b.x, y: p.y - b.y, z: p.z - b.z }, d });
      } else enSala.push({ p, d });
      anterior = { inclinacion: jugada[2] / 100, tension: jugada[3] / 1000, camino };
    }
    turno++;
    vuelo = null;
    tension = 0;
    if (turno >= DISPAROS) {
      cerrar();
      op.alTerminar({ puntos, jugadas });
      return;
    }
    fase = 'apuntar';
    inicio = performance.now();
    if (turno % TIROS_POR_TANDA === 0) {
      inicio += MS_AVISO;
      anterior = null;
      enSala = [];
    }
  };

  // ---------- Mandos: un dedo apunta por la escena y otro (o el mismo, después) tira de la barra ----------

  const situar = (e: PointerEvent) => {
    const r = lienzo.getBoundingClientRect();
    return { x: (e.clientX - r.left) / escala - margenX, y: (e.clientY - r.top) / escala - margenY };
  };
  lienzo.addEventListener('pointerdown', e => {
    if (fase !== 'apuntar') return;
    const { x, y } = situar(e);
    if (x > BARRA.x - 42 && y > BARRA.y - 45) {
      if (cuerda) return;
      // Si se toca muy abajo, se sube el origen para que siempre quepa el recorrido entero.
      cuerda = { id: e.pointerId, y: Math.min(y, ALTO + margenY - BARRA.largo - 12), pide: 0 };
      desdeTenso = performance.now();
    } else {
      if (punteria) return;
      punteria = { id: e.pointerId, x, y };
    }
    lienzo.setPointerCapture(e.pointerId);
  });
  lienzo.addEventListener('pointermove', e => {
    if (fase !== 'apuntar') return;
    const { x, y } = situar(e);
    if (cuerda?.id === e.pointerId) cuerda.pide = Math.max(0, Math.min(1, (y - cuerda.y) / BARRA.largo));
    else if (punteria?.id === e.pointerId) {
      giro = Math.max(-GIRO_MAXIMO, Math.min(GIRO_MAXIMO, giro + (x - punteria.x) * GIRO_POR_PUNTO));
      inclinacion = Math.max(0, Math.min(INCLINACION_MAXIMA, inclinacion - (y - punteria.y) * INCLINACION_POR_PUNTO));
      punteria.x = x;
      punteria.y = y;
    }
  });
  const soltar = (e: PointerEvent) => {
    if (punteria?.id === e.pointerId) punteria = null;
    if (cuerda?.id !== e.pointerId) return;
    const ahora = performance.now();
    const listo = e.type === 'pointerup' && tension >= FUERZA_MINIMA && cuerda.pide >= FUERZA_MINIMA && ahora - desdeTenso >= MS_MINIMO_TENSO;
    cuerda = null;
    if (listo && fase === 'apuntar') disparar(ahora);
  };
  lienzo.addEventListener('pointerup', soltar);
  lienzo.addEventListener('pointercancel', soltar);

  // ---------- Pintado ----------

  const pintarMarcadores = (ahora: number) => {
    const arriba = -margenY;
    const falta = fase === 'apuntar' ? Math.max(0, Math.min(1, 1 - (ahora - inicio) / MS_POR_DISPARO)) : 0;
    c.fillStyle = 'rgba(43,33,64,.2)';
    c.fillRect(-margenX, arriba, ANCHO + margenX * 2, 7);
    c.fillStyle = falta < 0.3 ? '#e8492f' : '#2b2140';
    c.fillRect(-margenX, arriba, (ANCHO + margenX * 2) * falta, 7);
    rotulo(c, String(puntos), 40, arriba + 32, 28, '#ffc93c');
    rotulo(c, `${turno + 1} de ${DISPAROS}`, ANCHO - 44, arriba + 32, 18, '#fff');
    if (op.marca) rotulo(c, `A batir: ${op.marca.puntos}`, ANCHO / 2, arriba + 32, 17, '#fff');
    rosaViento(c, tandas[tandaDe(turno)]!.viento, arriba + 74);
  };

  const pintar = () => {
    cuadro = requestAnimationFrame(pintar);
    const ahora = performance.now();
    const paso = Math.min(0.1, (ahora - antes) / 1000);
    antes = ahora;
    if (fase === 'apuntar' && ahora - inicio >= MS_POR_DISPARO) disparar(ahora, true);
    else if (fase === 'volar' && ahora - salida >= vuelo!.impacto.t * 1000) aterrizar();
    else if (fase === 'resultado' && ahora - cambio >= MS_RESULTADO) siguiente();
    if (cerrada) return;

    const tanda = tandas[tandaDe(turno)]!;
    if (fase === 'apuntar') {
      const pide = cuerda?.pide ?? 0;
      tension += Math.max(-paso * 6, Math.min(paso * RITMO_TENSAR, pide - tension));
    }
    const tiembla = fase === 'apuntar' && cuerda ? temblor(tanda, tension, ahora - desdeTenso) : { giro: 0, inclinacion: 0 };
    const g = giro + tiembla.giro, inc = inclinacion + tiembla.inclinacion;

    const desde = fase === 'resultado' ? Math.max(0, ahora - cambio) : 0;
    const impacto = vuelo?.impacto;
    const b = posicionBarriga(tanda, fase === 'apuntar' ? ahora - inicio : jugadas[turno]![0] + ahora - salida);
    if (fase === 'resultado') {
      // Vuelve a su sitio antes del siguiente tiro.
      const u = Math.max(0, Math.min(1, (desde - MS_RESULTADO + 450) / 400)), quieto = 1 - u * u * (3 - 2 * u);
      b.x *= quieto;
      b.y = BARRIGA_ALTO + (b.y - BARRIGA_ALTO) * quieto;
    }

    const hasta = vuelo ? Math.min(vuelo.camino.length - 1, Math.round((ahora - salida) / 1000 / PASO)) : -1;
    const recorrido = vuelo ? vuelo.camino.slice(0, hasta + 1) : [];
    const alChocar = vuelo?.camino[Math.max(0, Math.round((impacto?.t ?? 0) / PASO) - 1)];
    const energia = alChocar ? (Math.hypot(alChocar.v.x, alChocar.v.y, alChocar.v.z) / VELOCIDAD_MAXIMA) ** 2 : 0;
    const enBarrigon = impacto && ['ombligo', 'barriga', 'rebote', 'cuerpo', 'cara'].includes(impacto.tipo);
    // La barriga tiembla según la energía con la que llega el tiro.
    const flan = fase === 'resultado' && enBarrigon && impacto.tipo !== 'cara'
      ? (0.4 + energia * 2.4) * Math.cos(desde / 38) * Math.exp(-desde / 330)
      : Math.sin(ahora / 700) * 0.12;
    let cara: Cara = fase === 'volar' ? 'susto' : 'normal';
    if (fase === 'resultado') cara = enBarrigon && impacto.tipo !== 'rebote' ? 'dolor' : 'risa';

    c.save();
    if (fase === 'resultado' && enBarrigon) {
      const u = Math.min(1, desde / 220) * Math.min(1, Math.max(0, (MS_RESULTADO - desde) / 250));
      const e = proyectar(b), zoom = 1 + 0.45 * u;
      c.translate(e.x, e.y);
      c.scale(zoom, zoom);
      c.translate(-e.x, -e.y);
    }
    c.drawImage(decorado, -margenX, -margenY, ANCHO + margenX * 2, ALTO + margenY * 2);
    const detras = (p: Punto) => p.z > tanda.distancia;
    for (const x of enSala) if (detras(x.p)) desatascador(c, x.p, x.d);
    const volando = vuelo && hasta >= 0 ? vuelo.camino[hasta]!.p : null;
    const pintarVuelo = () => {
      if (!volando) return;
      if (fase === 'volar') estela(c, recorrido.slice(-60));
      const pegado = vuelo!.pegado === 'cuerpo' && fase === 'resultado';
      const golpe = pegado ? posicionBarriga(tanda, jugadas[turno]![0] + impacto!.t * 1000) : b;
      desatascador(c, { x: volando.x - golpe.x + b.x, y: volando.y - golpe.y + b.y, z: volando.z }, rumbo(vuelo!.camino, hasta));
    };
    const pasado = !!volando && volando.z > b.z;
    if (pasado) pintarVuelo();
    ventolera(c, tanda.viento, ahora);
    barrigon(c, b, b.y - BARRIGA_ALTO, ahora, flan, cara);
    for (const { p, d } of enBarriga) {
      desatascador(c, { x: b.x + p.x * (1 + flan * 0.09), y: b.y + p.y * (1 - flan * 0.09), z: b.z + p.z }, d);
    }
    for (const x of enSala) if (!detras(x.p)) desatascador(c, x.p, x.d);
    if (!pasado) pintarVuelo();

    // Al soltar, la cuerda se pasa de largo y vibra.
    const t = ahora - salida;
    const visible = fase === 'apuntar' ? tension : tension * 0.35 * Math.cos(t / 14) * Math.exp(-t / 110);
    let previsto: Estado[] = [];
    if (fase === 'apuntar' && tension >= FUERZA_MINIMA) {
      // Guía corta y sin viento: calcular el resto es la gracia.
      let e = lanzar(g, inc, tension);
      previsto = [e];
      for (let i = 1; i * PASO <= SEGUNDOS_GUIA; i++) previsto.push(e = avanzar(e, { x: 0, y: 0, z: 0 }));
      guia(c, previsto.filter((_, i) => i >= 12 && i % 5 === 0));
    }
    arco(c, g, inc, visible, fase === 'apuntar');
    c.restore();

    const suelo = ALTO + margenY - PANEL_ALTO - 8;
    vistaLateral(c, suelo, b, tanda.distancia, inc, vuelo ? recorrido : previsto, anterior?.camino ?? null, fase === 'volar');
    inclinometro(c, Math.max(0, inc), g, anterior?.inclinacion ?? null);
    barraFuerza(c, tension, anterior?.tension ?? null, fase === 'apuntar' && !cuerda, ahora);
    pintarMarcadores(ahora);

    if (fase === 'resultado') {
      const e = proyectar(b);
      const cabeza = e.y - e.k * 1.12 * (enBarrigon ? 1.45 : 1);
      globo(c, frase, e.x, Math.max(cabeza - 34, 66 - margenY));
      const suma = impacto!.puntos;
      rotulo(c, explicar(impacto!), ANCHO / 2, 440 - Math.min(1, desde / 250) * 18, suma ? 38 : 26, suma ? '#ffc93c' : '#fff');
    } else if (fase === 'apuntar' && ahora < inicio) {
      const n = tandaDe(turno);
      rotulo(c, `Tanda ${n + 1} de ${TANDAS}`, ANCHO / 2, 358, 34, '#ffc93c');
      rotulo(c, ['Quieto y sin viento', 'Más lejos, con viento y se menea', 'Lejos, con viento y a saltos'][n]!, ANCHO / 2, 392, 17, '#fff');
    } else if (fase === 'apuntar' && turno === 0 && !cuerda) {
      rotulo(c, 'Arrastra para apuntar', 160, 380, 16, '#fff');
      rotulo(c, 'Tira de la barra y suelta', 160, 402, 16, '#fff');
    }
  };
  cuadro = requestAnimationFrame(pintar);
  return { cerrar };
}

export const barrigonJuego: Minijuego = {
  id: 'barrigon',
  version: 2,
  nombre: 'Tiro al Barrigón',
  categoria: 'Puntería',
  resumen: 'Clávale un desatascador en el ombligo.',
  instrucciones: [
    'Arrastra para apuntar. Luego tira de la barra de fuerza y suelta; para anular, vuelve a subirla.',
    'El tiro pesa y cae: más lejos o más flojo pide más inclinación. El viento lo arrastra.',
    'Con mucha fuerza o si aguantas demasiado, tiembla el brazo. Si llega flojo, rebota y vale la mitad.',
    'Son 3 tandas de 3 tiros. En cada una no cambian ni la distancia ni el viento: corrige. El ombligo vale 150.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  jugar,
};
