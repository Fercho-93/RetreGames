import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras y deterministas: con la semilla y las jugadas se recalculan los puntos en cualquier sitio.
// Metros, segundos y grados. x: derecha · y: arriba · z: hacia el fondo, con los ojos de quien tira en 0.

export interface Punto { x: number; y: number; z: number }
export type Clase = 'grande' | 'mediano' | 'pequeno' | 'dorado' | 'rival';
/** Los tendidos cuelgan de su cuerda y se mecen; los del rival van en sus manos. `lado`: en cuál. */
export interface Globo { clase: Clase; fila: number; x: number; hilo: number; vaiven: number; fase: number; lado: number }
export type Tela = 'calzoncillos' | 'camiseta' | 'toalla' | 'sabana';
export interface Prenda { tela: Tela; fila: number; x: number }
/** Lo que toca en un reto: es igual para todos. `viento`: de lado, en m/s, positivo hacia la derecha. */
export interface Condiciones { viento: number; globos: Globo[]; ropa: Prenda[]; paseo: { ancho: number; ritmo: number; fase: number } }
export type Fin = 'suelo' | 'pared' | 'ropa' | 'vecino' | 'lejos';
/** `i`: en qué paso del camino. `globo`: cuál, si es un reventón. */
export interface Suceso { i: number; tipo: 'revienta' | Fin; p: Punto; globo: number }
/** El globo entero que ha pasado más cerca: por dónde, a la derecha y arriba de su centro, y lo que ha faltado para darle. */
export interface Roce { globo: number; x: number; y: number; falta: number }
export interface Vuelo { camino: Punto[]; sucesos: Suceso[]; reventados: number[]; roce: Roce | null; puntos: number }

/** Lo que queda de un tiro, en enteros: giro y alza en centésimas de grado, fuerza en milésimas, aguante e instante en ms. */
export type Jugada = [giro: number, alza: number, fuerza: number, aguante: number, instante: number];

/** Las que cuentan, y se suman. Antes hay una de prueba, que no se anota ni gasta globos. */
export const TIRADAS = 5;
/** Lo que vale cada globo y su radio. */
export const GLOBOS: Record<Clase, { nombre: string; puntos: number; radio: number }> = {
  grande: { nombre: 'grande', puntos: 10, radio: 0.16 },
  mediano: { nombre: 'mediano', puntos: 20, radio: 0.13 },
  pequeno: { nombre: 'pequeño', puntos: 30, radio: 0.1 },
  rival: { nombre: 'del vecino', puntos: 40, radio: 0.12 },
  dorado: { nombre: 'dorado', puntos: 50, radio: 0.085 },
};
/** Por cada globo de más con la misma china. La última china vale el doble. */
export const CARAMBOLA = 20;
/** Segundos: a partir de aquí el pulso ya no cambia. */
export const AGUANTE_MAXIMO = 60;
export const PUNTOS_MAXIMOS = 300;
/** Por debajo la goma no lanza nada. */
export const FUERZA_MINIMA = 0.1;
export const GIRO_MAXIMO = 16, ALZA_MINIMA = -8, ALZA_MAXIMA = 32;

export const PASO = 1 / 240;
export const GRAVEDAD = 9.81;
/** La goma es un muelle: la velocidad de salida va con lo que se estira. */
const VELOCIDAD_MINIMA = 6, VELOCIDAD_MAXIMA = 26;
export const velocidadDe = (fuerza: number) => VELOCIDAD_MINIMA + (VELOCIDAD_MAXIMA - VELOCIDAD_MINIMA) * fuerza;
/** Entre las dos puntas de la horqueta. */
export const HORQUETA: Punto = { x: 0, y: 1.35, z: 0.5 };
/** China de barro de 16 mm y 4,5 g. El freno sale de ½·ρ·Cd·A/m. */
export const CHINA = 0.008;
const FRENO = 0.5 * 1.2 * 0.47 * Math.PI * CHINA ** 2 / 0.0045;
/** Lo que corre después de reventar un globo: la goma y el agua se quedan parte. */
const SIGUE = 0.7;

/** Las cuerdas de tender. `alto`: en los postes. */
export const CUERDAS = [
  { z: 6, alto: 1.78, poste: 1.28 },
  { z: 8, alto: 2.52, poste: 2.05 },
  { z: 10, alto: 3.22, poste: 2.2 },
] as const;
export const cuerdaEn = (fila: number, x: number) => CUERDAS[fila]!.alto - 0.07 * (1 - (x / CUERDAS[fila]!.poste) ** 2);
export const TELAS: Record<Tela, { ancho: number; alto: number }> = {
  calzoncillos: { ancho: 0.44, alto: 0.4 }, camiseta: { ancho: 0.56, alto: 0.62 }, toalla: { ancho: 0.42, alto: 0.74 }, sabana: { ancho: 0.8, alto: 0.72 },
};
/** El murete de la azotea de enfrente y el vecino, detrás. */
export const MURO = { z: 11.2, alto: 1 }, VECINO = { z: 11.5, mano: 0.43, alto: 1.96, cabeza: 1.6 };

const RAD = Math.PI / 180;
export const direccion = (giro: number, alza: number): Punto => ({
  x: Math.sin(giro * RAD) * Math.cos(alza * RAD), y: Math.sin(alza * RAD), z: Math.cos(giro * RAD) * Math.cos(alza * RAD),
});

/** Pulso de verdad: el brazo deriva despacio y, si aguantas mucho la goma, tiembla. A tope la deriva se dispara: recta, pero difícil de sujetar. */
export function pulso(s: number, fuerza: number): { giro: number; alza: number } {
  const deriva = 0.05 + 1.1 * fuerza ** 4, cansancio = (0.03 + 0.4 * fuerza) * Math.min(1, Math.max(0, s - 3) / 3);
  return {
    giro: deriva * (Math.sin(s * 1.7) * 0.6 + Math.sin(s * 2.9 + 1) * 0.4) + cansancio * Math.sin(s * 47) * Math.sin(s * 5.3),
    alza: deriva * (Math.sin(s * 1.4 + 2) * 0.7 + Math.sin(s * 3.3) * 0.3) + cansancio * Math.sin(s * 53 + 1) * Math.sin(s * 4.1),
  };
}

/** Dónde anda el vecino en cada momento: pasea de lado a lado, con un globo en cada mano. */
export const vecinoEn = ({ paseo }: Condiciones, t: number) => paseo.ancho * Math.sin(paseo.ritmo * t + paseo.fase);

/** Cuánto se separa el hilo de la vertical, en radianes: un péndulo de su largo. */
export const vaivenDe = ({ hilo, vaiven, fase, clase }: Globo, t: number) => vaiven * Math.sin(Math.sqrt(GRAVEDAD / (hilo + GLOBOS[clase].radio)) * t + fase);

export function globoEn(c: Condiciones, g: Globo, t: number): Punto {
  if (g.clase === 'rival') return { x: vecinoEn(c, t) + g.lado * VECINO.mano, y: VECINO.alto + 0.05 * Math.sin(3.1 * t + g.fase), z: VECINO.z };
  const a = vaivenDe(g, t), l = g.hilo + GLOBOS[g.clase].radio;
  return { x: g.x + Math.sin(a) * l, y: cuerdaEn(g.fila, g.x) - Math.cos(a) * l, z: CUERDAS[g.fila]!.z };
}

/** Vuela desde la horqueta hasta que algo la para. `instante`: en qué momento sale, porque los globos no se están quietos. */
export function lanzar(giro: number, alza: number, fuerza: number, instante: number, c: Condiciones, gastados: ReadonlySet<number> = new Set()): Vuelo {
  const d = direccion(giro, alza), rapidez = velocidadDe(fuerza), p = { ...HORQUETA }, v = { x: d.x * rapidez, y: d.y * rapidez, z: d.z * rapidez };
  const camino: Punto[] = [{ ...p }], sucesos: Suceso[] = [], reventados: number[] = [];
  let roce: Roce | null = null;
  for (let i = 1; i < 4 / PASO; i++) {
    const vx = v.x - c.viento, aire = FRENO * Math.hypot(vx, v.y, v.z) * PASO, antes = { ...p }, sale = { ...v };
    v.x -= vx * aire; v.y -= v.y * aire + GRAVEDAD * PASO; v.z -= v.z * aire;
    // Avanza con la velocidad media del paso: así cae lo mismo que en los libros.
    p.x += (sale.x + v.x) / 2 * PASO; p.y += (sale.y + v.y) / 2 * PASO; p.z += (sale.z + v.z) / 2 * PASO;
    const t = instante + i * PASO, ex = p.x - antes.x, ey = p.y - antes.y, ez = p.z - antes.z, e2 = ex * ex + ey * ey + ez * ez;
    // Lo que toca en este paso, por orden: va tan deprisa que hay que mirar todo el tramo y no solo dónde acaba.
    const toques: { k: number; tipo: Suceso['tipo']; globo: number; q: Punto }[] = [];
    for (const [n, g] of c.globos.entries()) {
      if (gastados.has(n) || reventados.includes(n)) continue;
      const q = globoEn(c, g, t);
      if (Math.abs(q.z - p.z) > 0.6) continue;
      const k = Math.max(0, Math.min(1, ((q.x - antes.x) * ex + (q.y - antes.y) * ey + (q.z - antes.z) * ez) / e2));
      const x = antes.x + ex * k - q.x, y = antes.y + ey * k - q.y, falta = Math.hypot(x, y, antes.z + ez * k - q.z) - GLOBOS[g.clase].radio - CHINA;
      if (falta <= 0) toques.push({ k, tipo: 'revienta', globo: n, q });
      else if (!roce || falta < roce.falta) roce = { globo: n, x, y, falta };
    }
    /** Al cruzar una pared a esa distancia: por dónde, y si da. */
    const cruza = (z: number, tipo: Fin, da: (x: number, y: number) => boolean) => {
      if (antes.z >= z || p.z < z) return;
      const k = (z - antes.z) / ez, x = antes.x + ex * k, y = antes.y + ey * k;
      if (da(x, y)) toques.push({ k, tipo, globo: -1, q: { x, y, z } });
    };
    for (const { tela, fila, x: cx } of c.ropa) cruza(CUERDAS[fila]!.z, 'ropa', (x, y) => {
      const { ancho, alto } = TELAS[tela], arriba = cuerdaEn(fila, cx);
      return Math.abs(x - cx) < ancho / 2 && y < arriba && y > arriba - alto;
    });
    cruza(MURO.z, 'pared', (_, y) => y < MURO.alto);
    cruza(VECINO.z, 'vecino', (x, y) => {
      const dx = x - vecinoEn(c, t);
      return Math.hypot(dx, y - VECINO.cabeza) < 0.15 || Math.abs(dx) < 0.22 && y < VECINO.cabeza - 0.1;
    });
    if (p.y <= CHINA) toques.push({ k: 1, tipo: 'suelo', globo: -1, q: { ...p, y: CHINA } });
    if (p.z > 15) toques.push({ k: 1, tipo: 'lejos', globo: -1, q: { ...p } });
    let fin = false;
    for (const { tipo, globo, q } of toques.sort((a, b) => a.k - b.k)) {
      sucesos.push({ i, tipo, p: q, globo });
      if (tipo === 'revienta') {
        reventados.push(globo);
        v.x *= SIGUE; v.y *= SIGUE; v.z *= SIGUE;
        continue;
      }
      Object.assign(p, q);
      fin = true;
      break;
    }
    camino.push({ ...p });
    if (fin) break;
  }
  const suma = reventados.reduce((s, n) => s + GLOBOS[c.globos[n]!.clase].puntos, 0);
  return { camino, sucesos, reventados, roce, puntos: suma + CARAMBOLA * Math.max(0, reventados.length - 1) };
}

/** Las mismas para todos: dónde cuelga cada globo, qué ropa hay tendida, el viento y el paseo del vecino. */
export function crearCondiciones(semilla: number): Condiciones {
  const azar = crearAzar(semilla), entre = (a: number, b: number) => a + azar() * (b - a);
  const globos: Globo[] = [], ropa: Prenda[] = [];
  /** Reparte cosas por los sitios de una cuerda, sin que se toquen. */
  const tender = (fila: number, sitios: number[], suelto: number, cosas: (Clase | Tela | null)[]) => {
    const libres = [...sitios];
    for (const cosa of cosas) {
      const x = libres.splice(Math.floor(azar() * libres.length), 1)[0]! + entre(-suelto, suelto);
      if (!cosa) continue;
      if (cosa in TELAS) ropa.push({ tela: cosa as Tela, fila, x });
      else globos.push({ clase: cosa as Clase, fila, x, hilo: entre(0.2, 0.36), vaiven: entre(0.08, 0.2), fase: entre(0, Math.PI * 2), lado: 0 });
    }
  };
  tender(0, [-0.56, 0, 0.56], 0.04, ['calzoncillos', 'grande', 'grande']);
  tender(1, [-1.2, -0.4, 0.4, 1.2], 0.08, ['mediano', 'mediano', 'camiseta', azar() < 0.5 ? 'toalla' : null]);
  tender(2, [-1.6, -0.8, 0, 0.8, 1.6], 0.12, ['pequeno', 'pequeno', 'dorado', 'sabana', null]);
  for (const lado of [-1, 1]) globos.push({ clase: 'rival', fila: -1, x: 0, hilo: 0, vaiven: 0, fase: entre(0, Math.PI * 2), lado });
  return {
    viento: Math.round(entre(2, 8)) / 2 * (azar() < 0.5 ? -1 : 1), globos, ropa,
    paseo: { ancho: entre(0.8, 1.2), ritmo: entre(0.5, 0.75), fase: entre(0, Math.PI * 2) },
  };
}

/** Redondea y mete en los límites: ni el dibujo ni un enlace trucado pueden salirse de ellos. */
export function anotar(giro: number, alza: number, fuerza: number, aguante: number, instante: number): Jugada {
  const entero = (n: number, a: number, b: number) => Math.max(a, Math.min(b, Math.round(Number(n) || 0)));
  return [
    entero(giro * 100, -GIRO_MAXIMO * 100, GIRO_MAXIMO * 100), entero(alza * 100, ALZA_MINIMA * 100, ALZA_MAXIMA * 100),
    entero(fuerza * 1000, FUERZA_MINIMA * 1000, 1000), entero(aguante * 1000, 0, AGUANTE_MAXIMO * 1000), entero(instante * 1000, 0, 864e5),
  ];
}

export function simular(c: Condiciones, jugada: readonly number[], gastados?: ReadonlySet<number>): Vuelo {
  const [giro, alza, fuerza, aguante, instante] = anotar(jugada[0]! / 100, jugada[1]! / 100, jugada[2]! / 1000, jugada[3]! / 1000, jugada[4]! / 1000);
  const p = pulso(aguante / 1000, fuerza / 1000);
  return lanzar(giro / 100 + p.giro, alza / 100 + p.alza, fuerza / 1000, instante / 1000, c, gastados);
}

/** Lo que suma una china: la última vale el doble. `tiro` empieza en 1. */
export const valor = (puntos: number, tiro: number) => puntos * (tiro === TIRADAS ? 2 : 1);

/** Se suman todas. El globo que revienta ya no vuelve, y no puede salir una china mientras vuela la anterior. */
export function puntuar(semilla: number, jugadas: readonly (readonly number[])[]): number {
  const c = crearCondiciones(semilla), gastados = new Set<number>();
  let suma = 0, libre = 0;
  jugadas.slice(0, TIRADAS).forEach((j, i) => {
    const instante = anotar(0, 0, 0, 0, j[4]! / 1000)[4] / 1000;
    if (instante < libre) return;
    const { reventados, puntos, camino } = simular(c, j, gastados);
    libre = instante + (camino.length - 1) * PASO;
    for (const n of reventados) gastados.add(n);
    suma += valor(puntos, i + 1);
  });
  return Math.min(PUNTOS_MAXIMOS, suma);
}
