import * as THREE from 'three';
import { Arquero } from './arquero.ts';
import { normalDe, piel } from './cuerpo.ts';
import { Tira, V } from './malla.ts';
import { Flecha } from './flecha.ts';
import { Personaje } from './personaje.ts';
import { PARED_FONDO, PARED_LADO, TECHO, type Punto } from './reglas.ts';
import { SOL, crearSala } from './sala.ts';

export interface Pose { p: THREE.Vector3; q: THREE.Quaternion; fov: number }

const ARRIBA = new THREE.Vector3(0, 1, 0);
export function mirarA(p: THREE.Vector3, a: THREE.Vector3, fov: number): Pose {
  return { p, q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(p, a, ARRIBA)), fov };
}

/** Aparta la cámara de las paredes y del barrigón, que tiene la barriga en `b`. */
export function despejar(p: THREE.Vector3, b: Punto): THREE.Vector3 {
  const x = p.x - b.x, y = p.y - b.y, z = -p.z - b.z;
  if (Math.abs(x) < 1.6 && Math.abs(z) < 1.3) {
    const falta = 0.45 - piel(x, y, z);
    if (falta > 0) {
      const n = normalDe(piel, x, y, z);
      p.add(new THREE.Vector3(n.x * falta, n.y * falta, -n.z * falta));
    }
  }
  p.x = THREE.MathUtils.clamp(p.x, 0.25 - PARED_LADO, PARED_LADO - 0.25);
  p.y = THREE.MathUtils.clamp(p.y, 0.18, TECHO - 0.35);
  p.z = Math.max(p.z, 0.4 - PARED_FONDO);
  return p;
}

/** Puntos redondos que miran a cámara: burbujas, guía y trayectoria anterior. */
function puntos(n: number, burbuja: boolean, color: number, opacidad: number): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('tam', new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { alto: { value: 1 }, color: { value: new THREE.Color(color) }, opacidad: { value: opacidad } },
    vertexShader: /* glsl */`
      attribute float tam; uniform float alto; varying float vCerca;
      void main() {
        vec4 q = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * q;
        gl_PointSize = tam * alto * projectionMatrix[1][1] / max(.1, -q.z);
        vCerca = smoothstep(.35, .9, -q.z);
      }`,
    fragmentShader: burbuja ? /* glsl */`
      varying float vCerca;
      void main() {
        vec2 q = gl_PointCoord * 2. - 1.; float r = length(q);
        if (r > 1.) discard;
        float borde = smoothstep(.55, .97, r) * smoothstep(1., .94, r);
        vec3 iris = .75 + .25 * cos(vec3(0., 2.1, 4.2) + r * 9. + q.y * 3.);
        float brillo = smoothstep(.24, .06, distance(q, vec2(-.4, -.45))) + .4 * smoothstep(.16, .04, distance(q, vec2(.42, .48)));
        gl_FragColor = vec4(iris + brillo, (borde * .5 + brillo * .9 + .035) * vCerca);
        #include <colorspace_fragment>
      }` : /* glsl */`
      uniform vec3 color; uniform float opacidad; varying float vCerca;
      void main() {
        float r = length(gl_PointCoord * 2. - 1.), f = fwidth(r);
        gl_FragColor = vec4(color, smoothstep(1., 1. - f * 1.5, r) * opacidad * vCerca);
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Points(g, m);
  o.frustumCulled = false;
  return o;
}

interface Trozo { p: THREE.Vector3; v: THREE.Vector3; giro: THREE.Euler; w: THREE.Vector3; vida: number; tam: number; freno: number }

const BURBUJAS = 44, TROZOS = 150;

export class Escena {
  readonly lienzo = document.createElement('canvas');
  readonly mundo = new THREE.Scene();
  readonly personaje: Personaje;
  readonly arquero: Arquero;
  private camara = new THREE.PerspectiveCamera(46, 1, 0.05, 30);
  private pintor: THREE.WebGLRenderer;
  private ambiente = new THREE.HemisphereLight(0xfff6e6, 0xb9b39a, 1);
  private burbujas = puntos(BURBUJAS, true, 0xffffff, 1);
  private semillas = Array.from({ length: BURBUJAS }, () => ({ x: Math.random(), y: Math.random(), z: Math.random(), f: Math.random() * 7 }));
  private guia = puntos(12, false, 0xfff3c4, 0.95);
  private rastro = puntos(90, false, 0xffffff, 0.5);
  private estela: Tira;
  private trozos: Trozo[] = [];
  private papeles: THREE.InstancedMesh;
  private ancho = 1;
  private alto = 1;
  // Resolución: baja si el móvil no llega, pero solo si bajarla sirve de algo.
  private densidad = Math.min(devicePixelRatio || 1, 2);
  private ritmo = { cuadros: -40, suma: 0, antes: 0, fijo: false };

  private constructor(personaje: Personaje, arquero: Arquero, sala: THREE.Group) {
    this.personaje = personaje;
    this.arquero = arquero;
    this.lienzo.className = 'lienzo';
    this.pintor = new THREE.WebGLRenderer({ canvas: this.lienzo, antialias: true, powerPreference: 'high-performance' });
    this.pintor.toneMapping = THREE.ACESFilmicToneMapping;
    this.pintor.toneMappingExposure = 1.12;
    this.pintor.shadowMap.enabled = true;
    this.pintor.shadowMap.type = THREE.PCFShadowMap;

    const sol = new THREE.DirectionalLight(0xffe6c4, 2.5);
    // Un solo mapa de sombras alargado cubre toda la sala, así que no se mueve ni parpadea.
    sol.target.position.set(0, 1, -5.6);
    sol.position.copy(sol.target.position).addScaledVector(SOL, 9);
    sol.castShadow = true;
    sol.shadow.mapSize.set(1024, 4096);
    sol.shadow.camera.up.set(0, 0, 1);
    Object.assign(sol.shadow.camera, { left: -2.6, right: 2.6, top: 8.2, bottom: -8.2, near: 1, far: 18 });
    sol.shadow.normalBias = 0.012;
    sol.shadow.bias = -0.0004;
    this.estela = new Tira(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false }), 16, 8);
    this.papeles = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1.4), new THREE.MeshStandardMaterial({ roughness: 0.5, side: THREE.DoubleSide }), TROZOS);
    this.papeles.frustumCulled = false;
    this.papeles.count = 0;
    this.papeles.setColorAt(0, new THREE.Color());
    this.guia.renderOrder = this.rastro.renderOrder = 2;
    this.mundo.add(sala, sol, sol.target, this.ambiente, personaje.grupo, arquero.grupo, this.burbujas, this.guia, this.rastro, this.estela.malla, this.papeles);
    // iPhone puede quitarle la tarjeta gráfica a una app en segundo plano: al volver hay que rehacer los reflejos.
    this.lienzo.addEventListener('webglcontextrestored', () => this.reflejos());
  }

  /** Se crea por partes para no congelar la pantalla. */
  static async crear(): Promise<Escena> {
    const respiro = () => new Promise(r => setTimeout(r, 16));
    await respiro();
    const sala = crearSala();
    await respiro();
    const arquero = new Arquero();
    await respiro();
    const personaje = new Personaje();
    await respiro();
    const escena = new Escena(personaje, arquero, sala);
    // Una flecha escondida mantiene listos sus materiales: el primer tiro no da tirones.
    const molde = new Flecha();
    molde.poner(new THREE.Vector3(0, 1, -3), new THREE.Vector3(0, 0, -1));
    escena.mundo.add(molde.grupo);
    // La foto de los reflejos usa sus propias variantes de los materiales: se preparan antes, sin bloquear.
    const foto = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace });
    escena.pintor.setRenderTarget(foto);
    const lista = escena.pintor.compileAsync(escena.mundo, escena.camara);
    escena.pintor.setRenderTarget(null);
    await lista;
    foto.dispose();
    escena.reflejos();
    await escena.pintor.compileAsync(escena.mundo, escena.camara);
    escena.medir(32, 32);
    escena.pintar(mirarA(new THREE.Vector3(0, 1.6, 2), new THREE.Vector3(0, 1.2, -7), 60), { x: 0, y: 0, z: 0 }, 0, 0, 0);
    molde.grupo.visible = false;
    return escena;
  }

  /** La sala se fotografía a sí misma: de ahí salen la luz de relleno y los reflejos de esmalte, latón y piel. */
  private reflejos(): void {
    const fuera: THREE.Object3D[] = [this.personaje.grupo, this.arquero.grupo, this.burbujas, this.guia, this.rastro, this.estela.malla, this.papeles];
    this.mundo.traverse(o => { if (o.userData.haz) fuera.push(o); });
    const veian = fuera.map(o => o.visible);
    for (const o of fuera) o.visible = false;
    this.mundo.environment?.dispose();
    this.mundo.environment = null;
    this.ambiente.intensity = 3.1;
    const generador = new THREE.PMREMGenerator(this.pintor);
    this.mundo.environment = generador.fromScene(this.mundo, 0.03, 0.05, 40, { position: new THREE.Vector3(0, 1.7, -6) }).texture;
    generador.dispose();
    this.ambiente.intensity = 0.5;
    this.mundo.environmentIntensity = 0.8;
    fuera.forEach((o, i) => { o.visible = veian[i]!; });
  }

  medir(ancho: number, alto: number): void {
    this.ancho = Math.max(1, ancho);
    this.alto = Math.max(1, alto);
    this.pintor.setPixelRatio(this.densidad);
    this.pintor.setSize(this.ancho, this.alto, false);
    this.camara.aspect = this.ancho / this.alto;
    for (const o of [this.burbujas, this.guia, this.rastro]) o.material.uniforms.alto!.value = this.alto * this.densidad * 0.5;
  }

  /** Dónde cae un punto en la pantalla, en puntos de CSS, o null si queda detrás. */
  enPantalla(p: THREE.Vector3): { x: number; y: number } | null {
    const q = p.clone().project(this.camara);
    return q.z > 1 ? null : { x: (q.x * 0.5 + 0.5) * this.ancho, y: (0.5 - q.y * 0.5) * this.alto };
  }

  ponerGuia(lista: Punto[]): void { this.repartir(this.guia, lista, u => 0.034 - 0.02 * u); }
  ponerRastro(lista: Punto[]): void { this.repartir(this.rastro, lista, () => 0.032); }

  private repartir(o: THREE.Points, lista: Punto[], tam: (u: number) => number): void {
    const p = o.geometry.attributes.position as THREE.BufferAttribute, t = o.geometry.attributes.tam as THREE.BufferAttribute;
    const n = Math.min(lista.length, p.count);
    for (let i = 0; i < n; i++) {
      p.setXYZ(i, lista[i]!.x, lista[i]!.y, -lista[i]!.z);
      t.setX(i, tam(i / n));
    }
    p.needsUpdate = t.needsUpdate = true;
    o.geometry.setDrawRange(0, n);
    o.visible = n > 0;
  }

  /** Rastro de aire tras la flecha: los últimos puntos por los que ha pasado la cola. */
  ponerEstela(linea: THREE.Vector3[] | null): void {
    this.estela.malla.visible = !!linea;
    if (linea) this.estela.poner(linea, ARRIBA, u => [0.001 + 0.03 * u, 0.001 + 0.03 * u]);
  }

  /** Confeti o gotas que salen de `p` hacia `n`. */
  salpicar(p: THREE.Vector3, n: THREE.Vector3, cuantos: number, colores: number[], fuerza: number, tam: number, freno: number): void {
    const tinte = new THREE.Color();
    for (let i = 0; i < cuantos; i++) {
      const k = this.trozos.length < TROZOS ? this.trozos.length : Math.floor(Math.random() * TROZOS);
      const v = new THREE.Vector3().randomDirection().multiplyScalar(0.75).add(n).multiplyScalar(fuerza * (0.4 + Math.random() * 0.8));
      v.y += fuerza * 0.35;
      this.trozos[k] = {
        p: p.clone(), v, giro: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), w: new THREE.Vector3().randomDirection().multiplyScalar(14),
        vida: 1.6 + Math.random() * 1.4, tam: tam * (0.6 + Math.random() * 0.7), freno,
      };
      this.papeles.setColorAt(k, tinte.set(colores[i % colores.length]!));
    }
    this.papeles.instanceColor!.needsUpdate = true;
  }

  quitarTrozos(): void { this.trozos = []; }

  private moverTrozos(dt: number): void {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    this.trozos.forEach((t, i) => {
      t.vida -= dt;
      if (t.p.y > 0.012) {
        t.v.y -= 9.8 * dt;
        t.v.multiplyScalar(Math.exp(-t.freno * dt));
        t.p.addScaledVector(t.v, dt);
        t.giro.x += t.w.x * dt;
        t.giro.y += t.w.y * dt;
      } else { t.p.y = 0.01; t.giro.set(Math.PI / 2, 0, t.w.z); }
      m.compose(t.p, q.setFromEuler(t.giro), s.setScalar(t.tam * THREE.MathUtils.clamp(t.vida * 4, 0, 1)));
      this.papeles.setMatrixAt(i, m);
    });
    this.papeles.count = this.trozos.length;
    this.papeles.instanceMatrix.needsUpdate = true;
  }

  /** Pompas de jabón que se lleva el viento de la tanda. */
  private moverBurbujas(viento: Punto, dt: number, reloj: number): void {
    const p = this.burbujas.geometry.attributes.position as THREE.BufferAttribute, t = this.burbujas.geometry.attributes.tam as THREE.BufferAttribute;
    const vuelta = (n: number) => n - Math.floor(n);
    this.semillas.forEach((s, i) => {
      s.x = vuelta(s.x + ((viento.x * 0.7 + 0.05 * Math.sin(reloj + s.f * 3)) * dt) / 3.6);
      s.y = vuelta(s.y + ((0.1 + 0.05 * Math.sin(reloj * 1.3 + s.f)) * dt) / 3.4);
      s.z = vuelta(s.z + (viento.z * 0.7 * dt) / 13);
      p.setXYZ(i, -1.8 + s.x * 3.6, 0.3 + s.y * 3.4 + 0.04 * Math.sin(reloj * 1.9 + s.f * 5), -0.8 - s.z * 13);
      // Nacen y desaparecen poco a poco en los bordes.
      const borde = Math.min(1, 9 * Math.min(s.x, 1 - s.x, s.y, 1 - s.y, s.z, 1 - s.z));
      t.setX(i, (0.035 + 0.075 * vuelta(s.f * 3.7)) * borde);
    });
    p.needsUpdate = t.needsUpdate = true;
  }

  pintar(pose: Pose, viento: Punto, dt: number, dtLento: number, reloj: number): void {
    this.moverBurbujas(viento, dtLento, reloj);
    this.moverTrozos(dtLento);
    this.camara.position.copy(pose.p);
    this.camara.quaternion.copy(pose.q);
    if (this.camara.fov !== pose.fov) this.camara.fov = pose.fov;
    this.camara.updateProjectionMatrix();
    this.camara.updateMatrixWorld();
    this.pintor.render(this.mundo, this.camara);
    this.vigilar(dt);
  }

  private vigilar(dt: number): void {
    const r = this.ritmo;
    if (r.fijo || ++r.cuadros <= 0) return;
    r.suma += dt;
    if (r.cuadros < 50) return;
    const media = r.suma / r.cuadros;
    r.suma = 0;
    r.cuadros = -5;
    if (r.antes && media > r.antes * 0.9) {
      // Bajar no ayudó (por ejemplo, el ahorro de batería limita a 30): se deja como estaba.
      this.densidad = Math.min(this.densidad + 0.3, devicePixelRatio || 1, 2);
      r.fijo = true;
    } else if (media > 1 / 48 && this.densidad > 1.1) {
      r.antes = media;
      this.densidad -= 0.3;
    } else return;
    this.medir(this.ancho, this.alto);
  }
}

/** Punto medio entre dos poses, con la entrada y la salida suaves. */
export function entrePoses(a: Pose, b: Pose, u: number): Pose {
  const s = u * u * u * (u * (u * 6 - 15) + 10);
  return { p: a.p.clone().lerp(b.p, s), q: a.q.clone().slerp(b.q, s), fov: a.fov + (b.fov - a.fov) * s };
}

export { V };
