// Jakso vaihtuu: vanha jakso sulkeutuu kansioksi ja siirtyy syrjään, uusi aukeaa tilalle.
import { Group, Mesh, PerspectiveCamera } from 'three';
import { frozen, type Play } from './engine';
import { inOut, mix, out, seg, slab, spring, stageOn, text, V } from './palat';

export const KESTO = 2.05;
const TAN = Math.tan(Math.PI / 12);

/** Rakentaa kohtauksen valmiiksi ja piirtää sen kerran piilossa, jotta liike alkaa napautuksesta heti. */
export function kansiot(host: HTMLElement, from: number | null, to: number, w: number, h: number) {
  const k = 60, s = stageOn(host, 'kansiot-c', w, h, k, 1.3e6), { root, e, mat } = s;
  e.hold++;
  const cam = new PerspectiveCamera(30, w / h, 60, 3000), far = Math.max(5.6, 7.5 / (w / h)) / (2 * TAN);
  cam.position.set(0, 1.7 * k, far * k);
  cam.lookAt(0, -0.15 * k, 0);
  const add = (m: Mesh, to: Group = root) => ((m.castShadow = m.receiveShadow = true), to.add(m), m);
  const floor = s.ground(60);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.62;
  root.add(floor);
  const LINES = [1.9, 2.2, 1.7, 2];
  const folder = (n: number, back: string, front: string, pages: number) => {
    const o = new Group(), lid = new Group();
    add(new Mesh(slab(3.1, 2.3, 0.09, 0.2), mat(back)), o).position.set(0, 1.15, -0.3);
    add(new Mesh(slab(1.2, 0.6, 0.09, 0.16), mat(back)), o).position.set(-0.95, 2.32, -0.3);
    const f = add(new Mesh(slab(3.1, 2, 0.09, 0.2), mat(front)), lid), t = text(`Jakso ${n}`, 2.4, 0.6, { color: '#fff', size: 0.42, align: 'left' });
    f.position.y = 1;
    t.position.set(-0.02, 0.42, 0.056);
    f.add(t);
    lid.position.z = 0.02;
    o.add(lid);
    const sheets = Array.from({ length: pages }, (_, i) => {
      const p = add(new Mesh(slab(2.7, 2.1, 0.035, 0.1), mat(i % 2 ? '#DDE7EB' : V.white)), o);
      LINES.forEach((l, j) => {
        const m = new Mesh(slab(l, 0.09, 0.02, 0.04), mat(V.viiva));
        m.position.set(-1.1 + l / 2, 0.75 - j * 0.25, 0.02);
        p.add(m);
      });
      p.position.set(0, 1.25, -0.21 + i * 0.06);
      return p;
    });
    root.add(o);
    return { o, lid, sheets };
  };
  const older = from && from > 1 ? folder(from - 1, '#4F7688', '#5D8798', 0) : null, A = from ? folder(from, V.ink, V.ink2, 3) : null, B = folder(to, '#356163', '#437577', 2);
  older?.o.scale.setScalar(0.62);
  older?.o.position.set(-3.05, -1.62, -3.2);
  const D = A ? 0 : 0.55; // ensimmäisellä kerralla ei ole vanhaa kansiota suljettavana

  const draw = (t0: number) => {
    const t = t0 + D;
    if (A) {
      const c = inOut(seg(t, 0.12, 0.4)), m = inOut(seg(t, 0.42, 0.55));
      A.lid.rotation.x = mix(0.62, 0.02, c);
      A.sheets.forEach((p, i) => {
        p.position.y = mix(1.62 - i * 0.1, 1.2, c);
        p.rotation.z = mix([-0.05, 0.03, -0.01][i], 0, c);
      });
      A.o.position.set(mix(0, -1.95, m), -1.62 + Math.sin(m * Math.PI) * 0.35, mix(0, -1.7, m));
      A.o.scale.setScalar(mix(1, 0.72, m));
      A.o.rotation.y = Math.sin(m * Math.PI) * 0.5;
    }
    const n = out(seg(t, 0.62, 0.62)), op = spring(seg(t, 1.05, 0.9) * 1.1), x = A ? 0.7 : 0;
    B.o.visible = n > 0;
    B.o.position.set(mix(6.4, x, n), -1.62, mix(1.4, 0.4, n));
    B.o.rotation.y = (1 - n) * -0.9;
    B.lid.rotation.x = 0.02 + op * 0.6;
    B.sheets.forEach((p, i) => {
      p.position.y = mix(1.15, 1.6 - i * 0.12, op);
      p.rotation.z = op * [-0.04, 0.03][i];
    });
    s.paint(cam, { at: [-4, 9, 8], r: 5.4, opacity: 0.18 });
  };
  draw(1); // kaikki varjostimet valmiiksi
  draw(0);

  let t = 0, over = false, done = () => {};
  const play: Play = {
    step(dt) {
      t = frozen() ?? t + dt;
      draw(Math.min(t, KESTO));
      if (t < KESTO - D) return true;
      done();
      return false;
    },
    end: () => e.drop(play),
  };
  return {
    play(end: () => void) {
      done = end;
      e.add(play);
    },
    close() {
      if (over) return;
      over = true;
      e.drop(play);
      e.hold--;
      s.close();
      e.keep(6000);
    },
  };
}
