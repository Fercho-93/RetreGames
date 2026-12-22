import * as THREE from 'three';
import { retocar } from './malla.ts';
import { COLA, PUNTA } from './reglas.ts';

const FRENTE = new THREE.Vector3(0, 0, -1);
const VENTOSA_FONDO = 0.105;

/** Campana de goma, de la boca (z = -PUNTA) al cuello, con labio y nervio. */
function campana(): THREE.BufferGeometry {
  const perfil: [number, number][] = [
    [0.012, 0.03], [0.026, 0.026], [0.043, 0.016], [0.052, 0.006], [0.0585, 0], [0.0625, 0.002], [0.064, 0.008], [0.0615, 0.014],
    [0.058, 0.02], [0.0565, 0.034], [0.053, 0.05], [0.045, 0.064], [0.034, 0.073], [0.024, 0.078], [0.021, 0.082], [0.0215, 0.088],
    [0.0215, 0.098], [0.019, VENTOSA_FONDO], [0.011, VENTOSA_FONDO + 0.002],
  ];
  const g = new THREE.LatheGeometry(perfil.map(([r, a]) => new THREE.Vector2(r, a)), 48);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, -PUNTA);
  return g;
}

/** Tres plumas algo curvadas: son las que la enderezan y la hacen girar. */
function plumas(): THREE.BufferGeometry {
  const pos: number[] = [], caras: number[] = [];
  const N = 14, M = 4, largo = 0.17, desde = COLA - 0.03 - largo;
  for (let k = 0; k < 3; k++) {
    const giro = (k / 3) * Math.PI * 2 + Math.PI / 2, base = pos.length / 3;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
      const u = i / N, w = j / M;
      const alto = 0.045 * Math.min(1, u * 1.9) ** 0.7 * (u > 0.93 ? 1 - (u - 0.93) * 3 : 1);
      const r = 0.009 + alto * w, a = giro + u * 0.22 + w * w * 0.12;
      pos.push(Math.cos(a) * r, Math.sin(a) * r, desde + largo * u + w * 0.02);
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const a = base + i * (M + 1) + j, b = a + M + 1;
      caras.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(caras);
  g.computeVertexNormals();
  return g;
}

function geometrias() {
  const varilla = new THREE.CylinderGeometry(0.0095, 0.0095, COLA + PUNTA - VENTOSA_FONDO + 0.01, 16, 32);
  varilla.rotateX(Math.PI / 2);
  varilla.translate(0, 0, (COLA - PUNTA + VENTOSA_FONDO) / 2 - 0.005);
  const perfil = [[0, 0], [0.0098, 0], [0.0105, 0.006], [0.0105, 0.018], [0.007, 0.024], [0, 0.024]] as const;
  const culatin = new THREE.LatheGeometry(perfil.map(([r, a]) => new THREE.Vector2(r, a)), 16);
  culatin.rotateX(Math.PI / 2);
  culatin.translate(0, 0, COLA - 0.018);
  return { campana: campana(), varilla, plumas: plumas(), culatin };
}
let piezas: ReturnType<typeof geometrias> | null = null;

/** El desatascador-flecha. Apunta a -z y su origen es el centro de masas, como en las reglas. */
export class Flecha {
  readonly grupo = new THREE.Group();
  private giro = new THREE.Group();
  private uniforms = { flexion: { value: new THREE.Vector3() }, aplasta: { value: 0 } };

  constructor() {
    const g = (piezas ??= geometrias());
    // `flexion.z` elige la forma: 0, varilla libre en el aire; 1, sujeta por la ventosa.
    const vertice = /* glsl */`
      float enLibre = (position.z - .15) / .4; enLibre = 1.6 * (enLibre * enLibre - .35);
      float enPared = max(0., (position.z + .25) / .8); enPared = enPared * enPared * 1.5;
      float boca = smoothstep(-.15, -.25, position.z) * aplasta;
      transformed.xy *= 1. + boca * .3;
      transformed.z += boca * .045;
      transformed.xy += flexion.xy * mix(enLibre, enPared, flexion.z);`;
    const poner = (geo: THREE.BufferGeometry, m: THREE.Material, r: { color?: string; brillo?: string } = {}) => {
      const malla = new THREE.Mesh(geo, retocar(m, { comun: 'uniform vec3 flexion; uniform float aplasta;', vertice, uniforms: this.uniforms, ...r }));
      malla.castShadow = true;
      malla.receiveShadow = true;
      malla.frustumCulled = false;
      this.giro.add(malla);
    };
    poner(g.campana, new THREE.MeshPhysicalMaterial({ color: 0xb5170f, roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.3, side: THREE.DoubleSide }),
      { brillo: 'roughnessFactor += (ruido(vSitio * 90.) - .5) * .2;' });
    poner(g.varilla, new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.25 }), {
      color: /* glsl */`
        float veta = ruido(vec3(vSitio.xy * 260., vSitio.z * 9.)) * .6 + ruido(vec3(vSitio.xy * 700., vSitio.z * 22.)) * .4;
        vec3 palo = mix(vec3(.42, .2, .07), vec3(.78, .5, .24), veta);
        float z = vSitio.z;
        if ((z > .30 && z < .315) || (z > .325 && z < .345)) palo = vec3(.02, .16, .4);
        if (z > .315 && z < .325) palo = vec3(.9, .8, .3);
        diffuseColor.rgb = palo;`,
    });
    poner(g.plumas, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, side: THREE.DoubleSide }), {
      color: /* glsl */`
        float r = length(vSitio.xy);
        float barba = .82 + .18 * sin((vSitio.z - r * .8) * 1500.);
        float cual = atan(vSitio.y, vSitio.x);
        vec3 pluma = cual > .9 && cual < 2.3 ? vec3(.95, .6, .03) : vec3(.05, .35, .7);
        diffuseColor.rgb = pluma * barba * (.75 + r * 6.);`,
    });
    poner(g.culatin, new THREE.MeshPhysicalMaterial({ color: 0xf0a81c, roughness: 0.3, clearcoat: 0.6 }));
    this.grupo.add(this.giro);
  }

  /** `p`: centro de masas y `d`: hacia dónde apunta, en ejes del dibujo. */
  poner(p: THREE.Vector3, d: THREE.Vector3, giro = 0): void {
    this.grupo.quaternion.setFromUnitVectors(FRENTE, d);
    // La goma se aplasta contra la superficie: quien avanza es el palo.
    this.grupo.position.copy(p).addScaledVector(d, this.uniforms.aplasta.value * 0.045);
    this.giro.rotation.z = giro;
  }

  /** Cuánto se dobla el palo, en metros y en los ejes de la flecha sin girar. */
  doblar(x: number, y: number, sujeta: boolean): void {
    const c = Math.cos(-this.giro.rotation.z), s = Math.sin(-this.giro.rotation.z);
    this.uniforms.flexion.value.set(x * c - y * s, x * s + y * c, sujeta ? 1 : 0);
  }

  aplastar(cuanto: number): void { this.uniforms.aplasta.value = cuanto; }

  /** La geometría se comparte entre flechas; los materiales, no. */
  soltar(): void {
    this.grupo.removeFromParent();
    this.giro.traverse(o => { if (o instanceof THREE.Mesh) (o.material as THREE.Material).dispose(); });
  }
}
