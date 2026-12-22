import { guardar, leer } from './almacen.ts';

// Un intento se gasta al empezar y se apunta tras cada jugada: si la app se cierra a mitad,
// cuenta lo conseguido hasta entonces.
const CLAVE = 'intentos';
const todos = () => leer<Record<string, number>>(CLAVE, {});

export function apuntarIntento(clave: string, puntos: number): void {
  guardar(CLAVE, { ...todos(), [clave]: puntos });
}

/** Puntos del intento ya gastado, o null si todavía no se ha jugado. */
export const intentoHecho = (clave: string): number | null => todos()[clave] ?? null;
