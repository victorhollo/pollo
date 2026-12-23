// Leimasin: laskeutuu paperin päälle, painaa arvosanan ja nousee pois. Paperi on sivun oma elementti;
// kamera on paperin alareunan puolella, joten korkeus näkyy ruudulla ylöspäin mutta paperin taso pysyy 1:1.
import { Group, LatheGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Vector2 } from 'three';
import { frozen, getEngine, type Play } from './engine';
import { C, clamp, easeOut } from './stage';

const D = 1150, LOW = 560;
const PRESS = 0.62, UP = 0.8, END = 1.36;
const lathe = (pts: [number, number][]) => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), 56).rotateX(Math.PI / 2);
const smooth = (t: number) => ((t = clamp(t)), t * t * (3 - 2 * t));

/** Palauttaa käynnistimen, kun kaikki on valmiiksi piirretty kerran (ei nykäystä kesken liikkeen). */
export function makeStamp(host: HTMLElement, radius: number, sheet: { x0: number; x1: number; y0: number; y1: number }) {
  const e = getEngine(), W = 640, H = 700, px = Math.min(2, Math.max(1.5, devicePixelRatio || 1));
  const cv = document.createElement('canvas');
  cv.className = 'kp-cv';
  cv.setAttribute('aria-hidden', 'true');
  cv.width = W * px;
  cv.height = H * px;
  const ctx = cv.getContext('2d')!;
  e.fit(cv.width, cv.height);
  // leiman keskikohta on pinnan kohdassa (W/2, 520)
  const mx = W / 2, my = 520, vh = 2 * (LOW + my), cam = new PerspectiveCamera((Math.atan(vh / 2 / D) * 360) / Math.PI, W / vh, 100, 3000);
  cam.position.set(0, -LOW, D);
  cam.setViewOffset(W, vh, W / 2 - mx, vh / 2 - LOW - my, W, H);

  const g = new Group(), tool = new Group(), k = radius / 58;
  const mat = (color: string, roughness: number) => new MeshStandardMaterial({ color, roughness });
  const mats = [mat('#AD343E', 0.7), mat(C.ink3, 0.42), mat(C.cyan, 0.3), mat(C.platinum, 0.35)];
  const parts = [
    lathe([[0, 0], [57, 0], [58, 2], [58, 7], [0, 7]]),
    lathe([[0, 7], [59, 7], [62, 10], [62, 21], [59, 25], [30, 30], [22, 36], [0, 36]]),
    lathe([[0, 42], [17, 42], [15, 56], [14, 78], [17, 104], [24, 128], [30, 148], [31, 164], [27, 179], [17, 189], [6, 193], [0, 193.5]]),
    lathe([[0, 35], [21, 35], [22.5, 37], [22.5, 42], [21, 44], [0, 44]]),
  ];
  parts.forEach((p, i) => {
    const m = new Mesh(p, mats[i]);
    m.castShadow = m.receiveShadow = true;
    tool.add(m);
  });
  tool.scale.setScalar(k);
  const paper = new Mesh(new PlaneGeometry(sheet.x1 - sheet.x0, sheet.y1 - sheet.y0), e.shade);
  paper.position.set((sheet.x0 + sheet.x1) / 2, (sheet.y0 + sheet.y1) / 2, 0);
  paper.receiveShadow = true;
  g.add(paper, tool);
  g.visible = false;
  e.scene.add(g);

  const draw = (t: number) => {
    const come = smooth(t / 0.42), hit = clamp((t - 0.44) / (PRESS - 0.44)), go = smooth((t - UP) / (END - UP));
    tool.position.set((1 - come) * 90 + go * 80, (1 - come) * 30 + go * 60, ((1 - come) * 260 + 96 + Math.sin(clamp((t - 0.3) / 0.16) * Math.PI) * 14) * (1 - hit * hit) + go * 220);
    tool.rotation.set(0, (1 - come) * 0.3 + go * 0.3, 0);
    e.sun.position.set(-520, 520, 1150);
    e.flat.value = 0;
    e.shade.color.set(C.ink);
    e.shade.opacity = 0.26;
    Object.assign(e.sun.shadow.camera, { left: -420, right: 420, top: 420, bottom: -420, near: 100, far: 2600 });
    e.sun.shadow.camera.updateProjectionMatrix();
    g.visible = true;
    e.paint(cv, ctx, cam);
    g.visible = false;
    cv.style.opacity = String(Math.min(easeOut(t / 0.2), 1 - clamp((t - UP - 0.26) / 0.28)));
  };
  let over = false, t = 0, hit = () => {}, late = performance.now();
  const p: Play = {
    step(dt) {
      t = frozen() ?? t + dt;
      if (frozen() === undefined && performance.now() - late > 5000) return false;
      if (t >= PRESS) hit(), (hit = () => {});
      if (t >= END) return false;
      draw(t);
      return true;
    },
    end() {
      if (over) return;
      over = true;
      hit();
      e.drop(p);
      cv.remove();
      e.scene.remove(g);
      parts.forEach((x) => x.dispose());
      mats.forEach((x) => x.dispose());
      paper.geometry.dispose();
    },
  };
  draw(PRESS);
  cv.style.opacity = '0';
  host.append(cv);
  return { end: () => p.end(), start: (onHit: () => void) => ((hit = onHit), (late = performance.now()), e.add(p)) };
}
