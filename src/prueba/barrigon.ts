import type { Lienzo } from './paisaje.ts';
import { BARRIGA, DIANA, OMBLIGO } from './tiro.ts';

// El barrigón en plano: color liso, una sombra y línea fina marrón. Metros, con los pies en el origen.

type P = [x: number, y: number];
export type Gesto = 'normal' | 'susto' | 'dolor' | 'risa';

const LINEA = '#7d4f42', PIEL = '#f8d0b0', SOMBRA = 'rgb(214 128 108 / .3)';

/** Medio contorno del cuerpo, de los hombros a la entrepierna. */
const PERFIL: P[] = [[0.34, 2.86], [0.72, 2.66], [1.04, 2.28], [1.28, 1.86], [1.31, 1.42], [1.14, 0.98], [0.78, 0.7], [0.3, 0.62]];
const CUERPO: P[] = [...PERFIL, ...[...PERFIL].reverse().map(([x, y]): P => [-x, y])];

/** Dónde pone las manos y los codos según el gesto. */
const BRAZOS: Record<Gesto, { codo: P; mano: P }> = {
  normal: { codo: [1.62, 1.98], mano: [1.3, 1.42] },
  susto: { codo: [1.6, 2.6], mano: [1.42, 3.3] },
  dolor: { codo: [1.55, 1.75], mano: [0.98, 1.3] },
  risa: { codo: [1.66, 2.1], mano: [1.08, 1.66] },
};

const limitar = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n));

export class Barrigon {
  private ondas: { x: number; y: number; t: number; f: number }[] = [];
  private codo: P = [...BRAZOS.normal.codo];
  private mano: P = [...BRAZOS.normal.mano];
  private abre = 0;
  private parpadeo = 2;
  private t = 0;

  golpear(x: number, y: number, fuerza: number): void { this.ondas.push({ x, y, t: 0, f: fuerza }); }

  /** La grasa: se hunde donde le dan y la onda corre hacia fuera hasta apagarse. */
  deformar(x: number, y: number): P {
    let ox = x, oy = y;
    for (const o of this.ondas) {
      const dx = x - o.x, dy = y - o.y, d = Math.hypot(dx, dy) || 0.001;
      const onda = 0.105 * o.f * Math.exp(-o.t * 3) * Math.exp(-d * 0.75) * Math.sin(limitar(o.t * 24 - d * 6, 0, 200)) * Math.min(1, d * 4);
      ox += (dx / d) * onda;
      oy += (dy / d) * onda - 0.05 * o.f * Math.exp(-o.t * 2.6) * Math.sin(o.t * 17) * limitar(1.4 - Math.abs(y - 1.4));
    }
    const aire = Math.sin(this.t * 1.7) * 0.012, dentro = limitar(1.3 - Math.abs(y - BARRIGA.y));
    return [ox * (1 + aire * dentro), oy + aire * dentro * 0.6];
  }

  mover(dt: number, gesto: Gesto): void {
    this.t += dt;
    for (const o of this.ondas) o.t += dt;
    this.ondas = this.ondas.filter(o => o.t < 2.4);
    const k = 1 - Math.exp(-dt * 13), va = BRAZOS[gesto];
    for (const i of [0, 1] as const) {
      this.codo[i] += (va.codo[i] - this.codo[i]) * k;
      this.mano[i] += (va.mano[i] - this.mano[i]) * k;
    }
    this.abre += ((gesto === 'normal' ? 0 : 1) - this.abre) * k;
    this.parpadeo -= dt;
    if (this.parpadeo < 0) this.parpadeo = 2 + Math.random() * 3;
  }

  /** `c` llega con el origen en los pies y a `e` puntos por metro. */
  pintar(c: Lienzo, e: number, gesto: Gesto, mira: P): void {
    const X = (x: number) => x * e, Y = (y: number) => -y * e;
    const def = (x: number, y: number): P => { const [a, b] = this.deformar(x, y); return [X(a), Y(b)]; };
    const fina = Math.max(1.3, 0.03 * e);
    const trazo = () => { c.lineWidth = fina; c.strokeStyle = LINEA; c.stroke(); };
    c.lineJoin = c.lineCap = 'round';

    /** Curva cerrada que pasa cerca de los puntos. */
    const cerrada = (ps: P[]) => {
      const m = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ini = m(ps.at(-1)!, ps[0]!);
      c.beginPath();
      c.moveTo(...ini);
      ps.forEach((p, i) => c.quadraticCurveTo(...p, ...m(p, ps[(i + 1) % ps.length]!)));
      c.closePath();
    };
    const elipse = (x: number, y: number, rx: number, ry: number, giro = 0) => { c.beginPath(); c.ellipse(X(x), Y(y), rx * e, ry * e, giro, 0, 7); };
    const aro = (r: number, color: string) => {
      c.beginPath();
      for (let i = 0; i < 56; i++) {
        const a = (i / 56) * Math.PI * 2, tosco = 1 + 0.012 * Math.sin(a * 5 + r * 9);
        c.lineTo(...def(Math.cos(a) * r * tosco, BARRIGA.y + Math.sin(a) * r * tosco));
      }
      c.closePath();
      c.fillStyle = color;
      c.fill();
    };
    const miembro = (ps: P[], grosor: number, color: string) => {
      c.beginPath();
      c.moveTo(...ps[0]!);
      if (ps.length === 3) c.quadraticCurveTo(...ps[1]!, ...ps[2]!); else c.lineTo(...ps[1]!);
      c.lineWidth = grosor * e + fina * 2; c.strokeStyle = LINEA; c.stroke();
      c.lineWidth = grosor * e; c.strokeStyle = color; c.stroke();
    };

    // Sombra en la hierba, piernas y zapatillas.
    c.fillStyle = 'rgb(72 128 92 / .38)';
    elipse(0.25, 0.02, 1.6, 0.17); c.fill();
    for (const l of [-1, 1]) {
      miembro([[X(l * 0.5), Y(0.8)], [X(l * 0.52), Y(0.2)]], 0.42, PIEL);
      c.fillStyle = '#f1a9ae';
      elipse(l * 0.56, 0.12, 0.33, 0.15); c.fill(); trazo();
      miembro([[X(l * 0.52), Y(0.82)], [X(l * 0.53), Y(0.62)]], 0.58, '#9cc3dc');
    }

    // Brazos por detrás, salvo cuando se lleva las manos a la barriga.
    const delante = gesto === 'dolor' || gesto === 'risa';
    const brazos = () => {
      for (const l of [-1, 1]) {
        const h = def(l * 0.92, 2.42), m = def(l * this.mano[0], this.mano[1]);
        miembro([h, [X(l * this.codo[0]), Y(this.codo[1])], m], 0.34, PIEL);
        c.fillStyle = PIEL;
        c.beginPath(); c.arc(...m, 0.21 * e, 0, 7); c.fill(); trazo();
        // Tapa la línea entre la mano y la muñeca.
        const hacia: P = [m[0] + (X(l * this.codo[0]) - m[0]) * 0.3, m[1] + (Y(this.codo[1]) - m[1]) * 0.3];
        c.lineWidth = 0.32 * e; c.strokeStyle = PIEL;
        c.beginPath(); c.moveTo(...m); c.lineTo(...hacia); c.stroke();
      }
    };
    if (!delante) brazos();

    // Cuerpo.
    cerrada(CUERPO.map(([x, y]) => def(x, y)));
    c.fillStyle = PIEL;
    c.fill();
    c.save();
    c.clip();
    aro(DIANA, '#fff6e6');
    aro(DIANA * 0.76, '#f0938c');
    aro(DIANA * 0.52, '#fff6e6');
    aro(DIANA * 0.33, '#f0938c');
    aro(OMBLIGO, '#fbd876');
    // Bañador: la barriga le cuelga por encima.
    c.beginPath();
    c.moveTo(...def(-1.6, 1.12));
    c.quadraticCurveTo(...def(0, 0.42), ...def(1.6, 1.12));
    c.lineTo(X(1.6), Y(0.2)); c.lineTo(X(-1.6), Y(0.2));
    c.closePath();
    c.fillStyle = '#9cc3dc';
    c.fill();
    trazo();
    // Una sola sombra, por la derecha y por abajo.
    c.beginPath();
    c.rect(X(-2), Y(3.2), X(4), X(3.2));
    const [sx, sy] = def(-0.24, 1.98);
    c.ellipse(sx, sy, 1.3 * e, 1.24 * e, 0, 0, 7);
    c.fillStyle = SOMBRA;
    c.fill('evenodd');
    c.restore();
    cerrada(CUERPO.map(([x, y]) => def(x, y)));
    trazo();
    // Ombligo.
    c.beginPath();
    c.ellipse(...def(0, BARRIGA.y), 0.05 * e, 0.065 * e, 0, 0, 7);
    c.fillStyle = '#b9704f';
    c.fill();

    this.cabeza(c, e, gesto, mira, fina);
    if (delante) brazos();
  }

  private cabeza(c: Lienzo, e: number, gesto: Gesto, mira: P, fina: number): void {
    const [bx, by] = this.deformar(0, 2.75), ladeo = gesto === 'risa' ? Math.sin(this.t * 19) * 0.03 : 0;
    c.save();
    c.translate(bx * e, -by * e + (gesto === 'susto' ? -0.05 * e : 0));
    c.rotate(ladeo);
    const X = (x: number) => x * e, Y = (y: number) => -y * e;
    const elipse = (x: number, y: number, rx: number, ry: number, color: string, giro = 0) => {
      c.beginPath(); c.ellipse(X(x), Y(y), rx * e, ry * e, giro, 0, 7); c.fillStyle = color; c.fill();
    };
    const trazo = () => { c.lineWidth = fina; c.strokeStyle = LINEA; c.stroke(); };
    for (const l of [-1, 1]) { elipse(l * 0.5, 0.34, 0.1, 0.13, PIEL); trazo(); }
    // Cara ancha de abajo, con papada.
    c.beginPath();
    c.moveTo(X(-0.4), Y(0.62));
    c.bezierCurveTo(X(-0.3), Y(0.84), X(0.3), Y(0.84), X(0.4), Y(0.62));
    c.bezierCurveTo(X(0.52), Y(0.4), X(0.64), Y(-0.02), X(0.2), Y(-0.06));
    c.bezierCurveTo(X(0.1), Y(-0.08), X(-0.1), Y(-0.08), X(-0.2), Y(-0.06));
    c.bezierCurveTo(X(-0.64), Y(-0.02), X(-0.52), Y(0.4), X(-0.4), Y(0.62));
    c.fillStyle = PIEL;
    c.fill();
    trazo();
    for (const l of [-1, 1]) elipse(l * 0.34, 0.27, 0.11, 0.07, 'rgb(240 140 130 / .5)');

    // Ojos: dos puntos. Cambian poco y dicen mucho.
    const [mx, my] = mira, cerrado = gesto === 'dolor' || gesto === 'risa';
    for (const l of [-1, 1]) {
      const x = l * 0.19, y = 0.42;
      c.strokeStyle = '#4b352f';
      c.lineWidth = 0.05 * e;
      c.beginPath();
      if (gesto === 'dolor') { c.moveTo(X(x + l * 0.07), Y(y + 0.06)); c.lineTo(X(x - l * 0.05), Y(y)); c.lineTo(X(x + l * 0.07), Y(y - 0.05)); c.stroke(); }
      else if (gesto === 'risa') { c.arc(X(x), Y(y - 0.03), 0.07 * e, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
      else if (this.parpadeo < 0.12) { c.moveTo(X(x - 0.06), Y(y)); c.lineTo(X(x + 0.06), Y(y)); c.stroke(); }
      else {
        if (gesto === 'susto') { elipse(x, y, 0.11, 0.13, '#fffdf6'); trazo(); }
        elipse(x + mx * 0.03, y + my * 0.03, 0.048, 0.06, '#4b352f');
        elipse(x + mx * 0.03 - 0.016, y + my * 0.03 + 0.022, 0.016, 0.018, '#fff');
      }
      const ceja = gesto === 'susto' ? 0.66 : cerrado ? 0.57 : 0.56, cae = gesto === 'normal' ? 0.02 : -0.05;
      c.strokeStyle = '#8a5f4b';
      c.lineWidth = 0.075 * e;
      c.beginPath(); c.moveTo(X(x - l * 0.07), Y(ceja - cae)); c.lineTo(X(x + l * 0.08), Y(ceja + cae)); c.stroke();
    }

    if (this.abre > 0.05) {
      elipse(0, 0.055, 0.11 + (gesto === 'risa' ? 0.05 : 0), 0.1 * this.abre, '#a8524c');
      elipse(0, 0.055 - 0.05 * this.abre, 0.07, 0.035 * this.abre, '#f0938c');
    }
    // Bigotazo.
    c.beginPath();
    c.moveTo(X(0), Y(0.24));
    for (const l of [1, -1]) {
      const fin: [number, number] = l === 1 ? [X(0), Y(0.12)] : [X(0), Y(0.24)];
      if (l === 1) {
        c.bezierCurveTo(X(0.12), Y(0.31), X(0.3), Y(0.24), X(0.43), Y(0.25));
        c.bezierCurveTo(X(0.36), Y(0.08), X(0.14), Y(0.04), ...fin);
      } else {
        c.bezierCurveTo(X(-0.14), Y(0.04), X(-0.36), Y(0.08), X(-0.43), Y(0.25));
        c.bezierCurveTo(X(-0.3), Y(0.24), X(-0.12), Y(0.31), ...fin);
      }
    }
    c.fillStyle = '#8a5f4b';
    c.fill();
    elipse(0, 0.3, 0.1, 0.075, '#f3b396'); trazo();

    // Toalla doblada en la cabeza, recién salido del baño.
    c.save();
    c.translate(0, Y(0.8));
    c.rotate(-0.05);
    c.beginPath(); c.roundRect(-0.36 * e, -0.17 * e, 0.72 * e, 0.24 * e, 0.09 * e);
    c.fillStyle = '#fffaf0'; c.fill();
    c.fillStyle = '#a9cfe0'; c.fillRect(-0.24 * e, -0.17 * e, 0.09 * e, 0.24 * e);
    c.beginPath(); c.roundRect(-0.36 * e, -0.17 * e, 0.72 * e, 0.24 * e, 0.09 * e);
    trazo();
    c.restore();
    c.restore();
  }
}
