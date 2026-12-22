import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import {
  CORAL, TINTA, animar, arrastrar, calma, coma, crear, elegir, lado, laminas, largo, limitar, mezclar, montarEscena, montarTablero, papel, poner, redondo,
} from '../../nucleo/escena.ts';
import { sonidos } from '../../nucleo/sonido.ts';
import urlPaisaje from './arte/paisaje.webp';
import urlGlobos from './arte/globos.webp';
import urlHorqueta from './arte/horqueta.webp';
import urlRopa from './arte/ropa.webp';
import urlVecino from './arte/vecino.webp';
import './estilo.css';
import {
  AGUANTE_MAXIMO, ALZA_MAXIMA, ALZA_MINIMA, CARAMBOLA, CHINA, CUERDAS, FUERZA_MINIMA, GIRO_MAXIMO, GLOBOS, MURO, PASO, PUNTOS_MAXIMOS, TELAS, TIRADAS, VECINO,
  anotar, crearCondiciones, cuerdaEn, globoEn, lanzar, pulso, simular, vaivenDe, valor, vecinoEn, velocidadDe,
  type Clase, type Globo, type Jugada, type Punto, type Tela, type Vuelo,
} from './reglas.ts';

// Arrastrar apunta y la barra tensa la goma: al soltarla, sale la china. Los globos y el vecino no paran, ni mientras se apunta.
// El reloj de la partida es el mismo con el que se calcula el tiro: lo que se ve es lo que hay.

/** Grados que se mueve la puntería por punto de dedo. */
const GRADOS = 0.05;
/** Lo que tarda la goma en llegar a la horqueta, y la china en unirse a la perspectiva de la azotea. */
const GOMA = 0.045, SALE = 0.13;
/** Cómo está pintada la azotea: horizonte, distancia focal y altura de los ojos. `muro`: hasta dónde tapan las tejas. */
const PINTURA = { ancho: 1080, alto: 1920, horizonte: 860, focal: 1900, ojo: 1.6, muro: 957 };
/** Las tiras de láminas: qué lugar ocupa cada una, y los puntos por metro a los que están pintadas. */
const TIRA: Record<Clase, number> = { grande: 0, mediano: 1, pequeno: 2, dorado: 3, rival: 4 };
const TENDER: Record<Tela, number> = { calzoncillos: 0, camiseta: 1, toalla: 2, sabana: 3 };
const PINTADO = 340;
const COLOR: Record<Clase, string> = { grande: '#4b92cc', mediano: '#4eab8a', pequeno: '#dc6f8a', dorado: '#eab53e', rival: '#d9674c' };
/** Cuándo tira el vecino después de un fallo, y cuándo llega. */
const LANZA = 0.75, LLEGA = 1.3;

const FRASES = {
  revienta: ['¡Ese era mío!', '¡Potra pura!', '¡Con lo que cuesta el agua!'],
  dorado: ['¡El dorado nooo!', '¡Mi tesoro!'],
  rival: ['¡Que está helada!', '¡A traición, no!', '¡Mi bigote!'],
  carambola: ['¡Eso es trampa!', '¡Pero cuántas van!'],
  vecino: ['¡Ay! ¡Que me das!', '¡Llamo a la comunidad!'],
  pared: ['¡Recién encalao!', '¡La fachada, melón!'],
  suelo: ['¿Eso es una china o un chicle?', '¡No llegas ni en taxi!'],
  lejos: ['¡Al del quinto le has dao!', '¡Eso ya es Portugal!'],
};
const PRENDAS: Record<Tela, { frase: string; donde: string }> = {
  calzoncillos: { frase: '¡Mis calzones, no!', donde: 'Ha dado en los calzoncillos' },
  camiseta: { frase: '¡Esa es la de los domingos!', donde: 'Ha dado en la camiseta' },
  toalla: { frase: '¡La toalla buena!', donde: 'Ha dado en la toalla' },
  sabana: { frase: '¡La sábana de mi madre!', donde: 'Ha dado en la sábana' },
};

type Estado = 'lista' | 'tensa' | 'suelta' | 'vuela' | 'golpe';
/** `goma`: color, si es un trozo del globo y no una gota. */
interface Mota { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; dura: number; r: number; goma: string }

const suave = (k: number) => k * k * (3 - 2 * k);
/** Las salpicaduras de la pantalla: dónde, cómo de grandes y cuánto chorrean. */
const CHORROS = Array.from({ length: 11 }, (_, i) => ({ x: (i * 0.618 + 0.2) % 1, y: 0.16 + 0.6 * ((i * 0.7548) % 1), r: 0.05 + 0.1 * ((i * 0.5698) % 1), cae: 0.1 + 0.25 * ((i * 0.38) % 1) }));

let arte: Record<'azotea' | 'globos' | 'horqueta' | 'ropa' | 'vecino', HTMLImageElement>;
export async function montar(): Promise<void> {
  await montarEscena();
  const [azotea, globos, horqueta, ropa, vecino] = await laminas(urlPaisaje, urlGlobos, urlHorqueta, urlRopa, urlVecino) as [HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { azotea, globos, horqueta, ropa, vecino };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const condiciones = crearCondiciones(op.semilla), { globos, ropa, viento } = condiciones, jugadas: Jugada[] = [];
  const tablero = montarTablero(caja, 'tirachinas', urlPaisaje, op, TIRADAS, ['Altura', 'Dirección'], true);
  const { raiz, columna, datos, punteria, lecturas: [verAlza, verGiro], globo, premio, ayuda, letra } = tablero, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!, familia = letra.slice(letra.indexOf('px') + 3);
  crear('', datos, 'span').textContent = 'Viento';
  crear(viento < 0 ? 'veleta izda' : 'veleta', datos, 'span');
  crear('', datos, 'span').textContent = `${coma(Math.abs(viento))} m/s`;
  const mandoFuerza = tablero.mando('fuerza', 'Goma'), velocidad = crear('velocidad', mandoFuerza.zona);

  // ---- Cámara: la misma con la que está pintada la azotea ----

  let w = 1, h = 1, ppp = 1, e = 1, ox = 0, oy = 0, talla = 1, puntas = 0;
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
    // El puño queda justo encima de los números.
    talla = w * 0.4 / 284;
    puntas = punteria.offsetTop - 392 * talla;
  }
  /** Puntos por metro a esa distancia. */
  const escala = (z: number) => e * PINTURA.focal / Math.max(0.3, z);
  const P = (x: number, y: number, z: number): [number, number] => {
    const k = escala(z);
    return [ox + e * PINTURA.ancho / 2 + x * k, oy + e * PINTURA.horizonte + (PINTURA.ojo - y) * k];
  };

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, tiro = 0;
  /** El reloj con el que se mecen los globos; durante un reventón va más despacio. */
  let reloj = 0, puntos = 0;
  /** Lo que marcan los mandos; los demás van detrás con suavidad. */
  const quiere = { giro: 0, alza: 8, fuerza: 0 };
  let fuerza = 0, { giro, alza } = quiere, aguante = 0, llega = 0, fuerzaSuelta = 0.6, crujido = 0;
  let vuelo: Vuelo | null = null, salida = 0, paso = 0, oidos = 0, cima = 0, ficha = 0, aviso = '', baja = 0;
  /** Los que ya no están. En la prueba no se gasta ninguno. */
  const gastados = new Set<number>();
  let motas: Mota[] = [], charcos: { x: number; z: number; r: number; t: number }[] = [];
  /** Desde dónde apunta el dedo, y si sigue puesto desde el turno anterior: entonces se cuenta desde donde esté. */
  let desde = { ...quiere }, sigue = false, recorrido = 1;
  let zoom = 0, mira: [number, number] = [0, 0], sacudida = 0, apuntado = false;
  let mojado = 0, golpeado = -9, meneo = ropa.map(() => 0), venganza = false, empapa = -1;

  const fin = () => vuelo!.sucesos.at(-1);
  /** Los que ha reventado esta china hasta ahora. */
  const roto = (n: number) => gastados.has(n) || !!vuelo && vuelo.sucesos.some(s => s.globo === n && s.i <= paso) && estado !== 'suelta';
  const reventones = () => vuelo!.sucesos.filter(s => s.tipo === 'revienta' && s.i <= paso);
  const sumar = (v: Vuelo) => Math.min(PUNTOS_MAXIMOS, puntos + valor(v.puntos, tiro));
  const vecinoX = () => vecinoEn(condiciones, reloj);

  function pasar(a: Estado): void { estado = a; t = 0; }

  function cargar(): void {
    fuerza = quiere.fuerza = 0;
    vuelo = null;
    paso = 0;
    motas = [];
    venganza = false;
    empapa = -1;
    globo.classList.toggle('ver', tiro <= 1 || tiro === TIRADAS);
    globo.textContent = tiro === TIRADAS ? '¡La última vale doble!' : tiro ? '¡Ahora va en serio!' : '¡A que no me das!';
    premio.classList.remove('ver');
    llega = 0;
    sigue = true;
    pasar('lista');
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

  /** Sin tirar: la goma vuelve sola y los números con ella. */
  function aflojar(): void { quiere.fuerza = 0; pasar('lista'); }
  function soltar(): void {
    fuerza = quiere.fuerza;
    if (fuerza < FUERZA_MINIMA) { aflojar(); return; }
    // Se tira con la jugada ya redondeada: así el recálculo da exactamente lo mismo.
    const jugada = anotar(quiere.giro, quiere.alza, fuerza, aguante, reloj + GOMA), p = pulso(jugada[3] / 1000, jugada[2] / 1000);
    giro = quiere.giro + p.giro;
    alza = quiere.alza + p.alza;
    salida = jugada[4] / 1000;
    vuelo = simular(condiciones, jugada, gastados);
    if (tiro) {
      jugadas.push(jugada);
      op.alAvanzar({ puntos: sumar(vuelo), jugadas: [...jugadas] });
    }
    globo.classList.remove('ver');
    fuerzaSuelta = fuerza;
    paso = oidos = 0;
    cima = Math.max(...vuelo.camino.map(q => q.y));
    columna.classList.add('repite');
    mandoFuerza.previo.style.top = `${fuerza * 100}%`;
    verAlza.antes.textContent = `antes ${coma(quiere.alza, 1)}°`;
    verGiro.antes.textContent = `antes ${coma(Math.abs(quiere.giro), 1)}°${lado(quiere.giro)}`;
    sonidos.gomazo(fuerza);
    pasar('suelta');
  }

  /** Qué ha pasado: lo que suma, o cuánto y hacia dónde ha fallado, para saber qué mando tocar. */
  function explicar(): string {
    const { reventados, roce } = vuelo!, tipo = fin()?.tipo;
    if (reventados.length) {
      const suma = reventados.map(n => GLOBOS[globos[n]!.clase].puntos).join(' + ') + (reventados.length > 1 ? ` + ${CARAMBOLA * (reventados.length - 1)} de propina` : '');
      return tiro === TIRADAS ? `Doble: 2 × ${reventados.length > 1 ? `(${suma})` : suma}` : reventados.length > 1 ? suma : `Globo ${GLOBOS[globos[reventados[0]!]!.clase].nombre}: ${suma}`;
    }
    if (tipo === 'ropa') return PRENDAS[prenda()!.tela].donde;
    if (!roce || roce.falta > 1.2) return tipo === 'suelo' ? 'Se ha quedado corta' : 'Se ha ido muy lejos de todos';
    const partes: string[] = [];
    if (Math.abs(roce.y) >= 0.03) partes.push(`${largo(roce.y)} ${roce.y > 0 ? 'alta' : 'baja'}`);
    if (Math.abs(roce.x) >= 0.03) partes.push(`${largo(roce.x)} a la ${roce.x > 0 ? 'derecha' : 'izquierda'}`);
    return partes.join(' · ');
  }
  /** La prenda que ha parado la china. */
  function prenda() {
    const s = fin();
    return s?.tipo === 'ropa' ? ropa.find(r => CUERDAS[r.fila]!.z === s.p.z && Math.abs(r.x - s.p.x) <= TELAS[r.tela].ancho / 2) : undefined;
  }

  function parar(): void {
    const { puntos: suyos, reventados } = vuelo!, gana = valor(suyos, tiro), tipo = fin()?.tipo ?? 'lejos', clases = reventados.map(n => globos[n]!.clase);
    if (tiro) {
      puntos = sumar(vuelo!);
      for (const n of reventados) gastados.add(n);
    }
    tablero.apuntar(tiro, gana);
    tablero.rotular(tiro, puntos);
    const ropaDada = prenda();
    globo.textContent = clases.length > 1 ? elegir(FRASES.carambola) : clases.includes('rival') ? elegir(FRASES.rival) : clases.includes('dorado') ? elegir(FRASES.dorado) : clases.length ? elegir(FRASES.revienta)
      : ropaDada ? PRENDAS[ropaDada.tela].frase : elegir(FRASES[tipo as 'vecino' | 'pared' | 'suelo' | 'lejos']);
    globo.classList.add('ver');
    if (gana) {
      premio.textContent = `+${gana}`;
      premio.classList.toggle('oro', gana >= 50);
      premio.classList.add('ver');
      if (gana >= 50) sonidos.fanfarria();
    } else {
      sonidos.fallo();
      // Si le has dado a él, bastante tiene.
      venganza = tipo !== 'vecino';
    }
    aviso = explicar();
    pasar('golpe');
  }

  // ---- Dedos ----

  const escuchar = new AbortController(), { signal } = escuchar;
  const seMueve = () => estado === 'lista' || estado === 'tensa';
  /** Un toque tras el golpe pasa ya a la siguiente. */
  const puede = (alTocar: boolean) => {
    if (alTocar && estado === 'golpe' && t > 0.7 && tiro < TIRADAS) siguiente();
    return seMueve();
  };

  arrastrar(lienzo, signal, puede, {
    empezar: () => { desde = { ...quiere }; sigue = false; },
    llevar: (dx, dy) => {
      if (sigue) { desde = { ...quiere, giro: quiere.giro - dx * GRADOS, alza: quiere.alza + dy * GRADOS }; sigue = false; }
      quiere.giro = redondo(limitar(desde.giro + dx * GRADOS, -GIRO_MAXIMO, GIRO_MAXIMO), 10);
      quiere.alza = redondo(limitar(desde.alza - dy * GRADOS, ALZA_MINIMA, ALZA_MAXIMA), 10);
      // El bocadillo no tapa lo que se está apuntando.
      if (Math.hypot(dx, dy) > 30) { apuntado = true; globo.classList.remove('ver'); }
    },
  });
  arrastrar(mandoFuerza.zona, signal, puede, {
    empezar: y => {
      // Si empieza muy abajo queda poco sitio: el mismo tirón en menos recorrido.
      recorrido = limitar(raiz.getBoundingClientRect().bottom - 24 - y, 70, mandoFuerza.carril.clientHeight);
      quiere.fuerza = aguante = 0;
      pasar('tensa');
    },
    llevar: (_, dy) => { quiere.fuerza = redondo(limitar(dy / recorrido), 200); },
    acabar: suelta => { if (estado === 'tensa') { if (suelta) soltar(); else aflojar(); } },
  });

  // ---- Avance ----

  /** El agua sale hacia todos lados y sigue un poco a la china; los trozos de goma, más deprisa. */
  function reventar(q: Punto, clase: Clase): void {
    const { radio } = GLOBOS[clase], cuantas = calma ? 8 : Math.round(26 + radio * 170);
    for (let i = 0; i < cuantas; i++) {
      const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1), v = 0.4 + Math.random() * 2.1, goma = i < cuantas * 0.18 ? COLOR[clase] : '';
      const x = Math.cos(a) * Math.sin(b), y = Math.cos(b), z = Math.sin(a) * Math.sin(b), k = goma ? 1.7 : 1;
      motas.push({
        x: q.x + x * radio * 0.7, y: q.y + y * radio * 0.7, z: q.z + z * radio * 0.7, vx: x * v * k, vy: y * v * k + 0.4, vz: z * v * 0.6 + 0.4,
        t: 0, dura: 1.2, r: (goma ? 0.018 : 0.012 + 0.03 * Math.random() ** 2) * (0.7 + radio * 3), goma,
      });
    }
    if (clase !== 'rival') charcos.push({ x: q.x, z: q.z + 0.1, r: radio * 2.4, t: -Math.sqrt(2 * q.y / 9.81) });
    sonidos.reventon(limitar(radio / 0.16));
    if (!calma) sacudida = Math.max(sacudida, 0.35 + radio * 2);
  }

  function andar(): void {
    const { camino, sucesos } = vuelo!;
    paso = limitar(Math.floor((reloj - salida) / PASO), 0, camino.length - 1);
    for (; oidos < sucesos.length && sucesos[oidos]!.i <= paso; oidos++) {
      const { tipo, p, globo: n } = sucesos[oidos]!;
      if (tipo === 'revienta') {
        const { clase } = globos[n]!;
        reventar(globoEn(condiciones, globos[n]!, reloj), clase);
        if (clase === 'rival') mojado = 5;
      } else if (tipo === 'ropa') {
        meneo[ropa.indexOf(prenda()!)] = 1;
        sonidos.trapo();
      } else if (tipo === 'vecino') { golpeado = reloj; sonidos.carne(0.5); } else if (tipo !== 'lejos') {
        sonidos.seco();
        for (let i = 0; i < 6; i++) motas.push({ x: p.x, y: p.y, z: p.z, vx: Math.random() - 0.5, vy: Math.random(), vz: -Math.random() * 0.6, t: 0, dura: 0.4, r: 0.012, goma: tipo === 'pared' ? '#efe4cd' : '#d9976d' });
      }
    }
    if (paso === camino.length - 1) parar();
  }

  /** Cámara lenta al reventar: el tiempo de todos, no solo el de la china. */
  function ritmo(): number {
    if (calma || estado !== 'vuela') return 1;
    const s = (reloj - salida) / PASO;
    return vuelo!.sucesos.some(o => o.tipo === 'revienta' && s > o.i - 5 && s < o.i + 9) ? 0.16 : 1;
  }

  function mover(dt: number): void {
    reloj += dt * ritmo();
    t += dt;
    llega = Math.min(1, llega + dt * 3);
    mojado = Math.max(0, mojado - dt);
    meneo = meneo.map(m => m * Math.exp(-dt * 2.2));
    if (seMueve()) {
      const k = 1 - Math.exp(-dt * 20);
      giro = mezclar(giro, quiere.giro, k);
      alza = mezclar(alza, quiere.alza, k);
    }
    if (estado === 'tensa') {
      fuerza = mezclar(fuerza, quiere.fuerza, 1 - Math.exp(-dt * 26));
      if (quiere.fuerza >= FUERZA_MINIMA) { aguante = Math.min(AGUANTE_MAXIMO, aguante + dt); globo.classList.remove('ver'); }
      if (Math.abs(quiere.fuerza - crujido) > 0.07) { crujido = quiere.fuerza; sonidos.goma(crujido); }
    } else if (estado === 'lista') {
      fuerza = Math.max(0, fuerza - dt * 5);
      if (t > 2.4) globo.classList.remove('ver');
    } else if (estado === 'suelta' && reloj >= salida) pasar('vuela');
    if (estado === 'vuela') andar();
    else if (estado === 'golpe') {
      if (venganza && empapa < 0 && t >= LLEGA) { empapa = 0; sonidos.chapuzon(); if (!calma) sacudida = 1; }
      if (t > (venganza ? 3.1 : 2.4)) siguiente();
    }
    if (signal.aborted) return;
    if (empapa >= 0) empapa += dt;

    const lento = dt * ritmo();
    for (const m of motas) {
      m.t += lento;
      m.vy -= 9.81 * lento;
      m.x += m.vx * lento; m.y = Math.max(0, m.y + m.vy * lento); m.z += m.vz * lento;
    }
    motas = motas.filter(m => m.t < m.dura && m.y > 0);
    for (const o of charcos) o.t += lento;
    ficha = estado === 'golpe' ? Math.min(1, ficha + dt * 4) : Math.max(0, ficha - dt * 5);
    baja = estado === 'golpe' || estado === 'vuela' && t > 0.12 ? Math.min(1, baja + dt * 4) : Math.max(0, baja - dt * 5);
    sacudida = Math.max(0, sacudida - dt * 3);

    // La cámara se va detrás de la china y se queda un momento donde ha pasado lo importante.
    let cerca = 0, busca = P(0, 1.9, 9);
    if (vuelo && (estado === 'vuela' || estado === 'golpe' && t < 1.1) && !calma) {
      const q = vuelo.camino[paso]!, hito = reventones().at(-1)?.p ?? (estado === 'golpe' && fin()!.tipo === 'lejos' ? null : q);
      if (hito) { cerca = limitar((hito.z - 1.5) / 5); busca = P(hito.x, hito.y, Math.max(3, hito.z)); }
    }
    const k = 1 - Math.exp(-dt * (cerca > zoom ? 7 : 4));
    zoom += (cerca - zoom) * k;
    mira = mira[0] ? [mezclar(mira[0], busca[0], k), mezclar(mira[1], busca[1], k)] : busca;
  }

  // ---- Dibujo ----

  /** Un globo suelto, con su nudo hacia arriba. */
  function pintarGlobo(clase: Clase, x: number, y: number, r: number, angulo: number, numero = true): void {
    const k = r / 84;
    c.save();
    c.translate(x, y);
    c.rotate(angulo);
    c.drawImage(arte.globos, TIRA[clase] * 200, 0, 200, 200, -100 * k, -104 * k, 200 * k, 200 * k);
    if (numero) {
      c.font = `800 ${Math.max(9.5, r * 0.92)}px ${familia}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      c.lineWidth = Math.max(2.4, r * 0.2);
      c.strokeStyle = TINTA; c.fillStyle = '#fffaf0';
      // En los pequeños no cabe: va al lado, donde no los tapa.
      const [nx, ny] = r > 11 ? [0, r * 0.1] : clase === 'rival' ? [0, -r - 6] : [r + 8, 1];
      c.strokeText(String(GLOBOS[clase].puntos), nx, ny);
      c.fillText(String(GLOBOS[clase].puntos), nx, ny);
      c.textBaseline = 'alphabetic';
    }
    c.restore();
  }

  /** El sol viene de la izquierda: la sombra cae a la derecha de lo que cuelga. */
  function sombra(x: number, y: number, z: number, r: number): void {
    const [sx, sy] = P(x + y * 0.3, 0, z), k = escala(z) * r;
    c.beginPath(); c.ellipse(sx, sy, k * 1.2, Math.max(1, k * 1.2 * PINTURA.ojo / z), 0, 0, 7);
    c.fillStyle = 'rgb(96 66 90 / .2)'; c.fill();
  }

  function pintarSuelo(): void {
    for (const { x, z, r, t: seco } of charcos) {
      if (seco < 0) continue;
      const [sx, sy] = P(x, 0, z), k = escala(z) * r * limitar(0.3 + seco * 4, 0, 1);
      for (const [dx, f] of [[-0.5, 0.6], [0, 1], [0.6, 0.55]] as const) {
        c.beginPath(); c.ellipse(sx + dx * k, sy + dx * k * 0.08, k * f, Math.max(1, k * f * PINTURA.ojo / z), 0, 0, 7);
        c.fillStyle = 'rgb(110 58 52 / .3)'; c.fill();
      }
      c.beginPath(); c.ellipse(sx - k * 0.25, sy - k * 0.04, k * 0.4, Math.max(0.6, k * 0.06), 0, 0, 7);
      c.fillStyle = 'rgb(226 240 246 / .5)'; c.fill();
    }
    globos.forEach((g, n) => { if (g.fila >= 0 && !roto(n)) { const q = globoEn(condiciones, g, reloj); sombra(q.x, q.y, q.z, GLOBOS[g.clase].radio); } });
    for (const { tela, fila, x } of ropa) sombra(x, CUERDAS[fila]!.alto - TELAS[tela].alto / 2, CUERDAS[fila]!.z, TELAS[tela].ancho / 2);
  }

  /** El vecino, sus brazos y los globos que lleva. El murete lo tapa de cintura para abajo. */
  function pintarVecino(): void {
    const k = escala(VECINO.z), dolido = limitar(1 - (reloj - golpeado) * 2.5), x = vecinoX(), salta = 0.018 * Math.abs(Math.sin(reloj * 4)) + dolido * 0.05;
    const tirando = venganza && estado === 'golpe' ? limitar((t - LANZA + 0.3) * 5) - limitar((t - LANZA - 0.1) * 3) : 0;
    c.save();
    c.beginPath(); c.rect(ox, oy, PINTURA.ancho * e, (PINTURA.muro - PINTURA.horizonte) * e + e * PINTURA.horizonte); c.clip();
    const [vx, vy] = P(x, 1 + salta, VECINO.z), f = k / PINTADO;
    const cara = mojado > 0 ? 2 : dolido > 0 || estado === 'vuela' || estado === 'golpe' && vuelo!.puntos ? 1 : 0;
    const brazos = globos.flatMap((g, n) => {
      if (g.clase !== 'rival') return [];
      const q = globoEn(condiciones, g, reloj), l = g.lado, tiene = !roto(n);
      // Con la mano vacía hace aspavientos.
      const mx = tiene ? q.x : x + l * (0.36 + 0.05 * Math.sin(reloj * 9)), my = (tiene ? q.y - 0.115 : 1.72 + 0.06 * Math.sin(reloj * 11 + l)) + (l > 0 ? tirando * 0.16 : 0);
      return [{ g, l, tiene, q, mano: [mx, my] as const, codo: [x + l * 0.42, 1.52 + salta] as const }];
    });
    c.lineCap = c.lineJoin = 'round';
    for (const { l, mano, codo } of brazos) for (const [ancho, color, corre] of [[0.098, '#b97f5e', 0], [0.066, '#dba47c', -0.012]] as const) {
      c.lineWidth = ancho * k; c.strokeStyle = color;
      c.beginPath(); c.moveTo(...P(x + l * 0.19 + corre, 1.38 + salta, VECINO.z)); c.lineTo(...P(codo[0] + corre, codo[1], VECINO.z)); c.lineTo(...P(mano[0] + corre, mano[1], VECINO.z)); c.stroke();
    }
    c.save();
    c.translate(vx, vy);
    c.rotate(Math.sin(reloj * 4) * 0.025 + dolido * Math.sin(reloj * 40) * 0.06);
    c.drawImage(arte.vecino, cara * 300, 0, 300, 380, -150 * f, -372 * f, 300 * f, 380 * f);
    c.restore();
    for (const { g, tiene, q } of brazos) if (tiene) { const [gx, gy] = P(q.x, q.y, q.z); pintarGlobo('rival', gx, gy, GLOBOS.rival.radio * k, 0.05 * Math.sin(3 * reloj + g.fase)); }
    c.restore();
  }

  /** Una cuerda de tender con todo lo que cuelga de ella. */
  function pintarFila(fila: number): void {
    const { z, poste } = CUERDAS[fila]!, k = escala(z);
    ropa.forEach(({ tela, fila: suya, x }, i) => {
      if (suya !== fila) return;
      const [px, py] = P(x, cuerdaEn(fila, x), z), f = k / PINTADO, m = meneo[i]!;
      c.save();
      c.translate(px, py);
      // El viento la ladea y el chinazo la sacude.
      c.transform(1, 0, viento * 0.012 + Math.sin(reloj * 1.7 + x * 3) * 0.03 + m * Math.sin(reloj * 17) * 0.16, 1 - m * 0.1 * Math.abs(Math.sin(reloj * 13)), 0, 0);
      c.drawImage(arte.ropa, TENDER[tela] * 300, 0, 300, 300, -150 * f, -14 * f, 300 * f, 300 * f);
      c.restore();
    });
    const cuerda = (dy: number, color: string, ancho: number) => {
      c.beginPath();
      for (let i = 0; i <= 12; i++) { const x = (i / 6 - 1) * poste, [px, py] = P(x, cuerdaEn(fila, x), z); c.lineTo(px, py + dy); }
      c.strokeStyle = color; c.lineWidth = ancho; c.stroke();
    };
    const grueso = Math.max(1.1, 0.012 * k);
    cuerda(grueso * 0.6, 'rgb(74 56 44 / .55)', grueso);
    cuerda(0, '#f6ead0', grueso);
    globos.forEach((g: Globo, n) => {
      if (g.fila !== fila) return;
      const { radio } = GLOBOS[g.clase], a = vaivenDe(g, reloj), [ax, ay] = P(g.x, cuerdaEn(fila, g.x), z), fuera = roto(n);
      // Al volver tras la prueba, se hinchan.
      const crece = tiro === 1 && llega < 1 ? 1 - (1 - llega) ** 3 * (1 - 0.6 * Math.sin(llega * 9)) : 1;
      c.lineWidth = Math.max(1, 0.008 * k); c.strokeStyle = '#f6ead0';
      c.beginPath(); c.moveTo(ax, ay);
      const l = g.hilo - radio * 0.12, hx = ax + Math.sin(a) * l * k * (fuera ? 0.7 : 1), hy = ay + Math.cos(a) * l * k * (fuera ? 0.7 : 1);
      c.lineTo(hx, hy); c.stroke();
      if (fuera) { c.beginPath(); c.ellipse(hx, hy + 2, 0.018 * k, 0.04 * k, a, 0, 7); c.fillStyle = COLOR[g.clase]; c.fill(); return; }
      const q = globoEn(condiciones, g, reloj), [x, y] = P(q.x, q.y, q.z);
      pintarGlobo(g.clase, x, y, radio * k * crece, -a);
    });
  }

  function pintarMotas(): void {
    for (const m of motas) {
      const [x, y] = P(m.x, m.y, m.z), k = escala(m.z), f = 1 - m.t / m.dura, r = Math.max(1, m.r * k);
      c.beginPath();
      if (m.goma) { c.ellipse(x, y, r * 1.3, r * 0.6, m.t * 14 + m.vx, 0, 7); c.fillStyle = m.goma; } else {
        // Gotas estiradas hacia donde van.
        c.ellipse(x, y, r * (1 + Math.min(1.4, Math.hypot(m.vx, m.vy) * 0.25)), r, Math.atan2(-m.vy, m.vx), 0, 7);
        c.fillStyle = `rgb(${m.r > 0.025 ? '158 206 230' : '224 242 250'} / ${0.9 * Math.min(1, f * 3)})`;
      }
      c.fill();
    }
    // El fogonazo del reventón.
    for (const s of vuelo?.sucesos ?? []) {
      const pasa = (reloj - salida) / PASO - s.i;
      if (s.tipo !== 'revienta' || estado === 'suelta' || pasa < 0 || pasa > 16) continue;
      const g = globos[s.globo]!, q = globoEn(condiciones, g, salida + s.i * PASO), [x, y] = P(q.x, q.y, q.z), r = GLOBOS[g.clase].radio * escala(q.z) * (1 + pasa / 9);
      c.beginPath();
      for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, d = r * (i % 2 ? 0.72 : 1.12 + 0.16 * Math.sin(i * 5)); c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
      c.closePath();
      c.fillStyle = `rgb(196 229 243 / ${0.85 * (1 - pasa / 16)})`; c.fill();
    }
  }

  /** La badana: detrás de la horqueta mientras se tensa. Al soltarla se pasa de largo y tiembla. */
  function badana(): { x: number; y: number; r: number; tx: number; ty: number; ladea: number } {
    const p = estado === 'tensa' ? pulso(aguante, fuerza) : { giro: 0, alza: 0 }, entra = 1 - (1 - llega) ** 3, vuela = estado === 'suelta' || estado === 'vuela' || estado === 'golpe';
    const pasado = estado === 'suelta' ? 0 : t, tira = vuela ? (estado === 'suelta' ? fuerza * (1 - limitar(t / GOMA)) : -fuerza * 0.55 * Math.sin(Math.min(9, pasado * 42)) * Math.exp(-pasado * 9)) : fuerza;
    const tx = w / 2 + (giro * 0.006 + p.giro * 0.02) * w, ty = puntas - (alza - 8) * h * 0.0022 - p.alza * h * 0.008 + (calma ? 0 : Math.sin(reloj * 1.5) * 1.4) + (1 - entra) * h * 0.12 + suave(baja) * h * 0.4;
    return { tx, ty, ladea: giro * 0.008, x: tx - giro * tira * w * 0.004, y: ty + (26 + tira * h * 0.15), r: w * 0.02 * (1 + Math.max(0, tira) * 1.1) };
  }

  function pintarTirachinas(): void {
    const { x, y, r, tx, ty, ladea } = badana(), k = talla, cargada = seMueve() || estado === 'suelta', puntasEn = [-1, 1].map(l => [tx + l * 142 * k * Math.cos(ladea), ty + 46 * k + l * 142 * k * Math.sin(ladea)] as const);
    c.save();
    c.translate(tx, ty);
    c.rotate(ladea);
    c.drawImage(arte.horqueta, -260 * k, -44 * k, 520 * k, 640 * k);
    c.restore();
    puntasEn.forEach(([ax, ay], i) => {
      const l = i ? 1 : -1, bx = x + l * r * 1.5, fina = 1 - 0.35 * fuerza, ga = 12 * k * fina, gb = 13 * k * fina * (r / (w * 0.02)), n = Math.hypot(y - ay, bx - ax) || 1, nx = (y - ay) / n, ny = -(bx - ax) / n;
      // Con poca tensión la goma cuelga.
      const cae = (1 - Math.min(1, fuerza * 5)) * 9;
      for (const [f, color] of [[1, '#8f3524'], [0.55, '#d9674c']] as const) {
        c.beginPath();
        c.moveTo(ax - nx * ga * f, ay - ny * ga * f);
        c.quadraticCurveTo((ax + bx) / 2 - nx * ga * f, (ay + y) / 2 - ny * ga * f + cae, bx - nx * gb * f, y - ny * gb * f);
        c.lineTo(bx + nx * gb * f, y + ny * gb * f);
        c.quadraticCurveTo((ax + bx) / 2 + nx * ga * f, (ay + y) / 2 + ny * ga * f + cae, ax + nx * ga * f, ay + ny * ga * f);
        c.fillStyle = color; c.fill();
      }
      c.lineWidth = 5 * k; c.strokeStyle = '#e8d6b0';
      c.beginPath(); c.moveTo(ax - 13 * k, ay); c.lineTo(ax + 13 * k, ay); c.stroke();
    });
    c.beginPath(); c.ellipse(x, y, r * 2, r * 1.25, 0, 0, 7); c.fillStyle = '#5b3b26'; c.fill();
    c.beginPath(); c.ellipse(x, y - r * 0.12, r * 1.8, r * 1.02, 0, 0, 7); c.fillStyle = '#8a5a38'; c.fill();
    if (cargada) pintarChina(x, y - r * 0.15, r * 0.86);
  }

  function pintarChina(x: number, y: number, r: number): void {
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = '#7d4a34'; c.fill();
    c.beginPath(); c.arc(x - r * 0.12, y - r * 0.14, r * 0.8, 0, 7); c.fillStyle = '#b5745a'; c.fill();
    if (r > 4) { c.beginPath(); c.arc(x - r * 0.32, y - r * 0.36, r * 0.28, 0, 7); c.fillStyle = '#e3b196'; c.fill(); }
  }

  /** Dónde se ve la china en ese paso del vuelo: sale de la badana y se une a la perspectiva. */
  function situar(i: number): [number, number, number] {
    const q = vuelo!.camino[i]!, [x, y] = P(q.x, q.y, Math.max(1, q.z)), r = Math.max(2.4 / (1 + zoom * 0.6), CHINA * 1.5 * escala(q.z)), k = suave(limitar(i * PASO / SALE));
    if (k >= 1) return [x, y, r];
    const [mx, my] = [w / 2 + giro * 0.006 * w, puntas + 20];
    return [mezclar(mx, x, k), mezclar(my, y, k), mezclar(w * 0.018, r, k)];
  }

  function pintarVuelo(): void {
    if (!vuelo || estado === 'suelta') return;
    const viejo = estado === 'golpe' ? t : 0;
    c.lineCap = 'butt';
    for (let i = Math.max(3, paso - 90); i <= paso; i += 3) {
      const a = situar(i - 3), b = situar(i), k = 1 - (paso - i) / 90 - viejo * 1.6;
      if (k <= 0) continue;
      c.strokeStyle = `rgb(255 250 232 / ${0.6 * k})`; c.lineWidth = Math.max(1, b[2] * 1.3 * k);
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    }
    const [x, y, r] = situar(paso);
    if (estado === 'vuela') pintarChina(x, y, r);
    else if (fin()!.tipo !== 'lejos') {
      // Lo que no se queda en el suelo, resbala hasta él.
      const q = vuelo.camino[paso]!, yb = Math.max(CHINA, q.y - 4.9 * t * t);
      if (q.z < MURO.z) pintarChina(...P(q.x, yb, q.z - 0.05), r);
    }
  }

  /** El principio del vuelo, en puntos: la caída, el viento y lo que se mueve los pone quien juega. Sin tirar, con la goma de antes. */
  function pintarPrevision(): void {
    const tensa = estado === 'tensa' && fuerza >= FUERZA_MINIMA, p = estado === 'tensa' ? pulso(aguante, fuerza) : { giro: 0, alza: 0 };
    const { camino } = lanzar(giro + p.giro, alza + p.alza, tensa ? fuerza : fuerzaSuelta, 0, { ...condiciones, globos: [], ropa: [] }), { y: tope } = badana();
    let sigue = 1.5;
    for (const q of camino) {
      if (q.z > 5.4) break;
      if (q.z < sigue) continue;
      sigue += 0.42;
      const [x, y] = P(q.x, q.y, q.z), k = (tensa ? 1 : 0.7) * (1.1 - q.z / 6);
      if (y > tope - 14) continue;
      c.beginPath(); c.arc(x, y, limitar(7 / q.z, 1.8, 4.2), 0, 7);
      c.lineWidth = 1.6; c.strokeStyle = `rgb(74 56 44 / ${0.6 * k})`; c.stroke();
      c.fillStyle = `rgb(255 250 232 / ${k})`; c.fill();
    }
  }

  /** El globo con el que contesta: sale de su mano y se viene encima. */
  function pintarVenganza(): void {
    if (!venganza || estado !== 'golpe' || t < LANZA || t >= LLEGA) return;
    const k = (t - LANZA) / (LLEGA - LANZA), [x0, y0] = P(vecinoX() + VECINO.mano, 2, VECINO.z), a = k ** 2.2;
    pintarGlobo('grande', mezclar(x0, w * 0.5, k ** 1.4), mezclar(y0, h * 0.45, k ** 1.4) - Math.sin(k * Math.PI) * h * 0.13, mezclar(8, w * 0.42, a), k * 5, false);
  }

  /** El agua que resbala por la pantalla. */
  function pintarAgua(): void {
    if (empapa < 0) return;
    const f = limitar(1 - empapa / 1.75), abre = limitar(empapa * 9);
    if (!f) return;
    if (empapa < 0.12 && !calma) { c.fillStyle = `rgb(214 236 246 / ${0.75 * (1 - empapa / 0.12)})`; c.fillRect(0, 0, w, h); }
    c.save();
    c.globalAlpha = Math.min(1, f * 2.2);
    for (const o of CHORROS) {
      const r = o.r * w * (0.5 + 0.5 * abre), x = o.x * w, y = o.y * h, cae = o.cae * h * suave(limitar(empapa / 1.5));
      const gota = (dx: number, dy: number, s: number) => {
        c.beginPath();
        for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, d = r * s * (1 + 0.13 * Math.sin(a * 3 + o.x * 20) + 0.07 * Math.sin(a * 5 + o.y * 30)); c.lineTo(x + dx + Math.cos(a) * d, y + dy + Math.sin(a) * d); }
        c.closePath();
      };
      c.fillStyle = 'rgb(126 182 214 / .5)';
      // Mancha y chorro en un solo trazo, para que no se marque donde se pisan.
      gota(2, 3, 1.04);
      c.roundRect(x - r * 0.13, y, r * 0.26, r + cae, r * 0.13);
      c.moveTo(x + r * 0.22, y + r + cae); c.arc(x, y + r + cae, r * 0.22, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgb(214 236 246 / .5)'; gota(-1, -1, 0.86); c.fill();
      c.fillStyle = 'rgb(255 255 255 / .8)';
      c.beginPath(); c.ellipse(x - r * 0.35, y - r * 0.4, r * 0.24, r * 0.13, -0.6, 0, 7); c.fill();
    }
    c.restore();
  }

  /** A la izquierda, el tiro visto de lado y a escala; a la derecha, por dónde ha pasado del globo más cercano. */
  function pintarFicha(): void {
    const { camino, roce, reventados } = vuelo!, diana = !reventados.length && roce && roce.falta < 1.2 ? roce : null, ancho = 248, alto = 104, corte = diana ? 162 : ancho, suelto = alto - 14;
    const m = Math.min((corte - 28) / 12.4, (suelto - 27) / Math.max(3.5, cima)), X = (z: number) => 14 + z * m, Y = (y: number) => suelto - y * m;
    c.save();
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.translate((w - ancho) / 2, punteria.offsetTop + punteria.offsetHeight - alto);
    c.globalAlpha = ficha * 0.97;
    papel(c, ancho, alto);
    c.fillStyle = '#dd9c76'; c.fillRect(0, suelto, corte, alto);
    c.fillStyle = '#c98663'; c.fillRect(X(MURO.z), Y(MURO.alto), 3, MURO.alto * m);
    c.lineWidth = 2.2; c.strokeStyle = c.fillStyle = TINTA; c.lineCap = c.lineJoin = 'round';
    // Quien tira y el vecino.
    for (const [z, alza] of [[0, 1.35], [VECINO.z + 0.5, 1.4]] as const) {
      c.beginPath(); c.moveTo(X(z), Y(0)); c.lineTo(X(z), Y(1.3)); c.moveTo(X(z), Y(1.2)); c.lineTo(X(z ? z - 0.45 : 0.45), Y(alza)); c.stroke();
      c.beginPath(); c.arc(X(z), Y(1.62), 2.6, 0, 7); c.fill();
    }
    c.lineWidth = 1.4;
    for (const { z, alto: suyo } of CUERDAS) { c.beginPath(); c.moveTo(X(z), Y(0)); c.lineTo(X(z), Y(suyo)); c.strokeStyle = 'rgb(74 56 44 / .28)'; c.stroke(); }
    globos.forEach((g, n) => {
      const q = globoEn(condiciones, g, salida);
      if (gastados.has(n) && !reventados.includes(n)) return;
      c.beginPath(); c.arc(X(q.z), Y(q.y), 2.7, 0, 7); c.fillStyle = COLOR[g.clase]; c.fill();
    });
    c.beginPath();
    for (let i = 0; i <= paso; i += 4) c.lineTo(X(camino[i]!.z), Y(camino[i]!.y));
    c.strokeStyle = '#6d5a4c'; c.lineWidth = 1.8; c.stroke();
    const q = camino[paso]!;
    c.beginPath(); c.arc(X(Math.min(12.6, q.z)), Y(Math.max(0.1, q.y)), 3, 0, 7); c.fillStyle = TINTA; c.fill();

    if (diana) {
      const { clase } = globos[diana.globo]!, radio = GLOBOS[clase].radio, sitio = 28, f = Math.min(sitio / 2.2 / radio, (sitio - 3) / Math.hypot(diana.x, diana.y)), cx = corte + (ancho - corte) / 2 - 4, cy = 62;
      c.save();
      c.beginPath(); c.arc(cx, cy, sitio + 3, 0, 7); c.fillStyle = '#cfe2ea'; c.fill(); c.clip();
      pintarGlobo(clase, cx, cy, radio * f, 0, false);
      const x = cx + diana.x * f, y = cy - diana.y * f;
      c.lineWidth = 1.4; c.strokeStyle = 'rgb(74 56 44 / .5)'; c.setLineDash([3, 3]);
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(x, y); c.stroke();
      c.setLineDash([]);
      c.beginPath(); c.arc(x, y, 3.6, 0, 7); c.fillStyle = CORAL; c.fill(); c.lineWidth = 1.6; c.strokeStyle = TINTA; c.stroke();
      c.restore();
    }
    c.fillStyle = TINTA;
    c.font = letra;
    c.textAlign = 'center';
    c.fillText(aviso, ancho / 2, 21, ancho - 20);
    c.restore();
  }

  function pintar(): void {
    const k = 1 + zoom * 1.15, temblor = sacudida ** 2 * 6, PA = PINTURA.ancho * e, PH = PINTURA.alto * e;
    // Lo que se mira se acerca al centro, y la pintura siempre llena la pantalla.
    const tx = limitar(mezclar(mira[0], w / 2, zoom) - mira[0] * k, w - (ox + PA) * k, -ox * k) + Math.sin(reloj * 71) * temblor;
    const ty = limitar(mezclar(mira[1], h * 0.46, zoom) - mira[1] * k, h - (oy + PH) * k, -oy * k) + Math.cos(reloj * 83) * temblor;
    const enPantalla = ([x, y]: [number, number]): [number, number] => [tx + x * k, ty + y * k];
    c.setTransform(ppp * k, 0, 0, ppp * k, tx * ppp, ty * ppp);
    c.drawImage(arte.azotea, ox, oy, PA, PH);
    pintarSuelo();

    // De fondo a frente, con la china donde le toca.
    const lejos = vuelo && estado !== 'suelta' ? vuelo.camino[paso]!.z : -1;
    let puesta = false;
    for (const [z, capa] of [[VECINO.z, pintarVecino], ...[2, 1, 0].map(f => [CUERDAS[f]!.z, () => pintarFila(f)] as const)] as const) {
      if (!puesta && lejos >= z) { pintarVuelo(); puesta = true; }
      capa();
    }
    if (!puesta) pintarVuelo();
    pintarMotas();

    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    if (seMueve()) pintarPrevision();
    if (baja < 1) pintarTirachinas();
    pintarVenganza();
    if (vuelo && ficha > 0 && estado === 'golpe') pintarFicha();
    pintarAgua();

    // Rótulos que siguen al dibujo.
    columna.classList.toggle('mandos', seMueve());
    columna.classList.toggle('ensena', tiro === 0 && estado === 'lista');
    columna.classList.toggle('apuntado', apuntado);
    mandoFuerza.relleno.style.height = mandoFuerza.pomo.style.top = `${fuerza * 100}%`;
    poner(mandoFuerza.valor, `${coma(redondo(quiere.fuerza * 100, 2), 1)} %`);
    poner(velocidad, `${coma(velocidadDe(quiere.fuerza), 1)} m/s`);
    poner(verAlza.valor, `${coma(quiere.alza, 1)}°`);
    poner(verGiro.valor, `${coma(Math.abs(quiere.giro), 1)}°${lado(quiere.giro)}`);
    poner(ayuda, apuntado ? 'Tira de la barra y suelta' : 'Arrastra para apuntar');
    const [gx, gy] = enPantalla(P(vecinoX() + 0.12, 1.72, VECINO.z)), arriba = op.marca ? 218 : 182;
    globo.style.left = `${limitar(gx, 12, w - 146)}px`;
    globo.style.top = `${Math.max(gy, arriba + 40)}px`;
    if (vuelo?.puntos && estado === 'golpe') {
      const q = reventones().at(-1)!.p, [x, y] = enPantalla(P(q.x, q.y, q.z));
      premio.style.left = `${limitar(x + (x > w / 2 ? -64 : 64), 60, w - 60)}px`;
      premio.style.top = `${limitar(y - premio.offsetHeight, arriba - 10, punteria.offsetTop - 110)}px`;
    }
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchar.abort();
    raiz.remove();
  }

  medir();
  mide.observe(caja);
  cargar();
  animar(signal, dt => {
    mover(dt);
    // Tras la última china ya no queda nada que pintar.
    if (!signal.aborted) pintar();
  });
  return { cerrar };
}
