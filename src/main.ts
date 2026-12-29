import './estilos.css';
import urlCompartir from './arte/compartir.svg';
import urlSalir from './arte/salir.svg';
import urlSilencio from './arte/silencio.svg';
import urlSonido from './arte/sonido.svg';
import urlTitulo from './arte/titulo.webp';
import urlBarrigon from './minijuegos/barrigon/arte/barrigon.webp';
import urlCaras from './minijuegos/barrigon/arte/caras.webp';
import { MINIJUEGOS } from './minijuegos/index.ts';
import { guardar, leer } from './nucleo/almacen.ts';
import { idNuevo, semillaDe, semillaNueva } from './nucleo/azar.ts';
import type { Marca, Minijuego } from './nucleo/contrato.ts';
import { apuntarIntento, intentoHecho } from './nucleo/intentos.ts';
import {
  MAX_PERSONAS, aEnlace, clasificar, desdeEnlace, diaDeHoy, epoca, juntarMarcas, limpiarNombre,
  puestoDe, vencido, venceEn, type Reto,
} from './nucleo/retos.ts';
import { alternarSonido, despertarSonido, sonidoActivo } from './nucleo/sonido.ts';

/** Libre: sin límite, y lo que salga se puede convertir en reto. El del día y los que te mandan, un solo intento. */
type Modo = { tipo: 'libre' } | { tipo: 'dia'; dia: string } | { tipo: 'reto'; reto: Reto };

const MINIS = import.meta.glob<string>('./minijuegos/*/arte/mini.webp', { eager: true, import: 'default' });

const app = document.getElementById('app')!;
const yo = leer('jugador', { id: idNuevo(), nombre: '' });
guardar('jugador', yo);

// ---------- Piezas de interfaz ----------

type Hijo = Node | string | false | null | undefined;

/** Crea un elemento. Los textos entran siempre como texto, nunca como HTML: los nombres vienen de enlaces ajenos. */
function h<K extends keyof HTMLElementTagNameMap>(
  etiqueta: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...hijos: Hijo[]
): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(etiqueta), props);
  e.append(...hijos.filter((x): x is Node | string => Boolean(x)));
  return e;
}

const boton = (texto: string, clase: string, onclick: () => void) =>
  h('button', { type: 'button', className: `boton ${clase}`, onclick }, texto);

function pantalla(...hijos: Hijo[]): void {
  app.replaceChildren(h('div', { className: 'pantalla' }, ...hijos));
  scrollTo(0, 0);
  void buscarVersion();
}

/** Todo menos el inicio: una hoja sobre el paisaje. `encima` queda en su borde de arriba. */
const hoja = (encima: Hijo, ...hijos: Hijo[]) => pantalla(encima, h('div', { className: 'hoja' }, ...hijos));

/** El barrigón sale al acabar su partida. Si te ha ido mal, se ríe de ti. */
function mascota(parte: number): HTMLElement {
  const gesto = h('i', { className: parte >= 0.4 ? 'dolor' : 'risa' });
  gesto.style.backgroundImage = `url(${urlCaras})`;
  return h('div', { className: 'mascota' }, h('img', { src: urlBarrigon, alt: '', width: 369, height: 569 }), gesto);
}

/** Un botón redondo con dibujo: `rotulo` es para quien no lo ve. */
function redondo(dibujo: string, rotulo: string, onclick: () => void): HTMLButtonElement {
  const b = h('button', { type: 'button', className: 'redondo', onclick }, h('img', { src: dibujo, alt: '', width: 24, height: 24 }));
  b.setAttribute('aria-label', rotulo);
  return b;
}

/** El toque que salta la última tirada acaba en un «click» sobre lo que haya debajo, que ya es el resultado: ese no vale. */
function sinRebote(): void {
  const listo = new AbortController(), { signal } = listo;
  document.addEventListener('click', ev => { ev.stopPropagation(); ev.preventDefault(); }, { capture: true, signal });
  for (const tipo of ['pointerdown', 'keydown']) document.addEventListener(tipo, () => listo.abort(), { capture: true, signal });
  setTimeout(() => listo.abort(), 1000);
}
const volver = () => h('div', { className: 'volver' }, redondo(urlSalir, 'Volver al inicio', inicio));
const dibujoDe = (j: Minijuego, lado: number) => h('img', { className: 'dibujo', src: MINIS[`./minijuegos/${j.id}/arte/mini.webp`]!, alt: '', width: lado, height: lado });

function avisar(texto: string): void {
  document.querySelector('.aviso')?.remove();
  const a = h('div', { className: 'aviso', role: 'status' }, texto);
  document.body.append(a);
  setTimeout(() => a.remove(), 4500);
}

function campoNombre(alCambiar?: () => void): HTMLElement {
  const campo = h('input', {
    type: 'text', value: yo.nombre, maxLength: 16, placeholder: 'Tu nombre', autocomplete: 'off', enterKeyHint: 'done',
  });
  campo.setAttribute('aria-label', 'Tu nombre');
  campo.oninput = () => {
    yo.nombre = limpiarNombre(campo.value);
    guardar('jugador', yo);
    alCambiar?.();
  };
  campo.onkeydown = e => { if (e.key === 'Enter') campo.blur(); };
  return campo;
}

// ---------- Retos guardados en este móvil ----------

function misRetos(): Reto[] {
  return leer<Reto[]>('retos', []).map(ponerMiMarca);
}

/** Añade mi marca si ya jugué, también cuando la app se cerró antes de acabar, y con el nombre que tenga ahora. */
function ponerMiMarca(r: Reto): Reto {
  const puntos = intentoHecho(`reto:${r.id}`), nombre = yo.nombre || 'Anónimo';
  const marcas = puntos === null ? r.marcas : juntarMarcas(r.marcas, [{ id: yo.id, nombre, puntos }]);
  return { ...r, marcas: marcas.map(m => m.id === yo.id ? { ...m, nombre } : m) };
}

function guardarReto(r: Reto): Reto {
  const otros = misRetos();
  const mio = otros.find(x => x.id === r.id);
  const junto = ponerMiMarca(mio ? { ...mio, marcas: juntarMarcas(mio.marcas, r.marcas) } : r);
  guardar('retos', [junto, ...otros.filter(x => x.id !== r.id)].slice(0, 40));
  return junto;
}

const juegoDe = (id: string) => MINIJUEGOS.find(j => j.id === id);
const heJugado = (r: Reto) => r.marcas.some(m => m.id === yo.id);
const mejorDe = (marcas: Marca[]): Marca | undefined => clasificar(marcas.filter(m => m.id !== yo.id))[0];
const meToca = (r: Reto) => !vencido(r) && !heJugado(r) && r.marcas.length < MAX_PERSONAS && epoca(r, MINIJUEGOS) === 'vale';

function plazo(r: Reto): string {
  const falta = venceEn(r) - Date.now();
  if (falta <= 0) return 'Terminado';
  const horas = Math.floor(falta / 3_600_000);
  return horas ? `Quedan ${horas} h` : `Quedan ${Math.ceil(falta / 60_000)} min`;
}

const DE_OTRA = {
  antiguo: 'El juego ha cambiado y este reto ya no vale. Pide otro.',
  futuro: 'Este reto es de una versión más nueva. Cierra la app y vuelve a abrirla.',
};

/** Abre el reto de un enlace. Si no se puede, devuelve por qué. */
function abrirEnlace(texto: string): string {
  const reto = desdeEnlace(texto, MINIJUEGOS);
  if (!reto) return 'Ese enlace no vale. Cópialo entero.';
  if (typeof reto === 'string') return DE_OTRA[reto];
  verReto(guardarReto(reto));
  return '';
}

// ---------- Pantallas ----------

function inicio(): void {
  const dia = diaDeHoy();
  const delDia = MINIJUEGOS[semillaDe(dia) % MINIJUEGOS.length]!;
  const hecho = intentoHecho(`dia:${dia}:${delDia.id}:${delDia.version}`);
  const pendientes = misRetos().filter(meToca), primero = pendientes[0];
  const retos = h('button', { type: 'button', className: 'misretos', onclick: verRetos }, 'Tus retos', pendientes.length > 0 && h('b', {}, String(pendientes.length)));
  pantalla(
    h('header', { className: 'cabecera' }, h('h1', {}, h('img', { src: urlTitulo, alt: 'Retre Games', width: 1002, height: 515 })), retos),
    primero && h('button', { type: 'button', className: 'espera', onclick: () => verReto(primero) },
      h('strong', {}, `${mejorDe(primero.marcas)?.nombre ?? 'Alguien'} te espera`), h('span', {}, `${juegoDe(primero.juego)!.corto} ›`)),
    h('div', { className: 'panel' },
      h('button', {
        type: 'button', className: 'casilla dia', onclick: () => hecho === null ? previa(delDia, { tipo: 'dia', dia }) : resultado(delDia, { tipo: 'dia', dia }, hecho, null),
      }, dibujoDe(delDia, 240), h('span', { className: 'cinta' }, 'Reto del día'), h('strong', {}, hecho === null ? delDia.corto : `Hoy: ${hecho}`)),
      ...MINIJUEGOS.map(j => h('button', { type: 'button', className: 'casilla', onclick: () => previa(j, { tipo: 'libre' }) }, dibujoDe(j, 112), h('strong', {}, j.corto))),
      h('button', { type: 'button', className: 'casilla azar', onclick: () => previa(MINIJUEGOS[Math.floor(Math.random() * MINIJUEGOS.length)]!, { tipo: 'libre' }) }, h('i', {}, '?'), h('strong', {}, 'Al azar'))),
  );
}

/** Los retos, y lo que no es jugar: tu nombre, el sonido y la instalación. */
function verRetos(): void {
  const retos = misRetos().sort((a, b) => Number(meToca(b)) - Number(meToca(a)));
  const enlace = h('input', { type: 'text', placeholder: 'Pega aquí un enlace', autocomplete: 'off' });
  enlace.setAttribute('aria-label', 'Enlace de un reto');
  // Al pegarlo entero se abre solo.
  enlace.oninput = () => {
    if (!enlace.value.includes('#reto=')) return;
    const pega = abrirEnlace(enlace.value);
    if (pega) { avisar(pega); enlace.value = ''; }
  };
  const activo = sonidoActivo();
  hoja(volver(),
    h('h1', { className: 'titulo' }, 'Tus retos'),
    retos.length ? h('ul', { className: 'lista' }, ...retos.map(filaReto)) : h('p', { className: 'centro' }, 'Nadie te ha retado. Todavía.'),
    enlace,
    h('div', { className: 'ajustes' }, campoNombre(),
      redondo(activo ? urlSonido : urlSilencio, activo ? 'Quitar el sonido' : 'Poner el sonido', () => { alternarSonido(); verRetos(); })),
    avisoInstalar(),
    h('p', { className: 'nota centro' }, `Versión ${__VERSION__}`));
}

function filaReto(r: Reto): HTMLElement {
  const lider = clasificar(r.marcas)[0], toca = meToca(r);
  const estado = toca ? 'Te toca' : epoca(r, MINIJUEGOS) !== 'vale' && !vencido(r) ? 'Otra versión' : plazo(r);
  return h('li', {}, h('button', { type: 'button', onclick: () => verReto(r) },
    h('span', {},
      h('strong', {}, juegoDe(r.juego)?.nombre ?? 'Reto'),
      h('span', {}, lider ? `${lider.id === yo.id ? 'Ganas tú' : lider.nombre}: ${lider.puntos}` : 'Sin jugar')),
    h('em', { className: toca ? 'toca' : '' }, estado)));
}

function tabla(r: Reto): HTMLElement {
  return h('ol', { className: 'tabla' }, ...clasificar(r.marcas).map(m =>
    h('li', { className: m.id === yo.id ? 'yo' : '' },
      h('b', {}, `${puestoDe(r.marcas, m.puntos)}.º`),
      h('span', {}, m.id === yo.id ? `${m.nombre} (tú)` : m.nombre),
      h('strong', {}, String(m.puntos)))));
}

function verReto(r: Reto): void {
  const juego = juegoDe(r.juego), cuando = epoca(r, MINIJUEGOS), otros = r.marcas.filter(m => m.id !== yo.id);
  if (juego && meToca(r) && otros.length) return previa(juego, { tipo: 'reto', reto: r });
  const lider = clasificar(r.marcas)[0], jugado = heJugado(r), fin = vencido(r);
  let titulo = juego?.nombre ?? 'Reto', texto = plazo(r);
  if (fin) {
    titulo = lider?.id === yo.id ? '¡Has ganado!' : `Gana ${lider?.nombre ?? 'nadie'}`;
    texto = jugado ? `Terminado. ${juego?.nombre ?? ''}` : 'Llegas tarde: se acabó el plazo.';
  } else if (cuando !== 'vale') texto = DE_OTRA[cuando];
  else if (!jugado) texto = `Está completo: caben ${MAX_PERSONAS}.`;
  hoja(volver(),
    h('h1', { className: 'titulo' }, titulo),
    h('p', { className: 'centro' }, texto),
    tabla(r),
    juego && cuando === 'vale' && !fin && jugado && compartir(juego, r),
    juego && (fin || cuando === 'antiguo') && botonJugar('Revancha', juego, { tipo: 'libre' }),
  );
}

const miMarca = (r: Reto) => r.marcas.find(m => m.id === yo.id)!;

/** El mensaje, con el enlace solo en la última línea. */
function mensaje(juego: Minijuego, r: Reto): string {
  const { puntos } = miMarca(r), rival = mejorDe(r.marcas), hago = `${puntos} en ${juego.nombre}.`;
  const pulla = !rival ? 'A ver si tú atinas.\nUn intento y 48 horas:'
    : puntos > rival.puntos ? `${rival.nombre}, siéntate.` : puntos === rival.puntos ? `Empate, ${rival.nombre}.` : `${rival.nombre} manda con ${rival.puntos}. De momento.`;
  return `${hago} ${pulla}\n${aEnlace(r, location.origin + location.pathname)}`;
}

/** Mandar un reto. `nuevo`: es una partida libre, y solo se guarda como reto si de verdad se manda. */
function compartir(juego: Minijuego, reto: Reto, nuevo = false): HTMLElement {
  const texto = () => mensaje(juego, ponerMiMarca(reto)), rival = mejorDe(reto.marcas);
  return enviar(texto, rival ? `Mandárselo a ${rival.nombre}` : 'Retar por WhatsApp', true, () => {
    if (nuevo) { apuntarIntento(`reto:${reto.id}`, miMarca(reto).puntos); nuevo = false; }
    guardarReto(reto);
  });
}

/** WhatsApp y el botón de compartir del móvil. Si hace falta el nombre y no está, se pide aquí. */
function enviar(texto: () => string, rotulo: string, conNombre: boolean, alMandar = () => {}): HTMLElement {
  const falta = conNombre && !yo.nombre, campo = falta && campoNombre(() => { whatsapp.href = destino(); });
  const destino = () => `https://wa.me/?text=${encodeURIComponent(texto())}`;
  /** Sin nombre no se manda: se va al campo. */
  const listo = () => {
    if (campo && !yo.nombre) { campo.focus(); return false; }
    alMandar();
    return true;
  };
  const whatsapp = h('a', { className: 'boton whatsapp', href: destino(), target: '_blank', rel: 'noopener', onclick: e => { if (!listo()) e.preventDefault(); } }, rotulo);
  const otro = async () => {
    if (!listo()) return;
    try {
      if (navigator.share) await navigator.share({ text: texto() });
      else {
        await navigator.clipboard.writeText(texto());
        avisar('Enlace copiado.');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') avisar('No se ha podido compartir. Prueba con WhatsApp.');
    }
  };
  return h('div', { className: 'acciones' }, campo, h('div', { className: 'mandar' }, whatsapp, redondo(urlCompartir, 'Compartir de otra forma', () => void otro())));
}

/** Lo único que hay entre la portada y el juego: el dibujo, una frase y «Jugar». Con un reto, quién lo manda y su marca. */
function previa(juego: Minijuego, modo: Modo): void {
  const reto = modo.tipo === 'reto' ? modo.reto : null, rival = reto && mejorDe(reto.marcas), mas = reto ? reto.marcas.length - 1 : 0;
  const mudo = juego.categoria === 'Oído' && !sonidoActivo();
  // Se adelanta la carga mientras se mira. Si falla, se reintenta al empezar.
  juego.preparar?.().catch(() => {});
  const reglas = h('dialog', { className: 'pregunta', autofocus: true, tabIndex: -1 },
    h('h2', {}, juego.nombre), h('ul', { className: 'reglas' }, ...juego.instrucciones.map(t => h('li', {}, t))), boton('Vale', 'suave', () => reglas.close()));
  const ayuda = h('button', { type: 'button', className: 'redondo', onclick: () => reglas.showModal() }, '?');
  ayuda.setAttribute('aria-label', 'Cómo se juega');
  hoja(volver(),
    h('h1', { className: 'titulo' }, rival ? `${rival.nombre}${mas > 0 ? ` y ${mas} más te retan` : ' te reta'}` : juego.nombre),
    h('div', { className: 'lamina' }, dibujoDe(juego, 300), ayuda),
    rival && h('p', { className: 'batir' }, h('strong', {}, String(rival.puntos)), ` en ${juego.nombre}`),
    h('p', { className: 'lema' }, juego.frase),
    botonJugar(mudo ? 'Jugar con sonido' : 'Jugar', juego, modo),
    modo.tipo !== 'libre' && h('p', { className: 'nota centro' }, `Un solo intento.${reto ? ` ${plazo(reto)}.` : ''}`),
    reglas);
}

function botonJugar(texto: string, juego: Minijuego, modo: Modo): HTMLButtonElement {
  const empezar = async () => {
    b.disabled = true;
    b.textContent = 'Preparando…';
    try {
      await juego.preparar?.();
      if (b.isConnected) jugar(juego, modo);
    } catch {
      b.disabled = false;
      b.textContent = texto;
      // Tras publicar, los trozos de la versión abierta ya no están: entonces ya ha salido el botón de actualizar.
      if (!document.querySelector('.actualizar')) avisar('No se ha podido cargar el juego. Mira la conexión y prueba otra vez.');
    }
  };
  // El sonido solo se puede despertar dentro del propio toque.
  const b = boton(texto, 'principal', () => {
    if (juego.categoria === 'Oído' && !sonidoActivo()) alternarSonido();
    despertarSonido();
    void empezar();
  });
  return b;
}

function jugar(juego: Minijuego, modo: Modo): void {
  let clave: string | null = null;
  const reto = modo.tipo === 'reto' ? modo.reto : null;
  let semilla = reto?.semilla ?? semillaNueva();
  if (modo.tipo === 'dia') {
    clave = `dia:${modo.dia}:${juego.id}:${juego.version}`;
    semilla = semillaDe(`${modo.dia}:${juego.id}:${juego.version}`);
  } else if (reto) clave = `reto:${reto.id}`;
  if (clave) {
    if (intentoHecho(clave) !== null) return inicio();
    apuntarIntento(clave, 0);
  }

  let llevo = 0;
  const acabar = (puntos: number) => {
    if (clave) apuntarIntento(clave, puntos);
    const nuevo = (): Reto => ({ id: idNuevo(), juego: juego.id, version: juego.version, semilla, creado: Date.now(), marcas: [{ id: yo.id, nombre: yo.nombre || 'Anónimo', puntos }] });
    resultado(juego, modo, puntos, reto ? guardarReto(reto) : modo.tipo === 'libre' ? nuevo() : null);
  };
  const caja = h('div', { className: 'caja' });
  const dejar = () => {
    partida.cerrar();
    if (clave) acabar(llevo);
    else inicio();
  };
  // Dentro de la partida: si se acaba con la pregunta abierta, se va con ella.
  const pierdes = h('p');
  const pregunta = h('dialog', { className: 'pregunta', autofocus: true, tabIndex: -1 },
    h('h2', {}, '¿Lo dejas?'), pierdes,
    boton('Seguir jugando', 'principal', () => pregunta.close()),
    boton('Salir', 'suave', dejar));
  const contar = () => { pierdes.textContent = `Solo hay un intento: te quedas con ${llevo}.`; };
  contar();
  const salir = redondo(urlSalir, 'Salir', () => { if (clave) pregunta.showModal(); else dejar(); });
  salir.classList.add('salir');
  const marco = h('div', { className: 'partida' }, salir, caja, pregunta);
  // Safari vuelve a la página anterior al arrastrar desde el borde: aquí es parte del juego.
  marco.addEventListener('touchstart', e => {
    const x = e.touches[0]?.clientX ?? 0;
    if ((x < 24 || x > innerWidth - 24) && !(e.target as Element).closest('button')) e.preventDefault();
  }, { passive: false });
  app.replaceChildren(marco);
  const partida = juego.jugar(caja, {
    semilla,
    marca: reto ? mejorDe(reto.marcas) : undefined,
    alAvanzar: r => {
      llevo = r.puntos;
      contar();
      if (clave) apuntarIntento(clave, r.puntos);
    },
    alTerminar: r => { sinRebote(); acabar(r.puntos); },
  });
}

function comentario(parte: number): string {
  if (parte >= 0.75) return 'Una barbaridad. Tira de la cadena y sal a saludar.';
  if (parte >= 0.5) return 'Muy decente para estar sentado donde estás.';
  if (parte >= 0.25) return 'Ni bien ni mal, sino todo lo contrario.';
  return 'Menos mal que no hay testigos.';
}

function resultado(juego: Minijuego, modo: Modo, puntos: number, reto: Reto | null): void {
  const claveMejor = `mejor:${juego.id}:${juego.version}`, antes = leer(claveMejor, 0);
  guardar(claveMejor, Math.max(puntos, antes));
  const rival = modo.tipo === 'reto' ? mejorDe(modo.reto.marcas) : undefined, parte = puntos / juego.puntosMaximos;
  const titulo = !rival ? juego.nombre : puntos > rival.puntos ? `¡Le ganas a ${rival.nombre}!` : puntos === rival.puntos ? 'Empate' : `${rival.nombre} manda`;
  const delDia = () => `Hoy he hecho ${puntos} en ${juego.nombre}. ¿Y tú?\n${location.origin + location.pathname}`;
  hoja(juego.id === 'barrigon' ? mascota(parte) : volver(),
    h('h1', { className: 'titulo' }, titulo),
    h('p', { className: 'puntos' }, String(puntos)),
    h('p', { className: 'centro' }, comentario(parte)),
    modo.tipo === 'libre' && antes > 0 && h('p', { className: 'nota centro' }, puntos > antes ? '¡Tu mejor marca!' : `Tu mejor marca: ${antes}`),
    modo.tipo === 'dia' && h('p', { className: 'nota centro' }, 'Mañana, otro.'),
    reto && reto.marcas.length > 1 && tabla(reto),
    modo.tipo === 'dia' ? enviar(delDia, 'Picar a alguien', false) : reto && !vencido(reto) && compartir(juego, reto, modo.tipo === 'libre'),
    modo.tipo !== 'dia' && botonJugar(modo.tipo === 'libre' ? 'Otra vez' : 'Revancha', juego, { tipo: 'libre' }),
    juego.id === 'barrigon' && boton('Inicio', 'suave', inicio),
  );
}

// ---------- Instalación y versiones ----------

function avisoInstalar(): HTMLElement | null {
  const instalada = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
  if (instalada || !/iPhone|iPad/.test(navigator.userAgent)) return null;
  return h('p', { className: 'nota centro' }, 'Para tenerlo como app: Compartir y «Añadir a pantalla de inicio».');
}

/** En la portada se actualiza sola: una vez por versión, por si la página aún llega vieja. En lo demás sale un botón. */
async function buscarVersion(): Promise<void> {
  if (!import.meta.env.PROD) return;
  try {
    const { version } = await (await fetch('./version.json', { cache: 'no-store' })).json() as { version: string };
    if (version === __VERSION__) return;
    if (document.querySelector('.cabecera') && leer('recargada', '') !== version) {
      guardar('recargada', version);
      location.reload();
    } else if (!document.querySelector('.actualizar')) document.body.append(h('button', { type: 'button', className: 'actualizar', onclick: () => location.reload() }, 'Hay una versión nueva. Actualizar'));
  } catch { /* sin conexión */ }
}

function arrancar(): void {
  const conReto = location.hash.startsWith('#reto=');
  const enlace = location.hash;
  const pega = conReto && abrirEnlace(enlace);
  // El de una versión más nueva se queda puesto: al actualizarse la app, se abre.
  if (conReto && pega !== DE_OTRA.futuro) history.replaceState(null, '', location.pathname + location.search);
  if (pega === '') return;
  inicio();
  if (pega) avisar(pega);
}

addEventListener('hashchange', () => {
  // Con una partida en marcha no se cambia de pantalla.
  if (location.hash.startsWith('#reto=') && !document.querySelector('.partida')) arrancar();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) void buscarVersion(); });
arrancar();
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js').catch(() => {});
