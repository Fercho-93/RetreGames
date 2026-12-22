import { DISPAROS, INCLINACION_MAXIMA, INCLINACION_MINIMA, TIROS_POR_TANDA, type Impacto, type Tanda } from './reglas.ts';

type Atributos = Record<string, string | number>;

function e(clase: string, texto = '', ...hijos: Node[]): HTMLElement {
  const d = document.createElement('div');
  d.className = clase;
  if (texto) d.textContent = texto;
  d.append(...hijos);
  return d;
}
function s(etiqueta: string, atributos: Atributos, ...hijos: Node[]): SVGElement {
  const o = document.createElementNS('http://www.w3.org/2000/svg', etiqueta);
  for (const [k, v] of Object.entries(atributos)) o.setAttribute(k, String(v));
  o.append(...hijos);
  return o;
}

const decimal = (n: number) => n.toFixed(1).replace('.', ',');

// Esfera del inclinómetro: el centro es la mano del arco.
const CX = 14, CY = 78, R = 72;
const enArco = (grados: number, r: number) => {
  const a = (grados * Math.PI) / 180;
  return [CX + Math.cos(a) * r, CY - Math.sin(a) * r] as const;
};

/** Instrumentos sobre la escena. Los números los pone la partida; las transiciones, la hoja de estilos. */
export class Panel {
  readonly raiz = e('panel');
  /** Zona de la barra de fuerza, para saber si se toca. */
  readonly fuerza = e('fuerza');
  private tiempo = e('tiempo');
  private total = e('total', '0');
  private marcas = Array.from({ length: DISPAROS }, () => e('tiro'));
  private datos = e('datos');
  private distancia = e('metros');
  private flecha = s('g', {}, s('path', { d: 'M0 -15 L9 -3 L3.5 -3 L3.5 14 L-3.5 14 L-3.5 -3 L-9 -3 Z' }));
  private viento = e('ms');
  private lleno = e('lleno');
  private pomo = e('pomo');
  private antesFuerza = e('antes');
  private porciento = e('porciento');
  private aguja = s('line', { x1: CX, y1: CY, x2: CX + R - 6, y2: CY, class: 'aguja' });
  private antesAngulo = s('path', { d: `M${CX + R + 3} ${CY} l9 -5 v10 z`, class: 'antes' });
  private grados = e('grados');
  private lado = e('lado');
  private globo = e('globo');
  private rotulo = e('rotulo');
  private cartel = e('cartel');
  private pista = e('pista');
  private ayuda = e('ayuda', '', e('mano'));

  constructor(caja: HTMLElement, marca?: { puntos: number }) {
    const grupos = [0, 1, 2].map(i => e('grupo', '', ...this.marcas.slice(i * TIROS_POR_TANDA, (i + 1) * TIROS_POR_TANDA)));
    const centro = e('centro', '', this.total, e('marcas', '', ...grupos));
    if (marca) centro.append(e('batir', `A batir: ${marca.puntos}`));
    const rosa = s('svg', { viewBox: '-20 -20 40 40', class: 'rosa' }, s('circle', { r: 18.5 }), this.flecha);
    this.datos.append(this.distancia, e('viento', '', rosa, this.viento));

    const carril = e('carril', '', this.lleno, this.antesFuerza, this.pomo);
    this.fuerza.append(e('titulillo', 'Fuerza'), carril, this.porciento);

    const [x1, y1] = enArco(INCLINACION_MINIMA, R), [x2, y2] = enArco(INCLINACION_MAXIMA, R);
    const esfera = s('svg', { viewBox: '0 10 104 86', class: 'esfera' },
      s('path', { d: `M${CX} ${CY} L${x1} ${y1} A${R} ${R} 0 0 0 ${x2} ${y2} Z`, class: 'sector' }));
    for (let g = INCLINACION_MINIMA; g <= INCLINACION_MAXIMA; g += 5) {
      const largo = g % 15 ? 5 : 11, [a, b] = enArco(g, R), [c, d] = enArco(g, R - largo);
      esfera.append(s('line', { x1: a, y1: b, x2: c, y2: d, class: g % 15 ? 'raya' : 'raya gorda' }));
    }
    esfera.append(this.antesAngulo, this.aguja, s('circle', { cx: CX, cy: CY, r: 5, class: 'eje' }));
    const angulo = e('angulo', '', esfera as unknown as HTMLElement, e('lecturas', '', this.grados, this.lado));

    this.raiz.append(this.tiempo, centro, this.datos, this.fuerza, angulo, this.globo, this.rotulo, this.cartel, this.pista, this.ayuda);
    caja.append(this.raiz);
  }

  /** Los mandos se apartan mientras la flecha vuela. */
  apuntando(si: boolean): void { this.raiz.classList.toggle('mirando', !si); }

  ponerTanda({ distancia, viento }: Tanda): void {
    const m = Math.hypot(viento.x, viento.z);
    this.distancia.textContent = `${decimal(distancia)} m`;
    this.viento.textContent = m ? `${decimal(m)} m/s` : 'Sin viento';
    this.datos.classList.toggle('calma', !m);
    // Hacia arriba es hacia el blanco.
    this.flecha.setAttribute('transform', `rotate(${(Math.atan2(viento.x, viento.z) * 180) / Math.PI})`);
  }

  ponerTiros(turno: number, impactos: Impacto[], puntos: number): void {
    this.marcas.forEach((m, i) => {
      const h = impactos[i];
      m.className = `tiro${h ? (h.tipo === 'ombligo' ? ' pleno' : h.puntos ? ' dado' : ' nada') : i === turno ? ' toca' : ''}`;
    });
    if (this.total.textContent === String(puntos)) return;
    this.total.textContent = String(puntos);
    this.total.classList.remove('sube');
    void this.total.offsetWidth;
    this.total.classList.add('sube');
  }

  ponerTiempo(queda: number): void {
    this.tiempo.style.transform = `scaleX(${queda})`;
    this.tiempo.classList.toggle('poco', queda < 0.3);
  }

  ponerFuerza(tension: number, anterior: number | null): void {
    this.lleno.style.transform = `scaleY(${tension})`;
    this.pomo.style.top = `${tension * 100}%`;
    this.porciento.textContent = `${Math.round(tension * 100)} %`;
    this.fuerza.classList.toggle('tiembla', tension > 0.8);
    this.antesFuerza.hidden = anterior === null;
    if (anterior !== null) this.antesFuerza.style.top = `${anterior * 100}%`;
  }

  ponerAngulo(inclinacion: number, giro: number, anterior: number | null): void {
    this.aguja.setAttribute('transform', `rotate(${-inclinacion} ${CX} ${CY})`);
    this.antesAngulo.style.display = anterior === null ? 'none' : '';
    if (anterior !== null) this.antesAngulo.setAttribute('transform', `rotate(${-anterior} ${CX} ${CY})`);
    this.grados.textContent = `${decimal(inclinacion)}°`;
    this.lado.textContent = Math.abs(giro) < 0.05 ? 'Al centro' : `${decimal(Math.abs(giro))}° ${giro > 0 ? 'der.' : 'izq.'}`;
  }

  /** Bocadillo con el pico en ese punto de la pantalla. */
  ponerGlobo(texto: string | null, en: { x: number; y: number } | null = null): void {
    if (texto && this.globo.textContent !== texto) this.globo.textContent = texto;
    this.globo.classList.toggle('fuera', !!texto && !!en);
    if (!en) return;
    const { offsetWidth: w, offsetHeight: h } = this.globo, W = this.raiz.clientWidth;
    const x = Math.max(w / 2 + 12, Math.min(W - w / 2 - 12, en.x)), y = Math.max(h + 128, en.y);
    this.globo.style.translate = `${x - w / 2}px ${y - h}px`;
    this.globo.style.setProperty('--pico', `${Math.max(18, Math.min(w - 18, en.x - x + w / 2))}px`);
  }

  ponerRotulo(texto: string | null, clase = ''): void {
    if (texto) this.rotulo.textContent = texto;
    this.rotulo.className = `rotulo ${clase}${texto ? ' fuera' : ''}`;
  }

  ponerCartel(titulo: string | null, texto = ''): void {
    if (titulo) this.cartel.replaceChildren(e('', titulo), e('', texto));
    this.cartel.classList.toggle('fuera', !!titulo);
  }

  ponerPista(texto: string | null, conMano = false): void {
    if (texto) this.pista.textContent = texto;
    this.pista.classList.toggle('fuera', !!texto);
    this.ayuda.classList.toggle('fuera', conMano);
  }
}
