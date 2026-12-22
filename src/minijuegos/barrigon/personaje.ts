import * as THREE from 'three';
import { HUESOS, cabeza, elipse, piel, tubo, unir, type Forma } from './cuerpo.ts';
import { V, mallar, retocar } from './malla.ts';
import { BARRIGA_ALTO, OMBLIGO, RADIO_DIANA, type Punto } from './reglas.ts';

export type Gesto = 'normal' | 'susto' | 'dolor' | 'risa' | 'orgullo';

const suave = (a: number, b: number, x: number) => {
  const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const quitar = (a: number, b: number, k: number) => -unir(-a, b, k);
const cortar = (a: number, b: number, k: number) => -unir(-a, -b, k);
/** Muelle amortiguado: `frecuencia` en Hz y `freno` 1 si no se pasa de largo. */
class Muelle {
  x = 0;
  v = 0;
  private w: number;
  private freno: number;
  constructor(frecuencia: number, freno: number) { this.w = frecuencia * Math.PI * 2; this.freno = freno; }
  seguir(meta: number, dt: number): number {
    for (let t = dt; t > 0; t -= 1 / 240) {
      const h = Math.min(t, 1 / 240);
      this.v += ((meta - this.x) * this.w * this.w - 2 * this.freno * this.w * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

// ---------- Formas (ejes de las reglas: la cara mira a -z) ----------

const cuerpo: Forma = (x, y, z) => {
  let d = piel(x, y, z);
  const s = Math.abs(x);
  if (y > 0.6) {
    d = unir(d, elipse(x, y - 0.875, z + 0.215, 0.05, 0.045, 0.055), 0.03);
    d = unir(d, elipse(s - 0.03, y - 0.862, z + 0.2, 0.03, 0.027, 0.035), 0.02);
    let oreja = elipse(s - 0.205, y - 0.895, z - 0.03, 0.03, 0.06, 0.04);
    oreja = quitar(oreja, elipse(s - 0.232, y - 0.9, z - 0.012, 0.016, 0.034, 0.02), 0.012);
    d = unir(d, oreja, 0.018);
    d = quitar(d, elipse(s - 0.072, y - 0.945, z + 0.195, 0.05, 0.04, 0.035), 0.03);
  }
  // El ombligo y el pliegue de debajo de la barriga.
  if (z < 0) d = quitar(d, elipse(x, y, z + 0.56, 0.036, 0.046, 0.075), 0.035);
  // Dedos: cuatro surcos y el pulgar.
  if (s > 0.7 && y < -0.08) {
    d = unir(d, tubo(s, y, z, { x: 0.79, y: -0.13, z: -0.05 }, { x: 0.765, y: -0.2, z: -0.115 }, 0.026, 0.02), 0.015);
    for (const [k, l] of [[-0.052, -0.3], [-0.018, -0.325], [0.016, -0.32], [0.048, -0.3]] as const) {
      d = unir(d, tubo(s, y, z, { x: 0.812, y: -0.21, z: -0.03 + k }, { x: 0.8, y: l, z: -0.05 + k * 1.15 }, 0.023, 0.018), 0.012);
    }
  }
  return d;
};

const BORDE_GORRO = (z: number) => 0.985 - 0.38 * (z - 0.01);
const gorro: Forma = (x, y, z) => {
  const limite = BORDE_GORRO(z), g = Math.atan2(x, z);
  const rizo = Math.sin(g * 26), alto = y - limite;
  const tela = Math.max(elipse(x, y - 0.945, z - 0.012, 0.222, 0.215, 0.232) + Math.sin(g * 13) * 0.004 * Math.exp(-alto * 14), -alto);
  const r = Math.sqrt(x * x + (z - 0.012) ** 2), aro = 0.206 + 0.012 * Math.cos(2 * g);
  return unir(tela, Math.sqrt((r - aro) ** 2 + (alto * 0.7) ** 2) - 0.017 - rizo * 0.005, 0.015) * 0.8;
};

const banador: Forma = (x, y, z) => {
  const s = Math.abs(x);
  // Las perneras cuelgan sueltas, un poco separadas del muslo.
  let d = unir(piel(x, y, z) - 0.02, tubo(s, y, z, { x: 0.2, y: -0.45, z: 0.1 }, { x: 0.225, y: -0.68, z: 0.08 }, 0.18, 0.165), 0.05);
  d = cortar(cortar(d, y + 0.3 - 0.22 * z, 0.03), -0.665 - y, 0.02);
  return d * 0.9;
};

const chancla: Forma = (x, y, z) => {
  const s = x - 0.215;
  const suela = Math.max(elipse(s, y + 0.965, z - 0.02, 0.085, 0.09, 0.165), y + 0.955, -0.998 - y);
  let pala = elipse(s, y + 0.945, z + 0.045, 0.085, 0.075, 0.1);
  pala = Math.max(pala, z - 0.02, -0.99 - y);
  const pompon = Math.sqrt(s * s + (y + 0.862) ** 2 + (z + 0.06) ** 2) - 0.034 - 0.006 * Math.sin(s * 260) * Math.sin(y * 260) * Math.sin(z * 260);
  return Math.min(unir(suela, pala, 0.01), pompon) * 0.8;
};

/** Profundidad de la cara en ese punto, para colocar cosas encima. */
function delante(forma: Forma, x: number, y: number): number {
  let z = -0.8;
  for (let i = 0; i < 60; i++) z += forma(x, y, z) * 0.7;
  return z;
}

const bigote: Forma = (() => {
  const puntos = ([[0.012, 0.842], [0.07, 0.825], [0.125, 0.822], [0.165, 0.85]] as const).map(([x, y], i) =>
    ({ x, y, z: delante(cuerpo, Math.min(x, 0.13), y) - [0.012, 0.012, 0.006, -0.022][i]! }));
  const gordo = [0.026, 0.031, 0.021, 0.005];
  return (x, y, z) => {
    const s = Math.abs(x);
    let d = 1;
    for (let i = 0; i < 3; i++) d = unir(d, tubo(s, y, z, puntos[i]!, puntos[i + 1]!, gordo[i]!, gordo[i + 1]!), 0.012);
    return d + 0.0014 * Math.sin((y + s * 0.35) * 420);
  };
})();

// ---------- Carne: ondas y temblor, calculados igual en el móvil y en la tarjeta gráfica ----------

const GOLPES = 3;
const NUMERO_ONDA = 24, FRECUENCIA_ONDA = 44, FRENO_ONDA = 3.1;

const FLAN = /* glsl */`
  attribute float blando;
  uniform vec4 golpes[${GOLPES}];
  uniform vec2 fuerzaGolpe[${GOLPES}];
  uniform vec3 balanceo;
  vec4 onda(vec3 p, vec3 n) {
    float h = 0.; vec3 g = vec3(0.);
    for (int i = 0; i < ${GOLPES}; i++) {
      float t = golpes[i].w; if (t < 0.) continue;
      vec3 v = p - golpes[i].xyz; float r = length(v) + 1e-4;
      float a = fuerzaGolpe[i].x * exp(-r * 2.4 - t * ${FRENO_ONDA.toFixed(2)}) * smoothstep(0., .12, t * ${(FRECUENCIA_ONDA / NUMERO_ONDA).toFixed(3)} - r + .06);
      float f = r * ${NUMERO_ONDA.toFixed(1)} - t * ${FRECUENCIA_ONDA.toFixed(1)};
      float hoyo = fuerzaGolpe[i].y * exp(-r * r / .0085);
      h += a * sin(f) - hoyo;
      vec3 d = v / r; d -= n * dot(d, n);
      g += d * (a * (cos(f) * ${NUMERO_ONDA.toFixed(1)} - sin(f) * 2.4) + hoyo * 2. * r / .0085);
    }
    return vec4(g, h);
  }`;

interface Golpe { p: THREE.Vector3; t: number; fuerza: number; hondo: number }

// ---------- Personaje ----------

const NOMBRES = ['tronco', 'cabeza', 'brazoD', 'antebrazoD', 'manoD', 'brazoI', 'antebrazoI', 'manoI', 'musloD', 'piernaD', 'pieD', 'musloI', 'piernaI', 'pieI'] as const;
type Hueso = (typeof NOMBRES)[number];

/** Cuánto pertenece cada punto a cada hueso, por cercanía. Devuelve los cuatro que más pesan. */
function pesos(g: THREE.BufferGeometry): void {
  const p = g.attributes.position as THREE.BufferAttribute, n = p.count;
  const indices = new Uint16Array(n * 4), peso = new Float32Array(n * 4), blando = new Float32Array(n);
  const { hombro, codo, muneca, cadera, rodilla, tobillo } = HUESOS;
  const mano = { x: 0.8, y: -0.3, z: -0.05 }, punta = { x: 0.215, y: -0.97, z: -0.1 };
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = -p.getZ(i), s = Math.abs(x), l = x >= 0 ? 0 : 3;
    let tronco = Math.sqrt(x * x + y * y + z * z) - 0.545;
    tronco = Math.min(tronco, elipse(x, y - 0.42, z - 0.12, 0.4, 0.26, 0.27), elipse(x, y + 0.42, z - 0.1, 0.42, 0.22, 0.31));
    const d: [number, number][] = [
      [0, tronco],
      [1, y > 0.55 ? cabeza(x, y, z) + 0.12 * (1 - suave(0.62, 0.76, y)) : 9],
      [2 + l, tubo(s, y, z, hombro, codo, 0.115, 0.085) + 0.1 * (1 - suave(0.33, 0.45, s))],
      [3 + l, tubo(s, y, z, codo, muneca, 0.082, 0.055)],
      [4 + l, tubo(s, y, z, muneca, mano, 0.05, 0.06)],
      [8 + l, tubo(s, y, z, cadera, rodilla, 0.165, 0.11) + 0.1 * suave(-0.5, -0.36, y)],
      [9 + l, tubo(s, y, z, rodilla, tobillo, 0.1, 0.065)],
      [10 + l, tubo(s, y, z, tobillo, punta, 0.06, 0.08)],
    ];
    const minimo = Math.min(...d.map(q => q[1]));
    const w = d.map(([h, q]) => [h, Math.exp(-(q - minimo) / 0.022)] as const).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = w.reduce((a, b) => a + b[1], 0);
    w.forEach(([h, q], k) => { indices[i * 4 + k] = h; peso[i * 4 + k] = q / total; });
    // La carne de delante y de los lados baila; la espalda, las manos y los pies, no.
    const enTronco = w.reduce((a, [h, q]) => a + (h === 0 ? q / total : 0), 0);
    blando[i] = enTronco * suave(0.35, -0.1, z) * suave(-0.62, -0.42, y) + (1 - enTronco) * 0.12 * suave(-0.6, -0.4, y);
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(peso, 4));
  g.setAttribute('blando', new THREE.BufferAttribute(blando, 1));
}

function crearHuesos(): { raiz: THREE.Bone; h: Record<Hueso, THREE.Bone>; lista: THREE.Bone[] } {
  const h = Object.fromEntries(NOMBRES.map(n => [n, new THREE.Bone()])) as Record<Hueso, THREE.Bone>;
  const lado = (p: Punto, s: number) => V({ ...p, x: p.x * s });
  const colgar = (padre: Hueso, hijo: Hueso, en: THREE.Vector3, desde: THREE.Vector3) => { h[hijo].position.copy(en).sub(desde); h[padre].add(h[hijo]); };
  const cero = new THREE.Vector3();
  colgar('tronco', 'cabeza', V(HUESOS.cuello), cero);
  for (const [l, s] of [['D', 1], ['I', -1]] as const) {
    const q = (p: Punto) => lado(p, s);
    colgar('tronco', `brazo${l}`, q(HUESOS.hombro), cero);
    colgar(`brazo${l}`, `antebrazo${l}`, q(HUESOS.codo), q(HUESOS.hombro));
    colgar(`antebrazo${l}`, `mano${l}`, q(HUESOS.muneca), q(HUESOS.codo));
    colgar('tronco', `muslo${l}`, q(HUESOS.cadera), cero);
    colgar(`muslo${l}`, `pierna${l}`, q(HUESOS.rodilla), q(HUESOS.cadera));
    colgar(`pierna${l}`, `pie${l}`, q(HUESOS.tobillo), q(HUESOS.rodilla));
  }
  return { raiz: h.tronco, h, lista: NOMBRES.map(n => h[n]) };
}

const DIANA = /* glsl */`
  float dR = length(vSitio.xy) / ${RADIO_DIANA.toFixed(3)};
  float borde = fwidth(dR) * 1.2;
  if (vSitio.z > 0. && dR < 1.05) {
    // Pintura de cuerpo: cubre casi todo, con pinceladas y algún roce.
    float brocha = ruido(vec3(atan(vSitio.y, vSitio.x) * 3., dR * 70., 2.)) * .5 + ruido(vSitio * 38.) * .5;
    float canto = dR + (ruido(vSitio * 26.) - .5) * .018;
    float anillo = step(.5, fract(floor(max(0., (canto - ${OMBLIGO.toFixed(2)}) / .215)) * .5 + .25));
    vec3 pintura = mix(vec3(.62, .018, .022), vec3(.86, .82, .74), smoothstep(-borde, borde, anillo - .5));
    if (canto < ${OMBLIGO.toFixed(2)}) pintura = vec3(.95, .55, .03);
    float cubre = (1. - smoothstep(1. - borde, 1. + borde, canto)) * (.86 + .14 * smoothstep(.2, .55, brocha));
    diffuseColor.rgb = mix(diffuseColor.rgb, pintura * vColor.r, cubre * .96);
    pintado = cubre;
  }`;

export class Personaje {
  readonly grupo = new THREE.Group();
  private huesos = crearHuesos();
  private bascula = new THREE.Group();
  private aguja = new THREE.Object3D();
  private ruedas: THREE.Object3D[] = [];
  private ojos: { globo: THREE.Object3D; parpado: THREE.Object3D; abajo: THREE.Object3D; ceja: THREE.Object3D; lado: number }[] = [];
  private boca = new THREE.Group();
  private golpes: Golpe[] = [];
  private uniforms = {
    golpes: { value: Array.from({ length: GOLPES }, () => new THREE.Vector4(0, 0, 0, -1)) },
    fuerzaGolpe: { value: Array.from({ length: GOLPES }, () => new THREE.Vector2()) },
    balanceo: { value: new THREE.Vector3() },
  };
  private carne = [new Muelle(2.5, 0.13), new Muelle(2.9, 0.12), new Muelle(3.4, 0.14)];
  private expresion = {
    parpado: new Muelle(5, 0.8), ceja: new Muelle(5, 0.6), enfado: new Muelle(5, 0.7), boca: new Muelle(6, 0.55), ancho: new Muelle(5, 0.7),
    brazo: new Muelle(2.6, 0.55), codo: new Muelle(3, 0.5), dentro: new Muelle(2.8, 0.6), encoger: new Muelle(3, 0.45), aguja: new Muelle(1.6, 0.12),
    cabezaX: new Muelle(3, 0.6), cabezaY: new Muelle(3, 0.6),
  };
  private antes = { p: new THREE.Vector3(), v: new THREE.Vector3(), listo: false };
  private reloj = 0;
  private parpadeo = 2;

  constructor() {
    const pielMat = retocar(new THREE.MeshPhysicalMaterial({
      color: 0xd98e68, roughness: 0.56, vertexColors: true, clearcoat: 0.14, clearcoatRoughness: 0.45, sheen: 0.35, sheenColor: 0xff8f6b, sheenRoughness: 0.5,
    }), {
      uniforms: this.uniforms,
      comun: '#ifdef USE_SKINNING\n' + FLAN + '\n#endif\n',
      normal: 'vec4 olas = onda(position, objectNormal); objectNormal = normalize(objectNormal - olas.xyz * blando);',
      vertice: 'transformed += (balanceo * (1. + .5 * position.y) + objectNormal * olas.w) * blando;',
      color: /* glsl */`
        float pintado = 0.;
        float mancha = ruido(vSitio * 9.) * .6 + ruido(vSitio * 31.) * .4;
        diffuseColor.rgb *= .9 + .2 * mancha;
        // Más rojo donde hay más sangre: nariz, mofletes, orejas, codos, rodillas y manos.
        float lado = abs(vSitio.x);
        float rojo = exp(-distance(vSitio, vec3(0., .87, .25)) * 17.) * 1.2
          + exp(-distance(vec3(lado, vSitio.yz), vec3(.11, .85, .19)) * 15.) * .8
          + exp(-distance(vec3(lado, vSitio.yz), vec3(.22, .9, -.02)) * 16.) * .8
          + exp(-distance(vec3(lado, vSitio.yz), vec3(.65, .19, -.19)) * 14.) * .6
          + exp(-distance(vec3(lado, vSitio.yz), vec3(.215, -.7, .04)) * 13.) * .6
          + smoothstep(-.08, -.3, vSitio.y) * smoothstep(.7, .8, lado) * .35;
        float pezon = 1. - smoothstep(.024, .03, distance(vec3(lado, vSitio.yz), vec3(.185, .5, .235)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .2, .12) * vColor.r, clamp(rojo * .55 + pezon * .5, 0., .75));
        // Barba de dos días.
        float barba = smoothstep(.87, .8, vSitio.y) * smoothstep(.66, .74, vSitio.y) * smoothstep(-.02, .1, vSitio.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .13, .11), barba * (.2 + .25 * step(.62, ruido(vSitio * 420.))));
        ${DIANA}`,
      brillo: 'roughnessFactor = mix(roughnessFactor + (mancha - .5) * .16, .42, pintado);',
      // La luz atraviesa un poco la piel y sale roja por los bordes y en las sombras.
      luz: /* glsl */`
        float canto2 = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.5);
        outgoingLight += diffuseColor.rgb * vec3(.55, .13, .06) * (canto2 * .8 + .1) * (1. - pintado * .8);`,
    });
    // `blando` y `onda` solo existen en el programa de vértices.
    const compilar = pielMat.onBeforeCompile;
    pielMat.onBeforeCompile = (s, r) => {
      compilar.call(pielMat, s, r);
      s.fragmentShader = s.fragmentShader.replace(FLAN, '');
    };

    const esqueleto = this.esqueletoDe(mallar(cuerpo, [-0.95, -1, -0.62], [0.95, 1.16, 0.62], 0.0155), pielMat);

    const telaMat = retocar(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.8, vertexColors: true, sheen: 0.6, sheenRoughness: 0.6, sheenColor: 0xffe9a0, side: THREE.DoubleSide }), {
      color: /* glsl */`
        vec3 tela = vec3(.93, .52, .02);
        // Estampado de patitos esquemáticos: motas blancas al tresbolillo.
        vec2 q = vec2(atan(vSitio.x, vSitio.z + .1) * .42, vSitio.y) * 11.;
        q.x += step(1., mod(floor(q.y), 2.)) * .5;
        float mota = length(fract(q) - .5);
        tela = mix(vec3(.95, .93, .88), tela, smoothstep(.17, .17 + fwidth(q.y) * 1.5, mota));
        float ribete = smoothstep(-.645, -.65, vSitio.y);
        tela = mix(tela, vec3(.05, .16, .3), ribete);
        diffuseColor.rgb = tela * vColor.r * (.93 + .14 * ruido(vSitio * vec3(300., 300., 300.)));`,
    });
    this.esqueletoDe(mallar(banador, [-0.5, -0.7, -0.5], [0.5, -0.12, 0.5], 0.016), telaMat, esqueleto);

    const chanclaMat = retocar(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.85, vertexColors: true, sheen: 1, sheenColor: 0xff9ac0, sheenRoughness: 0.4 }), {
      color: `diffuseColor.rgb = mix(vec3(.8, .1, .3), vec3(.92, .88, .85), max(smoothstep(-.962, -.966, vSitio.y), smoothstep(-.9, -.89, vSitio.y))) * vColor.r;`,
    });
    const pie = mallar(chancla, [0.1, -1.02, -0.2], [0.33, -0.8, 0.22], 0.011);
    for (const [l, s] of [['D', 1], ['I', -1]] as const) {
      const m = new THREE.Mesh(pie, chanclaMat);
      const t = V({ ...HUESOS.tobillo, x: HUESOS.tobillo.x * s });
      m.scale.x = s;
      m.position.copy(t).negate();
      m.castShadow = m.receiveShadow = true;
      this.huesos.h[`pie${l}`].add(m);
    }
    this.montarCabeza();
    this.montarBascula();
    this.huesos.raiz.position.y = BARRIGA_ALTO;
    this.grupo.add(this.huesos.raiz, this.bascula);
  }

  private esqueletoDe(g: THREE.BufferGeometry, m: THREE.Material, ya?: THREE.Skeleton): THREE.Skeleton {
    pesos(g);
    const malla = new THREE.SkinnedMesh(g, m);
    const esqueleto = ya ?? new THREE.Skeleton(this.huesos.lista);
    malla.castShadow = malla.receiveShadow = true;
    malla.frustumCulled = false;
    if (!ya) { this.huesos.raiz.updateMatrixWorld(true); esqueleto.calculateInverses(); }
    malla.bind(esqueleto, new THREE.Matrix4());
    this.grupo.add(malla);
    return esqueleto;
  }

  private montarCabeza(): void {
    const en = this.huesos.h.cabeza, cero = V(HUESOS.cuello);
    const poner = (o: THREE.Object3D, p?: Punto) => {
      o.position.copy(p ? V(p) : new THREE.Vector3()).sub(cero);
      o.traverse(x => { x.castShadow = x.receiveShadow = true; });
      en.add(o);
    };
    poner(new THREE.Mesh(mallar(gorro, [-0.27, 0.8, -0.27], [0.27, 1.19, 0.3], 0.0095), retocar(
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.34, vertexColors: true, clearcoat: 0.6, clearcoatRoughness: 0.25 }), {
        color: /* glsl */`
          vec3 g = normalize(vSitio - vec3(0., .93, 0.));
          float alto = asin(g.y) * 3.4, fila = floor(alto), n = max(3., floor(cos((fila + .5) / 3.4) * 13.));
          vec2 q = vec2(fract((atan(g.x, g.z) / 6.2832 + fila * .13) * n) - .5, fract(alto) - .5);
          q.x *= 6.2832 * cos((fila + .5) / 3.4) / n * 3.4;
          float m = smoothstep(.2, .2 + fwidth(alto) * 1.5, length(q));
          diffuseColor.rgb = mix(vec3(.9), vec3(.03, .28, .62), m) * vColor.r;`,
      })));
    const pelo = retocar(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, vertexColors: true }), {
      color: 'float mecha = ruido(vec3(vSitio.x * 45., (vSitio.y + abs(vSitio.x) * .35) * 190., vSitio.z * 45.)); diffuseColor.rgb = mix(vec3(.035, .016, .009), vec3(.17, .075, .035), mecha) * vColor.r;',
    });
    poner(new THREE.Mesh(mallar(bigote, [-0.19, 0.77, -0.32], [0.19, 0.89, -0.08], 0.0055), pelo));

    const blanco = retocar(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.04 }), {
      color: /* glsl */`
        float a = acos(clamp(normalize(vSitio).z, -1., 1.));
        vec3 iris = mix(vec3(.02, .13, .2), vec3(.09, .38, .5), ruido(vec3(atan(vSitio.x, vSitio.y) * 6., a * 6., 1.)));
        vec3 ojo = mix(vec3(.86, .82, .78), vec3(.75, .38, .32), smoothstep(.9, 1.6, a) * .5);
        ojo = mix(iris * smoothstep(.5, .4, a) , ojo, smoothstep(.47, .5, a));
        diffuseColor.rgb = mix(vec3(.006), ojo, smoothstep(.2, .23, a));`,
    });
    const parpado = new THREE.MeshStandardMaterial({ color: 0xc77f5c, roughness: 0.6, side: THREE.DoubleSide });
    const bola = new THREE.SphereGeometry(0.0395, 28, 20), tapa = new THREE.SphereGeometry(0.0425, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    for (const lado of [-1, 1]) {
      const cuenca = new THREE.Group(), globo = new THREE.Mesh(bola, blanco), arriba = new THREE.Mesh(tapa, parpado), abajo = new THREE.Mesh(tapa, parpado);
      const ceja = new THREE.Mesh(new THREE.CapsuleGeometry(0.0125, 0.062, 6, 12), pelo);
      const color = new Float32Array(ceja.geometry.attributes.position!.count * 3).fill(1);
      ceja.geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
      ceja.rotation.z = Math.PI / 2;
      const soporte = new THREE.Group();
      soporte.add(ceja);
      cuenca.add(globo, arriba, abajo, soporte);
      poner(cuenca, { x: lado * 0.072, y: 0.945, z: -0.158 });
      this.ojos.push({ globo, parpado: arriba, abajo, ceja: soporte, lado });
    }

    const interior = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshStandardMaterial({ color: 0x3a0808, roughness: 0.5 }));
    const lengua = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshPhysicalMaterial({ color: 0xc4414a, roughness: 0.35, clearcoat: 0.5 }));
    const dientes = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10), new THREE.MeshPhysicalMaterial({ color: 0xf2ead8, roughness: 0.25, clearcoat: 0.6 }));
    const labio = new THREE.Mesh(new THREE.TorusGeometry(1, 0.17, 12, 36), new THREE.MeshPhysicalMaterial({ color: 0xb5503f, roughness: 0.42, clearcoat: 0.3 }));
    interior.scale.set(1, 1, 0.25);
    lengua.scale.set(0.6, 0.4, 0.3);
    lengua.position.set(0, -0.55, 0.12);
    dientes.scale.set(0.72, 0.24, 0.2);
    dientes.position.set(0, 0.62, 0.12);
    this.boca.add(interior, lengua, dientes, labio);
    poner(this.boca, { x: 0, y: 0.776, z: delante(cuerpo, 0, 0.776) - 0.001 });
    this.boca.rotation.x = 0.12;
  }

  /** Una báscula de baño con ruedas: por eso se desliza de lado, y la aguja se vuelve loca cuando salta. */
  private montarBascula(): void {
    const esmalte = new THREE.MeshPhysicalMaterial({ color: 0xd8433a, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15 });
    const cromo = new THREE.MeshStandardMaterial({ color: 0xdfe5e8, roughness: 0.16, metalness: 1 });
    const goma = new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.75 });
    const caja: Forma = (x, y, z) => {
      const q = [Math.abs(x) - 0.4, Math.abs(y - 0.1) - 0.022, Math.abs(z) - 0.24] as const;
      const f = q.map(v => Math.max(v, 0)) as [number, number, number];
      return Math.sqrt(f[0] ** 2 + f[1] ** 2 + f[2] ** 2) + Math.min(Math.max(...q), 0) - 0.024;
    };
    const base = new THREE.Mesh(mallar(caja, [-0.46, 0.03, -0.3], [0.46, 0.17, 0.3], 0.014), esmalte);
    const alfombra = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.008, 0.36), goma);
    alfombra.position.set(0, 0.147, -0.02);
    this.bascula.add(base, alfombra);
    for (const x of [-0.29, 0.29]) for (const z of [-0.2, 0.2]) {
      const rueda = new THREE.Group();
      const llanta = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.035, 24), goma);
      const tapa = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.038, 6), cromo);
      llanta.rotation.x = tapa.rotation.x = Math.PI / 2;
      rueda.add(llanta, tapa);
      rueda.position.set(x, 0.048, z);
      this.ruedas.push(rueda);
      this.bascula.add(rueda);
    }
    const lienzo = document.createElement('canvas');
    lienzo.width = lienzo.height = 256;
    const c = lienzo.getContext('2d')!;
    c.fillStyle = '#f7f1e2';
    c.fillRect(0, 0, 256, 256);
    c.strokeStyle = c.fillStyle = '#26262b';
    c.font = '700 26px system-ui';
    c.textAlign = 'center';
    for (let i = 0; i <= 20; i++) {
      const g = Math.PI * (0.8 + (i / 20) * 1.4), r = i % 5 ? 96 : 86;
      c.lineWidth = i % 5 ? 3 : 6;
      c.strokeStyle = i > 14 ? '#c9302c' : '#26262b';
      c.beginPath();
      c.moveTo(128 + Math.cos(g) * r, 128 + Math.sin(g) * r);
      c.lineTo(128 + Math.cos(g) * 112, 128 + Math.sin(g) * 112);
      c.stroke();
    }
    c.fillText('KG', 128, 190);
    const mapa = new THREE.CanvasTexture(lienzo);
    mapa.colorSpace = THREE.SRGBColorSpace;
    const reloj = new THREE.Group();
    const esfera = new THREE.Mesh(new THREE.CircleGeometry(0.085, 40), new THREE.MeshStandardMaterial({ map: mapa, roughness: 0.4 }));
    const aro = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.011, 12, 40), cromo);
    const flecha = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.07, 0.003), new THREE.MeshStandardMaterial({ color: 0xc9302c }));
    flecha.position.set(0, 0.028, 0.004);
    this.aguja.add(flecha);
    reloj.add(esfera, aro, this.aguja);
    reloj.position.set(0, 0.125, 0.262);
    reloj.rotation.x = -0.35;
    this.bascula.add(reloj);
    this.bascula.traverse(o => { o.castShadow = o.receiveShadow = true; });
  }

  /** Un golpe en la piel, en coordenadas de la barriga. `fuerza` de 0 a 1; si se queda pegada, el hoyo no se va. */
  golpear(p: THREE.Vector3, empuje: THREE.Vector3, fuerza: number, pegada: boolean): void {
    this.golpes.push({ p: p.clone(), t: 0, fuerza: 0.012 + 0.036 * fuerza, hondo: pegada ? 0.012 : 0 });
    if (this.golpes.length > GOLPES) this.golpes.shift();
    empuje.toArray().forEach((v, i) => { this.carne[i]!.v += v; });
    this.expresion.encoger.v += 9 * fuerza;
  }

  /** Cambio de tanda: se sacude y se le va todo lo que lleva pegado. */
  sacudir(): void {
    this.golpes = [];
    this.carne[0]!.v += 1.6;
    this.carne[1]!.v -= 0.8;
  }

  /** Dónde queda un punto de la piel con la carne en movimiento, para llevar lo que está clavado. */
  puntoDePiel(p: THREE.Vector3, n: THREE.Vector3): THREE.Vector3 {
    const r = p.clone().addScaledVector(this.uniforms.balanceo.value, 1 + 0.5 * p.y);
    let h = 0;
    for (const g of this.golpes) {
      const d = p.distanceTo(g.p), llega = suave(0, 0.12, (g.t * FRECUENCIA_ONDA) / NUMERO_ONDA - d + 0.06);
      h += g.fuerza * Math.exp(-d * 2.4 - g.t * FRENO_ONDA) * llega * Math.sin(d * NUMERO_ONDA - g.t * FRECUENCIA_ONDA) - this.hoyo(g) * Math.exp((-d * d) / 0.0085);
    }
    return r.addScaledVector(n, h);
  }

  private hoyo(g: Golpe): number {
    return g.hondo + g.fuerza * 1.5 * Math.exp(-g.t * 9) * Math.min(1, g.t / 0.012);
  }

  get cabeza(): THREE.Object3D { return this.huesos.h.cabeza; }
  get tronco(): THREE.Object3D { return this.huesos.raiz; }

  /** `b`: centro de la barriga en ejes de las reglas. `mirar`: a dónde van los ojos. */
  mover(b: Punto, dt: number, gesto: Gesto, mirar: THREE.Vector3): void {
    const { h, raiz } = this.huesos, e = this.expresion;
    this.reloj += dt;
    const respira = Math.sin(this.reloj * 1.7);
    this.grupo.position.set(b.x, 0, -b.z);
    const sube = b.y - BARRIGA_ALTO;
    raiz.position.y = b.y;

    // La carne va retrasada respecto al esqueleto: siente la aceleración del cuerpo.
    const p = new THREE.Vector3(b.x, b.y, -b.z);
    if (dt > 0) {
      const v = p.clone().sub(this.antes.p).divideScalar(dt);
      if (this.antes.listo && v.length() < 8) {
        const cambio = v.clone().sub(this.antes.v);
        this.carne.forEach((m, i) => { m.v -= Math.max(-1.6, Math.min(1.6, cambio.getComponent(i))) * 0.45; });
      } else v.set(0, 0, 0);
      this.antes = { p, v, listo: true };
    }
    const bal = this.uniforms.balanceo.value;
    this.carne.forEach((m, i) => bal.setComponent(i, Math.max(-0.1, Math.min(0.1, m.seguir(0, dt)))));
    bal.z += respira * 0.006;
    bal.y += respira * 0.003;
    for (const g of this.golpes) g.t += dt;
    for (let i = 0; i < GOLPES; i++) {
      const g = this.golpes[i];
      this.uniforms.golpes.value[i]!.set(g?.p.x ?? 0, g?.p.y ?? 0, g?.p.z ?? 0, g ? g.t : -1);
      this.uniforms.fuerzaGolpe.value[i]!.set(g?.fuerza ?? 0, g ? this.hoyo(g) : 0);
    }

    // Cara.
    this.parpadeo -= dt;
    if (this.parpadeo < -0.12) this.parpadeo = 1.5 + Math.random() * 3;
    const ojos = { normal: 0.62, susto: 1.15, dolor: -0.1, risa: 0.36, orgullo: 0.42 }[gesto];
    const abre = e.parpado.seguir(ojos, dt) * (this.parpadeo < 0 && gesto !== 'dolor' ? 0.1 : 1);
    const alza = e.ceja.seguir({ normal: 0, susto: 0.026, dolor: -0.012, risa: 0.008, orgullo: 0.004 }[gesto], dt);
    const frunce = e.enfado.seguir({ normal: 0.08, susto: -0.35, dolor: 0.55, risa: -0.15, orgullo: 0.3 }[gesto], dt);
    const abierta = e.boca.seguir({ normal: 0.006, susto: 0.026, dolor: 0.036, risa: 0.032 + 0.008 * Math.sin(this.reloj * 22), orgullo: 0.008 }[gesto], dt);
    const ancha = e.ancho.seguir({ normal: 0.034, susto: 0.024, dolor: 0.042, risa: 0.056, orgullo: 0.044 }[gesto], dt);
    this.boca.scale.set(ancha, Math.max(0.004, abierta), 0.03);
    const cabezaMundo = this.cabeza.getWorldPosition(new THREE.Vector3());
    const hacia = mirar.clone().sub(cabezaMundo);
    const giro = Math.atan2(hacia.x, Math.max(0.3, hacia.z)), alto = Math.atan2(hacia.y - 0.28, Math.hypot(hacia.x, hacia.z));
    for (const o of this.ojos) {
      o.globo.rotation.set(-THREE.MathUtils.clamp(alto, -0.5, 0.4), THREE.MathUtils.clamp(giro - o.lado * 0.03, -0.5, 0.5), 0);
      o.parpado.rotation.x = 0.4 - abre * 1.15;
      o.abajo.rotation.x = Math.PI + 0.3 + Math.max(0, Math.min(0.5, abre * 0.45)) - (gesto === 'dolor' ? 0.4 : gesto === 'risa' ? 0.15 : 0);
      o.ceja.position.set(o.lado * 0.004, 0.05 + alza, 0.032);
      o.ceja.rotation.z = o.lado * (frunce - 0.06);
      o.ceja.rotation.y = o.lado * 0.38;
    }
    const encoge = e.encoger.seguir(0, dt);
    const temblor = gesto === 'risa' ? Math.sin(this.reloj * 21) * 0.03 : 0;
    h.cabeza.rotation.set(
      e.cabezaX.seguir({ normal: 0, susto: -0.12, dolor: 0.32, risa: -0.3, orgullo: -0.16 }[gesto] - THREE.MathUtils.clamp(alto, -0.2, 0.4) * 0.35, dt) + encoge * 0.2 + temblor,
      e.cabezaY.seguir(THREE.MathUtils.clamp(giro, -0.5, 0.5) * 0.6, dt),
      Math.sin(this.reloj * 0.9) * 0.02,
    );
    raiz.rotation.set(encoge * 0.05 + temblor * 0.4, 0, bal.x * 0.25);

    // Brazos: en reposo cuelgan separados por la barriga, igual que en los choques. Se mueven al reaccionar.
    const brazo = e.brazo.seguir({ normal: 0, susto: 0, dolor: 0.1, risa: 0.25, orgullo: 0.55 }[gesto], dt);
    const codo = e.codo.seguir({ normal: 0, susto: 0, dolor: 1.5, risa: 0.9, orgullo: 1.9 }[gesto], dt);
    const dentro = e.dentro.seguir({ normal: 0, susto: 0, dolor: 0.75, risa: 0.55, orgullo: 0 }[gesto], dt);
    const vuela = Math.max(0, sube) * 1.6;
    for (const [l, s] of [['D', 1], ['I', -1]] as const) {
      h[`brazo${l}`].rotation.set(-dentro * 0.75 + respira * 0.012, -s * dentro * 0.25, s * (brazo + vuela + bal.y * 1.5));
      h[`antebrazo${l}`].rotation.set(-codo * (gesto === 'orgullo' ? 0.2 : 0.85), -s * codo * 0.55, s * (gesto === 'orgullo' ? codo * 1.05 : -codo * 0.1) + temblor * s);
      h[`mano${l}`].rotation.set(0, 0, s * vuela * 0.8);
      this.pierna(l, s, sube);
    }

    // La báscula: rueda en el suelo y su aguja nota el peso.
    const aceleracion = dt > 0 ? this.carne[1]!.x * 9 : 0;
    this.aguja.rotation.z = -THREE.MathUtils.clamp(e.aguja.seguir(sube > 0.005 ? -2.1 : 1.1 - aceleracion - Math.min(0, sube) * 14, dt), -2.2, 2.2);
    for (const r of this.ruedas) r.rotation.z = -b.x / 0.048;
  }

  /** Rodilla y tobillo para que el pie siga en la báscula; en el aire, las piernas cuelgan. */
  private pierna(l: 'D' | 'I', s: number, sube: number): void {
    const { h } = this.huesos;
    const cadera = V({ ...HUESOS.cadera, x: HUESOS.cadera.x * s }), rodilla = V({ ...HUESOS.rodilla, x: HUESOS.rodilla.x * s }), tobillo = V({ ...HUESOS.tobillo, x: HUESOS.tobillo.x * s });
    const encoge = Math.min(0.05, Math.max(0, sube) * 0.3);
    const meta = tobillo.clone();
    meta.y += encoge - Math.min(0, sube);
    const a = rodilla.distanceTo(cadera), b = tobillo.distanceTo(rodilla);
    const linea = meta.clone().sub(cadera), d = Math.min(linea.length(), (a + b) * 0.9995);
    linea.normalize();
    const u = (a * a - b * b + d * d) / (2 * d), sale = Math.sqrt(Math.max(0, a * a - u * u));
    const fuera = new THREE.Vector3(s * 0.75, 0, 1);
    fuera.addScaledVector(linea, -fuera.dot(linea)).normalize();
    const nueva = cadera.clone().addScaledVector(linea, u).addScaledVector(fuera, sale);
    const q1 = new THREE.Quaternion().setFromUnitVectors(rodilla.clone().sub(cadera).normalize(), nueva.clone().sub(cadera).normalize());
    const q2 = new THREE.Quaternion().setFromUnitVectors(tobillo.clone().sub(rodilla).normalize(), meta.clone().sub(nueva).normalize());
    h[`muslo${l}`].quaternion.copy(q1);
    h[`pierna${l}`].quaternion.copy(q1).invert().multiply(q2);
    h[`pie${l}`].quaternion.copy(q2).invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(encoge * 9, 0, 0)));
  }
}
