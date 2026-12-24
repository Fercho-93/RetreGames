import { arrastrar, calma, limitar, mezclar, redondo, type Guia } from './escena.ts';

// El gesto de los juegos de tino, con un solo pulgar: por la mitad de arriba se apunta y se queda puesto;
// desde el objeto hacia abajo se tira, y al soltar sale. El objeto baja con el dedo: él mismo dice la fuerza.

/** Desde qué altura de la pantalla se tira, y hasta dónde puede bajar el objeto. */
const ZONA = 500 / 844, MARGEN = 34, LARGO = 200;
/**
 * La fuerza sigue al dedo hasta que frena. Desde ahí, si va despacio anda a la quinta parte, para afinar.
 * Tirar despacio desde el principio no la encoge, que en pantallas bajas no daría la mano. En puntos por segundo.
 */
const FINO = 0.2, QUIETO = 12, DESPACIO = 20, DEPRISA = 130;
/** Lo que tarda el dedo en despegarse, en ms: lo que ruede entretanto no cuenta. */
const DESPEGA = 70;

/** El valor que marcaba el dedo justo antes de despegarse. Si en ese rato ha cambiado mucho es que era adrede. */
function firme(tope: number) {
  let rastro: [number, number][] = [];
  return {
    empezar(v: number): void { rastro = [[-Infinity, v]]; },
    llevar(v: number): number { rastro.push([performance.now(), v]); return v; },
    acabar(v: number): number {
      const limite = performance.now() - DESPEGA, antes = rastro.filter(([ms]) => ms <= limite).at(-1)?.[1] ?? v;
      return Math.abs(antes - v) <= tope ? antes : v;
    },
  };
}

/** `grados`: por punto de dedo. `pasos`: en cuántas partes va cada grado. `tope`: el temblor que se perdona al soltar. */
interface Eje { min: number; max: number; grados: number; pasos: number; tope: number }

interface Tino {
  quiere: { giro: number; alza: number; fuerza: number };
  giro: Eje;
  alza: Eje;
  /** `minima`: por debajo no sale. */
  fuerza: { minima: number; pasos: number; tope: number };
  /** El alto de la pantalla, a qué altura descansa el objeto y, si no es hasta abajo, hasta dónde puede bajar. */
  medidas(): { h: number; reposo: number; fondo?: number };
  jugando(): boolean;
  /** Un toque cuando no toca jugar. Si sirve para algo, ese dedo ya no apunta ni tira. */
  tocar(): boolean;
  tensar(): void;
  soltar(): void;
  /** Sin disparar: el objeto vuelve a su sitio. */
  aflojar(): void;
}

export function montarTiro(lienzo: HTMLElement, signal: AbortSignal, { quiere, giro, alza, fuerza, medidas, jugando, tocar, tensar, soltar, aflojar }: Tino) {
  const quedaGiro = firme(giro.tope), quedaAlza = firme(alza.tope), quedaFuerza = firme(fuerza.tope);
  let gastado = false, apuntado = false, modo: 'apunta' | 'tira' | '' = '', desde = { ...quiere }, sacudida = -Infinity;
  let sitio = 1, bruta = 0, ultimo = 0, cuando = 0, rapidez = 0, afina = false;
  /** Lo que baja el objeto con toda la fuerza. */
  const recorrido = () => { const { h, reposo, fondo = h } = medidas(); return limitar(Math.min(fondo, h - MARGEN) - reposo, 70, LARGO); };

  arrastrar(lienzo, signal, alTocar => {
    if (alTocar) gastado = !jugando() && tocar();
    return jugando() && !gastado;
  }, {
    empezar: (_, y) => {
      const { h } = medidas();
      if (y < h * ZONA) {
        modo = 'apunta';
        desde = { ...quiere };
        quedaGiro.empezar(quiere.giro); quedaAlza.empezar(quiere.alza);
        return;
      }
      modo = 'tira';
      // Si empieza muy abajo queda poco sitio: el mismo tirón en menos recorrido.
      sitio = limitar(h - MARGEN + 10 - y, 70, recorrido());
      quiere.fuerza = bruta = ultimo = 0;
      rapidez = DEPRISA;
      afina = false;
      cuando = performance.now();
      quedaFuerza.empezar(0);
      tensar();
    },
    llevar: (dx, dy) => {
      if (modo === 'apunta') {
        quiere.giro = quedaGiro.llevar(redondo(limitar(desde.giro + dx * giro.grados, giro.min, giro.max), giro.pasos));
        quiere.alza = quedaAlza.llevar(redondo(limitar(desde.alza - dy * alza.grados, alza.min, alza.max), alza.pasos));
        if (Math.hypot(dx, dy) > 30) apuntado = true;
      } else if (modo === 'tira') {
        const ahora = performance.now(), ms = Math.max(1, ahora - cuando), da = dy - ultimo;
        rapidez = mezclar(rapidez, Math.abs(da) / ms * 1000, 1 - Math.exp(-ms / 60));
        afina ||= bruta > fuerza.minima && rapidez < QUIETO;
        // De vuelta al principio siempre queda en nada: es la manera de arrepentirse.
        bruta = limitar(bruta + da / sitio * (afina ? mezclar(FINO, 1, limitar((rapidez - DESPACIO) / (DEPRISA - DESPACIO))) : 1), 0, limitar(dy / 40));
        ultimo = dy; cuando = ahora;
        quiere.fuerza = quedaFuerza.llevar(redondo(bruta, fuerza.pasos));
      }
    },
    acabar: suelta => {
      const era = modo;
      modo = '';
      if (!jugando()) return;
      if (era === 'apunta') {
        quiere.giro = quedaGiro.acabar(quiere.giro);
        quiere.alza = quedaAlza.acabar(quiere.alza);
      } else if (era === 'tira') {
        quiere.fuerza = quedaFuerza.acabar(quiere.fuerza);
        if (suelta && quiere.fuerza >= fuerza.minima) { soltar(); return; }
        if (suelta) sacudida = performance.now();
        quiere.fuerza = 0;
        aflojar();
      }
    },
  });

  return {
    recorrido,
    /** Lo que se menea el objeto de lado cuando el tirón no ha llegado a nada, en puntos. */
    temblor(): number {
      const s = (performance.now() - sacudida) / 1000;
      return calma || s > 0.45 ? 0 : 7 * Math.exp(-s / 0.13) * Math.sin(s * 48);
    },
    /** Primero apuntar y luego tirar. `x` e `y`: dónde está el objeto. */
    guia(w: number, x: number, y: number): Guia {
      const alto = medidas().h * 0.45;
      return apuntado ? { de: [x, y], a: [x, y + recorrido() * 0.65], frase: 'Tira hacia abajo y suelta' } : { de: [w / 2 - 35, alto + 20], a: [w / 2 + 40, alto - 25], frase: 'Arrastra para apuntar' };
    },
    /** Hasta dónde se tiró la vez anterior: un aro tenue, para tirar un poco más o un poco menos. */
    marcar(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
      c.beginPath(); c.arc(x, y, r, 0, 7);
      c.setLineDash([5, 6]);
      c.lineWidth = 2; c.strokeStyle = 'rgb(255 250 232 / .6)'; c.stroke();
      c.setLineDash([]);
    },
  };
}
