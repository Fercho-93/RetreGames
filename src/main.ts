import './estilos.css';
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
  HORAS_DE_RETO, MAX_PERSONAS, aEnlace, clasificar, desdeEnlace, diaDeHoy, epoca, juntarMarcas, limpiarNombre,
  puestoDe, vencido, venceEn, type Reto,
} from './nucleo/retos.ts';
import { alternarSonido, despertarSonido, sonidoActivo } from './nucleo/sonido.ts';

type Modo = { tipo: 'practica' } | { tipo: 'dia'; dia: string } | { tipo: 'nuevo' } | { tipo: 'reto'; reto: Reto };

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

const volver = () => h('button', { type: 'button', className: 'volver', onclick: inicio }, '‹ Inicio');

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
  campo.oninput = () => {
    yo.nombre = limpiarNombre(campo.value);
    guardar('jugador', yo);
    alCambiar?.();
  };
  campo.onkeydown = e => { if (e.key === 'Enter') campo.blur(); };
  return h('label', { className: 'campo' }, h('span', {}, 'Tu nombre'), campo);
}

// ---------- Retos guardados en este móvil ----------

function misRetos(): Reto[] {
  return leer<Reto[]>('retos', []).map(ponerMiMarca);
}

/** Añade mi marca si ya jugué, también cuando la app se cerró antes de acabar. */
function ponerMiMarca(r: Reto): Reto {
  const puntos = intentoHecho(`reto:${r.id}`);
  return puntos === null ? r : { ...r, marcas: juntarMarcas(r.marcas, [{ id: yo.id, nombre: yo.nombre || 'Anónimo', puntos }]) };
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

function plazo(r: Reto): string {
  const falta = venceEn(r) - Date.now();
  if (falta <= 0) return 'Terminado';
  const horas = Math.floor(falta / 3_600_000);
  return horas ? `Quedan ${horas} h` : `Quedan ${Math.ceil(falta / 60_000)} min`;
}

const DE_OTRA = {
  antiguo: 'Este reto es de una versión anterior y ya no se puede jugar. Pide que te manden uno nuevo.',
  futuro: 'Este reto es de una versión más nueva. Cierra la app, vuelve a abrirla y prueba otra vez.',
};

/** Abre el reto de un enlace. Si no se puede, devuelve por qué. */
function abrirEnlace(texto: string): string {
  const reto = desdeEnlace(texto, MINIJUEGOS);
  if (!reto) return 'Ese enlace no vale o está incompleto. Cópialo entero o pide que te lo manden otra vez.';
  if (typeof reto === 'string') return DE_OTRA[reto];
  verReto(guardarReto(reto));
  return '';
}

// ---------- Pantallas ----------

function inicio(): void {
  const dia = diaDeHoy();
  const delDia = MINIJUEGOS[semillaDe(dia) % MINIJUEGOS.length]!;
  const hecho = intentoHecho(`dia:${dia}:${delDia.id}:${delDia.version}`);
  const retos = misRetos();
  const sonido = h('button', { type: 'button', className: 'redondo', onclick: () => { alternarSonido(); inicio(); } },
    h('img', { src: sonidoActivo() ? urlSonido : urlSilencio, alt: '', width: 26, height: 26 }));
  sonido.setAttribute('aria-label', sonidoActivo() ? 'Quitar el sonido' : 'Poner el sonido');

  const enlace = h('input', { type: 'text', placeholder: 'Pega el enlace', autocomplete: 'off' });
  enlace.setAttribute('aria-label', 'Enlace de un reto');

  pantalla(
    h('header', { className: 'cabecera' }, h('h1', {}, h('img', { src: urlTitulo, alt: 'Retre Games', width: 1001, height: 515 })), sonido),
    h('section', { className: 'tarjeta dia' },
      h('h2', {}, 'Reto del día'),
      h('p', {}, `${delDia.nombre}. ${hecho === null ? 'El mismo para todos y un solo intento.' : `Hoy has hecho ${hecho} puntos. Mañana, otro.`}`),
      hecho === null && boton('Jugar el reto del día', 'principal', () => previa(delDia, { tipo: 'dia', dia }))),
    avisoInstalar(),
    h('section', { className: 'tarjeta' },
      h('h2', {}, 'Reta a tu gente'),
      h('p', {}, `Juegas tú primero, mandas el enlace y tienen ${HORAS_DE_RETO} horas para superarte.`),
      h('div', { className: 'juegos' }, ...MINIJUEGOS.map(filaJuego))),
    h('section', { className: 'tarjeta' },
      h('h2', {}, 'Tus retos'),
      retos.length
        ? h('ul', { className: 'lista' }, ...retos.map(filaReto))
        : h('p', {}, 'Todavía no hay ninguno. Alguien tendrá que empezar.'),
      h('form', {
        className: 'pegar',
        onsubmit: e => {
          e.preventDefault();
          const pega = abrirEnlace(enlace.value);
          if (pega) avisar(pega);
        },
      }, enlace, h('button', { className: 'boton suave' }, 'Abrir'))),
    h('section', { className: 'tarjeta' }, campoNombre()),
    h('footer', {}, `Versión de pruebas ${__VERSION__}`),
  );
}

/** Se abre al tocarla, y se cierra la que hubiera abierta. */
function filaJuego(j: Minijuego): HTMLElement {
  return h('details', { className: 'juego', name: 'juego' },
    h('summary', {},
      h('img', { src: MINIS[`./minijuegos/${j.id}/arte/mini.webp`]!, alt: '', width: 52, height: 52 }),
      h('span', {}, h('strong', {}, j.nombre), h('span', {}, j.categoria))),
    h('p', {}, j.resumen),
    h('div', { className: 'fila' },
      boton('Retar', 'amarillo', () => previa(j, { tipo: 'nuevo' })),
      boton('Practicar', 'suave', () => previa(j, { tipo: 'practica' }))));
}

function filaReto(r: Reto): HTMLElement {
  const lider = clasificar(r.marcas)[0];
  const estado = vencido(r) ? plazo(r) : epoca(r, MINIJUEGOS) !== 'vale' ? 'Otra versión' : heJugado(r) ? plazo(r) : 'Te toca';
  return h('li', {}, h('button', { type: 'button', onclick: () => verReto(r) },
    h('span', {},
      h('strong', {}, juegoDe(r.juego)?.nombre ?? 'Reto'),
      h('span', {}, lider ? `Va ganando ${lider.id === yo.id ? 'tu marca' : lider.nombre} con ${lider.puntos}` : 'Sin jugar')),
    h('em', { className: estado === 'Te toca' ? 'toca' : '' }, estado)));
}

function tabla(r: Reto): HTMLElement {
  return h('ol', { className: 'tabla' }, ...clasificar(r.marcas).map(m =>
    h('li', { className: m.id === yo.id ? 'yo' : '' },
      h('b', {}, `${puestoDe(r.marcas, m.puntos)}.º`),
      h('span', {}, m.id === yo.id ? `${m.nombre} (tú)` : m.nombre),
      h('strong', {}, String(m.puntos)))));
}

function verReto(r: Reto): void {
  const cuando = epoca(r, MINIJUEGOS), juego = juegoDe(r.juego);
  const vivo = juego && cuando === 'vale' && !vencido(r);
  const mejor = mejorDe(r.marcas);
  const jugado = heJugado(r);
  const puedo = vivo && !jugado && r.marcas.length < MAX_PERSONAS;
  let titulo = juego?.nombre ?? 'Reto', texto = plazo(r);
  if (puedo && mejor) {
    titulo = `${mejor.nombre} te reta`;
    texto = `Ha hecho ${mejor.puntos} puntos en ${juego.nombre}. ${plazo(r)} y tienes un solo intento.`;
  } else if (vencido(r)) {
    const lider = clasificar(r.marcas)[0];
    titulo = lider?.id === yo.id ? '¡Has ganado!' : `Gana ${lider?.nombre ?? 'nadie'}`;
    texto = jugado ? 'Reto terminado.' : 'Se acabó el plazo. Constas como no presentado.';
  } else if (cuando !== 'vale') texto = DE_OTRA[cuando];
  else if (!jugado && r.marcas.length >= MAX_PERSONAS) texto = `Este reto ya está completo: caben ${MAX_PERSONAS} personas.`;

  hoja(volver(),
    h('h1', { className: 'titulo' }, titulo),
    h('p', {}, texto),
    tabla(r),
    puedo && boton('Aceptar el reto', 'principal', () => previa(juego, { tipo: 'reto', reto: r })),
    vivo && jugado && compartir(r, juego),
  );
}

function compartir(r: Reto, juego: Minijuego): HTMLElement {
  const mia = r.marcas.find(m => m.id === yo.id)!;
  const enlace = aEnlace(r, location.origin + location.pathname);
  const texto = r.marcas.length > 1
    ? `Voy ${puestoDe(r.marcas, mia.puntos)}.º con ${mia.puntos} puntos en ${juego.nombre}. Así está el reto: ${enlace}`
    : `He hecho ${mia.puntos} puntos en ${juego.nombre}. A que no me superas: ${enlace}`;
  const otro = async () => {
    try {
      if (navigator.share) await navigator.share({ text: texto });
      else {
        await navigator.clipboard.writeText(texto);
        avisar('Enlace copiado.');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') avisar('No se ha podido compartir. Prueba con WhatsApp.');
    }
  };
  return h('div', { className: 'acciones' },
    h('a', { className: 'boton whatsapp', href: `https://wa.me/?text=${encodeURIComponent(texto)}`, target: '_blank', rel: 'noopener' },
      r.marcas.length > 1 ? 'Enviar cómo va por WhatsApp' : 'Retar por WhatsApp'),
    boton('Compartir de otra forma', 'suave', () => void otro()),
    h('p', { className: 'nota' }, 'De momento cada resultado viaja en su enlace: quien juegue tiene que devolvértelo para que lo veas aquí.'));
}

function previa(juego: Minijuego, modo: Modo): void {
  const conNombre = modo.tipo === 'nuevo' || modo.tipo === 'reto';
  const marca = modo.tipo === 'reto' ? mejorDe(modo.reto.marcas) : undefined;
  const pedirNombre = conNombre && !yo.nombre;
  const mudo = juego.categoria === 'Oído' && !sonidoActivo();
  const empezar = botonJugar(mudo ? 'Poner el sonido y empezar' : 'Empezar', juego, modo);
  empezar.disabled = pedirNombre;
  // Se adelanta la carga mientras se leen las instrucciones. Si falla, se reintenta al empezar.
  juego.preparar?.().catch(() => {});
  hoja(volver(),
    h('h1', { className: 'titulo' }, juego.nombre),
    marca && h('p', { className: 'marca' }, `A batir: ${marca.puntos} de ${marca.nombre}`),
    h('ul', { className: 'instrucciones' }, ...juego.instrucciones.map(t => h('li', {}, t))),
    h('p', {}, modo.tipo === 'practica' ? 'Es práctica: no cuenta para nada y puedes repetir.' : 'Un solo intento. Si sales a mitad, cuenta lo que lleves.'),
    mudo && h('p', {}, 'Tienes el sonido quitado y este juego va de oído: al empezar se pone.'),
    pedirNombre && campoNombre(() => { empezar.disabled = !yo.nombre; }),
    empezar,
  );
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
  let reto: Reto | null = null;
  let semilla = semillaNueva();
  if (modo.tipo === 'dia') {
    clave = `dia:${modo.dia}:${juego.id}:${juego.version}`;
    semilla = semillaDe(`${modo.dia}:${juego.id}:${juego.version}`);
  } else if (modo.tipo === 'nuevo') {
    reto = { id: idNuevo(), juego: juego.id, version: juego.version, semilla, creado: Date.now(), marcas: [] };
  } else if (modo.tipo === 'reto') {
    reto = modo.reto;
    semilla = reto.semilla;
  }
  if (reto) clave = `reto:${reto.id}`;
  if (clave) {
    if (intentoHecho(clave) !== null) return inicio();
    apuntarIntento(clave, 0);
  }
  if (reto) guardar('retos', [reto, ...misRetos().filter(x => x.id !== reto.id)].slice(0, 40));

  let llevo = 0;
  const acabar = (puntos: number) => {
    if (clave) apuntarIntento(clave, puntos);
    resultado(juego, modo, puntos, reto && guardarReto(reto));
  };
  const caja = h('div', { className: 'caja' });
  const salir = () => {
    partida.cerrar();
    if (clave) acabar(llevo);
    else inicio();
  };
  // Dentro de la partida: si se acaba con la pregunta abierta, se va con ella.
  const pierdes = h('p');
  const pregunta = h('dialog', { className: 'pregunta', autofocus: true, tabIndex: -1 },
    h('h2', {}, '¿Lo dejas?'), pierdes,
    boton('Seguir jugando', 'principal', () => pregunta.close()),
    boton('Salir del reto', 'suave', salir));
  const contar = () => { pierdes.textContent = `Si sales ahora, tu resultado se queda en ${llevo} ${llevo === 1 ? 'punto' : 'puntos'}.`; };
  contar();
  app.replaceChildren(h('div', { className: 'partida' },
    h('div', { className: 'salir' }, h('button', {
      type: 'button', className: 'volver', onclick: () => { if (clave) pregunta.showModal(); else salir(); },
    }, 'Salir')),
    caja, pregunta));
  const partida = juego.jugar(caja, {
    semilla,
    marca: reto ? mejorDe(reto.marcas) : undefined,
    alAvanzar: r => {
      llevo = r.puntos;
      contar();
      if (clave) apuntarIntento(clave, r.puntos);
    },
    alTerminar: r => acabar(r.puntos),
  });
}

function comentario(parte: number): string {
  if (parte >= 0.75) return 'Una barbaridad. Tira de la cadena y sal a saludar.';
  if (parte >= 0.5) return 'Muy decente para estar sentado donde estás.';
  if (parte >= 0.25) return 'Ni bien ni mal, sino todo lo contrario.';
  return 'Menos mal que no hay testigos.';
}

function resultado(juego: Minijuego, modo: Modo, puntos: number, reto: Reto | null): void {
  const claveMejor = `mejor:${juego.id}:${juego.version}`;
  const mejor = Math.max(puntos, leer(claveMejor, 0));
  guardar(claveMejor, mejor);
  const rival = modo.tipo === 'reto' ? mejorDe(modo.reto.marcas) : undefined;
  let titulo = juego.nombre;
  if (rival) titulo = puntos > rival.puntos ? `¡Superas a ${rival.nombre}!` : puntos === rival.puntos ? 'Empate' : `${rival.nombre} sigue por delante`;
  const parte = puntos / juego.puntosMaximos;
  hoja(juego.id === 'barrigon' && mascota(parte),
    h('h1', { className: 'titulo' }, titulo),
    h('p', { className: 'puntos' }, String(puntos), h('small', {}, puntos === 1 ? 'punto' : 'puntos')),
    h('p', {}, comentario(parte)),
    modo.tipo === 'dia' && h('p', { className: 'nota' }, 'El ranking general llegará cuando conectemos el servidor. Tu resultado de hoy queda guardado en este móvil.'),
    modo.tipo === 'practica' && h('p', {}, `Tu mejor marca: ${mejor}`),
    reto && reto.marcas.length > 1 && tabla(reto),
    reto && !vencido(reto) && compartir(reto, juego),
    modo.tipo === 'practica' && botonJugar('Otra vez', juego, modo),
    modo.tipo !== 'nuevo' && modo.tipo !== 'reto' && boton('Retar a alguien', 'amarillo', () => previa(juego, { tipo: 'nuevo' })),
    boton('Volver al inicio', 'suave', inicio),
  );
}

// ---------- Instalación y versiones ----------

function avisoInstalar(): HTMLElement | null {
  const instalada = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
  if (instalada || !/iPhone|iPad/.test(navigator.userAgent) || leer('sin-aviso-instalar', false)) return null;
  const caja = h('section', { className: 'instalar' },
    h('p', {}, 'Para tenerlo como una app: en Safari, pulsa Compartir y después «Añadir a pantalla de inicio».'),
    boton('Entendido', 'suave', () => { guardar('sin-aviso-instalar', true); caja.remove(); }));
  return caja;
}

/** En la portada, sin nada a medio escribir, se actualiza sola: una vez por versión, por si la página aún llega vieja. En lo demás sale un botón. */
async function buscarVersion(): Promise<void> {
  if (!import.meta.env.PROD) return;
  try {
    const { version } = await (await fetch('./version.json', { cache: 'no-store' })).json() as { version: string };
    if (version === __VERSION__) return;
    if (document.querySelector('.cabecera') && !document.querySelector('input:focus, .pegar input:not(:placeholder-shown)') && leer('recargada', '') !== version) {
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
