import * as THREE from 'three';
import type { OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { sonidos } from '../../nucleo/sonido.ts';
import { normalDe, piel } from './cuerpo.ts';
import { Escena, V, despejar, entrePoses, mirarA, type Pose } from './escena.ts';
import { Flecha } from './flecha.ts';
import { Panel } from './panel.ts';
import type { Gesto } from './personaje.ts';
import {
  BARRIGA_ALTO, COLA, DISPAROS, FUERZA_MINIMA, GIRO_MAXIMO, INCLINACION_MAXIMA, INCLINACION_MINIMA, MS_POR_DISPARO, PASO, PUNTA,
  SEGUNDOS_SUELTA, TANDAS, TIROS_POR_TANDA, VELOCIDAD_MAXIMA, avanzar, caida, crearTandas, enFlecha, lanzar, posicionBarriga, simular, tandaDe, temblor,
  type Estado, type Impacto, type Jugada, type Punto, type Tipo, type Vuelo,
} from './reglas.ts';

/** Tensar cuesta: como mucho, esta parte de la fuerza por segundo. */
const RITMO_TENSAR = 1.6;
const MS_MINIMO_TENSO = 200;
/** Grados por punto de pantalla al apuntar. */
const GIRO_POR_PUNTO = 0.06;
const INCLINACION_POR_PUNTO = 0.08;
const SEGUNDOS_GUIA = 0.16;

// Duración de cada fase, en segundos.
const PRESENTAR = 2.7, RESULTADO = 2.1, VOLVER = 0.95;
/** Desde que quedan estos segundos para el choque, el tiempo se frena y la cámara va a verlo. */
const VISPERAS = 0.12;

const FRASES: Record<Tipo, string[]> = {
  ombligo: ['¡El ombligo no!', '¡Me has desatascado!', '¡Por ahí nací yo!'],
  barriga: ['¡Uf, la lasaña!', '¡Que estoy digiriendo!', '¡Eso es músculo!', '¡Ay, mi flotador!', '¡Je, cosquillas!'],
  rebote: ['¡Boing! ¿Eso es todo?', '¡Rebota, rebota!', '¡Tira con ganas!'],
  cara: ['¡La cara no, que como de ella!', '¡Eh, el bigote!'],
  cuerpo: ['¡Ahí no hay diana!', '¡Apunta a lo gordo!'],
  pared: ['¡Pero si soy enorme!', '¿A qué apuntas?', '¡Los azulejos no!'],
  suelo: ['¡Ni con esta barriga!', '¡Mi abuela tira mejor!', '¡Friega, ya que estás!'],
  tarde: ['¡Que se me enfría la ducha!', '¿Te has dormido?'],
};
const CONFETI = [0xffc93c, 0xe8492f, 0x3fb6a8, 0xffffff, 0x4f7fe0];

const metros = (n: number) => `${Math.abs(n).toFixed(1).replace('.', ',')} m`;

/** Qué ha pasado con el tiro, para poder corregir el siguiente. */
function explicar({ tipo, puntos, dx, dy, corto }: Impacto): string {
  if (tipo === 'ombligo') return `¡Ombligo! +${puntos}`;
  if (tipo === 'rebote') return `Rebote +${puntos}`;
  if (puntos) return `+${puntos}`;
  if (tipo === 'tarde') return '¡Tarde!';
  if (tipo === 'cara') return '¡En la cara!';
  if (corto) return `Corto por ${metros(corto)}`;
  if (Math.abs(dy) >= Math.abs(dx)) return `${dy > 0 ? 'Alto' : 'Bajo'} por ${metros(dy)}`;
  return `${metros(dx)} a la ${dx > 0 ? 'derecha' : 'izquierda'}`;
}

const limitar = THREE.MathUtils.clamp, mezclar = THREE.MathUtils.lerp;
/** De 0 a 1, sin tirones, mientras `x` va de `a` a `b`. */
const suave = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Una flecha ya disparada: recorre su camino y, si se clava en el barrigón, se va con él. */
interface Disparada {
  flecha: Flecha;
  camino: Estado[];
  /** Segundos desde que dejó la cuerda, y en los que chocó. */
  t: number;
  choque: number;
  fuerza: number;
  enSala: boolean;
  clavada: { en: 'tronco' | 'cabeza'; toque: THREE.Vector3; normal: THREE.Vector3; d: THREE.Vector3 } | null;
}

function estadoEn(camino: Estado[], t: number): { p: THREE.Vector3; d: THREE.Vector3; v: THREE.Vector3 } {
  const q = limitar(t / PASO, 0, camino.length - 1), i = Math.floor(q);
  const a = camino[i]!, b = camino[Math.min(i + 1, camino.length - 1)]!;
  return { p: V(a.p).lerp(V(b.p), q - i), d: V(a.d).lerp(V(b.d), q - i).normalize(), v: V(a.v).lerp(V(b.v), q - i) };
}

let escena: Escena | null = null;
export async function montar(): Promise<void> { escena ??= await Escena.crear(); }

export function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const mundo = escena!, { personaje, arquero, lienzo } = mundo;
  const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
  caja.append(lienzo);
  const panel = new Panel(caja, op.marca);
  const oyentes = new AbortController();

  const tandas = crearTandas(op.semilla);
  const jugadas: Jugada[] = [];
  const impactos: Impacto[] = [];
  const disparadas: Disparada[] = [];

  let fase: 'presentar' | 'apuntar' | 'volar' | 'resultado' | 'volver' = 'presentar';
  /** Segundos que llevamos en la fase. */
  let t = 0;
  let turno = 0, puntos = 0, inicio = 0, reloj = 0, antes = performance.now();
  let vuelo: Vuelo | null = null, disparada: Disparada | null = null;
  /** Segundos de vuelo; negativos mientras la cuerda empuja. */
  let tVuelo = 0;
  let frase = '', prisa = false;
  // La puntería se conserva entre tiros: así se corrige en vez de empezar de cero.
  let giro = 0, inclinacion = 2, tension = 0, desdeTenso = 0;
  let tiembla = { giro: 0, inclinacion: 0 };
  let enMano: Flecha | null = null, mano = 0, abierta = 0;
  let punteria: { id: number; x: number; y: number } | null = null;
  let cuerda: { id: number; y: number; largo: number; pide: number } | null = null;
  let haApuntado = false;
  let anterior: { inclinacion: number; tension: number; camino: Estado[] } | null = null;
  let b = posicionBarriga(tandas[0]!, 0), bAntes = b;
  let toque: THREE.Vector3 | null = null, golpe = 0;
  let cuadro = 0, cerrada = false;

  const tanda = () => tandas[tandaDe(turno)]!;

  // ---------- Cámara: capas de planos vivos. Cada uno entra encima del que había, sin cortes ----------

  let capas: { pose: () => Pose; t: number; dura: number }[] = [];
  let ultima: Pose = { p: v3(0, 1.6, 2), q: new THREE.Quaternion(), fov: 50 };
  const plano = (pose: () => Pose, dura: number) => { capas.push({ pose, t: 0, dura: calma ? 0.01 : dura }); };

  const encuadrar = (dt: number): Pose => {
    let pose = capas[0]!.pose(), llena = 0;
    capas.forEach((c, i) => {
      if (!i) return;
      c.t += dt;
      const u = Math.min(1, c.t / c.dura);
      pose = entrePoses(pose, c.pose(), u);
      if (u === 1) llena = i;
    });
    if (llena) capas = capas.slice(llena);
    despejar(pose.p, b);
    ultima = { p: pose.p.clone(), q: pose.q.clone(), fov: pose.fov };
    if (golpe > 0.001 && !calma) {
      pose.p.x += golpe * Math.sin(reloj * 71) * 0.022;
      pose.p.y += golpe * Math.sin(reloj * 93) * 0.022;
    }
    return pose;
  };

  /** Detrás del arquero. Acompaña a la puntería y se acerca al tensar. */
  const mira = (): Pose => {
    const g = THREE.MathUtils.degToRad(giro * 0.6), alza = Math.tan(THREE.MathUtils.degToRad(inclinacion * 0.25));
    const tenso = suave(0, 1, fase === 'apuntar' || fase === 'volar' ? tension : 0), aire = calma ? 0 : 1;
    const atras = 1.75 - 0.2 * tenso;
    const p = v3(-0.1 - Math.sin(g) * atras + aire * 0.006 * Math.sin(reloj * 0.9), 1.68 + aire * 0.009 * Math.sin(reloj * 1.6), Math.cos(g) * atras);
    return mirarA(p, v3(Math.sin(g) * 7, 1.15 + alza * 8.5, -Math.cos(g) * 7), 50 - (tanda().distancia - 6.5) * 1.3 - 7 * tenso);
  };

  /** Vuela detrás de la flecha y se queda donde estaba al chocar. */
  const persigue = (): Pose => {
    const { p, v } = estadoEn(vuelo!.camino, Math.min(tVuelo, vuelo!.impacto.t)), d = v.normalize();
    const sitio = p.clone().addScaledVector(d, -1.25).add(v3(0.05, 0.26, 0));
    // Si la flecha pasa de largo, la cámara no: se queda delante del barrigón y la ve irse.
    sitio.z = Math.max(sitio.z, 1.7 - b.z);
    return mirarA(sitio, p.clone().addScaledVector(d, 2.4), 58);
  };

  /** Tres cuartos del barrigón encajando el golpe o, si se ha fallado, él riéndose y la flecha donde haya caído. */
  const elGolpe = (): (() => Pose) => {
    const { camino, impacto } = vuelo!, acierta = ['ombligo', 'barriga', 'rebote', 'cuerpo', 'cara'].includes(impacto.tipo);
    let punta: THREE.Vector3 | null = null;
    if (camino.length) {
      const fin = estadoEn(camino, impacto.t);
      punta = fin.p.addScaledVector(fin.d, PUNTA);
    }
    const desde = reloj;
    if (acierta) {
      const lado = b.x > 0 ? -1 : 1;
      const base = V(b).lerp(punta!, 0.45).add(v3(-b.x, 0.2, 0.2));
      return () => {
        const centro = base.clone();
        centro.x += b.x;
        const a = lado * (0.72 - (reloj - desde) * 0.07);
        return mirarA(centro.clone().add(v3(Math.sin(a) * 2.6, 0.2, Math.cos(a) * 2.6)), centro, 54);
      };
    }
    // Del lado al que se ha ido la flecha: así él no la tapa.
    const lado = (punta?.x ?? 1) > b.x ? 1 : -1, z = Math.min(1, Math.max(3.4 - b.z, (punta?.z ?? -99) + 2.2));
    return () => mirarA(v3(lado * (0.8 - (reloj - desde) * 0.05), 1.5, z), v3(mezclar(b.x, punta?.x ?? b.x, 0.3), 1.5, -b.z), 54);
  };

  // ---------- Fases ----------

  const pasar = (a: typeof fase) => { fase = a; t = 0; prisa = false; };

  const presentar = () => {
    pasar('presentar');
    const n = tandaDe(turno);
    panel.apuntando(false);
    panel.ponerTanda(tandas[n]!);
    panel.ponerCartel(`Tanda ${n + 1} de ${TANDAS}`, ['Quieto y sin viento', 'Más lejos, con viento y se menea', 'Lejos, con viento y a saltos'][n]!);
    anterior = null;
    if (n) {
      const { p, q, fov } = ultima;
      capas = [{ pose: () => ({ p: p.clone(), q: q.clone(), fov }), t: 0, dura: 1 }];
      personaje.sacudir();
      sonidos.ruedas(1.3);
    } else {
      const z = -tandas[0]!.distancia;
      capas = [{ pose: () => mirarA(v3(0.5 - 0.15 * t, 1.6, z + 2.4), v3(0, 1.42, z), 54), t: 0, dura: 1 }];
    }
  };

  const apuntar = () => {
    pasar('apuntar');
    inicio = performance.now();
    tension = 0;
    panel.apuntando(true);
    panel.ponerCartel(null);
  };

  const disparar = (ahora: number, tarde = false) => {
    const jugada: Jugada = [
      tarde ? MS_POR_DISPARO : limitar(Math.round(ahora - inicio), 0, MS_POR_DISPARO - 1),
      Math.round(giro * 100), Math.round(inclinacion * 100), Math.round(tension * 1000), Math.round(ahora - desdeTenso),
    ];
    jugadas.push(jugada);
    vuelo = simular(tanda(), jugada);
    impactos.push(vuelo.impacto);
    puntos += vuelo.impacto.puntos;
    punteria = cuerda = null;
    tVuelo = tarde ? 0 : -SEGUNDOS_SUELTA;
    panel.apuntando(false);
    panel.ponerPista(null);
    mundo.ponerGuia([]);
    mundo.ponerRastro([]);
    // Se apunta al soltar: cerrar la app durante el vuelo no borra el tiro.
    op.alAvanzar({ puntos, jugadas });
    if (tarde) {
      chocar();
      plano(elGolpe(), 0.9);
      return;
    }
    pasar('volar');
    sonidos.disparo(tension);
    sonidos.silbido(Math.min(2, 0.2 + vuelo.impacto.t / 0.45), tension);
    plano(persigue, 0.5);
  };

  const chocar = () => {
    const { impacto, pegado, camino } = vuelo!, { tipo } = impacto;
    pasar('resultado');
    const lista = FRASES[tipo];
    frase = lista[Math.floor(Math.random() * lista.length)]!;
    toque = null;
    if (camino.length) {
      const { p, d, v } = estadoEn(camino, impacto.t), energia = Math.min(1, (v.length() / VELOCIDAD_MAXIMA) ** 2);
      const enBarrigon = tipo !== 'pared' && tipo !== 'suelo';
      toque = p.addScaledVector(d, PUNTA);
      const local = toque.clone().sub(V(b));
      golpe = enBarrigon ? 0.35 + energia : 0.4 * energia;
      const suelo = tipo === 'suelo';
      const normal = enBarrigon ? V(normalDe(piel, local.x, local.y, -local.z)) : v3(0, suelo ? 1 : 0.2, suelo ? 0 : 1);
      if (enBarrigon) {
        personaje.golpear(local, d.clone().multiplyScalar(0.4 + 1.1 * energia), (tipo === 'cara' ? 0.35 : 1) * (0.25 + 0.75 * energia), pegado !== null);
        sonidos.carne(energia);
        navigator.vibrate?.(tipo === 'ombligo' ? [40, 40, 90] : 35);
      } else sonidos.seco();
      if (pegado) sonidos.ventosa();
      else if (enBarrigon) sonidos.rebote();
      if (pegado === 'cuerpo') {
        const en = tipo === 'cara' ? 'cabeza' as const : 'tronco' as const;
        disparada!.clavada = { en, toque: en === 'cabeza' ? personaje.cabeza.worldToLocal(toque.clone()) : local, normal, d: d.clone() };
      }
      if (tipo === 'ombligo') mundo.salpicar(toque, normal, 110, CONFETI, 3.2, 0.032, 1.7);
      else if (enBarrigon) mundo.salpicar(toque, normal, 18, [0xd9f3ff, 0xffffff], 1.7, 0.011, 0.4);
      else mundo.salpicar(toque, normal, 22, [0xe9e4d6, 0xbfd6cf], 1.3, 0.013, 1.2);
    }
    if (tipo === 'ombligo') sonidos.ombligo();
    if (tipo === 'tarde') sonidos.pedo();
    if (tipo === 'pared' || tipo === 'suelo') sonidos.fallo();
    panel.ponerTiros(turno, impactos, puntos);
    panel.ponerRotulo(explicar(impacto), tipo === 'ombligo' ? 'pleno' : impacto.puntos ? 'dado' : 'nada');
  };

  const siguiente = () => {
    const [, , inc, ten] = jugadas[turno]!, { camino, impacto } = vuelo!;
    if (camino.length) anterior = { inclinacion: inc / 100, tension: ten / 1000, camino: camino.slice(0, Math.round(impacto.t / PASO)) };
    panel.ponerRotulo(null);
    panel.ponerGlobo(null);
    turno++;
    if (turno >= DISPAROS) {
      cerrar();
      op.alTerminar({ puntos, jugadas });
      return;
    }
    vuelo = disparada = null;
    bAntes = b;
    panel.ponerTiros(turno, impactos, puntos);
    if (turno % TIROS_POR_TANDA === 0) presentar();
    else { pasar('volver'); plano(mira, 0.9); }
  };

  /** Entre tandas se sacude lo que lleva pegado, que cae al suelo. */
  const despegar = () => {
    const quieto = { ...b };
    for (const x of disparadas) {
      if (!x.clavada) continue;
      const { p, d } = donde(x);
      const e: Estado = {
        p: { x: p.x, y: p.y, z: -p.z - 0.05 }, d: { x: d.x, y: d.y, z: -d.z },
        v: { x: (Math.random() - 0.5) * 1.4, y: 0.9 + Math.random() * 0.6, z: -1.1 - Math.random() * 0.8 },
        w: { x: 2 + Math.random() * 4, y: (Math.random() - 0.5) * 3, z: 0 },
      };
      x.camino = [e, ...caida(e, { x: 0, y: 0, z: 0 }, () => quieto)];
      x.clavada = null;
      x.t = x.choque = x.fuerza = 0;
      x.flecha.aplastar(0);
    }
  };

  // ---------- Flechas ----------

  const donde = (x: Disparada): { p: THREE.Vector3; d: THREE.Vector3 } => {
    if (!x.clavada) return estadoEn(x.camino, x.t);
    const { en, toque: sitio, normal, d } = x.clavada, hueso = personaje[en];
    const punta = hueso.localToWorld(en === 'tronco' ? personaje.puntoDePiel(sitio, normal).clone() : sitio.clone());
    const hacia = d.clone().applyQuaternion(hueso.quaternion).normalize();
    return { p: punta.addScaledVector(hacia, -PUNTA), d: hacia };
  };

  const colocar = (x: Disparada, dt: number) => {
    x.t += dt;
    const { p, d } = donde(x), desde = x.t - x.choque;
    if (desde >= 0 && (x.clavada || x.enSala)) x.flecha.aplastar(mezclar(1, 0.55, suave(0, 0.18, desde)) * suave(0, 0.006, desde));
    x.flecha.poner(p, d, 24 * Math.min(x.t, x.choque));
    if (desde < 0) {
      // El palo sale doblado por el tirón de la cuerda y va culebreando cada vez menos.
      const onda = 0.02 * x.fuerza * Math.exp(-x.t * 6) * Math.cos(x.t * 180);
      x.flecha.doblar(onda, onda * 0.3, false);
    } else if (x.clavada || x.enSala) {
      const onda = 0.05 * x.fuerza * Math.exp(-desde * 4.5) * Math.sin(desde * 58);
      x.flecha.doblar(onda * 0.35, onda, true);
    } else x.flecha.doblar(0, 0.02 * x.fuerza * Math.exp(-desde * 9) * Math.sin(desde * 150), false);
  };

  const estela = () => {
    const x = disparada, apaga = x ? 1 - Math.max(0, x.t - x.choque) / 0.12 : 0;
    if (!x || x.t < 0.02 || apaga <= 0.05) { mundo.ponerEstela(null); return; }
    const hasta = Math.min(x.t, x.choque), paso = Math.min(0.009, hasta / 17) * apaga;
    mundo.ponerEstela(Array.from({ length: 17 }, (_, i) => {
      const { p, d } = estadoEn(x.camino, hasta - (16 - i) * paso);
      return p.addScaledVector(d, -COLA);
    }));
  };

  // ---------- Mandos: un dedo apunta por la escena y otro (o el mismo, después) tira de la barra ----------

  const escuchar = { signal: oyentes.signal };
  lienzo.addEventListener('pointerdown', e => {
    if (fase === 'presentar' || (fase === 'resultado' && t > 0.6)) prisa = true;
    if (fase !== 'apuntar') return;
    const zona = panel.fuerza.getBoundingClientRect(), largo = panel.fuerza.querySelector('.carril')!.clientHeight;
    if (e.clientX > zona.left - 14 && e.clientY > zona.top - 14) {
      if (cuerda) return;
      // Si se toca muy abajo, se sube el origen para que siempre quepa el recorrido entero.
      cuerda = { id: e.pointerId, y: Math.min(e.clientY, caja.getBoundingClientRect().bottom - largo - 24), largo, pide: 0 };
      desdeTenso = performance.now();
    } else {
      if (punteria) return;
      punteria = { id: e.pointerId, x: e.clientX, y: e.clientY };
    }
    lienzo.setPointerCapture(e.pointerId);
  }, escuchar);
  lienzo.addEventListener('pointermove', e => {
    if (fase !== 'apuntar') return;
    if (cuerda?.id === e.pointerId) cuerda.pide = limitar((e.clientY - cuerda.y) / cuerda.largo, 0, 1);
    else if (punteria?.id === e.pointerId) {
      giro = limitar(giro + (e.clientX - punteria.x) * GIRO_POR_PUNTO, -GIRO_MAXIMO, GIRO_MAXIMO);
      inclinacion = limitar(inclinacion - (e.clientY - punteria.y) * INCLINACION_POR_PUNTO, INCLINACION_MINIMA, INCLINACION_MAXIMA);
      punteria.x = e.clientX;
      punteria.y = e.clientY;
      haApuntado = true;
    }
  }, escuchar);
  const soltar = (e: PointerEvent) => {
    if (punteria?.id === e.pointerId) punteria = null;
    if (cuerda?.id !== e.pointerId) return;
    const ahora = performance.now();
    const listo = e.type === 'pointerup' && tension >= FUERZA_MINIMA && cuerda.pide >= FUERZA_MINIMA && ahora - desdeTenso >= MS_MINIMO_TENSO;
    cuerda = null;
    if (listo && fase === 'apuntar') disparar(ahora);
  };
  lienzo.addEventListener('pointerup', soltar, escuchar);
  lienzo.addEventListener('pointercancel', soltar, escuchar);

  // ---------- Cada cuadro ----------

  /** A cámara lenta: la suelta, el choque y un poco después. */
  const ritmo = (): number => {
    if (fase === 'volar') return tVuelo < 0 ? 0.3 : mezclar(0.1, 0.6, limitar((vuelo!.impacto.t - tVuelo - 0.02) / (VISPERAS - 0.02), 0, 1));
    if (fase === 'resultado' && vuelo!.camino.length) return mezclar(0.1, 1, suave(0.22, 0.95, t));
    return 1;
  };

  const tensar = (ahora: number, dt: number) => {
    const era = tension;
    tension += limitar((cuerda?.pide ?? 0) - tension, -dt * 6, dt * RITMO_TENSAR);
    if (Math.floor(tension * 9) > Math.floor(era * 9)) sonidos.crujido(tension);
    if (cuerda) tiembla = temblor(tanda(), tension, ahora - desdeTenso);
    else amainar(dt);
    panel.ponerTiempo(1 - Math.min(1, (ahora - inicio) / MS_POR_DISPARO));
    panel.ponerFuerza(tension, anterior?.tension ?? null);
    panel.ponerAngulo(inclinacion + tiembla.inclinacion, giro + tiembla.giro, anterior?.inclinacion ?? null);
    let pista: string | null = null;
    if (!cuerda && turno === 0) pista = haApuntado ? 'Tira de la barra y suelta' : 'Arrastra para apuntar';
    else if (!cuerda && turno === TIROS_POR_TANDA) pista = 'Hay viento: mira la cinta del arco';
    panel.ponerPista(pista, turno === 0 && haApuntado && !cuerda && !punteria);
    // Guía corta y sin viento: calcular el resto es la gracia.
    const guia: Punto[] = [];
    if (tension >= FUERZA_MINIMA) {
      let e = lanzar(giro + tiembla.giro, inclinacion + tiembla.inclinacion, tension);
      for (let i = 1; i * PASO <= SEGUNDOS_GUIA; i++) {
        e = avanzar(e, { x: 0, y: 0, z: 0 });
        if (i % 4 === 0) guia.push(enFlecha(e, PUNTA));
      }
    }
    mundo.ponerGuia(guia);
    mundo.ponerRastro(anterior ? anterior.camino.filter((_, i) => i > 30 && i % 5 === 0).map(e => enFlecha(e, PUNTA)) : []);
  };

  const amainar = (dt: number) => {
    const queda = Math.exp(-dt * 6);
    tiembla = { giro: tiembla.giro * queda, inclinacion: tiembla.inclinacion * queda };
  };

  /** La mano trae otra flecha. `u` va de 0 a 1. */
  const recargar = (u: number) => {
    if (!enMano) {
      enMano = new Flecha();
      mundo.mundo.add(enMano.grupo);
      mano = 0;
      sonidos.recargar();
    }
    mano = Math.max(mano, suave(0, 1, u));
  };

  const moverBarrigon = (ahora: number) => {
    const quieto = posicionBarriga(tanda(), 0);
    if (fase === 'apuntar') b = posicionBarriga(tanda(), ahora - inicio);
    else if (fase === 'volar' || fase === 'resultado') b = posicionBarriga(tanda(), jugadas[turno]![0] + (SEGUNDOS_SUELTA + tVuelo) * 1000);
    else if (fase === 'volver' || !turno) {
      const u = suave(0, 0.6, t);
      b = { x: mezclar(bAntes.x, quieto.x, u), y: mezclar(bAntes.y, quieto.y, u), z: quieto.z };
    } else {
      // Se sacude y se va rodando a su nuevo sitio.
      const u = suave(0.55, 1.7, t), meneo = 0.035 * Math.sin(t * 38) * suave(0, 0.08, t) * (1 - suave(0.3, 0.5, t));
      b = { x: mezclar(bAntes.x, quieto.x, u) + meneo, y: mezclar(bAntes.y, BARRIGA_ALTO, suave(0, 0.2, t)), z: mezclar(bAntes.z, quieto.z, u) };
    }
  };

  const leDuele = () => ['ombligo', 'barriga', 'cara', 'cuerpo'].includes(vuelo!.impacto.tipo);
  const gestoAhora = (): Gesto => {
    if (fase === 'presentar') return t < 1.9 ? 'orgullo' : 'normal';
    if (fase === 'volar') return tVuelo > 0 ? 'susto' : 'normal';
    if (fase === 'resultado') return leDuele() ? 'dolor' : 'risa';
    return 'normal';
  };
  const aDondeMira = (): THREE.Vector3 => {
    if (fase === 'volar' && disparada) return disparada.flecha.grupo.position;
    if (fase === 'resultado') return toque && leDuele() ? toque : ultima.p;
    return v3(0, 1.6, 0);
  };

  const avanzarFase = (ahora: number, eraT: number) => {
    const pasa = (s: number) => eraT < s && t >= s;
    if (fase === 'presentar') {
      if (turno && pasa(0.22)) despegar();
      if (pasa(0.75)) plano(mira, PRESENTAR - 0.85);
      if (t > PRESENTAR - 0.8) recargar((t - PRESENTAR + 0.8) / 0.7);
      if (pasa(1.9)) panel.ponerCartel(null);
      if (t >= PRESENTAR) apuntar();
    } else if (fase === 'volver') {
      if (t > 0.2) recargar((t - 0.2) / 0.65);
      if (t >= VOLVER) apuntar();
    } else if (fase === 'resultado' && (t >= RESULTADO || prisa)) siguiente();
    else if (fase === 'apuntar' && ahora - inicio >= MS_POR_DISPARO) disparar(ahora, true);
  };

  const volar = (dtLento: number) => {
    const era = tVuelo, choque = vuelo!.impacto.t, fuerza = jugadas[turno]![3] / 1000;
    tVuelo += dtLento;
    if (fase !== 'volar') return;
    const sale = era < 0 && tVuelo >= 0;
    if (sale) {
      arquero.soltar(fuerza);
      disparada = { flecha: enMano!, camino: vuelo!.camino, t: 0, choque, fuerza, enSala: vuelo!.pegado === 'sala', clavada: null };
      disparadas.push(disparada);
      enMano = null;
    }
    const vispera = Math.max(0, choque - VISPERAS);
    if (era < vispera && tVuelo >= vispera || sale && !vispera) plano(elGolpe(), 0.85);
  };

  const pintar = () => {
    cuadro = requestAnimationFrame(pintar);
    const ahora = performance.now(), dtReal = Math.min(0.05, (ahora - antes) / 1000);
    antes = ahora;
    const dt = fase === 'presentar' && prisa ? dtReal * 3.5 : dtReal, eraT = t;
    t += dt;
    avanzarFase(ahora, eraT);
    if (cerrada) return;

    const dtLento = dt * ritmo();
    reloj += dt;
    golpe *= Math.exp(-dt * 7);
    if (fase === 'volar' || fase === 'resultado') volar(dtLento);
    moverBarrigon(ahora);
    if (fase === 'volar' && tVuelo >= vuelo!.impacto.t) chocar();
    if (fase === 'apuntar') tensar(ahora, dt);
    else if (fase !== 'volar') amainar(dt);

    // Tras un tiro la cuerda queda suelta y la mano se abre; si no, la mano la sujeta.
    let tirada = fase === 'apuntar' ? tension : 0;
    if (vuelo?.camino.length) {
      if (tVuelo < 0) tirada = tension * Math.cos((Math.PI / 2) * (1 + tVuelo / SEGUNDOS_SUELTA));
      abierta = 0.12 * suave(-SEGUNDOS_SUELTA * 0.6, 0.05, tVuelo);
      mano = 1 - suave(0.1, 0.5, tVuelo);
    } else {
      abierta = 0;
      if (vuelo) {
        // Se ha pasado el tiempo: baja la flecha sin tirar.
        tirada = tension *= Math.exp(-dt * 6);
        mano = 1 - suave(0, 0.3, t);
      }
    }
    arquero.poner(giro + tiembla.giro, inclinacion + tiembla.inclinacion, tirada, mano, abierta, tanda().viento, dtLento);

    personaje.mover(b, dtLento, gestoAhora(), aDondeMira());
    personaje.grupo.updateMatrixWorld(true);
    personaje.tronco.updateWorldMatrix(true, true);

    if (enMano) {
      const { p, d } = arquero.flecha(tirada), lejos = 1 - mano;
      p.add(v3(lejos * 0.22, -lejos * 0.75, lejos * 0.35).applyQuaternion(arquero.grupo.quaternion));
      enMano.grupo.visible = mano > 0.01;
      enMano.poner(p, d);
      enMano.doblar(fase === 'volar' ? 0.02 * tension * (1 + tVuelo / SEGUNDOS_SUELTA) : 0, 0, false);
    }
    // La recién disparada ya va por `tVuelo`: así no se adelanta en su primer cuadro.
    for (const x of disparadas) {
      if (x === disparada) x.t = tVuelo;
      colocar(x, x === disparada ? 0 : dtLento);
    }
    estela();
    mundo.pintar(encuadrar(dt), tanda().viento, dtReal, dtLento, reloj);

    if (fase === 'resultado' && t > 0.25) {
      const cabeza = personaje.cabeza.getWorldPosition(v3(0, 0, 0));
      cabeza.y += 0.5;
      panel.ponerGlobo(frase, mundo.enPantalla(cabeza));
    }
  };

  const medir = () => { const { width, height } = caja.getBoundingClientRect(); mundo.medir(width, height); };
  const observador = new ResizeObserver(medir);

  // La escena se queda montada para la siguiente partida: hay que dejarla limpia.
  const cerrar = () => {
    if (cerrada) return;
    cerrada = true;
    cancelAnimationFrame(cuadro);
    observador.disconnect();
    oyentes.abort();
    for (const x of disparadas) x.flecha.soltar();
    enMano?.soltar();
    personaje.sacudir();
    mundo.quitarTrozos();
    mundo.ponerGuia([]);
    mundo.ponerRastro([]);
    mundo.ponerEstela(null);
    lienzo.remove();
    panel.raiz.remove();
  };

  observador.observe(caja);
  medir();
  panel.ponerTiros(0, impactos, 0);
  panel.ponerTiempo(1);
  panel.ponerFuerza(0, null);
  panel.ponerAngulo(inclinacion, giro, null);
  presentar();
  cuadro = requestAnimationFrame(pintar);
  return { cerrar };
}
