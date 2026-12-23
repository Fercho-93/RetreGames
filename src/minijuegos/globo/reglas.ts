import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras y deterministas: con la semilla y lo que hacen los dos pulgares se recalculan los puntos en cualquier sitio.
// Metros, segundos y kilos, vistos de lado. x: derecha, con el cero en el centro · y: altura sobre el suelo.

export interface Punto { x: number; y: number }
/** `nx`, `ny`: hacia dónde mira el aro. Se puede cruzar en los dos sentidos. */
export interface Aro extends Punto { nx: number; ny: number }
/** Lo que toca en un reto: es igual para todos. */
export interface Condiciones { aros: Aro[]; sale: number; paca: number; viento: number }

export const TIRADAS = 3, AROS = 5, POR_ARO = 100;
/** Los aros, y hasta el doble por aterrizar en el centro y con aire. */
export const PUNTOS_MAXIMOS = AROS * POR_ARO * 2;
export const PASO = 1 / 240;
/** Los pulgares se apuntan 60 veces por segundo: el giro en medios grados y la abertura en centésimas de milímetro. */
export const POR_MUESTRA = 4, GRADO = 2, MILI = 100;
export const LIMITE = 45, MUESTRAS = LIMITE / PASO / POR_MUESTRA;
export const GIRO = 75, ABRE = 5;

export const MUNDO = { ancho: 1.6, alto: 1.75 };
export const GRAVEDAD = 9.81, AIRE = 1.2, ATMOSFERA = 101325;
/** La goma sin hinchar: 2,9 g de látex en una bola de 3,5 cm de radio y 0,2 mm de grueso. */
export const FLOJO = 0.035;
const GRUESO = 0.0002, LATEX = 930;
export const GOMA = 4 * Math.PI * FLOJO ** 2 * GRUESO * LATEX;
export const VACIO = 4 / 3 * Math.PI * FLOJO ** 3, LLENO = 0.011;
/** Lo que se pierde en el cuello, y el roce del aire con una bola a esta velocidad. */
const CUELLO = 0.9, ROCE = 0.47;
export const RADIO_ARO = 0.2;
export const PACA = { ancho: 0.5, alto: 0.2 };
const BOTE = 0.4, AGARRE = 0.6;
/** La parte del aire que le queda a quien vuela deprisa y sin rodeos: más no da más. */
export const IDEAL = 0.65;

const clava = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
export const radio = (v: number) => Math.cbrt(v * 0.75 / Math.PI);

/** Presión de un globo de goma según lo estirado que está (Mooney-Rivlin: Müller y Strehlow, «Rubber and Rubber Balloons»). Baja al hinchar y vuelve a subir. */
export function presion(v: number): number {
  const l = radio(v) / FLOJO;
  return l <= 1 ? 0 : 2 * GRUESO / FLOJO * (1 / l - 1 / l ** 7) * (3e5 + 3e4 * l * l);
}
/** Lo que pesa de más: la goma y el aire apretado de dentro. */
export const peso = (v: number) => (GOMA + v * AIRE * presion(v) / ATMOSFERA) * GRAVEDAD;
/** Lo que hay que mover: la goma, el aire de dentro y la mitad del que aparta. */
export const masa = (v: number) => GOMA + v * AIRE * (1.5 + presion(v) / ATMOSFERA);
/** Por una boca de `mm` milímetros: litros que salen (en m³/s) y lo que empujan (en N). */
export function chorro(v: number, mm: number): { sale: number; empuja: number } {
  const p = presion(v), rapido = Math.sqrt(2 * p / AIRE), sale = CUELLO * Math.PI / 4 * (mm / 1000) ** 2 * rapido;
  return { sale, empuja: AIRE * sale * rapido };
}
/** Los milímetros que lo aguantan en el aire. */
export const flota = (v: number) => { const uno = chorro(v, 1).empuja; return uno ? Math.sqrt(peso(v) / uno) : ABRE; };
/** El aire que queda, de 0 a 1. */
export const queda = (v: number) => clava((v - VACIO) / (LLENO - VACIO), 0, 1);
/** Pegado al suelo sopla menos. */
export const sopla = (c: Condiciones, y: number) => c.viento * clava(y / 1.2, 0.02, 1.5) ** 0.2;

/** Un vuelo en marcha. `vale`: lo que lleva sacado en cada aro. `cerca`: por cuánto pasó del centro, con signo. */
export interface Vuelo {
  x: number; y: number; vx: number; vy: number; v: number; giro: number; mm: number;
  t: number; sale: number; quieto: number; posado: 'nada' | 'suelo' | 'paca'; fin: boolean;
  vale: number[]; cerca: (number | null)[]; centro: number | null; seco: number; golpe: number;
}

export const salir = (c: Condiciones): Vuelo => ({
  x: c.sale, y: radio(LLENO), vx: 0, vy: 0, v: LLENO, giro: 0, mm: 0, t: 0, sale: 0, quieto: 0, posado: 'suelo', fin: false,
  vale: c.aros.map(() => 0), cerca: c.aros.map(() => null), centro: null, seco: 0, golpe: 0,
});

/** Un choque: rebota un poco y la goma agarra. */
function chocar(g: Vuelo, nx: number, ny: number, hondo: number): void {
  g.x += nx * hondo; g.y += ny * hondo;
  const v = g.vx * nx + g.vy * ny;
  if (v >= 0) return;
  const rebota = v < -0.12 ? BOTE : 0, tx = -ny, ty = nx, u = g.vx * tx + g.vy * ty, frena = Math.min(Math.abs(u), AGARRE * -v * (1 + rebota));
  g.golpe = Math.max(g.golpe, -v);
  g.vx += -v * (1 + rebota) * nx - Math.sign(u) * frena * tx; g.vy += -v * (1 + rebota) * ny - Math.sign(u) * frena * ty;
}

/** Un paso. `giro`: hacia dónde empuja, en grados desde arriba. `mm`: lo que abre la boquilla. */
export function paso(c: Condiciones, g: Vuelo, giro: number, mm: number, dt = PASO): void {
  if (g.fin) return;
  g.t += dt; g.giro = giro; g.mm = mm;
  const { sale, empuja } = chorro(g.v, mm), m = masa(g.v), r = radio(g.v), a = giro * Math.PI / 180;
  const wx = g.vx - sopla(c, g.y), roza = 0.5 * AIRE * ROCE * Math.PI * r * r * Math.hypot(wx, g.vy);
  const antes = { x: g.x, y: g.y };
  g.sale = sale;
  g.v = Math.max(VACIO, g.v - sale * dt);
  if (!g.seco && queda(g.v) < 0.012) g.seco = g.t;
  g.vx += (empuja * Math.sin(a) - roza * wx) / m * dt;
  g.vy += (empuja * Math.cos(a) - peso(g.v) - roza * g.vy) / m * dt;
  g.x += g.vx * dt; g.y += g.vy * dt;

  c.aros.forEach((o, i) => {
    const de = (antes.x - o.x) * o.nx + (antes.y - o.y) * o.ny, al = (g.x - o.x) * o.nx + (g.y - o.y) * o.ny;
    if ((de < 0) === (al < 0)) return;
    const k = de / (de - al), d = (antes.x + (g.x - antes.x) * k - o.x) * -o.ny + (antes.y + (g.y - antes.y) * k - o.y) * o.nx, vale = POR_ARO * (1 - (d / RADIO_ARO) ** 2);
    const era = g.cerca[i]!;
    if (era === null || Math.abs(d) < Math.abs(era)) g.cerca[i] = d;
    if (vale > g.vale[i]!) g.vale[i] = vale;
  });

  g.posado = 'nada';
  const lado = MUNDO.ancho / 2 - r;
  if (Math.abs(g.x) > lado) chocar(g, -Math.sign(g.x), 0, Math.abs(g.x) - lado);
  if (g.y > MUNDO.alto) chocar(g, 0, -1, g.y - MUNDO.alto);
  if (g.y < r) { chocar(g, 0, 1, r - g.y); g.posado = 'suelo'; }
  // La paca: el punto más cercano de su caja.
  const px = clava(g.x, c.paca - PACA.ancho / 2, c.paca + PACA.ancho / 2), py = clava(g.y, 0, PACA.alto), d = Math.hypot(g.x - px, g.y - py);
  if (d < r) {
    if (d) chocar(g, (g.x - px) / d, (g.y - py) / d, r - d); else chocar(g, 0, 1, PACA.alto + r - g.y);
    if (px === g.x) g.posado = 'paca';
  }
  // Con la boca cerrada, o ya sin aire, y quieto, se acaba: enseguida en la paca y, en el suelo, cuando ya no va a salir.
  const parado = g.posado !== 'nada' && Math.hypot(g.vx, g.vy) < 0.06 && (mm < 0.3 || g.seco > 0) && g.v < LLENO;
  g.quieto = parado ? g.quieto + dt : 0;
  if (g.posado === 'paca' && g.quieto > 0.35) { g.centro = g.x - c.paca; g.fin = true; }
  else if (g.quieto > (g.seco ? 0.35 : 4) || g.t >= LIMITE - 1e-9) g.fin = true;
}

export function seguir(c: Condiciones, g: Vuelo, giro: number, mm: number): void {
  for (let i = 0; i < POR_MUESTRA; i++) paso(c, g, giro / GRADO, mm / MILI);
}

const sano = (n: unknown, a: number, b: number) => typeof n === 'number' && Number.isFinite(n) ? clava(Math.round(n), a, b) : 0;

/** La jugada son los dos mandos: giro, abertura, giro, abertura… */
export function volar(c: Condiciones, jugada: number[]): Vuelo {
  const g = salir(c), n = Array.isArray(jugada) ? Math.min(MUESTRAS, Math.floor(jugada.length / 2)) : 0;
  for (let i = 0; i < n && !g.fin; i++) seguir(c, g, sano(jugada[2 * i], -GIRO * GRADO, GIRO * GRADO), sano(jugada[2 * i + 1], 0, ABRE * MILI));
  return g;
}

/** Los aros, y cuánto los multiplica el aterrizaje: hasta la mitad por el centro y hasta la mitad por el aire. */
export function cuentas(g: Vuelo): { aros: number; centro: number; aire: number; total: number } {
  const aros = g.vale.reduce((s, n) => s + n, 0), en = g.fin && g.centro !== null, centro = en ? 0.5 * (1 - clava(Math.abs(g.centro!) / (PACA.ancho / 2), 0, 1) ** 2) : 0;
  const aire = en ? 0.5 * clava(queda(g.v) / IDEAL, 0, 1) : 0;
  return { aros, centro, aire, total: Math.round(aros * (1 + centro + aire)) };
}
export const puntosDe = (g: Vuelo) => cuentas(g).total;

/** Cuenta la mejor. */
export function puntuar(semilla: number, jugadas: number[][]): number {
  const c = crearCondiciones(semilla);
  return Math.max(0, ...(Array.isArray(jugadas) ? jugadas : []).slice(0, TIRADAS).map(j => puntosDe(volar(c, j))));
}

/** El camino más corto que pasa por todos los aros y acaba en la paca. */
export function ruta(sale: Punto, aros: Punto[], paca: Punto): { orden: number[]; largo: number } {
  let mejor = { orden: [] as number[], largo: Infinity };
  const andar = (de: Punto, orden: number[], largo: number) => {
    if (largo >= mejor.largo) return;
    if (orden.length === aros.length) {
      const todo = largo + Math.hypot(paca.x - de.x, paca.y - de.y);
      if (todo < mejor.largo) mejor = { orden, largo: todo };
      return;
    }
    aros.forEach((o, i) => { if (!orden.includes(i)) andar(o, [...orden, i], largo + Math.hypot(o.x - de.x, o.y - de.y)); });
  };
  andar(sale, [], 0);
  return mejor;
}

export function crearCondiciones(semilla: number): Condiciones {
  const azar = crearAzar(semilla), entre = (a: number, b: number) => a + (b - a) * azar();
  const m = azar() < 0.5 ? -1 : 1, viento = (azar() < 0.5 ? -1 : 1) * entre(0.1, 0.35);
  for (;;) {
    const sale = -0.58 * m, paca = entre(0.1, 0.5) * m, puntos: Punto[] = [];
    while (puntos.length < AROS) puntos.push({ x: entre(-0.56, 0.56), y: entre(0.48, 1.48) });
    if (puntos.some((p, i) => puntos.some((q, j) => j < i && Math.hypot(p.x - q.x, p.y - q.y) < 0.43))) continue;
    const { orden, largo } = ruta({ x: sale, y: 0.14 }, puntos, { x: paca, y: PACA.alto });
    if (largo < 3 || largo > 3.5) continue;
    // Cada aro mira por donde se llega y se sale en el camino corto.
    const camino = [{ x: sale, y: 0.14 }, ...orden.map(i => puntos[i]!), { x: paca, y: PACA.alto }], aros = orden.map((_, i): Aro => {
      const a = camino[i]!, o = camino[i + 1]!, b = camino[i + 2]!, u = Math.hypot(o.x - a.x, o.y - a.y), w = Math.hypot(b.x - o.x, b.y - o.y);
      const x = (o.x - a.x) / u + (b.x - o.x) / w, y = (o.y - a.y) / u + (b.y - o.y) / w, d = Math.hypot(x, y) || 1;
      return { ...o, nx: x / d, ny: y / d };
    });
    // Nada de volver por donde se ha venido.
    if (aros.some((_, i) => { const a = camino[i]!, o = camino[i + 1]!, b = camino[i + 2]!; return ((o.x - a.x) * (b.x - o.x) + (o.y - a.y) * (b.y - o.y)) / Math.hypot(o.x - a.x, o.y - a.y) / Math.hypot(b.x - o.x, b.y - o.y) < -0.5; })) continue;
    return { aros, sale, paca, viento };
  }
}
