import { empuje, hondo, pegar, trazar, type Corte, type Punto, type Tronco } from './reglas.ts';

// Dónde conviene dar el siguiente tajo: se prueban unos cuantos por los dos lados y, de los que prometen, el que abre más entre él y el siguiente.
// Solo es una ayuda para mirar: no toca los puntos.

export interface Diana { entra: Punto; angulo: number; largo: number }
interface Prueba { x: number; angulo: number; entra: Punto; largo: number; corte: Corte; parte: boolean; gana: number; promete: number }

const LADOS = [45, -45], LINDE = 11.2, SALTO = 1.4, ENTEROS = 1000;

/** La madera quitada que cae dentro de la cuña que hace falta para partirlo. */
function abierto(t: Tronco, { perfil }: Corte): number {
  let s = 0;
  for (let x = -11; x <= 11; x += 0.5) s += Math.max(0, Math.min(t.grueso - Math.abs(x) * 1.2, hondo(perfil, x)));
  return s;
}

function* probar(t: Tronco, corte: Corte, aliento: number): Generator<undefined, Prueba[]> {
  const l: Prueba[] = [], ya = abierto(t, corte), fondo = Math.max(...corte.perfil.map(v => v[1]), ...corte.tajos.map(q => q[1][1]));
  for (const angulo of LADOS) for (let x = -LINDE; x < LINDE + 0.1; x += SALTO) {
    const g = pegar(t, trazar(t, corte, x, angulo, 0.25), empuje(1, aliento)), gana = g.partido ? ENTEROS : abierto(t, g.corte) - ya;
    l.push({ x, angulo, entra: g.entra, largo: g.largo, corte: g.corte, parte: g.partido, gana, promete: gana + (Math.abs(g.punta[0]) < 5 ? 4 * Math.max(0, g.punta[1] - fondo) : 0) });
    yield;
  }
  return l.sort((a, b) => b.promete - a.promete);
}

/** Va a trozos, para no parar la pantalla. */
export function* buscar(t: Tronco, corte: Corte, aliento: number): Generator<undefined, Diana> {
  const l = yield* probar(t, corte, aliento);
  let mejor = l[0]!, mas = -Infinity;
  if (!mejor.parte) {
    const usa: Prueba[] = [];
    for (const q of l) if (usa.length < 4 && !usa.some(p => p.angulo === q.angulo && Math.abs(p.x - q.x) < 2)) usa.push(q);
    for (const q of usa) {
      const total = q.gana + Math.max(...(yield* probar(t, q.corte, Math.max(0.3, aliento - 0.12))).map(p => p.gana));
      if (total > mas + 1e-6) { mas = total; mejor = q; }
    }
  }
  return { entra: mejor.entra, angulo: mejor.angulo, largo: mejor.largo };
}
