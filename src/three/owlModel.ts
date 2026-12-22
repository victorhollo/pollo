// Pöllö kolmiulotteisena: samat muodot ja värit kuin logossa (isot silmät, oranssi nokka, vinot kulmat).
import { CapsuleGeometry, ConeGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, type BufferGeometry, type Material } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { C, clamp, Spring } from './stage';

export type Mood = 'lepo' | 'mietti' | 'ilo' | 'uni';

/** Pyöristetty laatikko, jonka e säätää: 1 = ellipsi, pienempi = kulmikkaampi (logon pyöreä neliö). */
function blob(w: number, h: number, d: number, e = 0.75, taper = 0): BufferGeometry {
  const g = new SphereGeometry(1, 56, 36);
  const p = g.attributes.position;
  const s = (v: number, k: number) => Math.sign(v) * Math.abs(v) ** k;
  for (let i = 0; i < p.count; i++) {
    const y = clamp(p.getY(i), -1, 1), r = Math.sqrt(1 - y * y);
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const rr = r ** e, t = 1 - taper * y;
    p.setXYZ(i, w * rr * s(Math.cos(a), e) * t, h * s(y, e), d * rr * s(Math.sin(a), e) * t);
  }
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const m = mergeVertices(g, 1e-4);
  m.computeVertexNormals();
  g.dispose();
  return m;
}

export function makeOwl() {
  const mat = (color: string, roughness = 0.62, o = {}) => new MeshStandardMaterial({ color, roughness, metalness: 0, ...o });
  const M = {
    body: mat('#1B5F7F'), wing: mat('#124E6B', 0.7), belly: mat('#D3DADF', 0.8), tick: mat('#1B5F7F', 0.8),
    eye: mat(C.platinum, 0.35), pupil: mat('#00202F', 0.12), shine: mat(C.white, 0.1, { emissive: '#ffffff', emissiveIntensity: 0.6 }),
    beak: mat(C.tangerine, 0.42), brow: mat(C.platinum, 0.6),
  };
  const add = (to: Group, g: BufferGeometry, m: Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const o = new Mesh(g, m);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.castShadow = o.receiveShadow = true;
    to.add(o);
    return o;
  };

  const root = new Group(); // jalat origossa
  const bod = new Group();
  root.add(bod);
  add(bod, blob(0.86, 0.82, 0.74, 0.82, 0.1), M.body, 0, 0.86, 0);
  add(bod, blob(0.6, 0.6, 0.3, 0.9, 0.08), M.belly, 0, 0.74, 0.5);
  // rintahöyhenet
  const tick = new CapsuleGeometry(0.028, 0.085, 4, 8);
  for (const [y, xs] of [[0.98, [-0.2, 0.2]], [0.8, [-0.33, 0, 0.33]], [0.62, [-0.2, 0.2]], [0.46, [0]]] as [number, number[]][])
    for (const x of xs) {
      const z = 0.5 + 0.305 * Math.sqrt(Math.max(0, 1 - (x / 0.62) ** 2 - ((y - 0.74) / 0.64) ** 2));
      add(bod, tick, M.tick, x - 0.035, y, z, 0, 0, 0.75).castShadow = false;
      add(bod, tick, M.tick, x + 0.035, y, z, 0, 0, -0.75).castShadow = false;
    }
  add(bod, blob(0.36, 0.5, 0.14, 0.9), M.wing, 0, 0.42, -0.74, 0.5);

  const wings = [-1, 1].map((s) => {
    const g = new Group();
    g.position.set(s * 0.78, 1.32, -0.02);
    add(g, blob(0.17, 0.62, 0.46, 0.9, 0.18), M.wing, s * 0.06, -0.5, 0, 0.08);
    bod.add(g);
    return g;
  });
  for (const s of [-1, 1]) for (const k of [-1, 0, 1]) add(bod, new CapsuleGeometry(0.062, 0.16, 6, 12), M.beak, s * 0.32 + k * 0.125, 0.07, 0.66, Math.PI / 2 - 0.12, 0, -k * 0.28);

  const head = new Group();
  head.position.set(0, 1.5, 0);
  bod.add(head);
  add(head, blob(0.98, 0.68, 0.8, 0.72), M.body, 0, 0.26, 0);
  for (const s of [-1, 1]) add(head, new ConeGeometry(0.2, 0.46, 24), M.body, s * 0.68, 0.94, -0.02, 0, 0, -s * 0.42);
  const eyes = [-1, 1].map((s) => {
    const g = new Group();
    g.position.set(s * 0.42, 0.26, 0.72);
    g.rotation.y = s * 0.13;
    add(g, new SphereGeometry(0.43, 40, 28), M.eye).scale.z = 0.34;
    const pu = new Group();
    add(pu, new SphereGeometry(0.2, 32, 20), M.pupil, 0, 0, 0.105).scale.z = 0.36;
    add(pu, new SphereGeometry(0.052, 16, 12), M.shine, 0.075, 0.08, 0.165).castShadow = false;
    g.add(pu);
    const lid = new Group();
    lid.scale.z = 0.5;
    const half = add(lid, new SphereGeometry(0.455, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), M.body);
    g.add(lid);
    const shut = add(g, new TorusGeometry(0.19, 0.024, 10, 28, Math.PI), M.pupil, 0, 0.02, 0.215, 0, 0, Math.PI); // unessa: silmä kiinni kaarena
    shut.castShadow = false;
    head.add(g);
    return { g, pu, half, shut };
  });
  const brows = [-1, 1].map((s) => add(head, new CapsuleGeometry(0.062, 0.42, 6, 14), M.brow, s * 0.52, 0.79, 0.66, 0.15, 0, -s * 1.08));
  const beak = add(head, new ConeGeometry(0.15, 0.36, 28), M.beak, 0, 0.0, 0.92, Math.PI - 0.3);
  beak.scale.z = 0.75;

  // liike
  const yaw = new Spring(0, 0, 60, 12), pitch = new Spring(0, 0, 60, 12), roll = new Spring(0, 0, 60, 11);
  const px = new Spring(0, 0, 160, 22), py = new Spring(0, 0, 160, 22);
  const lid = new Spring(0, 0, 520, 40), flap = new Spring(0, 0, 200, 14), squash = new Spring(0, 0, 260, 13), browUp = new Spring(0, 0, 140, 16), browTilt = new Spring(1.08, 1.08, 140, 16);
  let mood: Mood = 'lepo', t = 0, nextBlink = 2.2, blink = 0, hop = -1, spin = -1;
  const look = { x: 0, y: 0 };

  const setMood = (m: Mood) => {
    if (m === 'ilo' && mood !== 'ilo') hop = 0;
    mood = m;
  };
  const owl = {
    root,
    setMood,
    look,
    /** Laskeutumisen painauma. */
    land: () => void (squash.v = -3.2),
    flap: (a: number) => void (flap.to = a),
    hop: () => void (hop = 0),
    /** Pöllön kuuluisa temppu: pää pyörähtää ympäri. */
    spin: () => void (spin < 0 && mood !== 'uni' && (spin = 0)),
    /** Asennot suoraan perille (liikkeen vähennys). */
    settle() {
      nextBlink = 1e9;
      for (let i = 0; i < 150; i++) owl.step(1 / 60);
    },
    step(dt: number): boolean {
      t += dt;
      const uni = mood === 'uni', mietti = mood === 'mietti';
      yaw.to = uni ? 0.12 : mietti ? Math.sin(t * 1.7) * 0.42 : look.x * 0.75;
      pitch.to = uni ? 0.24 : mietti ? -0.16 : look.y * 0.38;
      roll.to = uni ? 0.12 : mietti ? Math.sin(t * 1.7) * -0.1 : look.x * -0.05;
      px.to = mietti ? Math.sin(t * 1.7 + 0.4) * 0.13 : look.x * 0.13;
      py.to = mietti ? 0.1 : -look.y * 0.12;
      browUp.to = mood === 'ilo' ? 0.07 : mietti ? 0.05 : uni ? -0.03 : 0;
      browTilt.to = uni ? 1.78 : 1.08; // unessa kulmat rentoina
      if (!uni && (nextBlink -= dt) < 0) (blink = 0.13), (nextBlink = 2.4 + Math.random() * 3.4);
      if (blink > 0) blink -= dt;
      lid.to = uni || blink > 0 ? 1 : 0;

      let spinA = 0;
      if (spin >= 0) {
        spin += dt / 1.05;
        const e = spin < 0.5 ? 4 * spin ** 3 : 1 - (-2 * spin + 2) ** 3 / 2;
        spinA = clamp(e) * Math.PI * 2;
        if (spin >= 1) (spin = -1), (spinA = 0);
      }
      let up = 0;
      if (hop >= 0) {
        hop += dt / 0.95;
        const h = clamp(hop) * 2, k = h % 1;
        up = hop < 1 ? Math.sin(k * Math.PI) * (h < 1 ? 0.42 : 0.2) : 0;
        flap.to = hop < 1 ? 0.55 + Math.sin(hop * 34) * 0.5 : 0;
        if (hop >= 1) (hop = -1), (flap.to = 0);
      }
      const breathe = Math.sin(t * (uni ? 1.5 : 2.1)) * (uni ? 0.022 : 0.012);
      const q = squash.step(dt);
      bod.position.y = up;
      bod.scale.set(1 - q * 0.45 - breathe * 0.4, 1 + q + breathe, 1 - q * 0.45 - breathe * 0.4);
      head.rotation.set(pitch.step(dt), yaw.step(dt) + spinA, roll.step(dt), 'YXZ');
      const L = lid.step(dt), f = flap.step(dt);
      for (const e of eyes) {
        e.pu.position.set(px.x, py.x, -Math.hypot(px.x, py.x) * 0.16);
        e.half.rotation.x = -Math.PI / 2 + clamp(L, 0, 1.02) * Math.PI * (uni ? 0.94 : 0.97);
        e.half.visible = L > 0.02;
        e.shut.visible = uni && L > 0.9;
      }
      px.step(dt);
      py.step(dt);
      const b = browUp.step(dt);
      const bt = browTilt.step(dt);
      brows.forEach((o, i) => ((o.position.y = 0.79 + b), (o.rotation.z = (i ? -1 : 1) * bt)));
      wings[0].rotation.z = -f - breathe * 1.5;
      wings[1].rotation.z = f + breathe * 1.5;
      return blink > 0 || (!uni && L > 0.02) || hop >= 0 || spin >= 0 || yaw.moving || pitch.moving || mietti || squash.moving;
    },
  };
  return owl;
}
export type OwlModel = ReturnType<typeof makeOwl>;
