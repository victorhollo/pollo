// Oksa, jolla pöllö istuu: yksi sileä, päätä kohti oheneva pinta, pari haaraa ja muutama lehti.
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Group, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3 } from 'three';

type P3 = [number, number, number];

/** Pyöreä pötkö käyrää pitkin, säde vaihtuu matkalla; kärki on pyöristetty. */
function limb(pts: P3[], r: (t: number) => number, seg = 90, rad = 20) {
  const c = new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), F = c.computeFrenetFrames(seg);
  const pos: number[] = [], idx: number[] = [], v = new Vector3();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, p = c.getPointAt(t), end = Math.min(1, (1 - t) * 14);
    const R = r(t) * Math.sqrt(1 - (1 - end) ** 2);
    for (let k = 0; k <= rad; k++) {
      const a = (k / rad) * Math.PI * 2;
      v.copy(F.normals[i]).multiplyScalar(Math.cos(a) * R).addScaledVector(F.binormals[i], Math.sin(a) * R).add(p);
      pos.push(v.x, v.y, v.z);
      if (i < seg && k < rad) {
        const q = i * (rad + 1) + k;
        idx.push(q, q + 1, q + rad + 1, q + 1, q + rad + 2, q + rad + 1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // sauma pois: ensimmäinen ja viimeinen pystyrivi saavat saman normaalin
  const n = g.attributes.normal;
  for (let i = 0; i <= seg; i++) {
    const a = i * (rad + 1), b = a + rad;
    v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

/** Paksuhko, hieman kaartuva lehti; kanta origossa, kärki ylöspäin. */
function leaf() {
  const g = new SphereGeometry(1, 28, 24), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = (y + 1) / 2, w = t > 0.45 ? 1 - ((t - 0.45) / 0.55) ** 2 * 0.55 : 1;
    p.setXYZ(i, x * 0.2 * w, t * 0.56, z * 0.035 + Math.abs(x) * 0.07 * w - (t - 0.3) ** 2 * 0.16);
  }
  g.computeVertexNormals();
  return g;
}

/** Lumi oksan päällä: kaksi pehmeää kinosta, pöllön kohta jää paljaaksi. */
export function makeLumi() {
  const g = new Group(), m = new MeshStandardMaterial({ color: '#F3F7F9', roughness: 0.92 });
  const pile = (pts: P3[], r: number, seg: number) => {
    const o = new Mesh(limb(pts, (t) => r * (0.12 + 0.88 * Math.sin(Math.min(1, Math.min(t, 1 - t) * 5) * (Math.PI / 2))) * (1 + 0.1 * Math.sin(t * 27) + 0.05 * Math.sin(t * 58)), seg, 18), m);
    o.castShadow = o.receiveShadow = true;
    g.add(o);
  };
  pile([[5.3, 1.32, -0.55], [4.6, 1.1, -0.35], [3.2, 0.66, 0], [1.6, 0.15, 0.34], [0.72, 0, 0.4]], 0.215, 120);
  pile([[-0.7, -0.04, 0.38], [-1.2, 0.03, 0.35], [-1.64, 0.18, 0.31]], 0.155, 50);
  return g;
}

/** Lumi korttipinon päällä (`top`) ja juurella (`foot`). Pöllön jalat jäävät vapaiksi. */
export function makePinolumi() {
  const m = new MeshStandardMaterial({ color: '#F3F7F9', roughness: 0.92 }), top = new Group(), foot = new Group();
  const half = new SphereGeometry(1, 40, 18, 0, Math.PI * 2, 0, Math.PI / 2);
  /** Sileä kinos: puolikas ellipsoidi, pohja tasainen. */
  const kinos = (to: Group, x: number, z: number, sx: number, sy: number, sz: number, turn = 0) => {
    const o = new Mesh(half, m);
    o.position.set(x, 0, z);
    o.scale.set(sx, sy, sz);
    o.rotation.y = turn;
    o.castShadow = o.receiveShadow = true;
    to.add(o);
  };
  kinos(top, -0.84, 0.1, 0.46, 0.2, 0.72, 0.12);
  kinos(top, -0.42, -0.36, 0.6, 0.25, 0.42);
  kinos(top, 1.08, 0.02, 0.24, 0.11, 0.62);
  kinos(foot, -1.35, 0.5, 0.95, 0.24, 0.7, -0.2);
  kinos(foot, -0.7, 0.92, 0.75, 0.13, 0.4);
  kinos(foot, 1.5, 0.55, 0.85, 0.2, 0.65, 0.25);
  return { top, foot };
}

/** Oksa tulee oikealta ja päättyy pöllön vasemmalle puolelle. Yläpinta on kohdassa y = 0, kun x on -0.5…0.5. */
export function makeBranch(syksy = false) {
  const g = new Group();
  const bark = new MeshStandardMaterial({ color: '#4B7F85', roughness: 0.85 });
  const greens = (syksy ? ['#D08A4E', '#B9662F'] : ['#8CC0B8', '#6BA7A2']).map((color) => new MeshStandardMaterial({ color, roughness: 0.7 }));
  const add = (geo: BufferGeometry, m = bark) => {
    const o = new Mesh(geo, m);
    o.castShadow = o.receiveShadow = true;
    g.add(o);
    return o;
  };
  const knot = (t: number, at: number, w: number, h: number) => h * Math.exp(-(((t - at) / w) ** 2));
  add(limb([[5.4, 1.15, -0.6], [3.2, 0.5, 0], [1.6, 0, 0.34], [0, -0.17, 0.4], [-0.95, -0.1, 0.36], [-1.75, 0.16, 0.3]], (t) => 0.27 - 0.17 * t + knot(t, 0.56, 0.03, 0.022) + knot(t, 0.86, 0.02, 0.02), 140, 24));
  add(limb([[-0.85, -0.12, 0.37], [-1.12, 0.12, 0.5], [-1.24, 0.42, 0.56]], (t) => 0.085 - 0.045 * t, 30, 14));
  add(limb([[1.75, 0.08, 0.32], [1.68, 0.3, 0.5], [1.5, 0.46, 0.6]], (t) => 0.08 - 0.045 * t, 30, 14));
  const L = leaf(), up = new Vector3(0, 1, 0), q = new Quaternion();
  const put = (p: P3, dir: P3, s: number, m: number, turn = 0) => {
    const o = add(L, greens[m]);
    o.position.set(...p);
    o.quaternion.setFromUnitVectors(up, new Vector3(...dir).normalize()).multiply(q.setFromAxisAngle(up, turn));
    o.scale.setScalar(s);
  };
  put([-1.74, 0.15, 0.3], [-1, 0.45, 0.25], 0.95, 0, 0.3);
  put([-1.24, 0.4, 0.56], [-0.35, 1, 0.2], 1, 1, -0.3);
  put([-1.2, 0.3, 0.55], [0.7, 0.75, 0.3], 0.72, 0, 0.4);
  put([1.51, 0.45, 0.6], [-0.6, 0.8, 0.25], 0.8, 0, 0.2);
  put([1.62, 0.36, 0.55], [0.7, 0.8, 0.3], 0.66, 1, -0.2);
  return g;
}
