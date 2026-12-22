import type { Minijuego, OpcionesPartida, Partida } from '../../nucleo/contrato.ts';
import { sonidos } from '../../nucleo/sonido.ts';
import { arco, barrigon, fondo, globo, proyectil, rotulo, ventolera, type Cara, type Pegado } from './dibujo.ts';
import {
  ALTO, ANCHO, ARCO, DISPAROS, MS_POR_DISPARO, MS_VUELO, PUNTOS_MAXIMOS, TENSION_MINIMA,
  crearRondas, destino, posicionBarriga, resolver, tensar, type Impacto, type Jugada,
} from './reglas.ts';

const MS_RESULTADO = 1500;
const FRASES: Record<Impacto['tipo'], string[]> = {
  ombligo: ['¡El ombligo no!', '¡Me has desatascado!', '¡Por ahí nací yo!'],
  barriga: ['¡Uf, la lasaña!', '¡Que estoy digiriendo!', '¡Eso es músculo!', '¡Ay, mi flotador!', '¡Je, cosquillas!'],
  cara: ['¡La cara no, que como de ella!', '¡Eh, el bigote!'],
  fallo: ['¡Pero si soy enorme!', '¿A qué apuntas?', '¡Ni con esta barriga!', '¡Mi abuela tira mejor!'],
  tarde: ['¡Que se me enfría la ducha!', '¿Te has dormido?'],
};

function jugar(caja: HTMLElement, op: OpcionesPartida): Partida {
  const lienzo = document.createElement('canvas');
  lienzo.className = 'lienzo';
  caja.append(lienzo);
  const c = lienzo.getContext('2d')!;
  const rondas = crearRondas(op.semilla);
  const jugadas: Jugada[] = [];
  const pegados: Pegado[] = [];

  let escala = 1, margenX = 0, margenY = 0;
  let fase: 'apuntar' | 'volar' | 'resultado' = 'apuntar';
  let turno = 0, puntos = 0;
  let inicio = performance.now(), cambio = inicio;
  let impacto: Impacto | null = null;
  let frase = '';
  let dedo: { id: number; x: number; y: number } | null = null;
  let tx = 0, ty = 0;
  let cuadro = 0, cerrada = false;

  const medir = () => {
    const { width, height } = caja.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 3);
    lienzo.width = Math.round(width * dpr);
    lienzo.height = Math.round(height * dpr);
    escala = Math.min(width / ANCHO, height / ALTO) || 1;
    margenX = (width / escala - ANCHO) / 2;
    margenY = (height / escala - ALTO) / 2;
    c.setTransform(escala * dpr, 0, 0, escala * dpr, margenX * escala * dpr, margenY * escala * dpr);
  };
  const observador = new ResizeObserver(medir);
  observador.observe(caja);
  medir();

  const cerrar = () => {
    cerrada = true;
    cancelAnimationFrame(cuadro);
    observador.disconnect();
    lienzo.remove();
  };

  const disparar = (ms: number) => {
    const jugada: Jugada = [Math.min(MS_POR_DISPARO, Math.round(ms)), tx, ty];
    jugadas.push(jugada);
    impacto = resolver(rondas[turno]!, jugada);
    puntos += impacto.puntos;
    dedo = null;
    cambio = performance.now();
    // Se apunta al soltar: cerrar la app durante el vuelo no borra el tiro.
    op.alAvanzar({ puntos, jugadas });
    if (impacto.tipo === 'tarde') aterrizar();
    else { fase = 'volar'; sonidos.disparo(); }
  };

  const aterrizar = () => {
    const i = impacto!;
    fase = 'resultado';
    cambio = performance.now();
    const lista = FRASES[i.tipo];
    frase = lista[Math.floor(Math.random() * lista.length)]!;
    if (i.tipo === 'ombligo' || i.tipo === 'barriga') {
      const b = posicionBarriga(rondas[turno]!, jugadas[turno]![0] + MS_VUELO);
      pegados.push({ dx: i.x - b.x, dy: i.y - b.y });
      sonidos.ventosa();
      if (i.tipo === 'ombligo') sonidos.ombligo();
    } else if (i.tipo === 'tarde') sonidos.pedo();
    else sonidos.fallo();
  };

  const siguiente = () => {
    turno++;
    impacto = null;
    tx = ty = 0;
    if (turno >= DISPAROS) {
      cerrar();
      op.alTerminar({ puntos, jugadas });
      return;
    }
    fase = 'apuntar';
    inicio = performance.now();
  };

  lienzo.addEventListener('pointerdown', e => {
    if (fase !== 'apuntar' || dedo) return;
    dedo = { id: e.pointerId, x: e.clientX, y: e.clientY };
    lienzo.setPointerCapture(e.pointerId);
  });
  const mover = (e: PointerEvent) => {
    if (dedo?.id !== e.pointerId || fase !== 'apuntar') return;
    [tx, ty] = tensar((e.clientX - dedo.x) / escala, (e.clientY - dedo.y) / escala);
  };
  lienzo.addEventListener('pointermove', mover);
  lienzo.addEventListener('pointerup', e => {
    if (dedo?.id !== e.pointerId) return;
    mover(e);
    dedo = null;
    if (ty >= TENSION_MINIMA * 10) disparar(performance.now() - inicio);
    else tx = ty = 0;
  });
  lienzo.addEventListener('pointercancel', e => {
    if (dedo?.id !== e.pointerId) return;
    dedo = null;
    tx = ty = 0;
  });

  const pintarMarcadores = (ahora: number) => {
    const arriba = -margenY;
    const falta = fase === 'apuntar' ? Math.max(0, 1 - (ahora - inicio) / MS_POR_DISPARO) : 0;
    c.fillStyle = 'rgba(43,33,64,.2)';
    c.fillRect(-margenX, arriba, ANCHO + margenX * 2, 7);
    c.fillStyle = falta < 0.3 ? '#e8492f' : '#2b2140';
    c.fillRect(-margenX, arriba, (ANCHO + margenX * 2) * falta, 7);
    rotulo(c, String(puntos), 44, arriba + 34, 28, '#ffc93c');
    rotulo(c, `${turno + 1} de ${DISPAROS}`, ANCHO - 44, arriba + 34, 18, '#fff');
    if (op.marca) rotulo(c, `A batir: ${op.marca.puntos}`, ANCHO / 2, arriba + 34, 17, '#fff');
    const v = rondas[turno]!.viento;
    const texto = v ? `${v < 0 ? '◀ ' : ''}Ventosidad ${Math.abs(v)}${v > 0 ? ' ▶' : ''}` : 'Sin ventosidades';
    rotulo(c, texto, ANCHO / 2, ALTO + margenY - 20, 17, v ? '#c5e86c' : '#fff');
  };

  const pintar = () => {
    cuadro = requestAnimationFrame(pintar);
    const ahora = performance.now();
    if (fase === 'apuntar' && ahora - inicio >= MS_POR_DISPARO) disparar(MS_POR_DISPARO);
    else if (fase === 'volar' && ahora - cambio >= MS_VUELO) aterrizar();
    else if (fase === 'resultado' && ahora - cambio >= MS_RESULTADO) siguiente();
    if (cerrada) return;

    const ronda = rondas[turno]!;
    const desde = Math.max(0, ahora - cambio);
    // Tras el impacto el barrigón se queda clavado donde le han dado.
    const ms = fase === 'resultado' ? jugadas[turno]![0] + (impacto!.tipo === 'tarde' ? 0 : MS_VUELO) : ahora - inicio;
    const b = posicionBarriga(ronda, ms);
    const tocado = fase === 'resultado' && (impacto!.tipo === 'ombligo' || impacto!.tipo === 'barriga');
    const temblor = tocado ? Math.cos(desde / 38) * Math.exp(-desde / 330) : Math.sin(ahora / 700) * 0.12;
    let cara: Cara = fase === 'volar' ? 'susto' : 'normal';
    if (fase === 'resultado') cara = tocado || impacto!.tipo === 'cara' ? 'dolor' : 'risa';

    fondo(c, margenX, margenY);
    ventolera(c, ronda.viento, ahora);
    barrigon(c, b.x, b.y, ahora, temblor, cara, pegados);

    if (fase === 'apuntar' && ty >= TENSION_MINIMA * 10) {
      // Guía corta y sin viento: calcular el resto es la gracia.
      const f = destino(tx, ty, 0);
      c.fillStyle = '#fff';
      for (let i = 1; i <= 6; i++) {
        const u = 0.1 + i * 0.075;
        c.beginPath();
        c.arc(ARCO.x + (f.x - ARCO.x) * u, ARCO.y + (f.y - ARCO.y) * u - 60 * Math.sin(Math.PI * u), 6 - i * 0.5, 0, Math.PI * 2);
        c.fill();
      }
    }
    const apuntando = fase === 'apuntar';
    arco(c, apuntando ? tx / 10 : 0, apuntando ? ty / 10 : 0, apuntando);
    if (fase === 'volar') {
      const u = Math.min(1, desde / MS_VUELO);
      const recto = destino(tx, ty, 0);
      const x = ARCO.x + (recto.x - ARCO.x) * u + (impacto!.x - recto.x) * u * u;
      const y = ARCO.y + (impacto!.y - ARCO.y) * u - 60 * Math.sin(Math.PI * u);
      proyectil(c, x, y, Math.atan2(impacto!.x - ARCO.x, ARCO.y - impacto!.y), 1 - u * 0.5);
    }
    if (fase === 'resultado') {
      const { tipo, puntos: suma } = impacto!;
      globo(c, frase, b.x, Math.max(b.y - 200, 74 - margenY));
      const texto = tipo === 'ombligo' ? `¡OMBLIGO! +${suma}` : suma ? `+${suma}`
        : tipo === 'tarde' ? '¡TARDE!' : tipo === 'cara' ? '¡EN LA CARA! 0' : 'FALLO';
      rotulo(c, texto, ANCHO / 2, 500 - Math.min(1, desde / 250) * 18, suma ? 38 : 30, suma ? '#ffc93c' : '#fff');
    }
    pintarMarcadores(ahora);
  };
  cuadro = requestAnimationFrame(pintar);
  return { cerrar };
}

export const barrigonJuego: Minijuego = {
  id: 'barrigon',
  version: 1,
  nombre: 'Tiro al Barrigón',
  categoria: 'Puntería',
  resumen: 'Clávale un desatascador en el ombligo.',
  instrucciones: [
    'Arrastra hacia abajo para tensar y suelta para disparar.',
    'La ventosidad desvía el tiro: compénsala.',
    'Tienes 8 disparos y 8 segundos para cada uno. El ombligo vale 150.',
  ],
  puntosMaximos: PUNTOS_MAXIMOS,
  jugar,
};
