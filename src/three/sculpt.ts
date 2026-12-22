// Muovailu: muodot sulautetaan toisiinsa kaavalla (etäisyysfunktio) ja pinta haetaan säteittäin keskipisteestä.
// Tulos on yksi sileä pinta ilman saumoja. Muodon pitää näkyä kokonaan keskipisteestä katsottuna.
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

export type Sdf = (x: number, y: number, z: number) => number;

/** Pehmeä yhdistäminen, k = sulautuman leveys. */
export const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const ellipsoid = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number): Sdf => (x, y, z) => {
  const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz;
  const k0 = Math.hypot(a, b, c), k1 = Math.hypot(a / rx, b / ry, c / rz);
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
/** Kapeneva pötkö pisteestä a pisteeseen b. */
export const cone = (a: number[], b: number[], ra: number, rb: number): Sdf => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  return (x, y, z) => {
    const p = [x - a[0], y - a[1], z - a[2]];
    const t = Math.min(1, Math.max(0, (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / l));
    return Math.hypot(p[0] - d[0] * t, p[1] - d[1] * t, p[2] - d[2] * t) - (ra + (rb - ra) * t);
  };
};

export function sculpt(f: Sdf, c: [number, number, number], U = 96, V = 64, max = 3): BufferGeometry {
  const pos = new Float32Array((U + 1) * (V + 1) * 3), nor = new Float32Array(pos.length), idx: number[] = [];
  const e = 0.0015, n = new Vector3();
  let o = 0;
  for (let j = 0; j <= V; j++) {
    const th = (j / V) * Math.PI, st = Math.sin(th), ct = Math.cos(th);
    for (let i = 0; i <= U; i++, o += 3) {
      const ph = ((i % U) / U) * Math.PI * 2, dx = st * Math.sin(ph), dy = ct, dz = st * Math.cos(ph);
      let r = 0.02;
      for (let k = 0; k < 48; k++) {
        const d = -f(c[0] + dx * r, c[1] + dy * r, c[2] + dz * r);
        if (Math.abs(d) < 0.0006 || r > max) break;
        r += d * 0.85;
      }
      const x = c[0] + dx * r, y = c[1] + dy * r, z = c[2] + dz * r;
      pos[o] = x;
      pos[o + 1] = y;
      pos[o + 2] = z;
      n.set(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize();
      n.toArray(nor, o);
      if (i < U && j < V) {
        const a = j * (U + 1) + i, b = a + U + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
