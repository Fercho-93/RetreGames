import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import {
  CORAL, TINTA, animar, arrastrar, calma, coma, crear, lado, laminas, largo, limitar, mezclar, montarEscena, montarTablero, papel, poner, redondo,
} from '../../nucleo/escena.ts';
import { sonidos } from '../../nucleo/sonido.ts';
import urlPaisaje from './arte/paisaje.webp';
import urlGlobos from './arte/globos.webp';
import urlHorqueta from './arte/horqueta.webp';
import urlTelas from './arte/telas.webp';
import './estilo.css';
import {
  ALZA_MAXIMA, ALZA_MINIMA, CARAMBOLA, CHINA, CUERDAS, FUERZA_MINIMA, GARRUCHA, GIRO_MAXIMO, GLOBOS, GOMA, HORQUETA, PASO, PUNTOS_MAXIMOS, TIRADAS, TRIGO,
  anclaEn, anotar, bordes, corregir, crearCondiciones, cuerdaEn, garruchaEn, globoEn, ladeoDe, ladeoTela, lanzar, pulso, simular, valor, velocidadDe,
  type Clase, type Jugada, type Punto, type Vuelo,
} from './reglas.ts';

// Arrastrar apunta y la barra tensa la goma: al soltarla, sale la china. Nada de lo que cuelga se para, ni mientras se apunta.
// El reloj de la partida es el mismo con el que se calcula el tiro, y la horqueta está en la misma perspectiva que el campo: lo que se ve es lo que hay.

/** Grados que se mueve la puntería por punto de dedo. */
const GRADOS = 0.05;
/** Cómo está pintado el campo: horizonte, distancia focal y altura de los ojos. */
const PINTURA = { ancho: 1080, alto: 1920, horizonte: 860, focal: 1900, ojo: 1.6 };
/** La horqueta en su lámina: medio hueco, la línea de las gomas, y lo que mide de verdad ese medio hueco. */
const HUECO = 142, LINEA = 90, MEDIO = 0.0467;
/** Dónde está cada globo en su tira, y cada tela en la suya, a 500 puntos por metro. */
const TIRA: Record<Clase, number> = { grande: 0, mediano: 1, pequeno: 2, dorado: 3, movil: 4 };
const TELAS = [0, 290], TEJIDO = 500;
const COLOR: Record<Clase, string> = { grande: '#4b92cc', mediano: '#4eab8a', pequeno: '#dc6f8a', dorado: '#eab53e', movil: '#d9674c' };

type Estado = 'lista' | 'tensa' | 'suelta' | 'vuela' | 'golpe';
/** `solido`: color, si es un trozo de globo o polvo y no una gota. */
interface Mota { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; dura: number; r: number; solido: string }

const suave = (k: number) => k * k * (3 - 2 * k);

let arte: Record<'campo' | 'globos' | 'horqueta' | 'telas', HTMLImageElement>;
export async function montar(): Promise<void> {
  await montarEscena();
  const [campo, globos, horqueta, telas] = await laminas(urlPaisaje, urlGlobos, urlHorqueta, urlTelas) as [HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement];
  arte = { campo, globos, horqueta, telas };
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const condiciones = crearCondiciones(op.semilla), { globos, telas, viento } = condiciones, jugadas: Jugada[] = [];
  const tablero = montarTablero(caja, 'tirachinas', urlPaisaje, op, TIRADAS, ['Altura', 'Dirección'], true, '×2');
  const { raiz, columna, datos, punteria, lecturas: [verAlza, verGiro], premio, ayuda, letra } = tablero, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!, familia = letra.slice(letra.indexOf('px') + 3);
  crear('', datos, 'span').textContent = 'Viento';
  crear(viento < 0 ? 'veleta izda' : 'veleta', datos, 'span');
  crear('', datos, 'span').textContent = `${coma(Math.abs(viento))} m/s`;
  const mandoFuerza = tablero.mando('fuerza', 'Goma'), velocidad = crear('velocidad', mandoFuerza.zona);

  // ---- Cámara: la misma con la que está pintado el campo ----

  let w = 1, h = 1, ppp = 1, e = 1, ox = 0, oy = 0;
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
  }
  /** Puntos por metro a esa distancia. */
  const escala = (z: number) => e * PINTURA.focal / z;
  const P = (x: number, y: number, z: number): [number, number] => {
    const k = escala(z);
    return [ox + e * PINTURA.ancho / 2 + x * k, oy + e * PINTURA.horizonte + (PINTURA.ojo - y) * k];
  };

  // ---- Estado de la partida ----

  let estado: Estado = 'lista', t = 0, tiro = 0, puntos = 0;
  /** El reloj con el que se mece todo; durante un reventón va más despacio. */
  let reloj = 0;
  /** Lo que marcan los mandos es lo que se dibuja y lo que sale: nada va por detrás del dedo. */
  const quiere = { giro: 0, alza: 8, fuerza: 0 };
  let aguante = 0, llega = 0, fuerzaSuelta = 0.6, crujido = 0;
  let vuelo: Vuelo | null = null, salida = 0, paso = 0, oidos = 0, cima = 0, ficha = 0, aviso: string[] = [], baja = 0;
  /** Los que ya no están. En la prueba no se gasta ninguno. */
  const gastados = new Set<number>();
  let motas: Mota[] = [], golpeTela: { cual: number; x: number; y: number; t: number } | null = null;
  /** Desde dónde apunta el dedo, y si sigue puesto desde el turno anterior: entonces se cuenta desde donde esté. */
  let desde = { ...quiere }, sigue = false, recorrido = 1;
  let zoom = 0, mira: [number, number] = [0, 0], sacudida = 0, apuntado = false;

  const fin = () => vuelo!.sucesos.at(-1)!;
  const volando = () => estado === 'vuela' || estado === 'golpe';
  const roto = (n: number) => gastados.has(n) || volando() && vuelo!.sucesos.some(s => s.tipo === 'revienta' && s.cual === n && s.i <= paso);
  /** El último que ha reventado esta china hasta ahora. */
  const reventon = () => vuelo!.sucesos.filter(s => s.tipo === 'revienta' && s.i <= paso).at(-1);
  const sumar = (v: Vuelo) => Math.min(PUNTOS_MAXIMOS, puntos + valor(v.puntos, tiro));

  function pasar(a: Estado): void { estado = a; t = 0; }

  function cargar(): void {
    quiere.fuerza = 0;
    vuelo = golpeTela = null;
    paso = llega = 0;
    motas = [];
    premio.classList.remove('ver');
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

  function soltar(): void {
    const { giro, alza, fuerza } = quiere;
    if (fuerza < FUERZA_MINIMA) { pasar('lista'); return; }
    // Se tira con la jugada ya redondeada: así el recálculo da exactamente lo mismo.
    const jugada = anotar(giro, alza, fuerza, aguante, reloj + GOMA);
    salida = jugada[4] / 1000;
    vuelo = simular(condiciones, jugada, gastados);
    if (tiro) {
      jugadas.push(jugada);
      op.alAvanzar({ puntos: sumar(vuelo), jugadas: [...jugadas] });
    }
    fuerzaSuelta = fuerza;
    paso = oidos = 0;
    cima = Math.max(...vuelo.camino.map(q => q.y));
    columna.classList.add('repite');
    mandoFuerza.previo.style.top = `${fuerza * 100}%`;
    verAlza.antes.textContent = `antes ${coma(alza, 1)}°`;
    verGiro.antes.textContent = `antes ${coma(Math.abs(giro), 1)}°${lado(giro)}`;
    sonidos.gomazo(fuerza);
    pasar('suelta');
  }

  const vertical = (n: number) => `${n > 0 ? 'Sube' : 'Baja'} ${coma(Math.abs(n), 1)}°`;
  const gira = (n: number) => `gira ${coma(Math.abs(n), 1)}°${lado(n)}`;
  /** Qué ha pasado y, si ha fallado, de qué globo se habla, por dónde le ha pasado y cuánto hay que mover cada mando. */
  function explicar(): string[] {
    const { reventados, roce } = vuelo!, { tipo, cual, p } = fin(), cuando = (i: number) => salida + i * PASO;
    if (reventados.length) {
      const clases = reventados.map(n => GLOBOS[globos[n]!.clase]), varios = clases.length > 1;
      const suma = clases.map(g => g.puntos).join(' + ') + (varios ? ` + ${CARAMBOLA * (clases.length - 1)} de propina` : '');
      return [tiro === TIRADAS ? `Doble: 2 × ${varios ? `(${suma})` : suma}` : varios ? suma : `Globo ${clases[0]!.nombre}: ${suma}`];
    }
    if (tipo === 'tela') {
      const faltan = bordes(telas[cual]!, viento, cuando(vuelo!.camino.length - 1), p.x, p.y), n = faltan.indexOf(Math.min(...faltan)), grados = Math.ceil(faltan[n]! / (p.z - HORQUETA.z) * 573) / 10, frase = n < 2 ? vertical(n ? -grados : grados) : gira(n === 2 ? -grados : grados);
      return [`En la tela, a ${largo(faltan[n]!)} del borde`, frase[0]!.toUpperCase() + frase.slice(1)];
    }
    if (!roce) return ['Se ha quedado corta', 'Más goma o más altura'];
    const partes: string[] = [], { giro, alza } = quiere, p0 = pulso(aguante, fuerzaSuelta), g = globos[roce.globo]!, { z } = CUERDAS[g.fila]!, cruza = vuelo!.camino.findIndex(q => q.z >= z);
    // Se corrige hacia donde el globo está de media: en la próxima china no estará donde lo ha pillado esta.
    const enMedio = { ...g, vaiven: 0 }, bien = corregir({ ...condiciones, globos: [enMedio] }, 0, giro + p0.giro, alza + p0.alza, fuerzaSuelta, salida), hasta = cuando(cruza < 0 ? vuelo!.camino.length - 1 : cruza);
    if (Math.abs(roce.y) >= 0.03) partes.push(`${largo(roce.y)} ${roce.y > 0 ? 'alta' : 'baja'}`);
    if (Math.abs(roce.x) >= 0.03) partes.push(`${largo(roce.x)} a la${lado(roce.x)}`);
    const donde = `Al de ${GLOBOS[g.clase].puntos}: ${partes.join(' · ')}`;
    if (!bien) return [donde, 'Con esa goma no llega: tensa más'];
    const sube = redondo(bien.alza - alza, 10), vira = redondo(bien.giro - giro, 10), arreglo = Math.abs(sube) > 0.1 ? [vertical(sube)] : [];
    // En la garrucha no se corrige el sitio, sino el momento: cuándo pasa el globo por donde ha pasado la china.
    const va = g.fila === GARRUCHA ? (globoEn(condiciones, g, hasta + 0.02).x - globoEn(condiciones, g, hasta - 0.02).x) / 0.04 : 0, espera = (roce.x - p0.giro * (z - HORQUETA.z) / 57.3) / va;
    if (Math.abs(roce.x) >= 0.03 && Math.abs(espera) < 1.2) arreglo.push(`suelta ${coma(Math.max(0.1, Math.abs(espera)), 1)} s ${espera > 0 ? 'más tarde' : 'antes'}`);
    else if (Math.abs(vira) > 0.1) arreglo.push(gira(vira));
    if (!arreglo.length) {
      const mecido = Math.abs(globoEn(condiciones, g, hasta).x - globoEn(condiciones, enMedio, hasta).x) / (z - HORQUETA.z) * 57.3;
      return [donde, `Bien apuntada: ${mecido > Math.hypot(p0.giro, p0.alza) ? 'se ha mecido el globo' : 'ha sido el pulso'}`];
    }
    const frase = arreglo.join(' · ');
    return [donde, frase[0]!.toUpperCase() + frase.slice(1)];
  }

  function parar(): void {
    const { puntos: suyos, reventados } = vuelo!, gana = valor(suyos, tiro);
    if (tiro) {
      puntos = sumar(vuelo!);
      for (const n of reventados) gastados.add(n);
    }
    tablero.apuntar(tiro, gana);
    tablero.rotular(tiro, puntos);
    if (gana) {
      premio.textContent = `+${gana}`;
      premio.classList.toggle('oro', gana >= 50);
      premio.classList.add('ver');
      if (gana >= 50) sonidos.fanfarria();
    } else sonidos.fallo();
    aviso = explicar();
    pasar('golpe');
  }

  // ---- Dedos ----

  const escuchar = new AbortController(), { signal } = escuchar;
  const seMueve = () => estado === 'lista' || estado === 'tensa';
  /** Un toque tras el golpe pasa ya a la siguiente. */
  const puede = (alTocar: boolean) => {
    if (alTocar && estado === 'golpe' && t > 0.5 && tiro < TIRADAS) siguiente();
    return seMueve();
  };

  /** Lo que marcaba cada mando antes de cada cambio. El dedo rueda un poco al levantarse: si apenas ha movido, vale lo de antes. */
  type Mando = keyof typeof quiere;
  const huella: Record<Mando, { t: number; n: number }[]> = { giro: [], alza: [], fuerza: [] };
  function marcar(mando: Mando, n: number): void {
    if (n === quiere[mando]) return;
    huella[mando].push({ t: performance.now(), n: quiere[mando] });
    quiere[mando] = n;
  }
  function asentar(mando: Mando, rueda: number): void {
    const antes = huella[mando].find(o => o.t > performance.now() - 70);
    if (antes && Math.abs(antes.n - quiere[mando]) <= rueda) quiere[mando] = antes.n;
    huella[mando] = [];
  }

  arrastrar(lienzo, signal, puede, {
    empezar: () => { desde = { ...quiere }; sigue = false; },
    llevar: (dx, dy) => {
      if (sigue) { desde = { ...quiere, giro: quiere.giro - dx * GRADOS, alza: quiere.alza + dy * GRADOS }; sigue = false; }
      marcar('giro', redondo(limitar(desde.giro + dx * GRADOS, -GIRO_MAXIMO, GIRO_MAXIMO), 10));
      marcar('alza', redondo(limitar(desde.alza - dy * GRADOS, ALZA_MINIMA, ALZA_MAXIMA), 10));
      if (Math.hypot(dx, dy) > 30) apuntado = true;
    },
    acabar: () => { if (seMueve()) { asentar('giro', 0.15); asentar('alza', 0.15); } },
  });
  arrastrar(mandoFuerza.zona, signal, puede, {
    empezar: (_, y) => {
      // Si empieza muy abajo queda poco sitio: el mismo tirón en menos recorrido.
      recorrido = limitar(raiz.getBoundingClientRect().bottom - 24 - y, 70, mandoFuerza.carril.clientHeight);
      quiere.fuerza = aguante = 0;
      pasar('tensa');
    },
    llevar: (_, dy) => marcar('fuerza', redondo(limitar(dy / recorrido), 200)),
    acabar: suelta => {
      if (estado !== 'tensa') return;
      asentar('fuerza', 0.015);
      if (suelta) soltar(); else pasar('lista');
    },
  });

  // ---- Avance ----

  /** El agua sale hacia todos lados y sigue un poco a la china; los trozos de goma, más deprisa. */
  function reventar(q: Punto, clase: Clase): void {
    const { radio } = GLOBOS[clase], cuantas = calma ? 6 : Math.round(16 + radio * 90);
    for (let i = 0; i < cuantas; i++) {
      const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1), v = 0.4 + Math.random() * 1.8, solido = i < 5 ? COLOR[clase] : '';
      const x = Math.cos(a) * Math.sin(b), y = Math.cos(b), z = Math.sin(a) * Math.sin(b), k = solido ? 1.7 : 1;
      motas.push({
        x: q.x + x * radio * 0.7, y: q.y + y * radio * 0.7, z: q.z + z * radio * 0.7, vx: x * v * k, vy: y * v * k + 0.4, vz: z * v * 0.6 + 0.4,
        t: 0, dura: 1.2, r: (solido ? 0.018 : 0.012 + 0.03 * Math.random() ** 2) * (0.7 + radio * 3), solido,
      });
    }
    sonidos.reventon(limitar(radio / 0.16));
    if (!calma) sacudida = Math.max(sacudida, 0.35 + radio * 2);
  }

  function andar(): void {
    const { camino, sucesos } = vuelo!;
    paso = limitar(Math.floor((reloj - salida) / PASO), 0, camino.length - 1);
    for (; oidos < sucesos.length && sucesos[oidos]!.i <= paso; oidos++) {
      const { tipo, p, cual } = sucesos[oidos]!;
      if (tipo === 'revienta') reventar(p, globos[cual]!.clase);
      else if (tipo === 'tela') { golpeTela = { cual, x: p.x, y: p.y, t: 0 }; sonidos.trapo(); } else if (tipo !== 'lejos') {
        sonidos.seco();
        // Un poco de tierra o de paja que salta.
        for (let i = 0; i < 7; i++) motas.push({ x: p.x, y: p.y + 0.01, z: p.z, vx: Math.random() * 0.8 - 0.4, vy: 0.4 + Math.random() * 0.8, vz: -0.3 * Math.random(), t: 0, dura: 0.5, r: 0.012 + 0.014 * Math.random(), solido: tipo === 'trigo' ? '#d9b866' : '#b98f5f' });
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
    const lento = dt * ritmo();
    reloj += lento;
    t += dt;
    llega = Math.min(1, llega + dt * 3);
    if (golpeTela) golpeTela.t += dt;
    if (estado === 'tensa') {
      if (quiere.fuerza >= FUERZA_MINIMA) aguante += dt;
      if (Math.abs(quiere.fuerza - crujido) > 0.07) { crujido = quiere.fuerza; sonidos.goma(crujido); }
    } else if (estado === 'lista') quiere.fuerza = Math.max(0, quiere.fuerza - dt * 5);
    else if (estado === 'suelta' && reloj >= salida) pasar('vuela');
    if (estado === 'vuela') andar();
    else if (estado === 'golpe' && t > (vuelo!.puntos ? 2 : 3.2)) siguiente();
    if (signal.aborted) return;

    for (const m of motas) {
      m.t += lento;
      m.vy -= 9.81 * lento;
      m.x += m.vx * lento; m.y = Math.max(0, m.y + m.vy * lento); m.z += m.vz * lento;
    }
    motas = motas.filter(m => m.t < m.dura && m.y > 0);
    ficha = estado === 'golpe' ? Math.min(1, ficha + dt * 4) : Math.max(0, ficha - dt * 5);
    baja = estado === 'golpe' || estado === 'vuela' && t > 0.12 ? Math.min(1, baja + dt * 4) : Math.max(0, baja - dt * 5);
    sacudida = Math.max(0, sacudida - dt * 3);

    // La cámara se va detrás de la china y se queda un momento donde ha dado. Si no ha dado a nada, vuelve ya.
    let cerca = 0, busca = P(0, 1.9, 9);
    if (!calma && (estado === 'vuela' || estado === 'golpe' && t < 0.8)) {
      const hito = reventon()?.p ?? (estado === 'golpe' && fin().tipo !== 'tela' ? null : vuelo!.camino[paso]!);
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
      const [nx, ny] = r > 9 ? [0, r * 0.1] : [r + 8, 1];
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
    c.fillStyle = 'rgb(74 52 38 / .2)'; c.fill();
  }

  function pintarSombras(): void {
    globos.forEach((g, n) => { if (!roto(n)) { const q = globoEn(condiciones, g, reloj); sombra(q.x, q.y, q.z, GLOBOS[g.clase].radio); } });
    for (const { fila, x, ancho, alto } of telas) sombra(x, CUERDAS[fila]!.alto - alto / 2, CUERDAS[fila]!.z, ancho / 2);
  }

  /** Una cuerda con todo lo que cuelga de ella. */
  function pintarFila(fila: number): void {
    const { z, poste, comba } = CUERDAS[fila]!, k = escala(z), grueso = Math.max(1.1, 0.012 * k), llanta = 0.045;
    const cuerda = (dy: number, color: string, ancho: number) => {
      c.beginPath();
      for (let i = 0; i <= 12; i++) { const x = (i / 6 - 1) * poste, [px, py] = P(x, cuerdaEn(fila, x), z); c.lineTo(px, py + dy); }
      c.strokeStyle = color; c.lineWidth = ancho; c.stroke();
    };
    if (fila === GARRUCHA) {
      // La cuerda da la vuelta en dos ruedas, y las ruedas giran lo que ella corre.
      cuerda(-2 * llanta * k, '#e6d5b2', grueso * 0.8);
      for (const l of [-1, 1]) {
        const [x, y] = P(l * poste, cuerdaEn(fila, poste) + llanta, z), a = garruchaEn(condiciones, reloj) / llanta;
        c.beginPath(); c.arc(x, y, llanta * k, 0, 7); c.fillStyle = '#8a5a38'; c.fill(); c.lineWidth = Math.max(1, 0.01 * k); c.strokeStyle = TINTA; c.stroke();
        c.beginPath(); c.moveTo(x - Math.cos(a) * llanta * k * 0.8, y - Math.sin(a) * llanta * k * 0.8); c.lineTo(x + Math.cos(a) * llanta * k * 0.8, y + Math.sin(a) * llanta * k * 0.8); c.stroke();
      }
    }
    cuerda(grueso * 0.6, 'rgb(74 56 44 / .55)', grueso);
    cuerda(0, '#f6ead0', grueso);

    telas.forEach((tela, i) => {
      if (tela.fila !== fila) return;
      const [px, py] = P(tela.x, cuerdaEn(fila, tela.x), z), a = ladeoTela(tela, viento, reloj), an = tela.ancho * k, al = tela.alto * k;
      c.save();
      c.translate(px, py);
      // Los mismos bordes con los que se calcula: arriba siguen la cuerda y los lados se ladean con el viento.
      c.transform(1, -2 * comba * tela.x / poste ** 2, Math.sin(a), Math.cos(a), 0, 0);
      c.drawImage(arte.telas, TELAS[i]!, 0, tela.ancho * TEJIDO, tela.alto * TEJIDO, -an / 2, 0, an, al);
      if (golpeTela?.cual === i && golpeTela.t < 0.7) {
        // El golpe hace una onda que corre por la tela.
        const f = golpeTela.t / 0.7, s = (cuerdaEn(fila, golpeTela.x) - golpeTela.y) / Math.cos(a), u = golpeTela.x - tela.x - Math.sin(a) * s;
        c.beginPath(); c.rect(-an / 2, 0, an, al); c.clip();
        for (const [r, color] of [[0.05, '110 86 58'], [0.02, '255 250 232']] as const) {
          c.beginPath(); c.arc(u * k, s * k, (r + f * 0.3) * k, 0, 7);
          c.lineWidth = 0.035 * k; c.strokeStyle = `rgb(${color} / ${0.45 * (1 - f)})`; c.stroke();
        }
      }
      c.restore();
    });

    globos.forEach((g, n) => {
      if (g.fila !== fila) return;
      const { radio } = GLOBOS[g.clase], a = ladeoDe(condiciones, g, reloj), xa = anclaEn(condiciones, g, reloj), [ax, ay] = P(xa, cuerdaEn(fila, xa), z), fuera = roto(n);
      // Al volver tras la prueba, se hinchan.
      const crece = tiro === 1 && llega < 1 ? 1 - (1 - llega) ** 3 * (1 - 0.6 * Math.sin(llega * 9)) : 1;
      const l = (g.hilo - radio * 0.12) * k * (fuera ? 0.7 : 1), hx = ax + Math.sin(a) * l, hy = ay + Math.cos(a) * l;
      c.lineWidth = Math.max(1, 0.008 * k); c.strokeStyle = '#f6ead0';
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(hx, hy); c.stroke();
      if (fila === GARRUCHA) { c.beginPath(); c.arc(ax, ay, Math.max(1.6, 0.02 * k), 0, 7); c.fillStyle = TINTA; c.fill(); }
      if (fuera) { c.beginPath(); c.ellipse(hx, hy + 2, 0.018 * k, 0.04 * k, -a, 0, 7); c.fillStyle = COLOR[g.clase]; c.fill(); return; }
      const q = globoEn(condiciones, g, reloj), [x, y] = P(q.x, q.y, q.z);
      pintarGlobo(g.clase, x, y, radio * k * crece, -a);
    });
  }

  function pintarMotas(): void {
    for (const m of motas) {
      const [x, y] = P(m.x, m.y, m.z), f = 1 - m.t / m.dura, r = Math.max(1, m.r * escala(m.z));
      c.beginPath();
      if (m.solido) { c.ellipse(x, y, r * 1.3, r * 0.6, m.t * 14 + m.vx, 0, 7); c.fillStyle = m.solido; } else {
        // Gotas estiradas hacia donde van.
        c.ellipse(x, y, r * (1 + Math.min(1.4, Math.hypot(m.vx, m.vy) * 0.25)), r, Math.atan2(-m.vy, m.vx), 0, 7);
        c.fillStyle = `rgb(${m.r > 0.025 ? '158 206 230' : '224 242 250'} / ${0.9 * Math.min(1, f * 3)})`;
      }
      c.fill();
    }
    if (!volando()) return;
    // El fogonazo del reventón.
    for (const { i, tipo, p, cual } of vuelo!.sucesos) {
      const pasa = (reloj - salida) / PASO - i;
      if (tipo !== 'revienta' || pasa < 0 || pasa > 16) continue;
      const [x, y] = P(p.x, p.y, p.z), r = GLOBOS[globos[cual]!.clase].radio * escala(p.z) * (1 + pasa / 9);
      c.beginPath();
      for (let j = 0; j < 26; j++) { const a = j / 26 * Math.PI * 2, d = r * (j % 2 ? 0.72 : 1.12 + 0.16 * Math.sin(j * 5)); c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
      c.closePath();
      c.fillStyle = `rgb(196 229 243 / ${0.85 * (1 - pasa / 16)})`; c.fill();
    }
  }

  /** La horqueta no se mueve de donde sale la china. La badana va detrás mientras se tensa; al soltarla se pasa de largo y tiembla. */
  function pintarTirachinas(): void {
    const { giro, alza, fuerza } = quiere, p = estado === 'tensa' ? pulso(aguante, fuerza) : { giro: 0, alza: 0 }, [tx, py] = P(HORQUETA.x, HORQUETA.y, HORQUETA.z), k = escala(HORQUETA.z) * MEDIO / HUECO;
    const ty = py + (1 - llega) ** 3 * h * 0.12 + suave(baja) * h * 0.5, ladea = giro * 0.008, hx = HUECO * k;
    const tira = estado === 'suelta' ? fuerza * Math.cos(limitar(t / GOMA) * Math.PI / 2) : volando() ? -fuerza * 0.55 * Math.sin(Math.min(9, t * 42)) * Math.exp(-t * 9) : fuerza;
    const abre = 1 + Math.max(0, tira) * 0.45, r0 = CHINA * escala(HORQUETA.z), r = r0 * abre;
    const x = tx + (p.giro * 0.02 - giro * tira * 0.004) * w, y = ty + tira * h * (0.15 + alza * 0.001) - p.alza * h * 0.008;
    c.save();
    c.translate(tx, ty);
    c.rotate(ladea);
    c.drawImage(arte.horqueta, -260 * k, -LINEA * k, 520 * k, 720 * k);
    c.restore();
    for (const l of [-1, 1]) {
      const ax = tx + l * hx * Math.cos(ladea), ay = ty + l * hx * Math.sin(ladea), bx = x + l * r * 1.5, fina = 1 - 0.35 * fuerza, ga = 12 * k * fina, gb = 13 * k * fina * abre, n = Math.hypot(y - ay, bx - ax) || 1, nx = (y - ay) / n, ny = -(bx - ax) / n;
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
    }
    c.beginPath(); c.ellipse(x, y, r * 2, r * 1.25, 0, 0, 7); c.fillStyle = '#5b3b26'; c.fill();
    c.beginPath(); c.ellipse(x, y - r * 0.12, r * 1.8, r * 1.02, 0, 0, 7); c.fillStyle = '#8a5a38'; c.fill();
    if (!volando()) pintarChina(x, y, r);
  }

  function pintarChina(x: number, y: number, r: number): void {
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = '#7d4a34'; c.fill();
    c.beginPath(); c.arc(x - r * 0.12, y - r * 0.14, r * 0.8, 0, 7); c.fillStyle = '#b5745a'; c.fill();
    if (r > 4) { c.beginPath(); c.arc(x - r * 0.32, y - r * 0.36, r * 0.28, 0, 7); c.fillStyle = '#e3b196'; c.fill(); }
  }

  /** Dónde se ve la china en ese momento del vuelo, también entre dos pasos. */
  function situar(s: number, cae = 0): [x: number, y: number, r: number] {
    const { camino } = vuelo!, a = camino[Math.floor(s)]!, b = camino[Math.ceil(s)]!, k = s % 1, z = mezclar(a.z, b.z, k);
    return [...P(mezclar(a.x, b.x, k), Math.max(CHINA, mezclar(a.y, b.y, k) - cae), z), Math.max(2.4 / (1 + zoom * 0.6), CHINA * escala(z))];
  }

  function pintarVuelo(): void {
    const viejo = estado === 'golpe' ? t : 0, s = limitar((reloj - salida) / PASO, 0, vuelo!.camino.length - 1);
    c.lineCap = 'butt';
    for (let i = Math.max(3, s - 90); i <= s; i += 3) {
      const a = situar(i - 3), b = situar(i), k = 1 - (s - i) / 90 - viejo * 1.6;
      if (k <= 0) continue;
      c.strokeStyle = `rgb(255 250 232 / ${0.6 * k})`; c.lineWidth = Math.max(1, b[2] * 1.3 * k);
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    }
    // La que para una tela resbala hasta el suelo; en el trigo desaparece.
    if (estado === 'vuela' || fin().tipo === 'suelo' || fin().tipo === 'tela') pintarChina(...situar(s, viejo ** 2 * 4.9));
  }

  /** El principio del vuelo, en puntos y tal como va a ser. El resto lo pone quien juega. Sin tensar, con la goma de antes. */
  function pintarPrevision(): void {
    const tensa = estado === 'tensa' && quiere.fuerza >= FUERZA_MINIMA, p = tensa ? pulso(aguante, quiere.fuerza) : { giro: 0, alza: 0 };
    const { camino } = lanzar(quiere.giro + p.giro, quiere.alza + p.alza, tensa ? quiere.fuerza : fuerzaSuelta, 0, { ...condiciones, globos: [], telas: [] });
    let toca = 0.9;
    for (const q of camino) {
      if (q.z > 5.4) break;
      if (q.z < toca) continue;
      toca += 0.42;
      const [x, y] = P(q.x, q.y, q.z), k = (tensa ? 1 : 0.7) * (1.1 - q.z / 6);
      c.beginPath(); c.arc(x, y, limitar(7 / q.z, 1.8, 4.2), 0, 7);
      c.lineWidth = 1.6; c.strokeStyle = `rgb(74 56 44 / ${0.6 * k})`; c.stroke();
      c.fillStyle = `rgb(255 250 232 / ${k})`; c.fill();
    }
  }

  /** A la izquierda, el tiro visto de lado y a escala; a la derecha, por dónde ha pasado del globo más cercano. */
  function pintarFicha(): void {
    const { camino, roce, reventados } = vuelo!, diana = !reventados.length && fin().tipo !== 'tela' ? roce : null, ancho = 252, alto = aviso.length > 1 ? 126 : 108, corte = diana ? 164 : ancho, suelto = alto - 14, techo = aviso.length > 1 ? 46 : 28;
    const m = Math.min((corte - 28) / 12.4, (suelto - techo) / Math.max(3.4, cima)), X = (z: number) => 14 + z * m, Y = (y: number) => suelto - y * m;
    c.save();
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.translate((w - ancho) / 2, punteria.offsetTop + punteria.offsetHeight - alto);
    c.globalAlpha = ficha * 0.97;
    papel(c, ancho, alto);
    c.fillStyle = '#c9a06b'; c.fillRect(0, suelto, corte, alto);
    c.fillStyle = '#d9b866'; c.fillRect(X(TRIGO.z), Y(TRIGO.alto), corte - X(TRIGO.z) - (diana ? 0 : 10), TRIGO.alto * m);
    c.lineWidth = 1.4; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = 'rgb(74 56 44 / .3)';
    for (const { z, alto: suyo } of CUERDAS) { c.beginPath(); c.moveTo(X(z), Y(0)); c.lineTo(X(z), Y(suyo)); c.stroke(); }
    telas.forEach(({ fila, alto: suyo }) => { const { z, alto: cuelga } = CUERDAS[fila]!; c.fillStyle = '#dccbab'; c.fillRect(X(z) - 1.5, Y(cuelga), 3, suyo * m); });
    globos.forEach((g, n) => {
      if (gastados.has(n) && !reventados.includes(n)) return;
      const q = globoEn(condiciones, g, salida);
      c.beginPath(); c.arc(X(q.z), Y(q.y), 2.7, 0, 7); c.fillStyle = COLOR[g.clase]; c.fill();
    });
    c.beginPath();
    for (let i = 0; i <= paso; i += 4) c.lineTo(X(camino[i]!.z), Y(camino[i]!.y));
    c.strokeStyle = '#6d5a4c'; c.lineWidth = 1.8; c.stroke();
    const q = camino[paso]!;
    c.beginPath(); c.arc(X(Math.min(12.6, q.z)), Y(Math.max(0.1, q.y)), 3, 0, 7); c.fillStyle = TINTA; c.fill();

    if (diana) {
      const { clase } = globos[diana.globo]!, radio = GLOBOS[clase].radio, sitio = 28, f = Math.min(sitio / 2.2 / radio, (sitio - 3) / Math.hypot(diana.x, diana.y)), cx = corte + (ancho - corte) / 2 - 4, cy = alto - 42;
      c.save();
      c.beginPath(); c.arc(cx, cy, sitio + 3, 0, 7); c.fillStyle = '#cfe2ea'; c.fill(); c.clip();
      pintarGlobo(clase, cx, cy, radio * f, 0, false);
      const x = cx + diana.x * f, y = cy - diana.y * f;
      c.lineWidth = 1.4; c.strokeStyle = 'rgb(74 56 44 / .5)'; c.setLineDash([3, 3]);
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(x, y); c.stroke();
      c.setLineDash([]);
      c.beginPath(); c.arc(x, y, Math.max(2.4, CHINA * f), 0, 7); c.fillStyle = CORAL; c.fill(); c.lineWidth = 1.6; c.strokeStyle = TINTA; c.stroke();
      c.restore();
    }
    c.font = letra;
    c.textAlign = 'center';
    aviso.forEach((frase, i) => { c.fillStyle = i ? '#a8412c' : TINTA; c.fillText(frase, ancho / 2, 21 + i * 17, ancho - 20); });
    c.restore();
  }

  function pintar(): void {
    const k = 1 + zoom * 1.15, temblor = sacudida ** 2 * 6, PA = PINTURA.ancho * e, PH = PINTURA.alto * e;
    // Lo que se mira se acerca al centro, y la pintura siempre llena la pantalla.
    const tx = limitar(mezclar(mira[0], w / 2, zoom) - mira[0] * k, w - (ox + PA) * k, -ox * k) + Math.sin(reloj * 71) * temblor;
    const ty = limitar(mezclar(mira[1], h * 0.46, zoom) - mira[1] * k, h - (oy + PH) * k, -oy * k) + Math.cos(reloj * 83) * temblor;
    c.setTransform(ppp * k, 0, 0, ppp * k, tx * ppp, ty * ppp);
    c.drawImage(arte.campo, ox, oy, PA, PH);
    pintarSombras();

    // De fondo a frente, con la china donde le toca.
    let falta = volando();
    for (const fila of [2, GARRUCHA, 1, 0]) {
      if (falta && vuelo!.camino[paso]!.z >= CUERDAS[fila]!.z) { pintarVuelo(); falta = false; }
      pintarFila(fila);
    }
    if (falta) pintarVuelo();
    pintarMotas();

    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    if (baja < 1) pintarTirachinas();
    if (seMueve()) pintarPrevision();
    if (ficha > 0 && estado === 'golpe') pintarFicha();

    // Rótulos que siguen al dibujo.
    columna.classList.toggle('mandos', seMueve());
    columna.classList.toggle('ensena', tiro === 0 && estado === 'lista');
    columna.classList.toggle('apuntado', apuntado);
    mandoFuerza.relleno.style.height = mandoFuerza.pomo.style.top = `${quiere.fuerza * 100}%`;
    poner(mandoFuerza.valor, `${coma(redondo(quiere.fuerza * 100, 2), 1)} %`);
    poner(velocidad, `${coma(velocidadDe(quiere.fuerza), 1)} m/s`);
    poner(verAlza.valor, `${coma(quiere.alza, 1)}°`);
    poner(verGiro.valor, `${coma(Math.abs(quiere.giro), 1)}°${lado(quiere.giro)}`);
    poner(ayuda, apuntado ? 'Tira de la barra y suelta' : 'Arrastra para apuntar');
    if (vuelo?.puntos && estado === 'golpe') {
      const { p } = reventon()!, [x, y] = P(p.x, p.y, p.z), px = tx + x * k, arriba = op.marca ? 208 : 172;
      // En el hueco que deja el globo: a los lados están los demás.
      premio.style.left = `${limitar(px, 60, w - 60)}px`;
      premio.style.top = `${limitar(ty + y * k - premio.offsetHeight / 2, arriba, punteria.offsetTop - 130)}px`;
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
