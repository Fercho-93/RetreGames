import * as THREE from 'three';
import { crearAzar } from '../../nucleo/azar.ts';
import { elipse, tubo, unir, type Forma } from './cuerpo.ts';
import { mallar, retocar } from './malla.ts';
import { PARED_FONDO, PARED_LADO, TECHO } from './reglas.ts';

/** Detrás de quien tira queda este trozo de sala. */
const DETRAS = 3.2;
const LARGO = PARED_FONDO + DETRAS, MEDIO = (DETRAS - PARED_FONDO) / 2;
const ALICATADO = 1.8;
/** Ventanas de la pared izquierda: centro en z, medio ancho, y alto desde y hasta. */
const VENTANAS = [-2.6, -7.1, -11.6];
const VENTANA = { ancho: 0.75, de: 2.25, a: 3.85 };
/** De dónde viene el sol, visto desde la sala. */
export const SOL = new THREE.Vector3(-2.3, 4.2, 2).normalize();

type Color = [number, number, number];

/** Textura de baldosas con color, relieve y brillo propios: cada pieza queda un pelo torcida, como puestas a mano. */
function baldosas(n: number, color: (i: number, j: number, azar: () => number) => Color, junta: Color, opciones: { junta: number; panza: number; torcida: number; brillo: number }) {
  const T = 1024, celda = T / n, azar = crearAzar(7);
  const piezas = Array.from({ length: n * n }, (_, k) => ({ c: color(k % n, Math.floor(k / n), azar), x: (azar() - 0.5) * opciones.torcida, y: (azar() - 0.5) * opciones.torcida, b: azar() }));
  const capas = [0, 1, 2].map(() => new ImageData(T, T));
  const [tono, relieve, brillo] = capas.map(c => c.data) as [Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray];
  const borde = opciones.junta, bisel = borde * 1.8;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const i = Math.floor(x / celda), j = Math.floor(y / celda), u = (x + 0.5) / celda - i, v = (y + 0.5) / celda - j, p = piezas[j * n + i]!, k = (y * T + x) * 4;
    const cerca = Math.min(u, 1 - u, v, 1 - v), enJunta = cerca < borde;
    let nx = 0, ny = 0;
    if (!enJunta) {
      // El canto redondeado y la panza del esmalte.
      const canto = (d: number) => Math.max(0, 1 - (d - borde) / bisel);
      nx = p.x + (u - 0.5) * opciones.panza + canto(1 - u) * 0.9 - canto(u) * 0.9;
      ny = p.y + (v - 0.5) * opciones.panza + canto(1 - v) * 0.9 - canto(v) * 0.9;
    }
    const l = Math.sqrt(nx * nx + ny * ny + 1), oscurece = enJunta ? 1 : 0.94 + 0.06 * Math.min(1, (cerca - borde) * 12), c = enJunta ? junta : p.c;
    for (let q = 0; q < 3; q++) tono[k + q] = c[q]! * oscurece;
    relieve[k] = 127.5 + (nx / l) * 127.5;
    relieve[k + 1] = 127.5 - (ny / l) * 127.5;
    relieve[k + 2] = 127.5 + (1 / l) * 127.5;
    brillo[k + 1] = enJunta ? 215 : (opciones.brillo + p.b * 0.08) * 255;
    tono[k + 3] = relieve[k + 3] = brillo[k + 3] = 255;
  }
  return capas.map((datos, i) => {
    const lienzo = document.createElement('canvas');
    lienzo.width = lienzo.height = T;
    lienzo.getContext('2d')!.putImageData(datos, 0, 0);
    const t = new THREE.CanvasTexture(lienzo);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (!i) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }) as unknown as [THREE.Texture, THREE.Texture, THREE.Texture];
}

/** Rectángulo en coordenadas de la sala, con la textura a tamaño real: `paso` metros por repetición. */
function plano(origen: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, paso = 1): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), n = u.clone().cross(v).normalize(), a = u.length() / paso, b = v.length() / paso;
  const p = [origen, origen.clone().add(u), origen.clone().add(u).add(v), origen.clone().add(v)];
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.flatMap(q => q.toArray()), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(p.flatMap(() => n.toArray()), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, a, 0, a, b, 0, b], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Manchas de sol en pared y suelo: cada punto mira si, hacia el sol, sale por el cristal de una ventana. */
const MANCHAS = /* glsl */`
  vec3 sol = vec3(${SOL.toArray().map(x => x.toFixed(4)).join(',')});
  float hastaPared = (${(-PARED_LADO).toFixed(2)} - vSitio.x) / sol.x;
  vec3 sale = vSitio + sol * hastaPared;
  float suaviza = .02 + hastaPared * .022, entra = 0.;
  ${VENTANAS.map(z => `entra += smoothstep(suaviza, -suaviza, abs(sale.z - (${z.toFixed(2)})) - ${VENTANA.ancho.toFixed(2)}) * smoothstep(-suaviza, suaviza, abs(sale.z - (${z.toFixed(2)})) - .025);`).join('\n  ')}
  entra *= smoothstep(suaviza, -suaviza, abs(sale.y - ${((VENTANA.de + VENTANA.a) / 2).toFixed(3)}) - ${((VENTANA.a - VENTANA.de) / 2).toFixed(3)}) * smoothstep(-suaviza, suaviza, abs(sale.y - 3.05) - .025);
  outgoingLight += diffuseColor.rgb * vec3(1.25, .98, .66) * entra * step(.05, hastaPared) * .85;`;

/** Taza, tapa y cisterna. Ocupa lo mismo que las cajas contra las que choca la flecha. */
const vater: Forma = (x, y, z) => {
  const Z = z - 15.06;
  let d = Math.max(elipse(x, y - 0.44, Z, 0.2, 0.3, 0.26), y - 0.4);
  d = unir(d, tubo(x, y, z, { x: 0, y: 0.03, z: 15.14 }, { x: 0, y: 0.25, z: 15.14 }, 0.13, 0.12), 0.08);
  const aro = Math.max(elipse(x, y - 0.42, Z, 0.21, 0.3, 0.27), Math.abs(y - 0.418) - 0.032);
  const caja = (cx: number, cy: number, cz: number, r: number) => {
    const a = Math.max(Math.abs(x) - cx, 0), b = Math.max(Math.abs(y - cy) - cz, 0), c = Math.max(Math.abs(z - 15.38) - r, 0);
    return Math.sqrt(a * a + b * b + c * c) - 0.02;
  };
  return Math.min(unir(d, aro, 0.012), caja(0.2, 0.67, 0.22, 0.09), caja(0.22, 0.915, 0.015, 0.11)) * 0.9;
};

function letrero(texto: string, ancho: number, alto: number, tinta: string, fondo: string | null, letra: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = ancho;
  c.height = alto;
  const g = c.getContext('2d')!;
  if (fondo) { g.fillStyle = fondo; g.fillRect(0, 0, ancho, alto); }
  g.fillStyle = tinta;
  g.font = letra;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(texto, ancho / 2, alto / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** El cuarto de baño, en metros reales: las paredes están donde las nota la flecha. */
export function crearSala(): THREE.Group {
  const sala = new THREE.Group();
  const poner = (g: THREE.BufferGeometry, m: THREE.Material, sombra = false) => {
    const malla = new THREE.Mesh(g, m);
    malla.receiveShadow = true;
    malla.castShadow = sombra;
    sala.add(malla);
    return malla;
  };
  const L = -PARED_LADO, R = PARED_LADO, F = -PARED_FONDO, D = DETRAS;

  // ---------- Paredes, suelo y techo ----------
  const [tono, relieve, brillo] = baldosas(8, (_, __, azar) => {
    const k = 0.86 + azar() * 0.2;
    return [70 * k, 158 * k + azar() * 8, 150 * k + azar() * 10];
  }, [214, 208, 192], { junta: 0.022, panza: 0.1, torcida: 0.05, brillo: 0.16 });
  const azulejo = retocar(new THREE.MeshPhysicalMaterial({ map: tono, normalMap: relieve, normalScale: new THREE.Vector2(0.8, 0.8), roughnessMap: brillo, roughness: 1, clearcoat: 0.4, clearcoatRoughness: 0.12 }), { luz: MANCHAS });
  const yeso = retocar(new THREE.MeshStandardMaterial({ color: 0xfff3dc, roughness: 0.92 }), {
    color: 'diffuseColor.rgb *= .94 + .09 * ruido(vSitio * 3.) + .03 * ruido(vSitio * 60.);',
    luz: MANCHAS,
  });
  const [losa, losaRelieve, losaBrillo] = baldosas(6, (i, j, azar) => {
    const k = 0.92 + azar() * 0.12;
    return (i + j) % 2 ? [236 * k, 224 * k, 198 * k] : [26 * k, 70 * k, 64 * k];
  }, [120, 112, 98], { junta: 0.01, panza: 0.02, torcida: 0.018, brillo: 0.2 });
  const suelo = retocar(new THREE.MeshPhysicalMaterial({ map: losa, normalMap: losaRelieve, normalScale: new THREE.Vector2(0.5, 0.5), roughnessMap: losaBrillo, roughness: 1, clearcoat: 0.5, clearcoatRoughness: 0.18 }), { luz: MANCHAS });

  poner(plano(v3(L, 0, D), v3(2 * R, 0, 0), v3(0, 0, -LARGO), 1.9), suelo);
  poner(plano(v3(L, TECHO, F), v3(2 * R, 0, 0), v3(0, 0, LARGO)), yeso);
  for (const [de, a, m] of [[0, ALICATADO, azulejo], [ALICATADO, TECHO, yeso]] as const) {
    const alto = v3(0, a - de, 0);
    poner(plano(v3(L, de, F), v3(2 * R, 0, 0), alto, 1.2), m);
    poner(plano(v3(R, de, F), v3(0, 0, LARGO), alto, 1.2), m);
    poner(plano(v3(L, de, D), v3(0, 0, -LARGO), alto, 1.2), m);
    poner(plano(v3(R, de, D), v3(-2 * R, 0, 0), alto, 1.2), m);
  }

  // ---------- Cenefa, rodapié y moldura ----------
  const verde = new THREE.MeshPhysicalMaterial({ color: 0x0f3f3a, roughness: 0.2, clearcoat: 0.7, clearcoatRoughness: 0.1 });
  const blanco = new THREE.MeshStandardMaterial({ color: 0xf6eedc, roughness: 0.6 });
  const liston = (y: number, alto: number, grueso: number, m: THREE.Material) => {
    for (const x of [L + grueso / 2, R - grueso / 2]) poner(new THREE.BoxGeometry(grueso, alto, LARGO), m).position.set(x, y, MEDIO);
    poner(new THREE.BoxGeometry(2 * R, alto, grueso), m).position.set(0, y, F + grueso / 2);
  };
  liston(ALICATADO + 0.035, 0.07, 0.03, verde);
  liston(ALICATADO - 0.17, 0.04, 0.008, verde);
  liston(0.07, 0.14, 0.025, verde);
  liston(TECHO - 0.05, 0.1, 0.07, blanco);
  liston(TECHO - 0.12, 0.04, 0.04, blanco);

  // ---------- Ventanas ----------
  const cristal = retocar(new THREE.MeshBasicMaterial({ color: 0xffffff }), {
    color: 'diffuseColor.rgb = mix(vec3(1.9, 1.75, 1.45), vec3(1.5, 1.95, 2.5), smoothstep(2.3, 3.8, vSitio.y)) * (1.5 + .5 * ruido(vSitio * vec3(1., 2.2, 2.2)));',
  });
  const madera = new THREE.MeshPhysicalMaterial({ color: 0xf3ead6, roughness: 0.45, clearcoat: 0.3 });
  const alto = VENTANA.a - VENTANA.de, medioY = (VENTANA.a + VENTANA.de) / 2;
  for (const z of VENTANAS) {
    poner(plano(v3(L + 0.004, VENTANA.de, z + VENTANA.ancho), v3(0, 0, -2 * VENTANA.ancho), v3(0, alto, 0)), cristal).receiveShadow = false;
    const barra = (y: number, h: number, dz: number, w: number, grueso = 0.05) => poner(new THREE.BoxGeometry(grueso, h, w), madera).position.set(L + grueso / 2, y, z + dz);
    for (const s of [-1, 1]) {
      barra(medioY, alto + 0.18, s * (VENTANA.ancho + 0.045), 0.09);
      barra(medioY + s * (alto / 2 + 0.045), 0.09, 0, VENTANA.ancho * 2 + 0.18);
    }
    barra(medioY, alto, 0, 0.045, 0.035);
    barra(3.05, 0.045, 0, VENTANA.ancho * 2, 0.035);
    barra(VENTANA.de - 0.1, 0.035, 0, VENTANA.ancho * 2 + 0.3, 0.09);
  }
  // Haces de luz con el vapor de la ducha.
  const haz = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vUv; void main() {
      float a = smoothstep(0., .22, vUv.x) * smoothstep(1., .78, vUv.x) * pow(1. - vUv.y, 1.6);
      gl_FragColor = vec4(vec3(1., .86, .62) * a * .055, 1.); }`,
  });
  const caida = SOL.clone().multiplyScalar(-3.4);
  for (const z of VENTANAS) for (const y of [2.45, 2.85, 3.25, 3.65]) {
    const g = plano(v3(L + 0.05, y, z - VENTANA.ancho), v3(0, 0, 2 * VENTANA.ancho), caida);
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    const m = poner(g, haz);
    m.receiveShadow = false;
    m.userData.haz = true;
  }

  // ---------- Lámparas ----------
  const opalo = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.5, 1.8) });
  const laton = new THREE.MeshStandardMaterial({ color: 0xc79a4b, metalness: 1, roughness: 0.25 });
  for (const z of [-0.4, -4.85, -9.35, -13.6]) {
    poner(new THREE.SphereGeometry(0.15, 28, 20), opalo).position.set(0, TECHO - 0.24, z);
    poner(new THREE.CylinderGeometry(0.075, 0.11, 0.1, 28), laton).position.set(0, TECHO - 0.05, z);
  }

  // ---------- Espejos y toallas, a ras de pared ----------
  const espejo = new THREE.MeshStandardMaterial({ color: 0xe6eef0, metalness: 1, roughness: 0.03 });
  const toalla = (color: number) => retocar(new THREE.MeshPhysicalMaterial({ color, roughness: 1, sheen: 0.4, sheenRoughness: 0.7, sheenColor: color }), {
    color: 'diffuseColor.rgb *= .8 + .3 * ruido(vSitio * 260.); if (abs(vSitio.y + .27) < .035 && abs(vSitio.y + .27) > .012) diffuseColor.rgb = vec3(.93, .87, .74);',
  });
  for (const z of [-3.9, -8.7, -13]) {
    const aro = poner(new THREE.TorusGeometry(0.43, 0.028, 14, 60), laton), luna = poner(new THREE.CircleGeometry(0.42, 56), espejo);
    for (const o of [aro, luna]) { o.rotation.y = -Math.PI / 2; o.position.set(R - 0.025, 2.55, z); }
  }
  [[-1.6, 0xd9482f], [-6.3, 0xf2b632], [-10.9, 0xd9482f]].forEach(([z, color]) => {
    // Una tela doblada sobre la barra, con sus pliegues.
    const g = new THREE.PlaneGeometry(0.5, 0.85, 40, 30), p = g.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), cae = Math.min(1, (0.425 - y) / 0.5);
      p.setZ(i, 0.012 * Math.sin(x * 34 + y * 2) * cae + 0.035 - 0.03 * Math.max(0, (y - 0.38) / 0.045) ** 2);
      p.setX(i, x * (1 - 0.06 * cae));
    }
    g.computeVertexNormals();
    const m = poner(g, toalla(color!));
    m.rotation.y = -Math.PI / 2;
    m.position.set(R - 0.025, 1.12, z!);
    const barra = poner(new THREE.CylinderGeometry(0.012, 0.012, 0.66, 14), laton);
    barra.rotation.x = Math.PI / 2;
    barra.position.set(R - 0.05, 1.535, z!);
    for (const s of [-1, 1]) {
      const tope = poner(new THREE.SphereGeometry(0.024, 16, 12), laton);
      tope.position.set(R - 0.05, 1.535, z! + s * 0.33);
    }
  });

  // ---------- El váter y su cadena ----------
  const loza = new THREE.MeshPhysicalMaterial({ color: 0xfbf8f1, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, vertexColors: true });
  poner(mallar(vater, [-0.28, -0.03, 14.74], [0.28, 0.99, 15.54], 0.012), loza, true);
  const boton = poner(new THREE.CylinderGeometry(0.028, 0.028, 0.015, 24), laton);
  boton.position.set(0, 0.958, F + 0.12);
  const rollo = new THREE.Group();
  const papel = new THREE.MeshStandardMaterial({ color: 0xfdfaf2, roughness: 0.95 });
  const cilindro = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.11, 32), papel);
  cilindro.rotation.z = Math.PI / 2;
  const hoja = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.26, 0.002), papel);
  hoja.position.set(0, -0.13, 0.06);
  rollo.add(cilindro, hoja);
  rollo.position.set(0.55, 0.72, F + 0.075);
  sala.add(rollo);
  // Cuadro encima del váter.
  const cuadro = poner(new THREE.PlaneGeometry(0.82, 0.41), new THREE.MeshStandardMaterial({ map: letrero('OCUPADO', 1024, 512, '#c93a22', '#f7ecd2', '900 190px system-ui, sans-serif'), roughness: 0.5 }));
  cuadro.position.set(0, 2.5, F + 0.03);
  poner(new THREE.BoxGeometry(0.92, 0.51, 0.024), verde).position.set(0, 2.5, F + 0.014);

  // ---------- Metros en el suelo ----------
  const tinta = new THREE.MeshStandardMaterial({ color: 0xf1b52f, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2 });
  for (let m = 2; m <= 14; m++) {
    const principal = m % 2 === 0;
    poner(plano(v3(L + 0.06, 0.002, -m + 0.0125), v3(principal ? 0.7 : 0.25, 0, 0), v3(0, 0, -0.04)), tinta);
    if (!principal) continue;
    const numero = new THREE.MeshStandardMaterial({ map: letrero(`${m} m`, 256, 128, '#f1b52f', null, '900 84px system-ui, sans-serif'), transparent: true, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2 });
    poner(plano(v3(L + 0.05, 0.003, -m + 0.52), v3(0.74, 0, 0), v3(0, 0, -0.44), 1), numero).geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  }
  return sala;
}
