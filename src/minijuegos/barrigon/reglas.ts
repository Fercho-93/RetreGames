import { crearAzar } from '../../nucleo/azar.ts';

// Simulación en tres dimensiones y en unidades reales: metros, segundos y grados.
//   x: hacia la derecha · y: hacia arriba, con el suelo en 0 · z: hacia el fondo, con el arco en 0
// No depende de la pantalla: con la semilla y las jugadas se repite la partida en un servidor.

export interface Punto { x: number; y: number; z: number }
export interface Estado { p: Punto; v: Punto }

export const TANDAS = 3;
export const TIROS_POR_TANDA = 3;
export const DISPAROS = TANDAS * TIROS_POR_TANDA;
export const MS_POR_DISPARO = 15000;
export const PUNTOS_OMBLIGO = 150;
export const PUNTOS_MAXIMOS = DISPAROS * PUNTOS_OMBLIGO;

/** Paso fijo: el mismo tiro da siempre la misma trayectoria, vaya el móvil rápido o lento. */
export const PASO = 1 / 240;
export const GRAVEDAD = 9.81;
/** Freno del aire por metro: ½ · densidad 1,2 · Cd 1,2 · ventosa de 6 cm de radio / 180 g. */
export const AIRE = 0.045;
/** El arco es un muelle: la energía crece con el cuadrado de lo que se tensa, así que la velocidad es proporcional. */
export const VELOCIDAD_MAXIMA = 18;
export const FUERZA_MINIMA = 0.15;
export const INCLINACION_MAXIMA = 45;
export const GIRO_MAXIMO = 15;
/** Velocidad perpendicular con la que la ventosa hace vacío. Por debajo, rebota. */
export const VELOCIDAD_PEGA = 6;

export const SALIDA: Punto = { x: 0, y: 1, z: 0 };
export const PARED_FONDO = 15.5;
export const PARED_LADO = 1.9;
export const BARRIGA_ALTO = 1.15;
export const RADIO_BARRIGA = 0.545;
export const RADIO_DIANA = 0.5;
export const OMBLIGO = 0.14;

const SEGUNDOS_MAXIMOS = 5;
const RAD = Math.PI / 180;

/** Condiciones de una tanda. Se mantienen sus tres tiros: disparas, miras dónde cae y corriges. */
export interface Tanda {
  /** Metros del arco al ombligo. */
  distancia: number;
  /** Viento en m/s: x de lado, z a favor (positivo) o en contra. */
  viento: Punto;
  vaiven: number;
  periodo: number;
  /** Altura del salto en metros; 0 si no salta. */
  salto: number;
  cadaSalto: number;
  pulso: number;
}

/** ms del disparo, giro e inclinación en centésimas de grado, tensión en milésimas y ms con la cuerda tensa. */
export type Jugada = [ms: number, giro: number, inclinacion: number, tension: number, aguante: number];

export type Tipo = 'ombligo' | 'barriga' | 'rebote' | 'cara' | 'cuerpo' | 'pared' | 'suelo' | 'tarde';

export interface Impacto {
  tipo: Tipo;
  puntos: number;
  /** Segundos de vuelo hasta el primer choque. */
  t: number;
  /** Separación del ombligo al llegar a su altura, en metros. Si cae corto, `corto` dice cuánto faltó. */
  dx: number;
  dy: number;
  corto: number;
}

export interface Vuelo {
  /** Un estado por cada PASO. */
  camino: Estado[];
  impacto: Impacto;
  /** Dónde se queda pegado, o null si acaba rodando por el suelo. */
  pegado: 'cuerpo' | 'sala' | null;
}

export function crearTandas(semilla: number): Tanda[] {
  const azar = crearAzar(semilla);
  const entre = (a: number, b: number) => a + azar() * (b - a);
  const viento = (min: number, max: number): Punto => {
    const lado = entre(min, max) * (azar() < 0.5 ? -1 : 1);
    return { x: lado, y: 0, z: entre(-max, max) * 0.6 };
  };
  const quieto = { vaiven: 0, periodo: 4, salto: 0, cadaSalto: 3 };
  return [
    { ...quieto, distancia: entre(6, 7), viento: { x: 0, y: 0, z: 0 }, pulso: entre(0, 6) },
    { ...quieto, distancia: entre(7.8, 9.2), viento: viento(0.8, 2), vaiven: entre(0.15, 0.3), periodo: entre(4, 5), pulso: entre(0, 6) },
    {
      distancia: entre(9.8, 11.5), viento: viento(1.2, 3), vaiven: entre(0.3, 0.5), periodo: entre(3.6, 4.4),
      salto: entre(0.2, 0.35), cadaSalto: entre(2.4, 3.2), pulso: entre(0, 6),
    },
  ];
}

export const tandaDe = (turno: number) => Math.floor(turno / TIROS_POR_TANDA);

/** Centro de la barriga. Cada tiro empieza con el barrigón parado en el centro, y arranca poco a poco. */
export function posicionBarriga(t: Tanda, ms: number): Punto {
  const s = Math.max(0, ms) / 1000;
  const arranque = Math.min(1, s / 1.2);
  const x = t.vaiven * arranque * Math.sin((s / t.periodo) * Math.PI * 2);
  let y = 0;
  if (t.salto) {
    // Salto con gravedad de verdad: sube a la altura pedida y cae en parábola.
    const impulso = Math.sqrt(2 * GRAVEDAD * t.salto);
    const enSalto = (s % t.cadaSalto) - (t.cadaSalto - 1);
    if (enSalto > 0) y = Math.max(0, impulso * enSalto - (GRAVEDAD * enSalto * enSalto) / 2);
  }
  return { x, y: BARRIGA_ALTO + y, z: t.distancia + RADIO_BARRIGA };
}

/** Temblor del brazo en grados: crece con el cuadrado de la fuerza y, pasados dos segundos y medio, con el cansancio. */
export function temblor(t: Tanda, tension: number, aguante: number): { giro: number; inclinacion: number } {
  const s = aguante / 1000;
  const cansancio = Math.min(1.4, Math.max(0, s - 2.5) * 0.3);
  const amplitud = tension * tension * (0.2 + cansancio) * Math.min(1, s / 0.4);
  return {
    giro: amplitud * Math.sin(s * 7.1 + t.pulso),
    inclinacion: amplitud * Math.sin(s * 9.3 + t.pulso * 2),
  };
}

export function direccion(giro: number, inclinacion: number): Punto {
  const g = giro * RAD, i = inclinacion * RAD;
  return { x: Math.sin(g) * Math.cos(i), y: Math.sin(i), z: Math.cos(g) * Math.cos(i) };
}

export function lanzar(giro: number, inclinacion: number, tension: number): Estado {
  const d = direccion(giro, inclinacion), v = tension * VELOCIDAD_MAXIMA;
  return { p: { ...SALIDA }, v: { x: d.x * v, y: d.y * v, z: d.z * v } };
}

function aceleracion(v: Punto, viento: Punto, aire: number): Punto {
  const x = v.x - viento.x, y = v.y - viento.y, z = v.z - viento.z;
  const k = aire * Math.sqrt(x * x + y * y + z * z);
  return { x: -k * x, y: -k * y - GRAVEDAD, z: -k * z };
}

/** Avanza un paso por el método del punto medio: exacto con gravedad sola y muy fino con aire. */
export function avanzar({ p, v }: Estado, viento: Punto, dt = PASO, aire = AIRE): Estado {
  const a = aceleracion(v, viento, aire);
  const m = { x: v.x + (a.x * dt) / 2, y: v.y + (a.y * dt) / 2, z: v.z + (a.z * dt) / 2 };
  const b = aceleracion(m, viento, aire);
  return {
    p: { x: p.x + m.x * dt, y: p.y + m.y * dt, z: p.z + m.z * dt },
    v: { x: v.x + b.x * dt, y: v.y + b.y * dt, z: v.z + b.z * dt },
  };
}

// ---------- Choques ----------

/** Cápsulas alrededor del centro de la barriga: [x1, y1, x2, y2, radio]. Coinciden con el dibujo. */
const CUERPO: [zona: 'barriga' | 'cara' | 'cuerpo', x1: number, y1: number, x2: number, y2: number, radio: number][] = [
  ['barriga', 0, 0, 0, 0, RADIO_BARRIGA],
  ['cara', 0, 0.78, 0, 0.85, 0.235],
  ['cuerpo', -0.15, 0.42, 0.15, 0.42, 0.17],
  ['cuerpo', -0.25, -0.48, 0.25, -0.48, 0.19],
  ...[-1, 1].flatMap(s => [
    ['cuerpo', s * 0.32, 0.45, s * 0.67, 0.12, 0.09],
    ['cuerpo', s * 0.67, 0.12, s * 0.42, -0.22, 0.09],
    ['cuerpo', s * 0.19, -0.4, s * 0.19, -1.07, 0.085],
  ] as ['cuerpo', number, number, number, number, number][]),
];

interface Choque { zona: 'barriga' | 'cara' | 'cuerpo' | 'pared' | 'suelo'; normal: Punto }

function choca(p: Punto, b: Punto): Choque | null {
  if (p.y <= 0) return { zona: 'suelo', normal: { x: 0, y: 1, z: 0 } };
  if (p.z >= PARED_FONDO) return { zona: 'pared', normal: { x: 0, y: 0, z: -1 } };
  if (Math.abs(p.x) >= PARED_LADO) return { zona: 'pared', normal: { x: -Math.sign(p.x), y: 0, z: 0 } };
  const x = p.x - b.x, y = p.y - b.y, z = p.z - b.z;
  if (Math.abs(z) > RADIO_BARRIGA) return null;
  for (const [zona, x1, y1, x2, y2, radio] of CUERPO) {
    const lx = x2 - x1, ly = y2 - y1, largo = lx * lx + ly * ly;
    const u = largo ? Math.max(0, Math.min(1, ((x - x1) * lx + (y - y1) * ly) / largo)) : 0;
    const nx = x - x1 - lx * u, ny = y - y1 - ly * u;
    const d = Math.sqrt(nx * nx + ny * ny + z * z);
    if (d <= radio) return { zona, normal: d ? { x: nx / d, y: ny / d, z: z / d } : { x: 0, y: 0, z: -1 } };
  }
  return null;
}

const mezcla = (a: Punto, b: Punto, u: number): Punto =>
  ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u });

const recortar = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

export function simular(t: Tanda, [ms, giro, inclinacion, tension, aguante]: Jugada): Vuelo {
  const nada: Impacto = { tipo: 'tarde', puntos: 0, t: 0, dx: 0, dy: 0, corto: 0 };
  const fuerza = recortar(tension / 1000, 0, 1);
  if (ms >= MS_POR_DISPARO || fuerza < FUERZA_MINIMA) return { camino: [], impacto: nada, pegado: null };
  const tiembla = temblor(t, fuerza, Math.max(0, aguante));
  let e = lanzar(
    recortar(giro / 100, -GIRO_MAXIMO, GIRO_MAXIMO) + tiembla.giro,
    recortar(inclinacion / 100, 0, INCLINACION_MAXIMA) + tiembla.inclinacion,
    fuerza,
  );
  const camino = [e];
  let impacto: Impacto | null = null;
  let cruce: { dx: number; dy: number } | null = null;

  for (let i = 1; i * PASO <= SEGUNDOS_MAXIMOS; i++) {
    const antes = e;
    e = avanzar(antes, t.viento);
    const cuando = i * PASO;
    const b = posicionBarriga(t, ms + cuando * 1000);
    if (!impacto && !cruce && e.p.z >= t.distancia) cruce = { dx: e.p.x - b.x, dy: e.p.y - b.y };
    let choque = choca(e.p, b);
    if (!choque) { camino.push(e); continue; }

    // Se afina el punto exacto de contacto dentro del paso.
    let libre = 0, dentro = 1;
    for (let k = 0; k < 10; k++) {
      const medio = (libre + dentro) / 2;
      const c = choca(mezcla(antes.p, e.p, medio), b);
      if (c) { dentro = medio; choque = c; } else libre = medio;
    }
    const p = mezcla(antes.p, e.p, dentro);
    const { zona, normal: n } = choque;

    // Contra el cuerpo cuenta la velocidad relativa: se está moviendo.
    const enCuerpo = zona !== 'pared' && zona !== 'suelo';
    const b0 = posicionBarriga(t, ms + (cuando - PASO) * 1000);
    const suya = enCuerpo ? { x: (b.x - b0.x) / PASO, y: (b.y - b0.y) / PASO, z: 0 } : { x: 0, y: 0, z: 0 };
    const r = { x: e.v.x - suya.x, y: e.v.y - suya.y, z: e.v.z - suya.z };
    const contra = -(r.x * n.x + r.y * n.y + r.z * n.z);
    // Tras rebotar cae dando vueltas: ya no llega con la ventosa por delante.
    const pega = !impacto && zona !== 'cuerpo' && contra >= VELOCIDAD_PEGA;

    if (!impacto) {
      const dx = p.x - b.x, dy = p.y - b.y;
      const d = Math.sqrt(dx * dx + dy * dy) / RADIO_DIANA;
      let tipo: Tipo = zona, puntos = 0;
      if (zona === 'barriga') {
        if (d > 1) tipo = 'cuerpo';
        else {
          puntos = d <= OMBLIGO ? PUNTOS_OMBLIGO : Math.max(10, Math.round(100 * (1 - d)));
          if (!pega) { tipo = 'rebote'; puntos = Math.round(puntos / 2); }
          else if (d <= OMBLIGO) tipo = 'ombligo';
        }
      }
      impacto = {
        tipo, puntos, t: cuando,
        dx: enCuerpo ? dx : cruce?.dx ?? 0, dy: enCuerpo ? dy : cruce?.dy ?? 0,
        corto: zona === 'suelo' && !cruce ? t.distancia - p.z : 0,
      };
    }
    if (pega) {
      camino.push({ p, v: e.v });
      return { camino, impacto, pegado: enCuerpo ? 'cuerpo' : 'sala' };
    }
    // Rebote: se pierde casi toda la velocidad de frente y parte de la de roce.
    const f = contra > 0 ? contra * 1.3 : 0;
    e = {
      p: { x: p.x + n.x * 0.002, y: p.y + n.y * 0.002, z: p.z + n.z * 0.002 },
      v: { x: suya.x + (r.x + n.x * f) * 0.8, y: suya.y + (r.y + n.y * f) * 0.8, z: suya.z + (r.z + n.z * f) * 0.8 },
    };
    camino.push(e);
    if (zona === 'suelo' && contra < 0.6) break;
  }
  return { camino, impacto: impacto ?? { ...nada, tipo: 'pared' }, pegado: null };
}

export function puntuar(semilla: number, jugadas: Jugada[]): number {
  const tandas = crearTandas(semilla);
  return jugadas.slice(0, DISPAROS).reduce((s, j, i) => s + simular(tandas[tandaDe(i)]!, j).impacto.puntos, 0);
}
