import type { Marca, Minijuego } from './contrato.ts';

export const HORAS_DE_RETO = 48;
export const MAX_PERSONAS = 10;

export interface Reto {
  id: string;
  juego: string;
  version: number;
  semilla: number;
  creado: number;
  marcas: Marca[];
}

export const venceEn = (r: Reto) => r.creado + HORAS_DE_RETO * 3_600_000;
export const vencido = (r: Reto, ahora = Date.now()) => ahora >= venceEn(r);

/** De mejor a peor. Los empates conservan el orden de llegada. */
export const clasificar = (marcas: Marca[]) => [...marcas].sort((a, b) => b.puntos - a.puntos);

/** Con empate se comparte el puesto: 1, 1, 3. */
export const puestoDe = (marcas: Marca[], puntos: number) => 1 + marcas.filter(m => m.puntos > puntos).length;

/** Junta lo que sabe este móvil con lo que trae un enlace. La primera marca de cada persona es la que vale. */
export function juntarMarcas(a: Marca[], b: Marca[]): Marca[] {
  const juntas = new Map(a.map(m => [m.id, m]));
  for (const m of b) if (!juntas.has(m.id)) juntas.set(m.id, m);
  return [...juntas.values()].slice(0, MAX_PERSONAS);
}

export const limpiarNombre = (n: string) =>
  n.normalize('NFC').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);

// Mientras no hay servidor, el reto entero viaja en el enlace. Vale para probar entre amigos: se puede falsificar.
export function aEnlace(reto: Reto, base: string): string {
  const datos = [1, reto.id, reto.juego, reto.version, reto.semilla, reto.creado, reto.marcas.map(m => [m.id, m.nombre, m.puntos])];
  const bytes = new TextEncoder().encode(JSON.stringify(datos));
  const texto = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  return `${base}#reto=${texto}`;
}

const esId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{16}$/.test(v);
const esEntero = (v: unknown, max: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;

/** Lee un reto de un enlace, o de un mensaje que lo contenga. Devuelve null si no es válido. */
export function desdeEnlace(texto: string, juegos: Minijuego[], ahora = Date.now()): Reto | null {
  const codigo = /#reto=([\w-]+)/.exec(texto)?.[1];
  if (!codigo) return null;
  try {
    const bytes = Uint8Array.from(atob(codigo.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
    const [formato, id, juego, version, semilla, creado, lista] = JSON.parse(new TextDecoder().decode(bytes)) as unknown[];
    const j = juegos.find(x => x.id === juego);
    if (formato !== 1 || !j || !esId(id) || !esEntero(version, 9999) || !esEntero(semilla, 0xffffffff)) return null;
    if (!esEntero(creado, ahora + 3_600_000) || !Array.isArray(lista) || !lista.length || lista.length > MAX_PERSONAS) return null;
    const marcas: Marca[] = [];
    // Los de otra versión se abren igual, para poder explicar que hace falta uno nuevo.
    for (const m of lista as unknown[]) {
      if (!Array.isArray(m)) return null;
      const [quien, nombre, puntos] = m as unknown[];
      if (!esId(quien) || typeof nombre !== 'string' || !esEntero(puntos, version === j.version ? j.puntosMaximos : 99_999)) return null;
      marcas.push({ id: quien, nombre: limpiarNombre(nombre) || 'Anónimo', puntos });
    }
    return { id, juego: j.id, version, semilla, creado, marcas: juntarMarcas([], marcas) };
  } catch {
    return null;
  }
}

/** Día del reto diario: cambia a medianoche en Madrid, estés donde estés. */
export const diaDeHoy = (ahora = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);
