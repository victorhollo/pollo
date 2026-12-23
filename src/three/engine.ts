// Yhteinen piirtäjä lyhyille 3D-animaatioille (kaaviot, leimasin, mitalit). Yksi piirtopinta riittää kaikille:
// jokainen kuva kopioidaan kohteen omalle pinnalle, ja näytönohjain vapautuu, kun mikään ei enää liiku.
import { BoxGeometry, BufferAttribute, type Camera, Color, DirectionalLight, DynamicDrawUsage, Euler, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshDepthMaterial, MeshStandardMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, Scene, ShadowMaterial, SRGBColorSpace, Vector3, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { C } from './stage';

/* ---------- Pyöristetyt palikat: jokainen kuva lähettää vain mitat, muodon laskee näytönohjain ---------- */
const cube = (() => {
  const SEG = 7, g = new BoxGeometry(2, 2, 2, SEG, SEG, SEG), p = g.attributes.position, n: number[] = [], s: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const a = [p.getX(i), p.getY(i), p.getZ(i)];
    const v = a.map((c) => Math.sign(c) * Math.tan((((Math.abs(c) - 1 / SEG) / (1 - 1 / SEG)) * Math.PI) / 4));
    const l = Math.hypot(...v);
    n.push(...v.map((c) => c / l));
    s.push(...a.map(Math.sign));
  }
  return { n, s, idx: [...g.index!.array] };
})();
const VERT = {
  head: `attribute vec3 bMid; attribute vec3 bHalf; attribute vec2 bEdge; attribute vec4 bTurn;
    vec3 bSpin(vec3 v){ return v + 2. * cross(bTurn.xyz, cross(bTurn.xyz, v) + bTurn.w * v); }
    void main() {`,
  normal: 'vec3 objectNormal = bSpin(normal);',
  // position = kulman suunta (±1), normal = pyöristyksen suunta; koko voi muuttua ilman, että kulmat venyvät
  begin: `vec3 bQ = max(vec3(0.), min(vec3(bEdge.x), bHalf));
    vec3 transformed = position * (bHalf - bQ) + normal * bQ;
    transformed.y = max(transformed.y, bEdge.y - bMid.y);
    transformed = bMid + bSpin(transformed);`,
};
const boxed = (v: string) => v.replace('void main() {', VERT.head).replace('#include <beginnormal_vertex>', VERT.normal).replace('#include <begin_vertex>', VERT.begin);

export class Boxes extends InstancedBufferGeometry {
  private mid: InstancedBufferAttribute;
  private half: InstancedBufferAttribute;
  private edge: InstancedBufferAttribute;
  private turns: InstancedBufferAttribute;
  private col: InstancedBufferAttribute;
  constructor(readonly n: number) {
    super();
    this.instanceCount = n;
    const own = (name: string, size: number) => {
      const a = new InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
      this.setAttribute(name, a);
      return a;
    };
    this.setAttribute('position', new BufferAttribute(new Float32Array(cube.s), 3));
    this.setAttribute('normal', new BufferAttribute(new Float32Array(cube.n), 3));
    this.setIndex(cube.idx);
    this.mid = own('bMid', 3);
    this.half = own('bHalf', 3);
    this.edge = own('bEdge', 2);
    this.turns = own('bTurn', 4);
    this.col = own('color', 3);
    for (let i = 0; i < n; i++) this.turns.setW(i, 1);
  }
  /** Palikka reunoineen; `cut` leikkaa pohjan suoraksi (pylväs seisoo viivalla). */
  set(i: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, r: number, cut = false) {
    const low = cut ? y0 : -1e6;
    if (cut) y0 -= r;
    this.mid.setXYZ(i, (x1 + x0) / 2, (y1 + y0) / 2, (z1 + z0) / 2);
    this.half.setXYZ(i, (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2);
    this.edge.setXY(i, r, low);
  }
  /** Palikan oma kierto keskipisteensä ympäri (rad). */
  turn(i: number, x: number, y: number, z: number) {
    const q = Q.setFromEuler(E.set(x, y, z));
    this.turns.setXYZW(i, q.x, q.y, q.z, q.w);
  }
  hide(i: number) {
    this.half.setXYZ(i, 0, 0, 0);
    this.edge.setXY(i, 0, -1e6);
  }
  tint(i: number, c: Color) {
    this.col.setXYZ(i, c.r, c.g, c.b);
  }
  flush() {
    for (const a of [this.mid, this.half, this.edge, this.turns, this.col]) a.needsUpdate = true;
  }
  /** Rajojen kulmat (kaavion sovittamiseen ruutuun). */
  bounds(f: (v: Vector3) => void) {
    const v = new Vector3(), { mid: m, half: h } = this;
    for (let i = 0; i < this.n; i++) {
      if (!h.getX(i)) continue;
      const low = this.edge.getY(i);
      for (let j = 0; j < 8; j++)
        f(v.set(m.getX(i) + (j & 1 ? 1 : -1) * h.getX(i), Math.max(low, m.getY(i) + (j & 2 ? 1 : -1) * h.getY(i)), m.getZ(i) + (j & 4 ? 1 : -1) * h.getZ(i)));
    }
  }
}
const Q = new Quaternion(), E = new Euler();

/* ---------- Piirtäjä ---------- */
export type Play = { step: (dt: number) => boolean; end: () => void };
let engine: Engine | null = null;
export const getEngine = () => {
  engine ??= new Engine();
  engine.keep(6000); // valmisteluun jää aikaa ennen ensimmäistä liikettä
  return engine;
};

/** Käynnistää 3D:n valmiiksi taustalla, jotta ensimmäinen animaatio alkaa ilman nykäystä. */
export function warm(ms = 60000) {
  const e = getEngine(), g = new Group(), b = new Boxes(1), cv = document.createElement('canvas'), cam = new PerspectiveCamera(30, 1, 1, 100);
  b.set(0, -1, 1, -1, 1, -1, 1, 0.2);
  b.flush();
  const m = new Mesh(b, e.mat), floor = new Mesh(new PlaneGeometry(4, 4), e.shade);
  m.castShadow = m.receiveShadow = floor.receiveShadow = true;
  m.customDepthMaterial = e.depth;
  m.frustumCulled = false;
  cam.position.z = 10;
  cv.width = cv.height = 8;
  g.add(m, floor);
  e.scene.add(g);
  e.fit(256, 256);
  e.paint(cv, cv.getContext('2d')!, cam);
  e.scene.remove(g);
  b.dispose();
  floor.geometry.dispose();
  e.keep(ms);
}

export class Engine {
  gl: WebGLRenderer;
  scene = new Scene();
  sun = new DirectionalLight('#ffffff', 2.5);
  flat = { value: 0 };
  mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0 });
  /** Palikoiden varjo: sama muoto kuin näkyvässä kuvassa. */
  depth = new MeshDepthMaterial();
  shade = new ShadowMaterial({ color: C.ink, opacity: 0.2 });
  plays = new Set<Play>();
  private raf = 0;
  private last = 0;
  private rest = 0;
  dead = false;
  private w = 0;
  private h = 0;

  constructor() {
    const gl = (this.gl = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' }));
    gl.setClearColor(0, 0);
    gl.setPixelRatio(1);
    gl.outputColorSpace = SRGBColorSpace;
    gl.debug.checkShaderErrors = import.meta.env.DEV; // tarkistus pysäyttäisi piirron julkaistussa versiossa
    gl.toneMapping = NeutralToneMapping;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = PCFShadowMap;
    const pm = new PMREMGenerator(gl), room = new RoomEnvironment();
    this.scene.environment = pm.fromScene(room, 0.04).texture;
    this.scene.environmentIntensity = 0.62;
    room.dispose();
    pm.dispose();
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.radius = 5;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.7;
    this.scene.add(this.sun, this.sun.target);
    // lopussa valo häipyy ja jäljelle jää sivun oma väri
    this.mat.onBeforeCompile = (s) => {
      s.uniforms.uFlat = this.flat;
      s.vertexShader = boxed(s.vertexShader);
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uFlat;\nvoid main() {').replace('#include <dithering_fragment>', '#include <dithering_fragment>\n\tgl_FragColor.rgb = mix(gl_FragColor.rgb, sRGBTransferOETF(vec4(vColor.rgb, 1.0)).rgb, uFlat);');
    };
    this.depth.onBeforeCompile = (s) => void (s.vertexShader = boxed(s.vertexShader));
    gl.domElement.addEventListener('webglcontextlost', () => this.dispose());
  }

  /** Piirtopinta kasvaa tarvittaessa, muttei kutistu kesken. */
  fit(w: number, h: number) {
    if (w > this.w || h > this.h) this.gl.setSize((this.w = Math.max(w, this.w)), (this.h = Math.max(h, this.h)), false);
  }

  /** Kopioi valmiin kuvan kohteen omalle piirtopinnalle. */
  paint(cv: HTMLCanvasElement, ctx: CanvasRenderingContext2D, cam: Camera) {
    this.gl.setViewport(0, 0, cv.width, cv.height);
    this.gl.render(this.scene, cam);
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(this.gl.domElement, 0, this.gl.domElement.height - cv.height, cv.width, cv.height, 0, 0, cv.width, cv.height);
  }

  /** Montako näkymää pitää moottoria varattuna lepotilassa. */
  hold = 0;

  add(p: Play) {
    clearTimeout(this.rest);
    this.plays.add(p);
    if (!this.raf) (this.last = 0), (this.raf = requestAnimationFrame(this.tick));
  }

  /** Pitää moottorin valmiina vielä hetken, jos mikään ei liiku. */
  keep(ms: number) {
    clearTimeout(this.rest);
    if (!this.plays.size && !this.hold) this.rest = window.setTimeout(() => this.dispose(), ms);
  }

  drop(p: Play) {
    this.plays.delete(p);
    this.keep(6000); // vapauta näytönohjain, kun kaikki on valmista
  }

  private tick = (now: number) => {
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0;
    this.last = now;
    for (const p of [...this.plays]) if (!p.step(dt)) p.end();
    this.raf = this.plays.size ? requestAnimationFrame(this.tick) : 0;
  };

  dispose() {
    if (this.dead) return;
    this.dead = true;
    if (engine === this) engine = null;
    clearTimeout(this.rest);
    cancelAnimationFrame(this.raf);
    for (const p of [...this.plays]) p.end();
    clearTimeout(this.rest);
    this.scene.environment?.dispose();
    this.mat.dispose();
    this.shade.dispose();
    this.depth.dispose();
    this.sun.dispose();
    this.gl.dispose();
    this.gl.forceContextLoss();
  }
}

/** Pysäytettävä kohta testikuville (vain kehityksessä). */
export const frozen = () => (import.meta.env.DEV ? (window as { __m3at?: number }).__m3at : undefined);
