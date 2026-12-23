// Vuodenajat pöllön ympärillä: talvella hiutaleita, syksyllä putoavia lehtiä. Pöllö itse ei muutu.
// Hiukkaset elävät kameran edessä ruudun suhteen, joten sama sää sopii jokaiseen paneeliin.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Points, Quaternion, ShaderMaterial, Vector3 } from 'three';
import { clamp } from './stage';

export { vuodenaika, type Vuodenaika } from '../lib/vuodenaika';

/** Alue ruudulla (-1…1) ja pöllön etäisyys kamerasta. */
export interface Alue {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  d: number;
  tan: number;
  /** Paneelin korkeus (px): pienessä paneelissa vähemmän ja pienempiä hiutaleita. */
  h: number;
  aspect: number;
}

const RUSKA = ['#D08A4E', '#B9662F', '#D9A860'];
/** Lehti, joka on taittunut keskisuonesta ja kärjestä hieman käpristynyt. */
function syyslehti() {
  const N = 14, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, y = -0.3 + t * 0.62, w = 0.19 * Math.sin(Math.PI * t ** 0.8) ** 0.85, bend = 0.5 * (t - 0.45) ** 2;
    pos.push(-w, y, w * 0.26 + bend, 0, y, bend, w, y, w * 0.26 + bend);
    if (i < N) for (const k of [0, 1]) idx.push(i * 3 + k, i * 3 + k + 1, i * 3 + k + 3, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3);
  }
  const g = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  const flat = g.toNonIndexed(); // keskisuoni jää teräväksi taitteeksi
  g.dispose();
  flat.computeVertexNormals();
  return flat;
}

/** Pudonneita lehtiä korttipinon päällä ja juurella. */
export function makePudonneet() {
  const g = syyslehti(), top = new Group(), foot = new Group();
  const put = (to: Group, x: number, z: number, turn: number, tone: number, s = 1) => {
    const m = new Mesh(g, new MeshStandardMaterial({ color: RUSKA[tone], roughness: 0.75, side: DoubleSide }));
    m.rotation.set(-Math.PI / 2 + 0.3, 0, turn);
    m.position.set(x, 0.1, z);
    m.scale.setScalar(s);
    m.castShadow = m.receiveShadow = true;
    to.add(m);
  };
  put(top, -0.86, 0.46, 0.9, 0, 0.92);
  put(top, -0.5, 0.2, -0.7, 1, 0.8);
  put(foot, -1.6, 0.6, 1.4, 2, 1.1);
  put(foot, -1.2, 0.95, -0.5, 1, 0.95);
  return { top, foot };
}

export function makeSaa(kind: 'talvi' | 'syksy') {
  const root = new Group(), N = kind === 'talvi' ? 64 : 15;
  let seed = 31;
  const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // u = paikka vaakasuunnassa, v = lähtökorkeus, z = etäisyys pöllöstä (miinus = edessä), s = vauhti, p = vaihe
  const bits = Array.from({ length: N }, (_, i) => {
    const u = (((i * 37) % N) + R()) / N, v = R();
    const front = kind === 'talvi' ? R() < 0.2 : u > 0.93; // lehti ei koskaan peitä pöllön naamaa
    return { u, v, z: front ? -1.1 - R() * 0.8 : 0.9 + R() * 1.6, s: 0.42 + R() * 0.34, p: R() * 6.3 };
  });
  let area: Alue | null = null, t = 0, seen = 0, draw: (a: number) => void;

  const spot = (b: (typeof bits)[number], sway: number, out: Vector3) => {
    const a = area!, d = a.d + b.z, H = d * a.tan, W = H * a.aspect, span = (a.y1 - a.y0) * H + 0.5;
    const f = (b.v + (t * b.s) / span) % 1;
    out.set((a.x0 + (a.x1 - a.x0) * b.u) * W + Math.sin(t * 1.15 + b.p) * sway, a.y1 * H + 0.25 - f * span, -d);
    return f;
  };
  const P = new Vector3();
  if (kind === 'talvi') {
    const pos = new BufferAttribute(new Float32Array(N * 3), 3), size = new BufferAttribute(new Float32Array(bits.map((b) => b.z < 0 ? 8 + R() * 6 : 3.4 + R() * 3.4)), 1), soft = new BufferAttribute(new Float32Array(N), 1);
    const g = new BufferGeometry().setAttribute('position', pos).setAttribute('size', size).setAttribute('soft', soft);
    const m = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { a: { value: 0 }, px: { value: 2 } },
      vertexShader: 'attribute float size, soft; uniform float px; varying float s; void main(){ s = soft; gl_PointSize = size * px; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float a; varying float s; void main(){ gl_FragColor = vec4(.94, .97, .98, a * s * smoothstep(.5, .16, length(gl_PointCoord - .5))); }',
    });
    const pts = new Points(g, m);
    pts.frustumCulled = false;
    pts.onBeforeRender = (r) => void (m.uniforms.px.value = r.getPixelRatio() * clamp((area?.h ?? 240) / 240, 0.6, 1));
    root.add(pts);
    draw = (a) => {
      bits.forEach((b, i) => {
        const f = spot(b, 0.16, P);
        pos.setXYZ(i, P.x, P.y, P.z);
        soft.setX(i, clamp(f * 8) * clamp((1 - f) * 8) * (b.z < 0 ? 0.9 : 0.8));
      });
      pos.needsUpdate = soft.needsUpdate = true;
      m.uniforms.a.value = a;
      g.setDrawRange(0, Math.round(N * clamp((area!.h * area!.h * area!.aspect) / 90000, 0.45, 1)));
    };
  } else {
    const g = syyslehti();
    const m = new MeshStandardMaterial({ roughness: 0.75, transparent: true, side: DoubleSide }), mesh = new InstancedMesh(g, m, N);
    mesh.frustumCulled = false;
    const tones = RUSKA.map((c) => new Color(c));
    bits.forEach((_, i) => mesh.setColorAt(i, tones[i % 3]));
    root.add(mesh);
    const M = new Matrix4(), Q = new Quaternion(), E = new Euler(), S = new Vector3();
    draw = (a) => {
      bits.forEach((b, i) => {
        const f = spot(b, 0.34, P);
        Q.setFromEuler(E.set(t * 1.2 + b.p, Math.sin(t * 1.6 + b.p) * 1.1, Math.sin(t * 1.4 + b.p) * 0.8));
        mesh.setMatrixAt(i, M.compose(P, Q, S.setScalar(1.1 * clamp(f * 10) * clamp((1 - f) * 9))));
      });
      mesh.instanceMatrix.needsUpdate = true;
      m.opacity = a;
    };
  }
  root.visible = false;
  return {
    root,
    place: (a: Alue) => void (area = a),
    /** `on`: sää näkyy vain, kun kuva liikkuu muutenkin; häipyy ennen kuin piirto pysähtyy. */
    step(dt: number, on: boolean) {
      t += dt;
      seen += ((on ? 1 : 0) - seen) * Math.min(1, dt * (on ? 2.2 : 5));
      root.visible = !!area && seen > 0.012;
      if (root.visible) draw(seen);
    },
  };
}
