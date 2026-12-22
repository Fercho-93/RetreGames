import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { CORAL, TINTA, animar, arrastrar, calma, coma, crear, laminas, limitar, mezclar, montarEscena, montarTablero, papel, poner } from '../../nucleo/escena.ts';
import { crearCoro, despertarSonido, sonarEnSilencio, sonidoDormido, sonidos } from '../../nucleo/sonido.ts';
import urlPaisaje from './arte/paisaje.webp';
import './estilo.css';
import {
  AFINA, ALTURAS, BUSCA, CLAVADA, COSTE, MAS_GRAVE, NOTAS_QUE_CUENTAN, PERDIDA, REPETICIONES, TIEMPO, crearPrograma, frecuencia, valorar, type Jugada,
} from './reglas.ts';

// Suena una nota y quien juega la busca de memoria. Los cables enseñan la onda de tu tono, tan apretada como aguda sea;
// con la nota solo vibran, sin decir a qué altura, y al final se ven las dos ondas y lo que hacen juntas.

/** Cómo está pintado el paisaje: los cables van de aislador a aislador. */
const PINTURA = { ancho: 1080, alto: 1920, cableX: 196, cableFin: 884, cableY: 700, salto: 62 };
/** Segundos: hasta que entra la nota, lo que dura y el silencio de después. Siempre iguales, para que todas se recuerden con la misma ventaja. */
const LLEGA = 0.7, ESCUCHA = 2, SILENCIO = 0.4;
/** Lo que sigue sonando tu tono al levantar el dedo. Poco: oírlo de más borra la nota que se recuerda. */
const SIGUE = 3;
/** Puntos de pantalla que rueda un dedo al tocar para volver a oírse: por la escena, donde tres ya son quince centésimas, no mueven nada. */
const ROCE = 4;
/** Con menos segundos que estos ya no se vende repetir: no daría tiempo a corregir. */
const JUSTO = 3;
/** Al acabar: la nota, la tuya y las dos a la vez, que si no casan tiemblan. */
const SUYA = 0.2, MIA = 1.3, JUNTAS = 2.4, FINAL: [number, number][] = [[SUYA, 0.9], [MIA, 0.9], [JUNTAS, 2.4]], FIN = 5;
/** Lo que tarda en callar la fanfarria. La nota siguiente la espera. */
const FIESTA = 1.3;
/** Ondas que hace en los cables la nota más grave. La más aguda hace cuatro veces más. */
const ONDAS = 2;
/** Los temblores más rápidos que esto, en hercios, no se siguen con la vista: se pintan movidos. */
const SE_VE = 8;

const semitonos = (error: number) => coma(Math.abs(error) / 100, 2);
/** Con los decimales que se leen: así la diferencia de la ficha es la de los dos números que hay al lado. */
const leida = (altura: number) => +frecuencia(altura).toFixed(2);
const hercios = (altura: number) => coma(leida(altura), 2);

type Estado = 'llega' | 'escucha' | 'afina' | 'golpe';

let arte: HTMLImageElement;
export async function montar(): Promise<void> {
  await montarEscena();
  arte = (await laminas(urlPaisaje))[0]!;
}

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const programa = crearPrograma(op.semilla), jugadas: Jugada[] = [], coro = crearCoro();
  const tablero = montarTablero(caja, 'tono', urlPaisaje, op, NOTAS_QUE_CUENTAN, ['', '']);
  const { raiz, columna, datos, lecturas: [verTono, verAntes], premio, ayuda, letra } = tablero, lienzo = document.createElement('canvas');
  columna.prepend(lienzo);
  const c = lienzo.getContext('2d', { alpha: false })!;
  crear('', datos, 'span').textContent = 'Tiempo';
  const verTiempo = crear('', datos, 'span'), rueda = crear('rueda retal', columna), botones = crear('botones', columna);
  crear('', rueda, 'span').textContent = 'grave';
  const cinta = crear('cinta', rueda);
  crear('', rueda, 'span').textContent = 'agudo';
  function boton(clase: string, alPulsar: () => void): HTMLButtonElement {
    const b = crear(`boton ${clase}`, botones, 'button') as HTMLButtonElement;
    b.type = 'button';
    b.onclick = alPulsar;
    return b;
  }
  const otra = boton('suave', () => { if (estado === 'golpe') comparar(); else repetir(); }), fijar = boton('principal', () => { if (estado === 'golpe') siguiente(); else parar(); });
  // Una casilla fija por cifra: por deprisa que cambien, el número no baila.
  const cifras = Array.from({ length: 7 }, (_, i) => crear(i === 4 ? 'decimal' : '', verTono.valor, 'span'));
  crear('unidad', verTono.valor, 'span').textContent = 'Hz';
  sonarEnSilencio(true);

  // ---- Medidas ----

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

  // ---- Estado de la partida ----

  let estado: Estado = 'llega', t = 0, tiro = 0, puntos = 0, reloj = 0;
  let nota = programa[0]!, altura = nota.salida, repeticiones = 0, queda = TIEMPO, gana = 0;
  /** `fina`: la altura con decimales, que es lo que mueve el dedo. Lo que suena, se lee y se fija es `altura`, siempre entera. */
  let fina = altura, dedos = 0, calla = 0, giro = 0;
  /** `sonadas`: las notas que ya han entrado en este estado. `visto`: ya se han dado los puntos. `aprendido`: los mandos que se han probado, 1 la escena y 2 la rueda. `fiesta`: lo que le queda a la fanfarria. */
  let sonadas = 0, suena = false, tocado = false, visto = false, celebrado = false, aprendido = 0, antes = '', ficha = 0, fiesta = 0;
  /** Lo que se mueven los cables con tu tono y con la nota, de 0 a 1. */
  let mia = 0, tiembla = 0;

  const error = () => altura - nota.altura;
  function pasar(a: Estado): void {
    coro.callar();
    coro.cortar();
    suena = false;
    estado = a;
    t = sonadas = 0;
  }

  function cargar(): void {
    nota = programa[tiro]!;
    altura = fina = nota.salida;
    repeticiones = gana = 0;
    queda = TIEMPO;
    tocado = visto = celebrado = false;
    premio.classList.remove('ver');
    pasar('llega');
    t = -fiesta;
    tablero.rotular(tiro, puntos);
  }

  function repetir(): void {
    if (estado !== 'afina' || repeticiones === REPETICIONES) return;
    repeticiones++;
    pasar('llega');
  }

  function comparar(): void { if (t > FIN) pasar('golpe'); }

  function siguiente(): void {
    if (!visto) return;
    if (tiro === NOTAS_QUE_CUENTAN) {
      cerrar();
      op.alTerminar({ puntos, jugadas });
      return;
    }
    tiro++;
    cargar();
  }

  function parar(): void {
    if (estado !== 'afina') return;
    const jugada: Jugada = [altura, repeticiones], desvio = error();
    gana = valorar(nota, jugada);
    if (tiro) {
      jugadas.push(jugada);
      puntos = Math.max(puntos, gana);
      op.alAvanzar({ puntos, jugadas: [...jugadas] });
    }
    antes = Math.abs(desvio) <= CLAVADA ? 'antes, clavada' : `antes, ${semitonos(desvio)} ${desvio < 0 ? 'bajo' : 'alto'}`;
    pasar('golpe');
  }

  /** Los puntos salen cuando ya se ha oído la nota y entra la tuya. */
  function puntuado(): void {
    visto = true;
    tablero.apuntar(tiro, gana);
    tablero.rotular(tiro, puntos);
    premio.textContent = `+${gana}`;
    premio.classList.toggle('oro', Math.abs(error()) <= CLAVADA);
    premio.classList.toggle('ver', gana > 0);
  }

  // ---- Dedos ----

  const escuchas = new AbortController(), { signal } = escuchas;
  function tocar(): void {
    if (estado !== 'afina') return;
    suena = tocado = true;
    calla = SIGUE;
    coro.sonar(frecuencia(altura));
  }
  /** Los dos mandos mueven el mismo tono desde donde esté, y solo cuando toca: un dedo que se quedó puesto de antes no pega un salto. */
  function mando(zona: HTMLElement, cual: number, sube: (dx: number, dy: number) => number, roce = 0): void {
    let previo = 0, quieto = true;
    arrastrar(zona, signal, () => true, {
      empezar: () => { previo = 0; quieto = roce > 0; dedos++; tocar(); },
      llevar: (dx, dy) => {
        const va = sube(dx, dy);
        if (quieto) {
          if (Math.abs(va) <= roce) return;
          quieto = false;
          previo = Math.sign(va) * roce;
        }
        const paso = va - previo;
        previo += paso;
        if (estado !== 'afina' || !paso) return;
        if (cual === 2) giro += paso / AFINA;
        aprendido |= cual;
        fina = limitar(fina + paso, 0, ALTURAS);
        altura = Math.round(fina);
        tocar();
      },
      acabar: () => { dedos--; calla = SIGUE; },
    });
  }
  mando(lienzo, 1, (_, dy) => -dy * BUSCA, ROCE * BUSCA);
  mando(rueda, 2, dx => dx * AFINA);
  // iPhone calla la app al salir de ella: el siguiente toque la despierta, y lo que se estuviera oyendo empieza otra vez.
  columna.addEventListener('pointerup', despertarSonido, { signal });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { despertarSonido(); return; }
    if (estado !== 'golpe' || t < FIN) pasar(estado);
  }, { signal });

  // ---- Avance ----

  function mover(dt: number): void {
    reloj += dt;
    fiesta = Math.max(0, fiesta - dt);
    // Sin sonido no se escucha ni corre el tiempo: se espera al toque que lo despierte.
    const dormido = sonidoDormido();
    if (!dormido || estado === 'golpe') t += dt;
    if (estado === 'llega' && t > LLEGA) pasar('escucha');
    else if (estado === 'escucha') {
      if (!sonadas++) coro.notas([frecuencia(nota.altura)], ESCUCHA);
      if (t > ESCUCHA + SILENCIO) pasar('afina');
    } else if (estado === 'afina') {
      if (!dormido) queda = Math.max(0, queda - dt);
      if (suena && !dedos && (calla -= dt) <= 0) { suena = false; coro.callar(); }
      // En cada fotograma, por si el sonido acaba de despertar con el dedo puesto.
      if (suena) coro.sonar(frecuencia(altura));
      if (!queda) parar();
    } else if (estado === 'golpe') {
      const va = FINAL[sonadas], suya = frecuencia(nota.altura), tuya = frecuencia(altura);
      if (va && t >= va[0]) coro.notas([[suya], [tuya], [suya, tuya]][sonadas++]!, va[1]);
      if (!visto && t > MIA) puntuado();
      if (!celebrado && t > FIN) {
        celebrado = true;
        if (Math.abs(error()) <= CLAVADA) { fiesta = FIESTA; sonidos.fanfarria(); }
        else if (!gana) sonidos.fallo();
      }
    }

    const k = 1 - Math.exp(-dt * 11);
    mia = mezclar(mia, estado !== 'afina' ? 0 : suena ? 1 : tocado ? 0.5 : 0, k);
    tiembla = mezclar(tiembla, estado === 'escucha' && t < ESCUCHA ? 1 : 0, k);
    ficha = limitar(ficha + (estado === 'golpe' && visto ? 4 : -5) * dt);
  }

  // ---- Dibujo ----

  /** Cuánto se aparta un cable de su sitio en `u`, de 0 a 1, con una onda de esa altura. */
  const onda = (u: number, a: number, fase = 0) => Math.sin(u * Math.PI) ** 0.5 * Math.sin(u * Math.PI * 2 * ONDAS * frecuencia(a) / MAS_GRAVE + fase);

  function pintarCables(): void {
    const x0 = ox + PINTURA.cableX * e, ancho = (PINTURA.cableFin - PINTURA.cableX) * e, pasos = 180, vibra = calma ? 1 : 0.88 + 0.12 * Math.sin(reloj * 17), alto = 29 * e * vibra;
    const sitio = (i: number) => oy + (PINTURA.cableY + i * PINTURA.salto) * e;
    c.lineJoin = c.lineCap = 'round';
    /** `movido`: una de las muchas posiciones de un cable que va más deprisa que la vista. */
    const cable = (i: number, aparta: (u: number) => number, color = TINTA, movido = false, rayas = false) => {
      c.beginPath();
      for (let p = 0; p <= pasos; p++) { const u = p / pasos; c.lineTo(x0 + u * ancho, sitio(i) + Math.sin(u * Math.PI) * 9 * e + aparta(u)); }
      if (!movido && !rayas) { c.lineWidth = 5.4; c.strokeStyle = 'rgb(255 246 222 / .85)'; c.stroke(); }
      c.globalAlpha = movido ? 0.38 : 1;
      c.lineWidth = 2.4; c.strokeStyle = color;
      if (rayas) c.setLineDash([9, 6]);
      c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    };
    if (estado !== 'golpe') {
      for (let i = 0; i < 5; i++) {
        // La nota los hace vibrar a todos igual, sea cual sea.
        if (tiembla > 0.02) for (const j of [-1, -0.8, -0.4, 0.4, 0.8, 1]) cable(i, u => Math.sin(u * Math.PI) * j * tiembla * alto * 0.8, CORAL, true);
        else cable(i, u => onda(u, altura) * mia * alto);
      }
      return;
    }
    const crece = (desde: number) => limitar((t - desde) * 5) * 1.35 * alto, temblor = Math.abs(frecuencia(altura) - frecuencia(nota.altura)), s = crece(SUYA), m = crece(MIA), j = crece(JUNTAS);
    cable(1, () => 0); cable(3, () => 0);
    cable(0, u => onda(u, nota.altura) * s, CORAL);
    cable(2, u => onda(u, altura) * m);
    if (m) cable(2, u => onda(u, nota.altura) * m, CORAL, false, true);
    // Las dos a la vez: si no casan, el cable se hincha y se para tantas veces por segundo como hercios se llevan.
    const juntas = (fase: number) => (u: number) => (onda(u, nota.altura) + onda(u, altura, fase)) / 2 * j;
    if (temblor > SE_VE || calma && temblor > 0) for (let f = 0; f < 6; f++) cable(4, juntas(f * Math.PI / 3), TINTA, true);
    else cable(4, juntas(2 * Math.PI * temblor * Math.max(0, t - JUNTAS)));
    c.font = letra; c.textAlign = 'center'; c.textBaseline = 'middle';
    ([['La nota', s, -1], ['La tuya', m, 1], ['Juntas', j, 3]] as const).forEach(([texto, sale, i]) => {
      if (!sale) return;
      const y = sitio(i) + (i > 0 ? 9 * e : 0);
      c.lineWidth = 6; c.strokeStyle = '#fff6dc'; c.strokeText(texto, w / 2, y);
      c.fillStyle = i < 0 ? '#a83e28' : TINTA; c.fillText(texto, w / 2, y);
    });
    c.textBaseline = 'alphabetic';
  }

  /** Cuánto se ha ido y hacia dónde: los dos tonos en una regla, con la nota en el centro. Si es poco, la regla se acerca. */
  function pintarFicha(): void {
    const desvio = error(), cerca = Math.abs(desvio) <= 50, tope = cerca ? 50 : PERDIDA, raya = cerca ? 10 : 100, tumbado = h < 450;
    const ancho = Math.min(w - 24, 340), alto = tumbado ? 94 : 146, medio = ancho / 2, X = (d: number) => medio + limitar(d / tope, -1, 1) * (medio - 26), y = 62, menor = letra.replace('700 13px', '600 12px');
    c.save();
    c.translate((w - ancho) / 2, botones.offsetTop - 12 - alto);
    c.globalAlpha = ficha * 0.98;
    papel(c, ancho, alto);
    c.fillStyle = c.strokeStyle = TINTA;
    c.font = letra; c.textAlign = 'center';
    c.fillText((Math.abs(desvio) <= CLAVADA ? '¡Clavada!' : `${semitonos(desvio)} semitonos por ${desvio < 0 ? 'debajo' : 'arriba'}`) + (repeticiones ? `${Math.abs(desvio) <= CLAVADA ? ' Y' : ', y'} −${COSTE * repeticiones} por repetir` : ''), medio, 25, ancho - 24);
    c.lineWidth = 1.5; c.globalAlpha = ficha * 0.45;
    c.beginPath(); c.moveTo(X(-tope), y); c.lineTo(X(tope), y);
    for (let d = -tope; d <= tope; d += raya) { c.moveTo(X(d), y - 5); c.lineTo(X(d), y + 5); }
    c.stroke();
    c.globalAlpha = ficha;
    // De la nota a la tuya: el trecho que falta.
    const mio = X(desvio);
    c.lineWidth = 4; c.lineCap = 'round'; c.strokeStyle = CORAL; c.beginPath(); c.moveTo(medio, y); c.lineTo(mio, y); c.stroke();
    c.beginPath(); c.arc(medio, y, 8, 0, 7); c.fillStyle = CORAL; c.fill();
    c.beginPath(); c.moveTo(mio, y - 4); c.lineTo(mio - 8, y - 19); c.lineTo(mio + 8, y - 19); c.closePath(); c.fillStyle = TINTA; c.fill();
    c.font = menor; c.globalAlpha = ficha * 0.75;
    c.fillText(cerca ? 'cada raya, una décima' : 'cada raya, un semitono', medio, y + 21, ancho - 120);
    c.textAlign = 'left'; c.fillText('grave', 16, y + 21); c.textAlign = 'right'; c.fillText('agudo', ancho - 16, y + 21);
    if (tumbado) { c.restore(); return; }
    c.globalAlpha = ficha; c.textAlign = 'center';
    const pie = (rotulo: string, texto: string, x: number, color = TINTA) => {
      c.fillStyle = color;
      c.font = menor; c.fillText(rotulo, x, 108, ancho / 3 - 8);
      c.font = letra.replace('700 13px', '800 16px'); c.fillText(`${texto} Hz`, x, 128, ancho / 3 - 8);
    };
    pie('La nota', hercios(nota.altura), ancho * 0.185, '#a83e28');
    pie('Diferencia', (desvio < 0 ? '−' : desvio ? '+' : '') + coma(Math.abs(leida(altura) - leida(nota.altura)), 2), medio);
    pie('La tuya', hercios(altura), ancho * 0.815);
    c.restore();
  }

  function pintar(): void {
    c.setTransform(ppp, 0, 0, ppp, 0, 0);
    c.drawImage(arte, ox, oy, PINTURA.ancho * e, PINTURA.alto * e);
    pintarCables();
    if (ficha > 0) pintarFicha();

    // Rótulos que siguen al dibujo.
    const afina = estado === 'afina', golpe = estado === 'golpe', dormido = sonidoDormido();
    columna.classList.toggle('mandos', afina);
    columna.classList.toggle('ensena', dormido || !golpe && !(afina && tiro));
    columna.classList.toggle('arrastra', !tiro && afina && !(aprendido & 1) && !dedos);
    columna.classList.toggle('gira', !tiro && afina && aprendido === 1 && !dedos);
    otra.disabled = golpe ? t < FIN : !afina || repeticiones === REPETICIONES || queda < JUSTO;
    fijar.disabled = golpe ? !visto : !afina || !tocado;
    poner(otra, golpe ? 'Comparar' : repeticiones === REPETICIONES ? 'Ya repetida' : `Otra vez −${COSTE}`);
    poner(fijar, !golpe ? '¡Ahí!' : tiro === NOTAS_QUE_CUENTAN ? 'Resultado' : 'Siguiente');
    // Con la nota puesta ya no dice nada, salvo que se haya agotado.
    datos.style.visibility = golpe && queda ? 'hidden' : '';
    poner(verTiempo, `${Math.ceil(queda)} s`);
    verTiempo.classList.toggle('prisa', queda < 6 && !golpe);
    poner(verAntes.antes, antes);
    const texto = tocado ? hercios(altura).padStart(7) : '   —   ';
    cifras.forEach((n, i) => poner(n, texto[i]!));
    cinta.style.backgroundPositionX = `calc(50% + ${giro % 50}px)`;
    poner(ayuda, dormido ? 'Toca la pantalla para que suene' : !afina ? 'Escucha la nota' : !(aprendido & 1) ? 'Arrastra arriba o abajo' : aprendido === 1 ? 'Ajústala con la rueda' : '¿Es esa? Pulsa «¡Ahí!»');
    premio.style.left = `${w / 2}px`;
    premio.style.top = `${oy + (PINTURA.cableY + 4 * PINTURA.salto) * e - 28}px`;
  }

  const mide = new ResizeObserver(medir);
  function cerrar(): void {
    mide.disconnect();
    escuchas.abort();
    coro.cerrar();
    sonarEnSilencio(false);
    raiz.remove();
  }

  medir();
  mide.observe(caja);
  cargar();
  animar(signal, dt => {
    mover(dt);
    pintar();
  });
  return { cerrar };
}
