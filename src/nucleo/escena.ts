import urlRetal from '../arte/retal.webp';
import type { OpcionesPartida } from './contrato.ts';
import './escena.css';

// Lo que comparten las partidas: la columna tipo móvil, el marcador con la prueba y las que cuentan, los mandos y el papel.

export const TINTA = '#4a382c', CORAL = '#d9674c';
export const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const limitar = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n));
export const mezclar = (a: number, b: number, k: number) => a + (b - a) * k;
export const elegir = <T>(l: T[]): T => l[Math.floor(Math.random() * l.length)]!;
export const coma = (n: number, decimales?: number) => (decimales === undefined ? String(n) : n.toFixed(decimales)).replace('.', ',');
export const redondo = (n: number, pasos: number) => Math.round(n * pasos) / pasos;
export const lado = (n: number) => n ? (n > 0 ? ' dcha.' : ' izda.') : '';
export const largo = (n: number) => Math.abs(n) < 0.995 ? `${Math.round(Math.abs(n) * 100)} cm` : `${coma(Math.abs(n), 1)} m`;
export const poner = (n: HTMLElement, texto: string) => { if (n.textContent !== texto) n.textContent = texto; };

export function crear(clase: string, padre: HTMLElement, etiqueta = 'div'): HTMLElement {
  const n = document.createElement(etiqueta);
  n.className = clase;
  padre.append(n);
  return n;
}

export const laminas = (...urls: string[]) => Promise.all(urls.map(async url => {
  const lamina = new Image();
  lamina.src = url;
  await lamina.decode();
  return lamina;
}));

let retal: HTMLImageElement;
export async function montarEscena(): Promise<void> { retal ??= (await laminas(urlRetal))[0]!; }

/** Un papel pintado en el lienzo, que recorta lo que se dibuje después. */
export function papel(c: CanvasRenderingContext2D, ancho: number, alto: number): void {
  // La lámina trae 7, 5, 8 y 18 puntos de sombra alrededor del papel.
  const kx = ancho / 299, ky = alto / 83;
  c.drawImage(retal, -7 * kx, -5 * ky, 314 * kx, 106 * ky);
  c.beginPath(); c.roundRect(3, 3, ancho - 6, alto - 6, 14); c.clip();
}

interface Lectura { valor: HTMLElement; antes: HTMLElement }

/** `suma`: las tiradas se suman y la última vale el doble. Si no, vale la mejor. */
export function montarTablero(caja: HTMLElement, clase: string, paisaje: string, { marca }: OpcionesPartida, tiradas: number, rotulos: [string, string], suma = false, ultima = '') {
  const raiz = crear(`escena ${clase}`, caja), columna = crear('columna', raiz);
  raiz.style.setProperty('--paisaje', `url(${paisaje})`);
  const arriba = crear('arriba', columna), marcador = crear('marcador', arriba), cuenta = crear('cuenta', arriba), datos = crear('datos retal', arriba);
  /** La de prueba y las que cuentan: cada una se queda con sus puntos. */
  const casillas = Array.from({ length: 1 + tiradas }, () => crear('casilla', cuenta));
  casillas.at(-1)!.textContent = ultima;
  const batir = marca ? crear('batir etiqueta', arriba) : null;

  /** Un carril con su pomo, la marca del tiro anterior y el valor debajo. */
  function mando(lugar: string, rotulo: string) {
    const zona = crear(`mando ${lugar}`, columna);
    crear('rotulo retal', zona).textContent = rotulo;
    const carril = crear('carril', zona);
    return { zona, carril, relleno: crear('relleno', carril), previo: crear('previo', carril), pomo: crear('pomo', carril), valor: crear('valor retal', zona) };
  }
  const punteria = crear('punteria retal', columna), lecturas = rotulos.map(rotulo => {
    const dato = crear('', punteria);
    crear('rotulo', dato).textContent = rotulo;
    return { valor: crear('valor', dato), antes: crear('antes', dato) };
  }) as [Lectura, Lectura];
  const globo = crear('globo retal', columna), premio = crear('premio', columna), pista = crear('pista', columna);
  crear('dedo', columna);

  return {
    raiz, columna, datos, mando, punteria, lecturas, globo, premio, ayuda: crear('retal', pista, 'p'),
    letra: `700 13px ${getComputedStyle(columna).fontFamily}`,
    /** En pantallas anchas la partida va en una columna, como un móvil. */
    medir(): { w: number; h: number } | null {
      const h = caja.clientHeight, w = Math.min(caja.clientWidth, Math.round(h * 0.6));
      if (!w) return null;
      columna.style.width = `${w}px`;
      raiz.classList.toggle('ancha', w < caja.clientWidth);
      return { w, h };
    },
    rotular(tiro: number, puntos: number): void {
      marcador.textContent = tiro ? String(puntos) : 'Prueba';
      marcador.classList.toggle('prueba', !tiro);
      casillas.forEach((n, i) => {
        n.classList.toggle('ahora', i === tiro);
        n.classList.toggle('mejor', !suma && i > 0 && puntos > 0 && n.textContent === String(puntos));
      });
      if (batir) batir.textContent = puntos > marca!.puntos ? `¡Superas a ${marca!.nombre}!` : `A batir: ${marca!.puntos} de ${marca!.nombre}`;
    },
    apuntar(tiro: number, gana: number): void {
      casillas[tiro]!.textContent = String(gana);
      casillas[tiro]!.classList.add(gana ? 'dio' : 'nada');
    },
  };
}

/** Una mano que enseña el gesto: arrastra de `de` a `a`, o toca en `de`, o deja el dedo puesto. En puntos de la columna. */
export interface Guia { de: [number, number]; a?: [number, number]; manten?: boolean; frase?: string }

/**
 * Lo que se ve en una partida además del juego: los puntos, un puntito por tirada, la marca del rival y una barra que se vacía.
 * `suma`: las tiradas se suman. Si no, vale la mejor. `ultima`: lo que pone en el último puntito, como «×2».
 */
export function montarMarco(caja: HTMLElement, clase: string, paisaje: string, { marca }: OpcionesPartida, tiradas: number, { suma = false, ultima = '' } = {}) {
  const raiz = crear(`escena marco ${clase}`, caja), columna = crear('columna', raiz);
  raiz.style.setProperty('--paisaje', `url(${paisaje})`);
  const arriba = crear('arriba', columna), cifra = crear('cifra', arriba), fila = crear('puntitos', arriba), vaso = crear('barra', arriba), nivel = crear('', vaso), frase = crear('frase', columna, 'p');
  const puntitos = Array.from({ length: 1 + tiradas }, () => crear('', fila, 'i')), ganas: number[] = [];
  puntitos.at(-1)!.textContent = ultima;
  const rival = marca ? crear('rival', columna) : null;
  if (rival) { crear('', rival, 'span').textContent = marca!.nombre; crear('', rival, 'b').textContent = String(marca!.puntos); }
  const premio = crear('premio', columna), estela = crear('estela', columna), mano = crear('mano', columna), pie = crear('pie', columna);

  // Desde cuándo no hay un dedo puesto: la mano se va al tocar y vuelve si nadie se decide.
  let tocando = false, desde = 0, visto = false;
  const suelta = (ev: PointerEvent) => { if (ev.isPrimary) { tocando = false; desde = performance.now(); } };
  columna.addEventListener('pointerdown', ev => { if (ev.isPrimary) tocando = true; });
  for (const tipo of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) columna.addEventListener(tipo, suelta);

  return {
    raiz, columna,
    letra: `700 13px ${getComputedStyle(columna).fontFamily}`,
    /** En pantallas anchas la partida va en una columna, como un móvil. Entre `techo` y `pie` no hay nada encima del juego, salvo la frase de la prueba. */
    medir(): { w: number; h: number; techo: number; pie: number } | null {
      const h = caja.clientHeight, w = Math.min(caja.clientWidth, Math.round(h * 0.6));
      if (!w) return null;
      columna.style.width = `${w}px`;
      raiz.classList.toggle('ancha', w < caja.clientWidth);
      return { w, h, techo: arriba.offsetTop + arriba.offsetHeight, pie: pie.offsetTop };
    },
    rotular(tiro: number, puntos: number): void {
      cifra.textContent = tiro ? String(puntos) : 'Prueba';
      cifra.classList.toggle('prueba', !tiro);
      puntitos.forEach((n, i) => {
        n.classList.toggle('ahora', i === tiro);
        n.classList.toggle('mejor', !suma && i > 0 && puntos > 0 && ganas[i] === puntos);
      });
      rival?.classList.toggle('superado', tiro > 0 && puntos > marca!.puntos);
    },
    apuntar(tiro: number, gana: number): void {
      ganas[tiro] = gana;
      puntitos[tiro]!.classList.add(gana ? 'dio' : 'nada');
    },
    /** De 1 a 0, el tiempo o lo que se gaste. Con null no hay barra. */
    barra(parte: number | null): void {
      vaso.classList.toggle('ver', parte !== null);
      if (parte === null) return;
      nivel.style.transform = `scaleX(${limitar(parte).toFixed(3)})`;
      vaso.classList.toggle('poco', parte < 0.25);
    },
    /** En cada fotograma: qué gesto toca ahora, o null si no toca ninguno. En la prueba sale enseguida; en las demás, si no se toca en 4 s. */
    guiar(guia: Guia | null, prueba: boolean): void {
      const ahora = performance.now();
      if (!guia) desde = ahora;
      const ver = !!guia && !tocando && ahora - desde > (!prueba ? 4000 : visto ? 1500 : 400);
      if (ver) visto = true;
      const dice = !!guia?.frase && (prueba || ver);
      if (dice) poner(frase, guia!.frase!);
      frase.classList.toggle('ver', dice);
      estela.classList.toggle('ver', ver && !!guia!.a);
      if (!ver) { mano.style.opacity = '0'; return; }
      const { de, a = de, manten } = guia!, dura = manten ? 2.4 : guia!.a ? 2 : 1.3, k = calma ? 0.3 : (ahora - desde) / 1000 % dura / dura;
      const va = calma ? 0 : limitar((k - 0.25) / 0.45), e = va * va * (3 - 2 * va);
      mano.style.opacity = String(calma ? 1 : limitar(Math.min(k / 0.12, (1 - k) / 0.14)));
      mano.style.transform = `translate(${mezclar(de[0], a[0], e)}px, ${mezclar(de[1], a[1], e)}px)`;
      mano.classList.toggle('pulsa', k > 0.18 && k < (manten ? 0.85 : guia!.a ? 0.78 : 0.5));
      if (guia!.a) {
        estela.style.width = `${Math.hypot(a[0] - de[0], a[1] - de[1])}px`;
        estela.style.transform = `translate(${de[0]}px, ${de[1]}px) rotate(${Math.atan2(a[1] - de[1], a[0] - de[0])}rad)`;
      }
    },
    /** Lo ganado, saltando donde ha pasado. Sin texto, se quita. */
    premiar(texto: string, x = 0, y = 0, oro = false): void {
      premio.classList.remove('ver');
      if (!texto) return;
      premio.textContent = texto;
      premio.classList.toggle('oro', oro);
      const medio = premio.offsetWidth / 2 + 8;
      premio.style.left = `${limitar(x, medio, Math.max(medio, columna.clientWidth - medio))}px`;
      premio.style.top = `${limitar(y, arriba.offsetTop + arriba.offsetHeight + 50, columna.clientHeight - 60)}px`;
      premio.classList.add('ver');
    },
  };
}

interface Arrastre {
  /** Dónde se ha puesto el dedo, dentro de la zona. */
  empezar(x: number, y: number): void;
  /** Lo que se ha movido desde ahí, y dónde está. */
  llevar(dx: number, dy: number, x: number, y: number): void;
  acabar?(suelta: boolean): void;
  /** Para lo que se hace con el dedo puesto: uno que ya estaba en la pantalla no vale, hay que volver a tocar. */
  deNuevas?: boolean;
}

/**
 * Cada zona sigue a un dedo. `puede` se mira al tocar y al mover.
 * El que se puso cuando aún no se podía empieza en cuanto se puede y se mueve: no se pierde el gesto.
 */
export function arrastrar(zona: HTMLElement, signal: AbortSignal, puede: (alTocar: boolean) => boolean, { empezar, llevar, acabar, deNuevas }: Arrastre): void {
  let id: number | null = null, espera: number | null = null, x = 0, y = 0;
  const cortar = () => { espera = null; if (id !== null) { id = null; acabar?.(false); } };
  const coger = (ev: PointerEvent) => {
    try { zona.setPointerCapture(ev.pointerId); } catch { return; /* ya se ha levantado */ }
    id = ev.pointerId;
    x = ev.clientX;
    y = ev.clientY;
    const r = zona.getBoundingClientRect();
    empezar(x - r.left, y - r.top);
  };
  zona.addEventListener('pointerdown', ev => {
    // El primer dedo de la pantalla: si aquí constaba otro, se fue sin que el móvil avisara.
    if (ev.isPrimary) cortar();
    if (id !== null) return;
    if (puede(true)) coger(ev);
    else if (!deNuevas) espera = ev.pointerId;
  }, { signal });
  zona.addEventListener('pointermove', ev => {
    if (espera === ev.pointerId && id === null && puede(false)) { espera = null; coger(ev); }
    if (id !== ev.pointerId || !puede(false)) return;
    const r = zona.getBoundingClientRect();
    llevar(ev.clientX - x, ev.clientY - y, ev.clientX - r.left, ev.clientY - r.top);
  }, { signal });
  const fin = (ev: PointerEvent) => {
    if (espera === ev.pointerId) espera = null;
    if (id !== ev.pointerId) return;
    id = null;
    acabar?.(ev.type === 'pointerup');
  };
  zona.addEventListener('pointerup', fin, { signal });
  zona.addEventListener('pointercancel', fin, { signal });
  zona.addEventListener('lostpointercapture', fin, { signal });
  // Al salir de la app o bajar el centro de control, el iPhone puede no decir que el dedo se ha ido.
  document.addEventListener('visibilitychange', cortar, { signal });
  window.addEventListener('blur', cortar, { signal });
}

/** Llama a `paso` en cada fotograma, con los segundos que han pasado, hasta que se corta. */
export function animar(signal: AbortSignal, paso: (dt: number) => void): void {
  let antes = performance.now();
  const latir = (ahora: number) => {
    if (signal.aborted) return;
    const dt = limitar((ahora - antes) / 1000, 0, 0.05);
    antes = ahora;
    paso(dt);
    requestAnimationFrame(latir);
  };
  requestAnimationFrame(latir);
}
