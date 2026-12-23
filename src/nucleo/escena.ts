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

interface Arrastre { empezar(y: number): void; llevar(dx: number, dy: number): void; acabar?(suelta: boolean): void }

/** Cada mando sigue a su propio dedo: se puede apuntar con una mano mientras la otra tira. `puede` se mira al tocar y al mover. */
export function arrastrar(zona: HTMLElement, signal: AbortSignal, puede: (alTocar: boolean) => boolean, { empezar, llevar, acabar }: Arrastre): void {
  let id: number | null = null, x = 0, y = 0;
  const cortar = () => { if (id !== null) { id = null; acabar?.(false); } };
  zona.addEventListener('pointerdown', ev => {
    // El primer dedo de la pantalla: si aquí constaba otro, se fue sin que el móvil avisara.
    if (ev.isPrimary) cortar();
    if (id !== null || !puede(true)) return;
    try { zona.setPointerCapture(ev.pointerId); } catch { return; /* ya se ha levantado */ }
    id = ev.pointerId;
    x = ev.clientX;
    y = ev.clientY;
    empezar(y);
  }, { signal });
  zona.addEventListener('pointermove', ev => { if (id === ev.pointerId && puede(false)) llevar(ev.clientX - x, ev.clientY - y); }, { signal });
  const fin = (ev: PointerEvent) => {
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
