import { crearAzar } from '../../nucleo/azar.ts';
import { RADIO_BARRIGA, normalDe, piel } from './cuerpo.ts';

// Simulación en tres dimensiones y en unidades reales: metros, segundos y grados.
//   x: hacia la derecha · y: hacia arriba, con el suelo en 0 · z: hacia el fondo, con el arco en 0
// No depende de la pantalla: con la semilla y las jugadas se repite la partida en un servidor.

export interface Punto { x: number; y: number; z: number }

/** La flecha es una varilla rígida: `p` y `v` son los de su centro de masas, `d` hacia dónde apunta y `w` cómo gira (rad/s). */
export interface Estado { p: Punto; v: Punto; d: Punto; w: Punto }

export const TANDAS = 3;
export const TIROS_POR_TANDA = 3;
export const DISPAROS = TANDAS * TIROS_POR_TANDA;
export const MS_POR_DISPARO = 15000;
export const PUNTOS_OMBLIGO = 150;
export const PUNTOS_MAXIMOS = DISPAROS * PUNTOS_OMBLIGO;

/** Paso fijo: el mismo tiro da siempre la misma trayectoria, vaya el móvil rápido o lento. */
export const PASO = 1 / 240;
export const GRAVEDAD = 9.81;

// La flecha: 180 g y 80 cm. La ventosa pesa casi todo, así que el centro de masas queda cerca de la punta.
export const PUNTA = 0.25;
export const COLA = 0.55;
/** Radio de giro al cuadrado, en m²: lo que cuesta hacerla girar, por kilo. */
const INERCIA = 0.055;
/** Freno del aire por metro: ½ · densidad 1,2 · Cd 1,2 · ventosa de 6 cm de radio / 180 g. */
const AIRE = 0.045;
/** Empuje lateral de las tres plumas, por metro. Van detrás del centro de masas: por eso la enderezan. */
const PLUMAS = 0.17;

/** El arco es un muelle: la energía crece con el cuadrado de lo que se tensa, así que la velocidad es proporcional. */
export const VELOCIDAD_MAXIMA = 18;
/** Metros que retrocede la cuerda con toda la fuerza. */
export const RECORRIDO = 0.5;
/** La cuerda empuja un cuarto de oscilación, lo mismo se tense mucho que poco: 44 ms. */
export const SEGUNDOS_SUELTA = ((Math.PI / 2) * RECORRIDO) / VELOCIDAD_MAXIMA;
export const FUERZA_MINIMA = 0.15;
export const INCLINACION_MINIMA = -10;
export const INCLINACION_MAXIMA = 45;
export const GIRO_MAXIMO = 15;
/** Velocidad perpendicular con la que la ventosa hace vacío. Por debajo, rebota. */
export const VELOCIDAD_PEGA = 6;
/** Y tiene que llegar de frente: coseno del ángulo máximo entre la flecha y la superficie, 60 grados. */
const DE_FRENTE = 0.5;

/** Centro de masas en el instante en que la cuerda suelta la flecha. */
export const SALIDA: Punto = { x: 0, y: 1.4, z: 0 };
export const PARED_FONDO = 15.5;
export const PARED_LADO = 1.9;
export const TECHO = 4.4;
/** El váter del fondo, taza y cisterna: medio ancho, alto y dónde empieza. */
export const VATER = [{ ancho: 0.2, alto: 0.45, z: 14.8 }, { ancho: 0.24, alto: 0.95, z: 15.25 }];
export const BARRIGA_ALTO = 1.15;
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
  /** Un estado por cada PASO, desde que la flecha deja la cuerda. */
  camino: Estado[];
  impacto: Impacto;
  /** Dónde se queda pegada, o null si acaba rodando por el suelo. */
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

/** Al agacharse antes de saltar y al caer: cuántos metros baja y cuántos segundos tarda. */
export const HUNDE = 0.08;
const SEGUNDOS_HUNDE = 0.4;

/** Centro de la barriga. Cada tiro empieza con el barrigón parado en el centro, y arranca poco a poco. */
export function posicionBarriga(t: Tanda, ms: number): Punto {
  const s = Math.max(0, ms) / 1000;
  const arranque = Math.min(1, s / 1.2);
  const x = t.vaiven * arranque * Math.sin((s / t.periodo) * Math.PI * 2);
  let y = 0;
  if (t.salto) {
    // Salto con gravedad de verdad: se agacha, sube a la altura pedida, cae en parábola y amortigua.
    const impulso = Math.sqrt(2 * GRAVEDAD * t.salto), enAire = (2 * impulso) / GRAVEDAD;
    const enSalto = (s % t.cadaSalto) - (t.cadaSalto - 1);
    const hundir = (u: number) => (u > 0 && u < 1 ? -HUNDE * Math.sin(Math.PI * u) ** 2 : 0);
    if (enSalto < 0) y = hundir(1 + enSalto / SEGUNDOS_HUNDE);
    else if (enSalto < enAire) y = impulso * enSalto - (GRAVEDAD * enSalto * enSalto) / 2;
    else y = hundir((enSalto - enAire) / SEGUNDOS_HUNDE);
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

// ---------- Vuelo ----------

const mas = (a: Punto, b: Punto): Punto => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const menos = (a: Punto, b: Punto): Punto => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const por = (a: Punto, k: number): Punto => ({ x: a.x * k, y: a.y * k, z: a.z * k });
const punto = (a: Punto, b: Punto) => a.x * b.x + a.y * b.y + a.z * b.z;
const cruz = (a: Punto, b: Punto): Punto => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const largo = (a: Punto) => Math.sqrt(punto(a, a));
const unidad = (a: Punto) => por(a, 1 / (largo(a) || 1));
/** Lo que queda de `a` al quitarle la parte que va en la dirección `d`. */
const deLado = (a: Punto, d: Punto) => menos(a, por(d, punto(a, d)));

/** Punto de la flecha a tantos metros de su centro de masas; positivo hacia la punta. */
export const enFlecha = ({ p, d }: Estado, metros: number): Punto => mas(p, por(d, metros));

export function direccion(giro: number, inclinacion: number): Punto {
  const g = giro * RAD, i = inclinacion * RAD;
  return { x: Math.sin(g) * Math.cos(i), y: Math.sin(i), z: Math.cos(g) * Math.cos(i) };
}

export function lanzar(giro: number, inclinacion: number, tension: number): Estado {
  const d = direccion(giro, inclinacion);
  return { p: { ...SALIDA }, v: por(d, tension * VELOCIDAD_MAXIMA), d, w: { x: 0, y: 0, z: 0 } };
}

/** Aceleración y aceleración de giro. `aire` multiplica todo lo que hace el aire: con 0 solo queda el peso. */
function fuerzas({ v, d, w }: Estado, viento: Punto, aire: number): { a: Punto; giro: Punto } {
  const u = menos(v, viento), rapidez = largo(u);
  // De lado ofrece más superficie que de punta.
  const torcida = rapidez ? 1 - (punto(u, d) / rapidez) ** 2 : 0;
  const freno = por(u, -AIRE * aire * rapidez * (1 + 2.5 * torcida));
  // Las plumas notan también el giro de la propia flecha: es lo que apaga el cabeceo.
  const brazo = por(d, -COLA);
  const enCola = mas(u, cruz(w, brazo));
  const empuje = por(deLado(enCola, d), -PLUMAS * aire * largo(enCola));
  const a = mas(freno, empuje);
  a.y -= GRAVEDAD;
  return { a, giro: por(cruz(brazo, empuje), 1 / INERCIA) };
}

/** Desde `e`, con las velocidades de `medio` y estas aceleraciones, durante `dt`. */
const mover = (e: Estado, medio: Estado, f: { a: Punto; giro: Punto }, dt: number): Estado => ({
  p: mas(e.p, por(medio.v, dt)),
  v: mas(e.v, por(f.a, dt)),
  d: unidad(mas(e.d, por(cruz(medio.w, medio.d), dt))),
  w: mas(e.w, por(f.giro, dt)),
});

/** Avanza un paso por el método del punto medio: exacto con gravedad sola y muy fino con aire. */
export function avanzar(e: Estado, viento: Punto, dt = PASO, aire = 1): Estado {
  const medio = mover(e, e, fuerzas(e, viento, aire), dt / 2);
  return mover(e, medio, fuerzas(medio, viento, aire), dt);
}

// ---------- Choques ----------

type Zona = 'barriga' | 'cara' | 'cuerpo' | 'pared' | 'suelo';
/** `hondo`: cuánto se ha metido, en metros. */
interface Choque { zona: Zona; normal: Punto; hondo: number }

/** Una bola de radio `r` en `p` contra la sala y contra el barrigón, que tiene la barriga en `b`. */
function choca(p: Punto, r: number, b: Punto): Choque | null {
  if (p.y < r) return { zona: 'suelo', normal: { x: 0, y: 1, z: 0 }, hondo: r - p.y };
  if (p.y > TECHO - r) return { zona: 'pared', normal: { x: 0, y: -1, z: 0 }, hondo: p.y + r - TECHO };
  if (p.z > PARED_FONDO - r) return { zona: 'pared', normal: { x: 0, y: 0, z: -1 }, hondo: p.z + r - PARED_FONDO };
  if (Math.abs(p.x) > PARED_LADO - r) {
    return { zona: 'pared', normal: { x: -Math.sign(p.x), y: 0, z: 0 }, hondo: Math.abs(p.x) + r - PARED_LADO };
  }
  for (const { ancho, alto, z } of VATER) {
    const lado = ancho + r - Math.abs(p.x), arriba = alto + r - p.y, frente = p.z + r - z, hondo = Math.min(lado, arriba, frente);
    if (hondo <= 0) continue;
    const normal = hondo === frente ? { x: 0, y: 0, z: -1 } : hondo === arriba ? { x: 0, y: 1, z: 0 } : { x: Math.sign(p.x) || 1, y: 0, z: 0 };
    return { zona: 'pared', normal, hondo };
  }
  const x = p.x - b.x, y = p.y - b.y, z = p.z - b.z;
  if (Math.abs(z) > 0.7 || Math.abs(x) > 1 || y > 1.3) return null;
  const hondo = r - piel(x, y, z);
  if (hondo <= 0) return null;
  const enDiana = z < 0 && x * x + y * y <= RADIO_DIANA * RADIO_DIANA;
  return { zona: y > 0.62 ? 'cara' : enDiana ? 'barriga' : 'cuerpo', normal: normalDe(piel, x, y, z), hondo };
}

const mezcla = (a: Punto, b: Punto, u: number): Punto => mas(a, por(menos(b, a), u));
const entreEstados = (a: Estado, b: Estado, u: number): Estado =>
  ({ p: mezcla(a.p, b.p, u), v: mezcla(a.v, b.v, u), d: unidad(mezcla(a.d, b.d, u)), w: mezcla(a.w, b.w, u) });

const recortar = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/** Puntos de la flecha que chocan: metros desde el centro de masas, radio y cuánto botan. */
const VENTOSA = { en: PUNTA - 0.03, radio: 0.03, bote: 0.4 };
const VARILLA = [
  { en: PUNTA - 0.05, radio: 0.05, bote: 0.4 },
  { en: -0.12, radio: 0.012, bote: 0.25 },
  { en: -COLA, radio: 0.02, bote: 0.3 },
];
const ROCE = 0.45;

/** Choque de una varilla: un golpe en la punta la frena y además la hace girar. `suya`: velocidad de lo golpeado. */
function rebotar(e: Estado, en: number, bote: number, n: Punto, suya: Punto): Estado {
  const r = por(e.d, en);
  const enPunto = menos(mas(e.v, cruz(e.w, r)), suya);
  const contra = -punto(enPunto, n);
  if (contra <= 0) return e;
  const cede = (dir: Punto) => {
    const g = cruz(r, dir);
    return 1 + punto(g, g) / INERCIA;
  };
  const golpe = ((1 + (contra > 0.5 ? bote : 0)) * contra) / cede(n);
  let empuje = por(n, golpe);
  const roce = deLado(enPunto, n), desliza = largo(roce);
  if (desliza > 1e-6) {
    const dir = por(roce, -1 / desliza);
    empuje = mas(empuje, por(dir, Math.min(ROCE * golpe, desliza / cede(dir))));
  }
  return { p: e.p, d: e.d, v: mas(e.v, empuje), w: deLado(mas(e.w, por(cruz(r, empuje), 1 / INERCIA)), e.d) };
}

const enCuerpo = (z: Zona) => z !== 'pared' && z !== 'suelo';
/** Centro de la barriga a los `cuando` segundos. */
type Donde = (cuando: number) => Punto;
/** El barrigón se mueve: contra él cuenta la velocidad relativa. */
const suya = (z: Zona, donde: Donde, cuando: number): Punto =>
  (enCuerpo(z) ? por(menos(donde(cuando), donde(cuando - PASO)), 1 / PASO) : { x: 0, y: 0, z: 0 });

/** Cae como una varilla suelta, dando tumbos hasta pararse. `i` es el paso en el que empieza. */
export function caida(e: Estado, viento: Punto, donde: Donde, i = 0): Estado[] {
  const camino: Estado[] = [];
  for (let quieta = 0; i * PASO <= SEGUNDOS_MAXIMOS && quieta < 0.15; i++) {
    const cuando = i * PASO, b = donde(cuando);
    e = avanzar(e, viento);
    let toca = false;
    for (const { en, radio, bote } of VARILLA) {
      const c = choca(enFlecha(e, en), radio, b);
      if (!c) continue;
      toca = true;
      e = rebotar(e, en, bote, c.normal, suya(c.zona, donde, cuando));
      e = { ...e, p: mas(e.p, por(c.normal, Math.min(c.hondo, 0.03))) };
    }
    camino.push(e);
    quieta = toca && largo(e.v) < 0.25 && largo(e.w) < 1 ? quieta + PASO : 0;
  }
  return camino;
}

export function simular(t: Tanda, [ms, giro, inclinacion, tension, aguante]: Jugada): Vuelo {
  const nada: Impacto = { tipo: 'tarde', puntos: 0, t: 0, dx: 0, dy: 0, corto: 0 };
  const fuerza = recortar(tension / 1000, 0, 1);
  if (ms >= MS_POR_DISPARO || fuerza < FUERZA_MINIMA) return { camino: [], impacto: nada, pegado: null };
  const tiembla = temblor(t, fuerza, Math.max(0, aguante));
  let e = lanzar(
    recortar(giro / 100, -GIRO_MAXIMO, GIRO_MAXIMO) + tiembla.giro,
    recortar(inclinacion / 100, INCLINACION_MINIMA, INCLINACION_MAXIMA) + tiembla.inclinacion,
    fuerza,
  );
  const camino = [e];
  const donde = (cuando: number) => posicionBarriga(t, ms + (SEGUNDOS_SUELTA + cuando) * 1000);

  // Vuelo libre hasta el primer choque, que siempre es de la ventosa.
  let impacto: Impacto | null = null;
  let cruce: { dx: number; dy: number } | null = null;
  let i = 1;
  for (; i * PASO <= SEGUNDOS_MAXIMOS && !impacto; i++) {
    const antes = e, cuando = i * PASO, b = donde(cuando);
    e = avanzar(antes, t.viento);
    const punta = enFlecha(e, PUNTA);
    if (!cruce && punta.z >= t.distancia) cruce = { dx: punta.x - b.x, dy: punta.y - b.y };
    let choque = choca(enFlecha(e, VENTOSA.en), VENTOSA.radio, b);
    if (!choque) { camino.push(e); continue; }

    // Se afina el instante exacto de contacto dentro del paso.
    let libre = 0, dentro = 1;
    for (let k = 0; k < 10; k++) {
      const medio = (libre + dentro) / 2;
      const c = choca(enFlecha(entreEstados(antes, e, medio), VENTOSA.en), VENTOSA.radio, b);
      if (c) { dentro = medio; choque = c; } else libre = medio;
    }
    e = entreEstados(antes, e, dentro);
    camino.push(e);
    const { zona, normal: n } = choque;
    const llega = menos(mas(e.v, cruz(e.w, por(e.d, PUNTA))), suya(zona, donde, cuando));
    const pega = zona !== 'cuerpo' && -punto(llega, n) >= VELOCIDAD_PEGA && -punto(e.d, n) >= DE_FRENTE;

    const toque = enFlecha(e, PUNTA), dx = toque.x - b.x, dy = toque.y - b.y;
    let tipo: Tipo = zona, puntos = 0;
    if (zona === 'barriga') {
      const d = Math.sqrt(dx * dx + dy * dy) / RADIO_DIANA;
      puntos = d <= OMBLIGO ? PUNTOS_OMBLIGO : Math.max(10, Math.round(100 * (1 - d)));
      if (!pega) { tipo = 'rebote'; puntos = Math.round(puntos / 2); }
      else if (d <= OMBLIGO) tipo = 'ombligo';
    }
    impacto = {
      tipo, puntos, t: cuando,
      dx: enCuerpo(zona) ? dx : cruce?.dx ?? 0, dy: enCuerpo(zona) ? dy : cruce?.dy ?? 0,
      corto: zona === 'suelo' && !cruce ? t.distancia - toque.z : 0,
    };
    if (pega) return { camino, impacto, pegado: enCuerpo(zona) ? 'cuerpo' : 'sala' };
    e = rebotar(e, VENTOSA.en, VENTOSA.bote, n, suya(zona, donde, cuando));
  }
  if (!impacto) return { camino, impacto: { ...nada, tipo: 'pared', t: (camino.length - 1) * PASO }, pegado: null };

  return { camino: [...camino, ...caida(e, t.viento, donde, i)], impacto, pegado: null };
}

export function puntuar(semilla: number, jugadas: Jugada[]): number {
  const tandas = crearTandas(semilla);
  return jugadas.slice(0, DISPAROS).reduce((s, j, i) => s + simular(tandas[tandaDe(i)]!, j).impacto.puntos, 0);
}
