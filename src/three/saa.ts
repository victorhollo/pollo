// Vuodenajat pöllön ympärillä: talvella hiutaleita, syksyllä putoavia lehtiä. Pöllö itse ei muutu.
// Hiukkaset elävät kameran edessä ruudun suhteen, joten sama sää sopii jokaiseen paneeliin.
import { Color, BufferAttribute, BufferGeometry, Euler, ExtrudeGeometry, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Points, Quaternion, ShaderMaterial, Shape, Vector3 } from 'three';
import { clamp } from './stage';

export type Vuodenaika = 'talvi' | 'syksy' | null;
/** Joulu–helmikuu on talvi, syys–marraskuu syksy. Muulloin oksa on kuten ennen. */
export const vuodenaika = (d = new Date()): Vuodenaika => {
  const m = (import.meta.env.DEV ? (window as { __kk?: number }).__kk : undefined) ?? d.getMonth() + 1;
  return m === 12 || m <= 2 ? 'talvi' : m >= 9 && m <= 11 ? 'syksy' : null;
};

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

export function makeSaa(kind: 'talvi' | 'syksy') {
  const root = new Group(), N = kind === 'talvi' ? 64 : 18;
  let seed = 31;
  const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // u = paikka vaakasuunnassa, v = lähtökorkeus, z = etäisyys pöllöstä (miinus = edessä), s = vauhti, p = vaihe
  const bits = Array.from({ length: N }, (_, i) => {
    const u = (((i * 37) % N) + R()) / N, v = R();
    const front = kind === 'talvi' ? R() < 0.2 : u < 0.14 || u > 0.93; // lehti ei koskaan peitä pöllön naamaa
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
    const pos = new BufferAttribute(new Float32Array(N * 3), 3), size = new BufferAttribute(new Float32Array(bits.map((b) => (b.z < 0 ? 5.5 : 3) + R() * 2.2)), 1), soft = new BufferAttribute(new Float32Array(N), 1);
    const g = new BufferGeometry().setAttribute('position', pos).setAttribute('size', size).setAttribute('soft', soft);
    const m = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { a: { value: 0 }, px: { value: 2 } },
      vertexShader: 'attribute float size, soft; uniform float px; varying float s; void main(){ s = soft; gl_PointSize = size * px; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float a; varying float s; void main(){ gl_FragColor = vec4(.94, .97, .98, a * s * smoothstep(.5, .3, length(gl_PointCoord - .5))); }',
    });
    const pts = new Points(g, m);
    pts.frustumCulled = false;
    pts.onBeforeRender = (r) => void (m.uniforms.px.value = r.getPixelRatio() * clamp((area?.h ?? 240) / 240, 0.6, 1));
    root.add(pts);
    draw = (a) => {
      bits.forEach((b, i) => {
        const f = spot(b, 0.16, P);
        pos.setXYZ(i, P.x, P.y, P.z);
        soft.setX(i, clamp(f * 8) * clamp((1 - f) * 8) * (b.z < 0 ? 0.95 : 0.7));
      });
      pos.needsUpdate = soft.needsUpdate = true;
      m.uniforms.a.value = a;
      g.setDrawRange(0, Math.round(N * clamp((area!.h * area!.h * area!.aspect) / 90000, 0.45, 1)));
    };
  } else {
    const s = new Shape();
    s.moveTo(0, -0.2);
    s.bezierCurveTo(0.16, -0.08, 0.14, 0.12, 0, 0.22);
    s.bezierCurveTo(-0.14, 0.12, -0.16, -0.08, 0, -0.2);
    const g = new ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 10 });
    const m = new MeshStandardMaterial({ roughness: 0.75, transparent: true }), mesh = new InstancedMesh(g, m, N);
    mesh.frustumCulled = false;
    const tones = ['#C98F5A', '#B8733F', '#8CA58F'].map((c) => new Color(c));
    bits.forEach((_, i) => mesh.setColorAt(i, tones[i % 3]));
    root.add(mesh);
    const M = new Matrix4(), Q = new Quaternion(), E = new Euler(), S = new Vector3();
    draw = (a) => {
      bits.forEach((b, i) => {
        const f = spot(b, 0.34, P);
        Q.setFromEuler(E.set(t * 1.2 + b.p, Math.sin(t * 1.6 + b.p) * 1.1, Math.sin(t * 1.4 + b.p) * 0.8));
        mesh.setMatrixAt(i, M.compose(P, Q, S.setScalar(clamp(f * 10) * clamp((1 - f) * 9))));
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
