// Jakso vaihtuu: vanha jakso sulkeutuu kansioksi ja siirtyy syrjään, uusi aukeaa tilalle.
import { Group, Mesh, PerspectiveCamera } from 'three';
import { frozen, type Play } from './engine';
import { inOut, mix, out, seg, slab, spring, stageOn, text, V } from './palat';

export const KESTO = 1.8;
const TAN = Math.tan(Math.PI / 12);

/** Kohtaus rakennetaan vasta, kun animaatio alkaa (`play`), ja vapautetaan `close`-kutsulla tai heti, jos 3D ei toimi. */
/** Purkaa kesken jääneen tai valmiin kohtauksen varaukset. */
let peru: (() => void) | null = null;

export function kansiot(host: HTMLElement, from: number | null, to: number, w: number, h: number) {
  let scene: ReturnType<typeof build> | null = null, over = false;
  return {
    play(end: () => void) {
      if (over || scene) return;
      try {
        scene = build(host, from, to, w, h);
      } catch {
        peru?.();
        return end(); // WebGL puuttuu tai kaatui: sivu vaihtuu ilman kansioita
      }
      scene.play(end);
    },
    close() {
      over = true;
      scene?.close();
      scene = null;
    },
  };
}

/** Rakentaa kohtauksen ja piirtää sen kerran piilossa, jotta liike alkaa heti. */
function build(host: HTMLElement, from: number | null, to: number, w: number, h: number) {
  const k = 60, s = stageOn(host, 'kansiot-c', w, h, k, 1.8e6), { root, e, mat } = s;
  e.hold++;
  // puhelimella pienempi varjokartta (kevyempi muistille ja akulle); palautetaan suljettaessa
  const sh = e.sun.shadow, lite = Math.min(w, h) < 520 || matchMedia('(pointer: coarse)').matches;
  if (lite) (sh.mapSize.set(1024, 1024), sh.map?.dispose(), ((sh as unknown) as { map: unknown }).map = null);
  const oma = () => {
    if (peru === oma) peru = null;
    e.hold--;
    if (lite) (sh.mapSize.set(2048, 2048), sh.map?.dispose(), ((sh as unknown) as { map: unknown }).map = null);
    s.close();
  };
  peru = oma; // jos rakennus kaatuu alla, kutsuja purkaa varaukset
  const cam = new PerspectiveCamera(30, w / h, 60, 3000), slim = w < h, far = Math.max(5.6, (slim ? 5.7 : 7.5) / (Math.min(w, 820) / h)) / (2 * TAN);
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
    add(new Mesh(slab(3.1, 2.25, 0.13, 0.26), mat(back)), o).position.set(0, 1.13, -0.34);
    add(new Mesh(slab(1.25, 0.8, 0.13, 0.22), mat(back)), o).position.set(-0.925, 2.18, -0.34);
    const f = add(new Mesh(slab(3.2, 1.9, 0.15, 0.28), mat(front)), lid);
    f.position.y = 0.95;
    if (pages) {
      const t = text(`Jakso ${n}`, 2.4, 0.6, { color: '#fff', size: 0.44, align: 'left' });
      t.position.set(-0.05, -0.42, 0.082); // alareunassa nimi näkyy myös, kun kansi on auki
      f.add(t);
    }
    lid.position.z = 0.02;
    o.add(lid);
    const sheets = Array.from({ length: pages }, (_, i) => {
      const p = add(new Mesh(slab(2.7, 2.1, 0.035, 0.12), mat(i === pages - 1 ? V.white : '#C6DBE3')), o), head = new Mesh(slab(1.05, 0.15, 0.02, 0.06), mat(V.ink2));
      head.position.set(-0.575, 0.76, 0.02);
      if (i === pages - 1) p.add(head); // takimmaisista lapuista näkyy vain reuna
      if (i === pages - 1) LINES.forEach((l, j) => {
        const m = new Mesh(slab(l, 0.09, 0.02, 0.04), mat(V.viiva));
        m.position.set(-1.1 + l / 2, 0.46 - j * 0.22, 0.02);
        p.add(m);
      });
      p.position.set(0, 1.25, -0.23 + i * 0.05);
      return p;
    });
    root.add(o);
    return { o, lid, sheets };
  };
  const older = !slim && from && from > 1 ? folder(from - 1, '#4F7688', '#5D8798', 0) : null, A = from ? folder(from, V.ink, V.ink2, 3) : null, B = folder(to, '#33666B', '#558C8C', 3);
  older?.o.scale.setScalar(0.6);
  older?.o.position.set(-3.3, -1.62, -3.4);
  const D = A ? 0 : 0.55; // ensimmäisellä kerralla ei ole vanhaa kansiota suljettavana

  const draw = (t0: number) => {
    const t = t0 + D;
    if (A) {
      const c = inOut(seg(t, 0.12, 0.4)), m = inOut(seg(t, 0.42, 0.55));
      A.lid.rotation.x = mix(0.36, 0.02, c);
      A.sheets.forEach((p, i) => {
        p.position.y = mix(1.86 - i * 0.16, 1.16, c);
        p.rotation.z = mix([-0.05, 0.03, -0.01][i], 0, c);
      });
      A.o.position.set(mix(0, slim ? -1.75 : -1.95, m), -1.62 + Math.sin(m * Math.PI) * 0.35, mix(0, -1.7, m));
      A.o.scale.setScalar(mix(1, slim ? 0.62 : 0.72, m));
      A.o.rotation.y = Math.sin(m * Math.PI) * 0.5;
    }
    const n = out(seg(t, 0.62, 0.62)), op = spring(seg(t, 1.05, 0.9) * 1.1), x = A ? (slim ? 0.78 : 0.7) : 0;
    B.o.visible = n > 0;
    B.o.position.set(mix(Math.max(6.4, (w / h) * 3.4 + 2.4), x, n), -1.62, mix(1.4, 0.4, n));
    B.o.rotation.y = (1 - n) * -0.9;
    B.lid.rotation.x = 0.02 + op * 0.34;
    B.sheets.forEach((p, i) => {
      p.position.y = mix(1.16, 1.98 - i * 0.17, op);
      p.rotation.z = op * [-0.05, 0.035, -0.012][i];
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
      oma();
      e.keep(6000);
    },
  };
}
