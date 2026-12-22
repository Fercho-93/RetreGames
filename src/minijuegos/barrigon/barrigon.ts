import { BARRIGA, ILUSTRACION } from './reglas.ts';

// El barrigón es la ilustración pegada a una malla: aquí se mueve la malla. Metros, con los pies en el origen.

type P = [x: number, y: number];
export type Gesto = 'normal' | 'susto' | 'dolor' | 'risa';

const limitar = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const suave = (a: number, b: number, n: number) => { const f = limitar((n - a) / (b - a)); return f * f * (3 - 2 * f); };

/** Trozo de la ilustración que ocupa el recorte. */
const RECORTE = { x: 168, y: 308, w: 369, h: 569 };
const COLUMNAS = 26, FILAS = 40;
/** Nuca: sobre ella gira la cabeza. */
const CUELLO: P = [-0.1, 2.38];

/** Muelle que vuelve a su sitio cabeceando. */
class Muelle {
  v = 0;
  x = 0;
  private readonly rigidez: number;
  private readonly freno: number;
  constructor(rigidez: number, freno: number) { this.rigidez = rigidez; this.freno = freno; }
  mover(dt: number, meta = 0): void {
    this.v += ((meta - this.x) * this.rigidez ** 2 - this.v * this.freno) * dt;
    this.x += this.v * dt;
  }
}

export class Barrigon {
  /** Mezcla de cada cara: parpadeo, susto, dolor y risa. */
  readonly caras = new Float32Array(4);
  /** Índices de los triángulos y, por vértice, dónde cae en el recorte. */
  readonly indices: Uint16Array;
  readonly uv: Float32Array;
  readonly vertices: Float32Array;
  /** Al alejarse va dando saltitos. */
  anda = false;
  private readonly base: P[] = [];
  private ondas: { x: number; y: number; t: number; f: number }[] = [];
  private readonly bote = new Muelle(21, 7);
  private readonly vuelco = new Muelle(13, 6);
  private readonly cabeza = new Muelle(17, 9);
  private readonly nuca = new Muelle(20, 10);
  private risa = 0;
  private salto = 0;
  private parpadeo = 2;
  private t = 0;

  constructor() {
    const uv: number[] = [], indices: number[] = [];
    for (let j = 0; j <= FILAS; j++) for (let i = 0; i <= COLUMNAS; i++) {
      const u = i / COLUMNAS, v = j / FILAS;
      uv.push(u, v);
      this.base.push([(RECORTE.x + u * RECORTE.w - ILUSTRACION.x) / ILUSTRACION.metro, (ILUSTRACION.pies - RECORTE.y - v * RECORTE.h) / ILUSTRACION.metro]);
      if (i < COLUMNAS && j < FILAS) {
        const a = j * (COLUMNAS + 1) + i, b = a + COLUMNAS + 1;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    this.uv = new Float32Array(uv);
    this.indices = new Uint16Array(indices);
    this.vertices = new Float32Array(uv.length);
  }

  golpear(x: number, y: number, fuerza: number): void {
    this.ondas.push({ x, y, t: 0, f: fuerza });
    this.bote.v += 1.5 * fuerza;
    this.vuelco.v -= x * 1.1 * fuerza;
    this.nuca.v -= 1.1 * fuerza;
  }

  asustar(): void { this.bote.v -= 0.9; }

  /** Lleva un punto de la ilustración a donde está ahora. Las flechas clavadas pasan también por aquí. */
  situar(x: number, y: number): P {
    // La grasa se hunde donde le dan y la onda corre hacia fuera hasta apagarse. Las piernas no tiemblan.
    const blando = suave(0.75, 1.15, y) * (1 - 0.75 * suave(2.2, 2.45, y));
    let ox = x, oy = y;
    for (const o of this.ondas) {
      const dx = x - o.x, dy = y - o.y, d = Math.hypot(dx, dy) || 0.001;
      const onda = 0.06 * o.f * Math.exp(-o.t * 3) * Math.exp(-d * 1.5) * Math.sin(limitar(o.t * 24 - d * 11, 0, 200)) * Math.min(1, d * 7) * blando;
      ox += (dx / d) * onda;
      oy += (dy / d) * onda - 0.03 * o.f * Math.exp(-o.t * 2.6) * Math.sin(o.t * 17) * limitar(1.5 - Math.abs(y - 1.45) * 2.2);
    }
    // Respira: la barriga se llena y los hombros suben. Al reír, bota.
    const aire = Math.sin(this.t * 1.7), panza = limitar(1.4 - Math.hypot(x, y - BARRIGA.y) * 1.7);
    ox *= 1 + 0.014 * aire * panza;
    oy += 0.009 * aire * suave(1.1, 2.2, y) + 0.022 * this.risa * Math.sin(this.t * 21) * panza;

    // La cabeza gira entera; el cuello reparte la diferencia.
    const c = suave(2.3, 2.52, y);
    if (c > 0) {
      const a = this.cabeza.x * c, rx = ox - CUELLO[0], ry = oy - CUELLO[1];
      ox = CUELLO[0] + rx * Math.cos(a) - ry * Math.sin(a);
      oy = CUELLO[1] + rx * Math.sin(a) + ry * Math.cos(a) + (this.nuca.x + 0.012 * this.risa * Math.sin(this.t * 21 + 1)) * c;
    }

    // Todo el cuerpo: se aplasta y estira, se vence hacia un lado y da saltitos.
    ox *= 1 + this.bote.x * 0.5;
    oy *= 1 - this.bote.x;
    const v = this.vuelco.x + this.salto * Math.sin(this.t * 11) * 0.045;
    return [ox * Math.cos(v) - oy * Math.sin(v), ox * Math.sin(v) + oy * Math.cos(v) + this.salto * Math.abs(Math.sin(this.t * 11)) * 0.07];
  }

  mover(dt: number, gesto: Gesto): void {
    this.t += dt;
    for (const o of this.ondas) o.t += dt;
    this.ondas = this.ondas.filter(o => o.t < 2.2);
    const k = 1 - Math.exp(-dt * 9), rie = gesto === 'risa';
    this.risa += ((rie ? 1 : 0) - this.risa) * k;
    this.salto += ((this.anda ? 1 : 0) - this.salto) * k;
    const ladeo = rie ? 0.05 + Math.sin(this.t * 10.5) * 0.05 : gesto === 'susto' ? -0.07 : gesto === 'dolor' ? 0.09 : Math.sin(this.t * 0.8) * 0.025;
    // Dos medios pasos: los muelles aguantan bien un cuadro largo.
    for (let i = 0; i < 2; i++) {
      this.bote.mover(dt / 2);
      this.vuelco.mover(dt / 2);
      this.cabeza.mover(dt / 2, ladeo);
      this.nuca.mover(dt / 2, gesto === 'susto' ? 0.035 : gesto === 'dolor' ? -0.02 : 0);
    }
    this.parpadeo -= dt;
    if (this.parpadeo < 0) this.parpadeo = 1.8 + Math.random() * 3;
    const rapido = 1 - Math.exp(-dt * 28);
    (['normal', 'susto', 'dolor', 'risa'] as const).forEach((g, i) => {
      const meta = i === 0 ? (gesto === 'normal' && this.parpadeo < 0.13 ? 1 : 0) : g === gesto ? 1 : 0;
      this.caras[i]! += (meta - this.caras[i]!) * (i === 0 ? Math.min(1, rapido * 1.6) : rapido);
    });
    this.base.forEach(([x, y], i) => { [this.vertices[i * 2], this.vertices[i * 2 + 1]] = this.situar(x, y); });
  }
}
