import * as THREE from 'three';
import { elipse, tubo, unir, type Forma } from './cuerpo.ts';
import { Tira, V, mallar, retocar } from './malla.ts';
import { COLA, RECORRIDO, SALIDA, direccion, type Punto } from './reglas.ts';

// Ejes propios del arco: origen en la línea de la flecha a la altura de la empuñadura, -z hacia el blanco, +z hacia quien tira.

/** La empuñadura queda por detrás del centro de masas en el instante de soltar. */
const EMPUNADURA = 0.35;
const REPOSO = COLA - EMPUNADURA;
const CUERPO = 0.19, PALA = 0.45, TRAMOS = 22;
const AL_FRENTE = new THREE.Vector3(0, 0, -1);
const DE_LADO = new THREE.Vector3(1, 0, 0);

type Par = [alto: number, atras: number];

/** Forma de una pala según lo que se dobla. La punta mira hacia delante: es un arco recurvo. */
function pala(dobla: number): Par[] {
  const linea: Par[] = [[CUERPO, 0.02]];
  let y = CUERPO, z = 0.02;
  for (let i = 0; i < TRAMOS; i++) {
    const s = (i + 0.5) / TRAMOS;
    const g = -0.18 + dobla * (s - 0.35 * s * s) - 1.87 * Math.max(0, s - 0.62) ** 1.3;
    y += (Math.cos(g) * PALA) / TRAMOS;
    z += (Math.sin(g) * PALA) / TRAMOS;
    linea.push([y, z]);
  }
  return linea;
}

/** Cuánto hay que doblar la pala para que se anule `falta`, por mitades. */
function buscar(falta: (punta: Par) => number): number {
  let a = 0, b = 3.2;
  for (let i = 0; i < 26; i++) {
    const m = (a + b) / 2;
    if (falta(pala(m).at(-1)!) > 0) a = m; else b = m;
  }
  return (a + b) / 2;
}

const EN_REPOSO = buscar(([, z]) => REPOSO - z);
/** Media cuerda. No estira: por eso las palas se doblan al tirar de ella. */
const MEDIA_CUERDA = pala(EN_REPOSO).at(-1)![0];
const DOBLECES = Array.from({ length: 33 }, (_, i) => {
  const tira = REPOSO + (i / 32) * RECORRIDO;
  return i ? buscar(([y, z]) => Math.hypot(y, tira - z) - MEDIA_CUERDA) : EN_REPOSO;
});
function doblezPara(tirada: number): number {
  const q = Math.max(0, Math.min(31.999, tirada * 32)), i = Math.floor(q);
  return DOBLECES[i]! + (DOBLECES[i + 1]! - DOBLECES[i]!) * (q - i);
}

/** Dedo: tubo que pasa por varios puntos y se afina de `r` a `r2`. */
function dedo(x: number, y: number, z: number, p: [number, number, number][], r: number, r2: number): number {
  let d = 9;
  for (let i = 0; i + 1 < p.length; i++) {
    const [ax, ay, az] = p[i]!, [bx, by, bz] = p[i + 1]!, n = p.length - 1;
    d = Math.min(d, tubo(x, y, z, { x: ax, y: ay, z: az }, { x: bx, y: by, z: bz }, r + ((r2 - r) * i) / n, r + ((r2 - r) * (i + 1)) / n));
  }
  return d;
}

// Las manos se definen en los ejes de las reglas: z hacia el blanco.

/** Puño que agarra la empuñadura, con el pulgar por delante. */
const manoArco: Forma = (x, y, z) => {
  const X = x - 0.022;
  let d = elipse(X + 0.004, y + 0.085, z + 0.042, 0.036, 0.046, 0.03);
  for (let i = 0; i < 4; i++) {
    const h = -0.052 - i * 0.021, r = [0.0118, 0.0122, 0.0118, 0.0102][i]!;
    d = unir(d, dedo(X, y, z, [[-0.03, h, -0.03], [-0.037, h, 0.004], [-0.018, h - 0.002, 0.031], [0.012, h - 0.003, 0.03], [0.026, h - 0.003, 0.012]], r, r * 0.86), 0.007);
  }
  d = unir(d, dedo(X, y, z, [[0.012, -0.06, -0.052], [0.034, -0.045, -0.022], [0.034, -0.036, 0.012], [0.022, -0.034, 0.03]], 0.0155, 0.011), 0.012);
  return unir(d, tubo(X, y, z, { x: -0.004, y: -0.1, z: -0.055 }, { x: -0.045, y: -0.145, z: -0.13 }, 0.03, 0.031), 0.03);
};

/** Tres dedos enganchados en la cuerda, que está en el origen y es vertical. */
const manoCuerda: Forma = (x, y, z) => {
  let d = elipse(x - 0.032, y + 0.012, z + 0.058, 0.021, 0.044, 0.044);
  for (let i = 0; i < 4; i++) {
    const h = [0.022, -0.02, -0.042, -0.062][i]!, r = [0.0112, 0.0118, 0.0112, 0.0095][i]!, corto = i === 3 ? 0.018 : 0;
    d = unir(d, dedo(x, y, z, [[0.034, h * 0.8, -0.035], [0.03, h, -0.004 - corto], [0.008, h, 0.008 - corto], [-0.012, h, 0.002 - corto], [-0.014, h, -0.018 - corto]], r, r * 0.84), 0.006);
  }
  d = unir(d, dedo(x, y, z, [[0.026, 0.012, -0.075], [0.006, 0.026, -0.052], [-0.006, 0.018, -0.03]], 0.0145, 0.0105), 0.012);
  return unir(d, tubo(x, y, z, { x: 0.034, y: -0.012, z: -0.09 }, { x: 0.05, y: -0.012, z: -0.18 }, 0.027, 0.031), 0.03);
};

/** Manga de albornoz: tubo de rizo con el puño vuelto y hueca por la boca. */
function manga(a: Punto, b: Punto): Forma {
  const largo = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  const ux = (b.x - a.x) / largo, uy = (b.y - a.y) / largo, uz = (b.z - a.z) / largo;
  const en = (m: number) => ({ x: a.x + ux * m, y: a.y + uy * m, z: a.z + uz * m });
  const vuelta = en(0.07), dentro = en(-0.09), fondo = en(0.02);
  return (x, y, z) => {
    const u = (x - a.x) * ux + (y - a.y) * uy + (z - a.z) * uz;
    let d = tubo(x, y, z, a, b, 0.052, 0.09) + 0.005 * Math.sin(u * 55 + Math.sin(x * 60 + y * 40) * 1.2);
    d = unir(d, tubo(x, y, z, a, vuelta, 0.062, 0.064), 0.008);
    d = Math.max(d, -tubo(x, y, z, dentro, fondo, 0.046, 0.042));
    return d + 0.0012 * Math.sin(x * 420) * Math.sin(y * 420) * Math.sin(z * 420);
  };
}

/** El cuerpo del arco pasa por la derecha de la flecha y se estrecha a su altura. */
const cuerpoArco: Forma = (x, y, z) => {
  const a = Math.abs(y), hueco = Math.exp(-((y - 0.005) ** 2) / 0.0012), lejos = (a / CUERPO) ** 2;
  const cx = 0.016 + 0.008 * hueco - 0.016 * Math.min(1, Math.max(0, (a - 0.08) / 0.1));
  const cz = -0.012 + 0.03 * Math.exp(-((y + 0.08) ** 2) / 0.003) - 0.008 * lejos;
  const ancho = 0.018 - 0.007 * hueco, fondo = 0.027 - 0.012 * lejos;
  const q = Math.sqrt(((x - cx) / ancho) ** 2 + ((z - cz) / fondo) ** 2);
  return Math.max((q - 1) * Math.min(ancho, fondo) * 0.8, a - CUERPO - 0.012);
};
const agarre: Forma = (x, y, z) => Math.max(cuerpoArco(x, y, z) - 0.0022, Math.abs(y + 0.085) - 0.052);

export class Arquero {
  readonly grupo = new THREE.Group();
  private arco = new THREE.Group();
  private derecha = new THREE.Group();
  private palas: Tira[] = [];
  private cuerdas: Tira[] = [];
  private cinta: Tira;
  private nudos: { p: THREE.Vector3; v: THREE.Vector3 }[] = [];
  private vibra = 0;
  private reloj = 9;
  private tiempo = 0;
  private culatazo = { x: 0, v: 0 };

  constructor() {
    const madera = retocar(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.4, clearcoat: 0.9, clearcoatRoughness: 0.12 }), {
      color: /* glsl */`
        float v = ruido(vec3(vSitio.x * 120., vSitio.y * 7., vSitio.z * 120.)) * .65 + ruido(vec3(vSitio.x * 420., vSitio.y * 16., vSitio.z * 420.)) * .35;
        diffuseColor.rgb = mix(vec3(.2, .055, .018), vec3(.52, .22, .07), v);`,
    });
    const laminado = retocar(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 }), {
      color: /* glsl */`
        float v = ruido(vec3(vSitio.x * 160., vSitio.y * 5., vSitio.z * 40.));
        diffuseColor.rgb = mix(vec3(.62, .36, .14), vec3(.85, .58, .28), v);
        float a = abs(vSitio.y);
        if (a > .222 && a < .238) diffuseColor.rgb = vec3(.55, .02, .015);
        if (a > .242 && a < .247) diffuseColor.rgb = vec3(.02);`,
    });
    const cuero = retocar(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), {
      color: /* glsl */`
        float t = fract((vSitio.y + atan(vSitio.x - .022, vSitio.z) * .0028) * 58.);
        diffuseColor.rgb = mix(vec3(.05, .018, .008), vec3(.17, .065, .03), smoothstep(0., .18, t) * (.7 + .3 * ruido(vSitio * 300.)));`,
    });
    const hilo = new THREE.MeshStandardMaterial({ color: 0xe9e2cf, roughness: 0.6 });
    const tela = new THREE.MeshStandardMaterial({ color: 0xe03a2a, roughness: 0.8, side: THREE.DoubleSide });
    const piel = retocar(new THREE.MeshPhysicalMaterial({ color: 0xe0a07c, roughness: 0.55, vertexColors: true, sheen: 0.3, sheenColor: 0xff8f6b }), {
      color: 'diffuseColor.rgb *= .88 + .24 * ruido(vSitio * 70.);',
      luz: /* glsl */`
        float canto = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.5);
        outgoingLight += diffuseColor.rgb * vec3(.55, .13, .06) * (canto * .8 + .1);`,
    });
    const rizo = new THREE.MeshPhysicalMaterial({ color: 0xf6f1e6, roughness: 0.95, vertexColors: true, sheen: 1, sheenRoughness: 0.8, sheenColor: 0xffffff });

    const poner = (o: THREE.Object3D, en: THREE.Object3D) => { o.castShadow = o.receiveShadow = true; en.add(o); };
    poner(new THREE.Mesh(mallar(cuerpoArco, [-0.03, -0.22, -0.08], [0.06, 0.22, 0.07], 0.005), madera), this.arco);
    poner(new THREE.Mesh(mallar(agarre, [-0.03, -0.15, -0.08], [0.06, -0.02, 0.07], 0.0045), cuero), this.arco);
    for (let i = 0; i < 2; i++) {
      this.palas.push(new Tira(laminado, TRAMOS, 12));
      this.cuerdas.push(new Tira(hilo, 12, 6));
      poner(this.palas[i]!.malla, this.arco);
      poner(this.cuerdas[i]!.malla, this.arco);
    }
    this.cinta = new Tira(tela, 9, 6);
    poner(this.cinta.malla, this.arco);

    poner(new THREE.Mesh(mallar(manoArco, [-0.12, -0.24, -0.22], [0.09, 0.01, 0.06], 0.0042), piel), this.arco);
    const izquierda = manga({ x: -0.022, y: -0.145, z: -0.13 }, { x: -0.2, y: -0.33, z: -0.6 });
    poner(new THREE.Mesh(mallar(izquierda, [-0.36, -0.5, -0.76], [0.09, 0, 0], 0.0085), rizo), this.arco);
    poner(new THREE.Mesh(mallar(manoCuerda, [-0.05, -0.11, -0.25], [0.12, 0.07, 0.04], 0.0042), piel), this.derecha);
    const derecha = manga({ x: 0.05, y: -0.012, z: -0.175 }, { x: 0.24, y: -0.06, z: -0.7 });
    poner(new THREE.Mesh(mallar(derecha, [-0.06, -0.2, -0.84], [0.38, 0.12, -0.04], 0.0085), rizo), this.derecha);

    // El arco se lleva un poco tumbado: la flecha descansa y la vista queda libre.
    this.arco.rotation.z = -0.3;
    this.grupo.add(this.arco, this.derecha);
    this.grupo.position.copy(V(SALIDA));
    const [alto, atras] = pala(EN_REPOSO).at(-1)!;
    for (let i = 0; i < 10; i++) this.nudos.push({ p: new THREE.Vector3(0, alto - i * 0.022, atras), v: new THREE.Vector3() });
  }

  /** La cuerda acaba de llegar a su sitio con esta fuerza: queda vibrando y el arco cabecea. */
  soltar(tension: number): void {
    this.vibra = tension;
    this.culatazo.v = 2.6 * tension;
    this.reloj = 0;
  }

  /**
   * `tirada`: de 0 a 1, cuánto retrocede la cuerda. `mano`: 1 si la mano está en la cuerda y 0 si ha bajado a por otra flecha.
   * `abierta`: metros que la mano se aparta al soltar.
   */
  poner(giro: number, inclinacion: number, tirada: number, mano: number, abierta: number, viento: Punto, dt: number): void {
    this.reloj += dt;
    this.tiempo += dt;
    this.grupo.quaternion.setFromUnitVectors(AL_FRENTE, V(direccion(giro, inclinacion)));
    const c = this.culatazo;
    c.v += (-c.x * 190 - c.v * 14) * dt;
    c.x += c.v * dt;
    this.arco.rotation.x = -c.x * 1.1;
    this.arco.position.z = EMPUNADURA - c.x * 0.25;

    const tira = REPOSO + tirada * RECORRIDO;
    // Al llegar, la cuerda se pasa de largo y vibra: rápido, pequeño y cada vez menos.
    const onda = this.vibra * 0.035 * Math.exp(-this.reloj * 9) * Math.sin(this.reloj * 190);
    const linea = pala(doblezPara(tirada)), centro = new THREE.Vector3(0, 0, tira);
    [1, -1].forEach((s, k) => {
      const puntos = linea.map(([y, z]) => new THREE.Vector3(0, y * s, z));
      this.palas[k]!.poner(puntos, DE_LADO, u => [0.021 - 0.012 * u, 0.0078 - 0.0042 * u]);
      const punta = puntos.at(-2)!;
      this.cuerdas[k]!.poner(Array.from({ length: 13 }, (_, i) => {
        const u = i / 12, o = onda * Math.sin(u * Math.PI * 0.5);
        const p = punta.clone().lerp(centro, u);
        p.x += o * 0.6;
        p.z += o;
        return p;
      }), DE_LADO, u => (u > 0.86 ? [0.0032, 0.0032] : [0.0021, 0.0021]));
    });
    this.moverCinta(viento, linea.at(-1)!, dt);

    const lejos = 1 - mano;
    this.derecha.visible = mano > 0.01;
    this.derecha.position.set(abierta * 0.4 + lejos * 0.22, -lejos * 0.75 - abierta * 0.12, EMPUNADURA + tira + abierta + lejos * 0.35);
    this.derecha.rotation.set(lejos * 0.7, -0.05 - abierta, -0.3 + lejos * 0.2);
  }

  /** Cinta atada a la pala de arriba. La mueve el viento de la tanda, así que sirve para leerlo. */
  private moverCinta(viento: Punto, [alto, atras]: Par, dt: number): void {
    const inversa = this.arco.getWorldQuaternion(new THREE.Quaternion()).invert();
    const s = this.tiempo, racha = 0.75 + 0.25 * Math.sin(s * 3.1) + 0.12 * Math.sin(s * 11);
    const aire = V(viento).multiplyScalar(racha).applyQuaternion(inversa), peso = new THREE.Vector3(0, -9.8, 0).applyQuaternion(inversa);
    const n = this.nudos, pasos = Math.min(8, Math.ceil(dt / 0.004)), h = pasos ? dt / pasos : 0, soplo = aire.length();
    const antes = new THREE.Vector3(), tramo = new THREE.Vector3();
    for (let q = 0; q < pasos; q++) {
      n[0]!.p.set(0, alto - 0.035, atras - 0.004);
      for (let i = 1; i < n.length; i++) {
        const { p, v } = n[i]!, onda = Math.sin(s * 17 - i * 0.9) * soplo * 1.6;
        antes.copy(p);
        v.addScaledVector(peso, h).addScaledVector(tramo.copy(aire).sub(v), Math.min(1, 9 * h));
        v.y += onda * h;
        v.z += onda * h * 0.6;
        p.addScaledVector(v, h);
        // Cada tramo mide siempre lo mismo.
        tramo.copy(p).sub(n[i - 1]!.p).setLength(0.024);
        p.copy(n[i - 1]!.p).add(tramo);
        v.copy(p).sub(antes).divideScalar(h).clampLength(0, 6);
      }
    }
    this.cinta.poner(n.map(x => x.p), new THREE.Vector3(1, 0.2, 0.3).normalize(), u => [0.0085 - 0.004 * u, 0.0006]);
  }

  /** Centro de masas y dirección de la flecha puesta en la cuerda, en ejes del dibujo. */
  flecha(tirada: number): { p: THREE.Vector3; d: THREE.Vector3 } {
    const d = AL_FRENTE.clone().applyQuaternion(this.grupo.quaternion);
    return { p: this.grupo.position.clone().addScaledVector(d, -tirada * RECORRIDO), d };
  }
}
