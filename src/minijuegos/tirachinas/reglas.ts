import { crearAzar } from '../../nucleo/azar.ts';

// Reglas puras y deterministas: con la semilla y las jugadas se recalculan los puntos en cualquier sitio.
// Metros, segundos y grados. x: derecha · y: arriba · z: hacia el fondo, con los ojos de quien tira en 0.

export interface Punto { x: number; y: number; z: number }
export type Clase = 'grande' | 'mediano' | 'pequeno' | 'dorado' | 'movil';
/** Cuelga de su cuerda y se mece. En la garrucha, `x` es su sitio en la cuerda cuando está a medio recorrido. */
export interface Globo { clase: Clase; fila: number; x: number; hilo: number; vaiven: number; fase: number }
/** Una tela tendida: para la china. */
export interface Tela { fila: number; x: number; ancho: number; alto: number; fase: number }
/** Lo que toca en un reto: es igual para todos. `viento`: de lado, en m/s a 1,6 m, positivo hacia la derecha. `paseo`: el de la garrucha. */
export interface Condiciones { viento: number; globos: Globo[]; telas: Tela[]; paseo: { ancho: number; ritmo: number; fase: number } }
export type Fin = 'suelo' | 'trigo' | 'tela' | 'lejos';
/** `i`: en qué paso del camino. `cual`: qué globo o qué tela. */
export interface Suceso { i: number; tipo: 'revienta' | Fin; p: Punto; cual: number }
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
  movil: { nombre: 'de la garrucha', puntos: 40, radio: 0.12 },
  dorado: { nombre: 'dorado', puntos: 50, radio: 0.085 },
};
/** Por cada globo de más con la misma china. La última china vale el doble. */
export const CARAMBOLA = 20;
/** Dos carambolas de mediano y garrucha, una de ellas al final, más el dorado y los dos pequeños. */
export const PUNTOS_MAXIMOS = 350;
/** Por debajo la goma no lanza nada. */
export const FUERZA_MINIMA = 0.2;
export const GIRO_MAXIMO = 16, ALZA_MINIMA = -8, ALZA_MAXIMA = 32;

export const PASO = 1 / 240;
export const GRAVEDAD = 9.81;
/** China de barro de 16 mm y 4,5 g. */
export const CHINA = 0.008;
const MASA = 0.0045;
/** La goma, un muelle: 24 N con 30 cm de estirón, y devuelve el 75 % de lo que se le mete. Con la china corren la badana (1,3 g) y, como en todo muelle, un tercio de la goma (4,5 g). */
const ESTIRON = 0.3, VELOCIDAD_MAXIMA = Math.sqrt(0.75 * 24 * ESTIRON / (MASA + 0.0013 + 0.0045 / 3));
export const velocidadDe = (fuerza: number) => VELOCIDAD_MAXIMA * fuerza;
/** Lo que tarda en volver a la horqueta: un cuarto de vaivén del muelle, tense lo que tense. */
export const GOMA = Math.PI / 2 * ESTIRON / VELOCIDAD_MAXIMA;
/** El hueco de la horqueta, por donde sale. */
export const HORQUETA: Punto = { x: 0, y: 1.47, z: 0.5 };
/** Lo que corre después de reventar un globo: como atravesar tres dedos de agua. */
const SIGUE = 0.7;
/** Dónde empieza el trigo y lo que levanta: la china que entra ahí se queda. */
export const TRIGO = { z: 11.2, alto: 1 };
/** Más allá se pierde. */
export const LEJOS = 15;

const AIRE = 1.2, limitar = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
/** El viento crece con la altura: junto al suelo casi no sopla. */
const vientoA = (y: number, viento: number) => viento * (Math.max(0.05, y) / 1.6) ** 0.2;
/** Freno de la china, ½·ρ·Cd·A/m. El Cd de una esfera a esa velocidad, según Clift y Gauvin: de 0,39 a 0,47. */
function freno(v: number): number {
  const re = Math.max(1, v * 2 * CHINA / 1.5e-5), cd = 24 / re * (1 + 0.15 * re ** 0.687) + 0.42 / (1 + 42500 / re ** 1.16);
  return AIRE / 2 * cd * Math.PI * CHINA ** 2 / MASA;
}

/** Las cuerdas, de poste a poste. `alto`: en los postes. La última es la de la garrucha, tirante. */
export const CUERDAS = [
  { z: 6, alto: 1.78, poste: 1.28, comba: 0.07 },
  { z: 8, alto: 2.52, poste: 2.05, comba: 0.07 },
  { z: 10, alto: 3.22, poste: 2.2, comba: 0.07 },
  { z: 10, alto: 2.33, poste: 2.2, comba: 0.03 },
] as const;
export const GARRUCHA = 3;
export const cuerdaEn = (fila: number, x: number) => CUERDAS[fila]!.alto - CUERDAS[fila]!.comba * (1 - (x / CUERDAS[fila]!.poste) ** 2);

const RAD = Math.PI / 180;
export const direccion = (giro: number, alza: number): Punto => ({
  x: Math.sin(giro * RAD) * Math.cos(alza * RAD), y: Math.sin(alza * RAD), z: Math.cos(giro * RAD) * Math.cos(alza * RAD),
});

/** Pulso de verdad: el tirón sacude el brazo, que tarda medio segundo en asentarse; luego deriva despacio y, si aguantas mucho la goma, tiembla. A tope la deriva se dispara: recta, pero difícil de sujetar. */
export function pulso(s: number, fuerza: number): { giro: number; alza: number } {
  const deriva = 0.05 + 1.1 * fuerza ** 4, cansancio = (0.03 + 0.4 * fuerza) * limitar((s - 3) / 3, 0, 1), sacude = 1.5 * fuerza * Math.exp(-s / 0.2);
  return {
    giro: deriva * (Math.sin(s * 1.7) * 0.6 + Math.sin(s * 2.9 + 1) * 0.4) + cansancio * Math.sin(s * 47) * Math.sin(s * 5.3) + sacude * Math.sin(s * 41 + 2),
    alza: deriva * (Math.sin(s * 1.4 + 2) * 0.7 + Math.sin(s * 3.3) * 0.3) + cansancio * Math.sin(s * 53 + 1) * Math.sin(s * 4.1) + sacude * Math.cos(s * 37),
  };
}

/** Los globos llevan aire y un vaso de agua, 250 g, para que no se los lleve el viento. El agua se queda abajo: aquí, a cuánto del centro. */
const AGUA = 0.25;
const fondo = Object.fromEntries(Object.entries(GLOBOS).map(([clase, { radio: r }]) => {
  let h = 0.03;
  // Altura del casquete de agua, por Newton.
  for (let i = 0; i < 8; i++) h -= (h * h * (3 * r - h) - 3 * AGUA / 1000 / Math.PI) / (6 * r * h - 3 * h * h);
  return [clase, 0.75 * (2 * r - h) ** 2 / (3 * r - h)];
})) as Record<Clase, number>;

/** Dónde está la garrucha: va y viene con todo lo que cuelga de ella. */
export const garruchaEn = ({ paseo }: Condiciones, t: number) => paseo.ancho * Math.sin(paseo.ritmo * t + paseo.fase);
/** De dónde cuelga. */
export const anclaEn = (c: Condiciones, g: Globo, t: number) => g.x + (g.fila === GARRUCHA ? garruchaEn(c, t) : 0);

/** Cuánto se separa el hilo de la vertical, en radianes: lo que ladea el viento, el vaivén de un péndulo de su largo y, en la garrucha, el tirón. */
export function ladeoDe(c: Condiciones, g: Globo, t: number): number {
  const { radio } = GLOBOS[g.clase], brazo = g.hilo + radio, largo = brazo + fondo[g.clase], v = vientoA(cuerdaEn(g.fila, g.x) - brazo, c.viento);
  const empuje = AIRE / 2 * 0.47 * Math.PI * radio ** 2 * v * Math.abs(v), { ritmo } = c.paseo;
  return Math.atan(empuje * brazo / (AGUA * GRAVEDAD * largo)) + g.vaiven * Math.sin(Math.sqrt(GRAVEDAD / largo) * t + g.fase)
    + (g.fila === GARRUCHA ? garruchaEn(c, t) * ritmo ** 2 / (GRAVEDAD - largo * ritmo ** 2) : 0);
}

export function globoEn(c: Condiciones, g: Globo, t: number): Punto {
  const a = ladeoDe(c, g, t), l = g.hilo + GLOBOS[g.clase].radio, x = anclaEn(c, g, t);
  return { x: x + Math.sin(a) * l, y: cuerdaEn(g.fila, x) - Math.cos(a) * l, z: CUERDAS[g.fila]!.z };
}

/** Lo que se ladea una tela, en radianes: lino basto de 300 g/m², con el viento rozando sus dos caras, y el vaivén de lo que cuelga de un borde. */
export function ladeoTela({ fila, x, alto, fase }: Tela, viento: number, t: number): number {
  const v = vientoA(cuerdaEn(fila, x) - alto / 2, viento);
  return Math.atan(AIRE / 2 * 0.05 * v * Math.abs(v) / (0.3 * GRAVEDAD)) + 0.03 * Math.sin(1.2 * Math.sqrt(GRAVEDAD / alto) * t + fase);
}

/** Lo que le falta a la china para librar la tela por cada borde: arriba, abajo, izquierda y derecha. La para si le falta por todos. */
export function bordes(tela: Tela, viento: number, t: number, x: number, y: number): [arriba: number, abajo: number, izquierda: number, derecha: number] {
  const a = ladeoTela(tela, viento, t), arriba = cuerdaEn(tela.fila, x), centro = tela.x + (arriba - y) * Math.tan(a), medio = tela.ancho / 2 + CHINA;
  return [arriba + CHINA - y, y - (arriba - tela.alto * Math.cos(a) - CHINA), x - centro + medio, centro + medio - x];
}

/** Vuela desde la horqueta hasta que algo la para. `instante`: en qué momento sale, porque los globos no se están quietos. */
export function lanzar(giro: number, alza: number, fuerza: number, instante: number, c: Condiciones, gastados: ReadonlySet<number> = new Set()): Vuelo {
  const d = direccion(giro, alza), rapidez = velocidadDe(fuerza), p = { ...HORQUETA }, v = { x: d.x * rapidez, y: d.y * rapidez, z: d.z * rapidez };
  const camino: Punto[] = [{ ...p }], sucesos: Suceso[] = [], reventados: number[] = [];
  let roce: Roce | null = null;
  for (let i = 1; i < 6 / PASO; i++) {
    const vx = v.x - vientoA(p.y, c.viento), r = Math.hypot(vx, v.y, v.z), aire = freno(r) * r * PASO, antes = { ...p }, sale = { ...v };
    v.x -= vx * aire; v.y -= v.y * aire + GRAVEDAD * PASO; v.z -= v.z * aire;
    // Avanza con la velocidad media del paso: así cae lo mismo que en los libros.
    p.x += (sale.x + v.x) / 2 * PASO; p.y += (sale.y + v.y) / 2 * PASO; p.z += (sale.z + v.z) / 2 * PASO;
    const t = instante + i * PASO, ez = p.z - antes.z;
    // Lo que toca en este paso, por orden: va tan deprisa que hay que mirar todo el tramo y no solo dónde acaba. `k`: en qué parte del tramo.
    const toques: { k: number; tipo: Suceso['tipo']; cual: number; q: Punto }[] = [];
    for (const [n, g] of c.globos.entries()) {
      if (gastados.has(n) || reventados.includes(n) || Math.abs(CUERDAS[g.fila]!.z - p.z) > 0.6) continue;
      // La china vista desde el globo, que también se mueve.
      const de = globoEn(c, g, t - PASO), a = globoEn(c, g, t), x = antes.x - de.x, y = antes.y - de.y, z = antes.z - de.z, ex = p.x - a.x - x, ey = p.y - a.y - y;
      const e2 = ex * ex + ey * ey + ez * ez, b = x * ex + y * ey + z * ez, suma = GLOBOS[g.clase].radio + CHINA, k = limitar(-b / e2, 0, 1);
      const rx = x + ex * k, ry = y + ey * k, falta = Math.hypot(rx, ry, z + ez * k) - suma;
      if (falta <= 0) toques.push({ k: Math.max(0, (-b - Math.sqrt(Math.max(0, b * b - e2 * (x * x + y * y + z * z - suma ** 2)))) / e2), tipo: 'revienta', cual: n, q: a });
      else if (!roce || falta < roce.falta) roce = { globo: n, x: rx, y: ry, falta };
    }
    for (const [n, tela] of c.telas.entries()) {
      const { z } = CUERDAS[tela.fila]!;
      if (antes.z >= z || p.z < z) continue;
      const k = (z - antes.z) / ez, x = antes.x + (p.x - antes.x) * k, y = antes.y + (p.y - antes.y) * k;
      if (bordes(tela, c.viento, t - (1 - k) * PASO, x, y).every(falta => falta > 0)) toques.push({ k, tipo: 'tela', cual: n, q: { x, y, z } });
    }
    if (p.y <= CHINA) toques.push({ k: 1, tipo: 'suelo', cual: -1, q: { ...p, y: CHINA } });
    if (p.z >= TRIGO.z && p.y < TRIGO.alto) toques.push({ k: 1, tipo: 'trigo', cual: -1, q: { ...p } });
    if (p.z > LEJOS) toques.push({ k: 1, tipo: 'lejos', cual: -1, q: { ...p } });
    let fin = false;
    for (const { tipo, cual, q } of toques.sort((a, b) => a.k - b.k)) {
      sucesos.push({ i, tipo, p: q, cual });
      if (tipo === 'revienta') {
        reventados.push(cual);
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

/** Con qué giro y qué alza, saliendo en ese instante y con esa fuerza, habría pasado por el centro del globo. `null`: con esa goma no llega. */
export function corregir(c: Condiciones, n: number, giro: number, alza: number, fuerza: number, instante: number): { giro: number; alza: number } | null {
  const g = c.globos[n]!, { z } = CUERDAS[g.fila]!, libre = { ...c, globos: [], telas: [] }, lejos = (z - HORQUETA.z) * RAD;
  for (let vez = 0; vez < 25; vez++) {
    const { camino } = lanzar(giro, alza, fuerza, instante, libre), i = camino.findIndex(p => p.z >= z);
    if (i < 0) { if ((alza += 4) > ALZA_MAXIMA) return null; continue; }
    const a = camino[i - 1]!, b = camino[i]!, k = (z - a.z) / (b.z - a.z), q = globoEn(c, g, instante + (i - 1 + k) * PASO);
    const x = q.x - a.x - (b.x - a.x) * k, y = q.y - a.y - (b.y - a.y) * k;
    if (Math.hypot(x, y) < 0.003) return { giro, alza };
    giro += x / lejos; alza = Math.min(ALZA_MAXIMA + 1, alza + y / lejos);
  }
  return null;
}

/** Las mismas para todos: dónde cuelga cada cosa, el viento y el paseo de la garrucha. */
export function crearCondiciones(semilla: number): Condiciones {
  const azar = crearAzar(semilla), entre = (a: number, b: number) => a + azar() * (b - a), fase = () => entre(0, Math.PI * 2);
  const globos: Globo[] = [], telas: Tela[] = [];
  /** Reparte cosas por los sitios de una cuerda, sin que se toquen. */
  const tender = (fila: number, sitios: number[], suelto: number, cosas: (Clase | [ancho: number, alto: number])[]) => {
    for (const cosa of cosas) {
      const x = sitios.splice(Math.floor(azar() * sitios.length), 1)[0]! + entre(-suelto, suelto);
      if (typeof cosa === 'string') globos.push({ clase: cosa, fila, x, hilo: entre(0.2, 0.36), vaiven: entre(0.08, 0.2), fase: fase() });
      else telas.push({ fila, x, ancho: cosa[0], alto: cosa[1], fase: fase() });
    }
  };
  tender(0, [-0.56, 0, 0.56], 0.04, ['grande', 'grande']);
  // Las telas tapan parte de lo que corre la garrucha.
  tender(1, [-1.2, -0.4, 0.4, 1.2], 0.08, ['mediano', 'mediano', [0.56, 0.62], [0.42, 0.74]]);
  tender(2, [-1.6, -0.8, 0, 0.8, 1.6], 0.12, ['pequeno', 'pequeno', 'dorado']);
  for (const x of [-0.45, 0.45]) globos.push({ clase: 'movil', fila: GARRUCHA, x, hilo: 0.2, vaiven: 0, fase: 0 });
  return {
    viento: Math.round(entre(2, 8)) / 2 * (azar() < 0.5 ? -1 : 1), globos, telas,
    paseo: { ancho: entre(1, 1.2), ritmo: entre(0.5, 0.75), fase: fase() },
  };
}

/** Redondea y mete en los límites: ni el dibujo ni un enlace trucado pueden salirse de ellos. */
export function anotar(giro: number, alza: number, fuerza: number, aguante: number, instante: number): Jugada {
  const entero = (n: number, a: number, b: number) => limitar(Math.round(Number(n) || 0), a, b);
  return [
    entero(giro * 100, -GIRO_MAXIMO * 100, GIRO_MAXIMO * 100), entero(alza * 100, ALZA_MINIMA * 100, ALZA_MAXIMA * 100),
    entero(fuerza * 1000, FUERZA_MINIMA * 1000, 1000), entero(aguante * 1000, 0, 864e5), entero(instante * 1000, 0, 864e5),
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
