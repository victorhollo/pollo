// Tekoälyn paja: muistiinpano leijuu, rivit irtoavat siitä yksi kerrallaan ja muuttuvat siksi, mitä tehdään
// (kortit pinoon – tekstit mukana, visan laatat riviin, ajatuskartan solmut, uuden muistiinpanon rivit). Pyörii niin kauan kuin työ kestää.
import { Color, Euler, Group, Mesh, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { frozen, type Play } from './engine';
import { inOut, mix, out, seg, slab, stageOn, text, V } from './palat';

export type Laji = 'cards' | 'quiz' | 'map' | 'notes' | 'plan';
const N = 8, START = 0.45, GAP = 0.5, FLY = 1.05, FULL = START + (N - 1) * GAP + FLY, ROUND = FULL + 1.5;
const W = [2, 1.8, 2.05, 1.6, 1.95, 1.7, 2, 1.3];
const LINE = new Color('#B4C7D0'), READ = new Color(V.cyan), BLUE = ['#C6DBE3', V.vaalea];

/** Suunnitelma: `D` saraketta, viimeinen on koepäivä. Sarakkeen keskikohta ja leveys. */
const col = (j: number, D: number) => ({ x: 0.3 + (2.5 / D) * (j + 0.5), w: 2.5 / D });

/** Mihin rivi `i` päätyy: paikka, asento, koko ja väri. `D` = suunnitelman sarakkeet koepäivä mukaan lukien. */
const END: Record<Laji, (i: number, D: number) => { p: [number, number, number]; r: [number, number, number]; w: number; h: number; d: number; c: string }> = {
  cards: (i) => ({ p: [1.5 + ((i * 7) % 3) * 0.03, -1.6 + i * 0.12, 0.3 + ((i * 5) % 3) * 0.03], r: [-1.16, 0, -0.16 + (((i * 5) % 4) - 1.5) * 0.045], w: 1.85, h: 1.22, d: 0.11, c: BLUE[i % 2] }),
  quiz: (i) => ({ p: [1.02 + (i % 2) * 1.08, 1.32 - (i >> 1) * 0.74, 0.2], r: [0, -0.3, 0], w: 0.96, h: 0.6, d: 0.24, c: [1, 2, 5, 6].includes(i) ? V.cyan : BLUE[0] }),
  map: (i) => {
    const a = i ? ((i - 1) / 7) * Math.PI * 2 + 0.5 : 0, R = i ? 1.18 : 0;
    return { p: [1.62 + Math.cos(a) * R * 0.98, 0.18 + Math.sin(a) * R * 1.25, i ? 0.1 : 0.3], r: [0, -0.22, 0], w: i ? 0.74 : 1.06, h: i ? 0.4 : 0.56, d: 0.16, c: i ? BLUE[i % 2] : V.cyan };
  },
  notes: (i) => ({ p: [0.62 + (W[i] * 0.86) / 2, 1.0 - i * 0.31, 0.12], r: [0, -0.34, 0], w: W[i] * 0.86, h: 0.12, d: 0.06, c: i % 4 ? V.cyan : V.ink3 }),
  // rivit putoavat päiväsarakkeisiin vuorotellen; koepäivän sarakkeeseen ei tule töitä
  plan: (i, D) => {
    const c = col(i % (D - 1), D);
    return { p: [c.x, -1.58 + Math.floor(i / (D - 1)) * 0.2, 0.1], r: [0, -0.3, 0], w: c.w * 0.78, h: 0.17, d: 0.4, c: i % 2 ? V.cyan : BLUE[0] };
  },
};

/** `days` = suunnitelman päivät kokeeseen, koepäivä mukaan lukien (vain 'plan'). */
export function paja(host: HTMLElement, laji: Laji, title: string, gone: () => void, days = 6) {
  const D = Math.max(2, Math.min(8, Math.round(days)));
  const w = host.clientWidth, h = host.clientHeight, k = 60, s = stageOn(host, 'paja-c', w, h, k, 6e5), { root, e } = s;
  const cam = new PerspectiveCamera(30, w / h, 60, 2400);
  const far = Math.max(4.75, 6 / (w / h)) / (2 * Math.tan(Math.PI / 12)); // koko kohtaus mahtuu aina
  cam.position.set(0.1 * k, 1.9 * k, far * k);
  cam.lookAt(0.1 * k, -0.1 * k, 0);

  const add = (m: Mesh, to: Group = root) => ((m.castShadow = m.receiveShadow = true), to.add(m), m);
  const floor = s.ground();
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.86;
  const sheet = new Group();
  sheet.position.set(-1.32, 0.25, 0);
  sheet.rotation.set(-0.08, 0.42, 0.03);
  root.add(floor, sheet);
  add(new Mesh(slab(2.5, 3.4, 0.07, 0.16), s.mat(V.white)), sheet);
  const head = text(title, 2.06, 0.4, { size: 0.21, align: 'left', res: 150 });
  head.position.set(0, 1.32, 0.05);
  sheet.add(head);

  const lines = W.map((x, i) => {
    const m = add(new Mesh(slab(x, 0.12, 0.05, 0.055), s.mat(V.viiva).clone()), sheet);
    m.position.set(-1.05 + x / 2, 0.92 - i * 0.32, 0.05);
    return m;
  });
  const goal = new Group();
  root.add(goal);
  if (laji === 'notes') {
    const p = add(new Mesh(slab(2.3, 3.1, 0.07, 0.16), s.mat(V.white)), goal);
    p.position.set(1.5, 0, 0);
    p.rotation.y = -0.34;
  }
  if (laji === 'plan')
    for (let j = 0; j < D; j++) {
      // päivän laatta; koepäivä punainen, ja sen päällä punainen merkki
      const c = col(j, D), koe = j === D - 1;
      const plate = add(new Mesh(slab(c.w * 0.86, 0.1, 0.5, 0.045), s.mat(koe ? V.huomio : V.viiva)), goal);
      plate.position.set(c.x, -1.72, 0.1);
      plate.rotation.y = -0.3;
      if (!koe) continue;
      const flag = add(new Mesh(slab(c.w * 0.5, 0.5, 0.3, 0.1), s.mat(V.huomio)), goal);
      flag.position.set(c.x, -1.42, 0.1);
      flag.rotation.y = -0.3;
    }
  const ends = W.map((_, i) => END[laji](i, D));
  if (laji === 'notes') ends.forEach((x) => (x.p[2] = 0.05 + (x.p[0] - 1.5) * Math.tan(0.34) + 0.03));
  const parts = ends.map((x) => add(new Mesh(slab(x.w, x.h, x.d, Math.min(x.h * 0.45, 0.17)), s.mat(x.c)), goal));
  if (laji === 'cards')
    parts.forEach((p, i) => {
      for (const [x, y, w2, h2, c] of [[-0.68, 0.33, 0.62, 0.13, V.ink2], [-0.68, 0.03, 1.36, 0.085, V.white], [-0.68, -0.2, 1.36 - (i % 3) * 0.24, 0.085, V.white]] as const) {
        const m = new Mesh(slab(w2, h2, 0.03, h2 * 0.45), s.mat(c));
        m.position.set(x + w2 / 2, y, 0.06);
        m.receiveShadow = true;
        p.add(m);
      }
    });
  if (laji === 'quiz')
    parts.forEach((p, i) => {
      const m = new Mesh(slab(0.5, 0.085, 0.03, 0.038), s.mat([1, 2, 5, 6].includes(i) ? V.white : V.ink2));
      m.position.z = 0.125;
      p.add(m);
    });
  const rods = laji !== 'map' ? [] : ends.slice(1).map((x) => {
    const c = ends[0].p, m = add(new Mesh(slab(1, 0.05, 0.05, 0.02), s.mat(V.viiva)), goal);
    m.userData = { dx: x.p[0] - c[0], dy: x.p[1] - c[1] };
    return m;
  });
  const turns = ends.map((x) => new Quaternion().setFromEuler(new Euler(...x.r)));

  const from = new Vector3(), q = new Quaternion();
  const draw = (time: number) => {
    const t = time % ROUND, first = time < ROUND, leave = seg(t, FULL + 0.5, 0.6) ** 2.4;
    sheet.position.y = 0.25 + Math.sin(time * 1.6) * 0.04;
    root.updateMatrixWorld(true);
    sheet.getWorldQuaternion(q);
    goal.position.set(5.2 * leave, 0, leave * 0.6); // valmis sarja liukuu ulos kuvasta ja uusi alkaa
    goal.visible = leave < 1;
    lines.forEach((l, i) => {
      const a = START + i * GAP, u = seg(t, a, FLY), m = inOut(u), read = seg(t, a - 0.35, 0.3), x = ends[i], p = parts[i];
      const grow = first ? 0.02 + 0.98 * out(seg(t, i * 0.05, 0.5)) : 1, back = out(seg(t, FULL + 0.85 + i * 0.055, 0.4));
      l.scale.set(Math.max(0.001, u > 0 ? back : grow), 1, 1);
      l.position.x = -1.05 + (W[i] / 2) * l.scale.x;
      l.visible = u <= 0 || back > 0;
      (l.material as unknown as { color: Color }).color.copy(LINE).lerp(READ, u > 0 ? 0 : read);
      p.visible = u > 0;
      if (!p.visible) return;
      from.set(-1.05 + W[i] / 2, l.position.y, 0.12).applyQuaternion(q).add(sheet.position);
      const lift = Math.sin(m * Math.PI), g = inOut(u * 1.9), pull = out(u * 3) * (1 - m) * 0.55; // rivi irtoaa ensin paperista, kasvaa vasta sitten
      p.position.set(mix(from.x, x.p[0], m), mix(from.y, x.p[1], m) + lift * (laji === 'cards' ? 0.95 : 0.4), mix(from.z, x.p[2], m) + lift * 0.9 + pull);
      p.quaternion.copy(q).slerp(turns[i], m);
      p.scale.set(mix(Math.min(1.05, W[i] / x.w), 1, g), mix(0.12 / x.h, 1, g), mix(0.3, 1, g));
    });
    rods.forEach((r, i) => {
      const { dx, dy } = r.userData, g = out(seg(t, START + (i + 1) * GAP + FLY - 0.12, 0.35)), L = Math.hypot(dx, dy) * g;
      r.visible = g > 0;
      r.scale.x = Math.max(0.001, L);
      r.rotation.z = Math.atan2(dy, dx);
      r.position.set(ends[0].p[0] + (dx * g) / 2, ends[0].p[1] + (dy * g) / 2, 0.02);
    });
    s.paint(cam, { at: [-4, 8, 7], r: 4.4, opacity: 0.34, dark: true });
  };

  let t = 0, seen = true, over = false;
  const io = new IntersectionObserver(([x]) => (seen = x.isIntersecting));
  io.observe(host);
  const p: Play = {
    step(dt) {
      t = frozen() ?? t + dt;
      if (seen) draw(t);
      return true;
    },
    end() {
      if (over) return;
      over = true;
      io.disconnect();
      e.drop(p);
      lines.forEach((l) => (l.material as unknown as { dispose(): void }).dispose());
      s.close();
      gone();
    },
  };
  draw(0);
  e.add(p);
  return () => p.end();
}
