import type { Barrigon } from './barrigon.ts';
import { ILUSTRACION } from './reglas.ts';

// Pinta el cuadro (paisaje y barrigón) con WebGL para poder moverlo como si estuviera vivo.

const ANCHO = 720, ALTO = 1280, HORIZONTE = 520;
/** Altura de los ojos con la que está pintado el paisaje, y distancia de la cámara al arco. */
const OJO = 1.87;
export const ATRAS = 0.8;

export interface Vista {
  w: number; h: number; horizonte: number;
  /** Puntos de pantalla por punto de la ilustración, y dónde cae su esquina. */
  s: number; x0: number; y0: number;
  /** Altura de los ojos: sube y baja con el arco. */
  ojo: number;
  /** Puntos de pantalla por metro a esa distancia. */
  escala: (z: number) => number;
  /** De metros a pantalla. */
  P: (p: { x: number; y: number; z: number }) => [number, number];
}

export function encuadrar(w: number, h: number): Vista {
  // El ombligo va centrado, así que manda el lado más corto.
  const s = Math.max(w / 2 / (ANCHO - ILUSTRACION.x), h / ALTO), y0 = (h - ALTO * s) * 0.4, horizonte = y0 + HORIZONTE * s;
  const a = ILUSTRACION.metro * (8 + ATRAS) * s, escala = (z: number) => a / Math.max(0.08, z + ATRAS);
  const v: Vista = { w, h, horizonte, s, x0: w / 2 - ILUSTRACION.x * s, y0, ojo: OJO, escala, P: p => { const e = escala(p.z); return [w / 2 + p.x * e, horizonte + (v.ojo - p.y) * e]; } };
  return v;
}

/** Acercamiento: el punto `de` se lleva a `a` y todo crece `k` veces. */
export interface Zoom { de: [number, number]; a: [number, number]; k: number }
/** `soplo` avanza con el viento; `fuerza` es cuánto mueve. */
export interface Aire { t: number; soplo: number; fuerza: number }

const V_FONDO = `#version 300 es
in vec2 a; uniform vec2 pantalla, esquina; uniform vec4 foco; uniform float k, s; out vec2 v;
void main() { gl_Position = vec4(a, 0., 1.); vec2 q = (a * vec2(.5, -.5) + .5) * pantalla; v = ((q - foco.zw) / k + foco.xy - esquina) / s; }`;

const F_FONDO = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D paisaje, mascara; uniform float t, soplo, fuerza, agacha; uniform vec3 pie;
float azar(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f);
  return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 T = vec2(${ANCHO}., ${ALTO}.), w = v;
  // Con los ojos más bajos el prado se ve más plano. A los pies se deja quieto, para no salirse del cuadro.
  float bajo = max(v.y - ${HORIZONTE}., 0.);
  w.y += bajo * (agacha - 1.) * (1. - smoothstep(250., 760., bajo));
  vec3 m = texture(mascara, w / T).rgb;
  // Hierba: rachas que cruzan el prado, más anchas cuanto más cerca.
  float hondo = 330. / max(w.y - ${HORIZONTE}., 12.);
  vec2 prado = vec2((v.x - 373.) * hondo * .006, hondo * 3.);
  float racha = ruido(vec2(prado.x * .8 - soplo * .8, prado.y * .7)), dentro = m.r * fuerza;
  vec2 q = w;
  q.x += dentro * (3.2 * sin(v.x * .037 + v.y * .013 - soplo * 2.3) * (.4 + racha) + 7. * (racha - .5));
  q.y += dentro * 1.6 * sin(v.x * .051 - soplo * 2.9);
  // Copas y nubes.
  q += m.g * fuerza * vec2(1.7 * sin(v.x * .06 + v.y * .045 + t * 1.9), 1.1 * sin(v.x * .05 - v.y * .06 + t * 1.5));
  q += m.b * vec2(9. * sin(t * .045) + 2.2 * sin(v.y * .014 + t * .2), 1.8 * sin(v.x * .011 + t * .16));
  vec3 c = texture(paisaje, q / T).rgb;
  c *= 1. + m.r * .16 * min(fuerza, 1.6) * (racha - .45);
  // Sombras de nube paseando.
  float suelo = smoothstep(555., 660., w.y);
  c *= mix(vec3(1.), vec3(.74, .82, .86), .75 * suelo * smoothstep(.52, .74, ruido(vec2(prado.x * .35 - t * .05, prado.y * .22 + 7.))));
  // Sombra del barrigón: pegada a los pies y alargada hacia la derecha. La hierba rompe el borde.
  vec2 d = (v - pie.xy) / pie.z;
  float tosco = (dot(c, vec3(.33)) - .45) * .9;
  float larga = length((d - vec2(150. + d.y * 1.2, -20.)) / vec2(185., 25.)), pies = min(length((d - vec2(-140., 1.)) / vec2(52., 9.)), length((d - vec2(34., -10.)) / vec2(46., 9.)));
  c *= mix(vec3(1.), vec3(.50, .60, .58), max(1. - smoothstep(.72, 1.05, larga + tosco), .8 * (1. - smoothstep(.5, 1.1, pies + tosco * .5))));
  o = vec4(c, 1.);
}`;

const V_CUERPO = `#version 300 es
in vec2 a, uv; uniform vec2 pantalla, pie; uniform vec4 foco; uniform float k, e; out vec2 u;
void main() { u = uv; vec2 q = foco.zw + (pie + a * vec2(e, -e) - foco.xy) * k; gl_Position = vec4(q / pantalla * vec2(2., -2.) + vec2(-1., 1.), 0., 1.); }`;

const F_CUERPO = `#version 300 es
precision highp float;
in vec2 u; out vec4 o; uniform sampler2D cuerpo, gestos; uniform vec4 caras;
void main() {
  o = texture(cuerpo, u);
  // Las cuatro caras van en fila y cada una cubre el mismo cuadro de la cabeza.
  vec2 f = (u * vec2(369., 569.) + vec2(168., 308.) - vec2(310., 335.)) / 100.;
  vec2 dx = dFdx(f) * vec2(.25, 1.), dy = dFdy(f) * vec2(.25, 1.);
  if (f.x > .01 && f.x < .99 && f.y > .01 && f.y < .99) for (int i = 0; i < 4; i++) {
    vec4 g = textureGrad(gestos, vec2((f.x + float(i)) * .25, f.y), dx, dy) * caras[i];
    o = o * (1. - g.a) + g;
  }
}`;

type Programa = { p: WebGLProgram; u: (nombre: string) => WebGLUniformLocation | null };

export class Pintor {
  private readonly lienzo: HTMLCanvasElement;
  private readonly gordo: Barrigon;
  private readonly laminas: HTMLImageElement[];
  private readonly gl: WebGL2RenderingContext;
  private fondo!: Programa;
  private cuerpo!: Programa;
  private cuadro!: WebGLVertexArrayObject;
  private malla!: WebGLVertexArrayObject;
  private vertices!: WebGLBuffer;

  constructor(lienzo: HTMLCanvasElement, gordo: Barrigon, laminas: HTMLImageElement[]) {
    this.lienzo = lienzo;
    this.gordo = gordo;
    this.laminas = laminas;
    const gl = lienzo.getContext('webgl2', { alpha: false, antialias: false });
    if (!gl) throw new Error('Este navegador no tiene WebGL 2');
    this.gl = gl;
    this.preparar();
    // El iPhone puede vaciar la memoria gráfica si la app pasa un rato en segundo plano: hasta que vuelva, el cuadro quieto.
    lienzo.addEventListener('webglcontextlost', e => { e.preventDefault(); lienzo.style.visibility = 'hidden'; });
    lienzo.addEventListener('webglcontextrestored', () => { this.preparar(); lienzo.style.visibility = ''; });
  }

  private programa(vertice: string, fragmento: string): Programa {
    const { gl } = this, p = gl.createProgram()!;
    for (const [tipo, texto] of [[gl.VERTEX_SHADER, vertice], [gl.FRAGMENT_SHADER, fragmento]] as const) {
      const s = gl.createShader(tipo)!;
      gl.shaderSource(s, texto);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? '');
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    const sitios = new Map<string, WebGLUniformLocation | null>();
    return { p, u: n => { if (!sitios.has(n)) sitios.set(n, gl.getUniformLocation(p, n)); return sitios.get(n)!; } };
  }

  private atributo(p: WebGLProgram, nombre: string, datos: Float32Array<ArrayBuffer> | Float32Array, uso: number): WebGLBuffer {
    const { gl } = this, b = gl.createBuffer()!, sitio = gl.getAttribLocation(p, nombre);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, datos, uso);
    gl.enableVertexAttribArray(sitio);
    gl.vertexAttribPointer(sitio, 2, gl.FLOAT, false, 0, 0);
    return b;
  }

  private preparar(): void {
    const { gl, gordo } = this;
    this.fondo = this.programa(V_FONDO, F_FONDO);
    this.cuerpo = this.programa(V_CUERPO, F_CUERPO);
    this.cuadro = gl.createVertexArray()!;
    gl.bindVertexArray(this.cuadro);
    this.atributo(this.fondo.p, 'a', new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.malla = gl.createVertexArray()!;
    gl.bindVertexArray(this.malla);
    this.atributo(this.cuerpo.p, 'uv', gordo.uv, gl.STATIC_DRAW);
    this.vertices = this.atributo(this.cuerpo.p, 'a', gordo.vertices, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, gordo.indices, gl.STATIC_DRAW);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    this.laminas.forEach((lamina, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, lamina);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    });
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  pintar(vista: Vista, { de, a, k }: Zoom, lejos: number, aire: Aire): void {
    const { gl, gordo } = this;
    if (gl.isContextLost()) return;
    const pie = vista.P({ x: 0, y: 0, z: lejos }), e = vista.escala(lejos);
    gl.viewport(0, 0, this.lienzo.width, this.lienzo.height);
    const comun = ({ p, u }: Programa) => {
      gl.useProgram(p);
      gl.uniform2f(u('pantalla'), vista.w, vista.h);
      gl.uniform4f(u('foco'), ...de, ...a);
      gl.uniform1f(u('k'), k);
      return u;
    };

    gl.disable(gl.BLEND);
    let u = comun(this.fondo);
    gl.uniform2f(u('esquina'), vista.x0, vista.y0);
    gl.uniform1f(u('s'), vista.s);
    gl.uniform1i(u('paisaje'), 0);
    gl.uniform1i(u('mascara'), 1);
    gl.uniform1f(u('t'), aire.t);
    gl.uniform1f(u('soplo'), aire.soplo);
    gl.uniform1f(u('fuerza'), aire.fuerza);
    gl.uniform1f(u('agacha'), OJO / vista.ojo);
    gl.uniform3f(u('pie'), (pie[0] - vista.x0) / vista.s, (pie[1] - vista.y0) / vista.s, e / vista.s / ILUSTRACION.metro);
    gl.bindVertexArray(this.cuadro);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND);
    u = comun(this.cuerpo);
    gl.uniform2f(u('pie'), ...pie);
    gl.uniform1f(u('e'), e);
    gl.uniform1i(u('cuerpo'), 2);
    gl.uniform1i(u('gestos'), 3);
    gl.uniform4fv(u('caras'), gordo.caras);
    gl.bindVertexArray(this.malla);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vertices);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, gordo.vertices);
    gl.drawElements(gl.TRIANGLES, gordo.indices.length, gl.UNSIGNED_SHORT, 0);
  }
}
