// localStorage puede fallar (navegación privada, sin espacio): el juego sigue funcionando sin guardar.
const PREFIJO = 'retre-';

export function leer<T>(clave: string, siNoHay: T): T {
  try {
    const v = localStorage.getItem(PREFIJO + clave);
    return v === null ? siNoHay : (JSON.parse(v) as T);
  } catch {
    return siNoHay;
  }
}

export function guardar(clave: string, valor: unknown): void {
  try {
    localStorage.setItem(PREFIJO + clave, JSON.stringify(valor));
  } catch { /* sin sitio o sin permiso */ }
}
