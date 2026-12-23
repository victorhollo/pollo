// Läksy tehty: lappu taittuu paperilennokiksi ja lentää pois. Taitokset ovat oikean lennokin taitokset:
// kulmat keskelle, toinen taite, puoliksi ja siivet auki. Kesto alle kaksi sekuntia, sivua voi käyttää koko ajan.
import { BackSide, BufferGeometry, CanvasTexture, CubicBezierCurve3, Float32BufferAttribute, FrontSide, Group, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { frozen, getEngine, type Engine, type Play } from './engine';
import { inOut, mix, out, seg, stageOn, V } from './palat';
import { clamp } from './stage';

const H = 2.9, W = 1.15, KEEL = 0.34, TAN = Math.tan(Math.PI / 8), DIST = 1100;
const FLY = 0.7, LAST = 1.66;

/* Materiaalit jäävät moottorin ajaksi muistiin, jotta varjostimet on käännetty ennen ensimmäistä lentoa. */
let kit: { e: Engine; front: MeshStandardMaterial; back: MeshStandardMaterial } | null = null;
const blank = () => {
  const cv = document.createElement('canvas');
  cv.width = 460;
  cv.height = 580;
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return { cv, t };
};
function parts(e: Engine) {
  if (kit?.e !== e)
    kit = { e, front: new MeshStandardMaterial({ map: blank().t, color: '#D0DEE6', roughness: 0.85, side: FrontSide }), back: new MeshStandardMaterial({ color: '#6BA3B5', roughness: 0.85, side: BackSide }) };
  return kit;
}

function paper(front: MeshStandardMaterial, back: MeshStandardMaterial) {
  const geos: BufferGeometry[] = [];
  /** Monikulmio paperin koordinaateissa: a = matka keskitaitteesta, d = matka yläreunasta. */
  const poly = (pts: [number, number][], s: number) => {
    const p = pts.map(([a, d]) => [a * s, -d]), idx: number[] = [], g = new BufferGeometry();
    if (s < 0) p.reverse();
    const area = p.reduce((sum, a, i) => sum + a[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * a[1], 0);
    for (let i = 1; i < p.length - 1; i++) area > 0 ? idx.push(0, i, i + 1) : idx.push(0, i + 1, i);
    g.setAttribute('position', new Float32BufferAttribute(p.flatMap(([a, b]) => [a, b, 0]), 3));
    g.setAttribute('uv', new Float32BufferAttribute(p.flatMap(([a, b]) => [a / (2 * W) + 0.5, 1 + b / H]), 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    geos.push(g);
    const o = new Group();
    for (const m of [front, back]) {
      const x = new Mesh(g, m);
      x.castShadow = true;
      o.add(x);
    }
    return o;
  };
  const nose = new Group(), d2 = W / TAN, w3 = W * TAN, cw = (W * KEEL) / H;
  const axis = (x: number, y: number) => new Vector3(x, y, 0).normalize();
  const sides = [1, -1].map((s) => {
    const half = new Group(), wing = new Group(), f2 = new Group(), f1 = new Group(), f3 = new Group(), lip = poly([[0, 0], [W, 0], [W, cw]], s);
    nose.add(half);
    half.add(poly([[0, 0], [KEEL, H], [0, H]], s), wing);
    wing.add(poly([[0, 0], [W, d2], [W, H], [KEEL, H]], s), f2);
    f2.add(poly([[0, 0], [W, W], [W, d2]], s), f1);
    f1.add(poly([[0, 0], [W, w3], [W, W]], s), f3);
    f3.add(poly([[0, 0], [W, cw], [W, w3]], s), lip);
    return { s, half, wing, f1, f2, f3, lip, a1: axis(s * W, -W), a2: axis(s * W, -d2), a3: axis(s * W, -w3), aw: axis(s * KEEL, -H) };
  });
  nose.position.y = H / 2;
  const up = new Vector3(0, 1, 0);
  return {
    nose,
    fold(a: number, b: number, c: number) {
      for (const o of sides) {
        o.f1.quaternion.setFromAxisAngle(o.a1, -o.s * a * 3.1);
        o.f2.quaternion.setFromAxisAngle(o.a2, -o.s * b * 3.08);
        o.f3.quaternion.setFromAxisAngle(o.a3, o.s * b * 3.06);
        o.lip.visible = c < 0.04;
        o.half.quaternion.setFromAxisAngle(up, -o.s * c * 1.4);
        o.wing.quaternion.setFromAxisAngle(o.aw, -o.s * c * 1.5);
      }
    },
    dispose: () => geos.forEach((g) => g.dispose()),
  };
}

function write(cv: HTMLCanvasElement, code: string, task: string) {
  const x = cv.getContext('2d')!, w = cv.width;
  const wrap = (font: string, wide: number, max: number) => {
    x.font = font;
    const lines: string[] = [];
    for (const word of task.trim().split(/\s+/)) {
      const last = lines[lines.length - 1];
      if (last !== undefined && x.measureText(`${last} ${word}`).width <= wide) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    return lines.length > max ? [...lines.slice(0, max - 1), `${lines[max - 1]}…`] : lines;
  };
  /** `o` = musteen näkyvyys: teksti häipyy, kun paperi taittuu. */
  return (o: number) => {
    x.globalAlpha = 1;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, w, cv.height);
    if (o <= 0) return;
    x.globalAlpha = o;
    x.fillStyle = V.cyan;
    x.beginPath();
    x.roundRect(44, 46, 82, 82, 22);
    x.fill();
    x.strokeStyle = '#fff';
    x.lineWidth = 12;
    x.lineCap = x.lineJoin = 'round';
    x.beginPath();
    x.moveTo(64, 88);
    x.lineTo(80, 104);
    x.lineTo(106, 71);
    x.stroke();
    x.fillStyle = V.ink;
    x.textBaseline = 'middle';
    x.font = '700 66px Archivo, system-ui, sans-serif';
    x.fillText(code || 'Läksy', 150, 90, w - 190);
    wrap('600 54px Archivo, system-ui, sans-serif', w - 88, 5).forEach((l, i) => x.fillText(l, 44, 210 + i * 70, w - 80));
  };
}

/** Kääntää varjostimet valmiiksi taustalla. */
export function valmistele() {
  const e = getEngine(), box = document.createElement('div'), s = stageOn(box, '', 16, 16, 10), p = paper(parts(e).front, parts(e).back), cam = new PerspectiveCamera(30, 1, 1, 400);
  cam.position.z = 90;
  s.root.add(p.nose, s.ground(4));
  s.paint(cam, { at: [-4, 8, 7], r: 4 });
  s.root.clear(); // materiaalit jäävät talteen
  s.close();
  p.dispose();
  e.keep(240000);
}

/** Lappu nousee läksyn kohdalta, taittuu ilmassa ja lentää sivun yli ulos ruudun reunasta. */
export function lenna(x: number, y: number, code: string, task: string) {
  // kangas ulottuu ruudun yläreunaan asti, jotta lennokki ei koskaan häivy kesken lennon
  const dir = innerWidth - x >= Math.min(320, x) ? 1 : -1, k = 38, B = 90;
  const L = dir > 0 ? Math.max(0, x - B) : Math.max(0, x - 860), R = dir > 0 ? Math.min(innerWidth, x + 860) : Math.min(innerWidth, x + B);
  const T = Math.max(0, y - 760), w = Math.round(R - L), h = Math.round(Math.min(innerHeight, y + B) - T), mx = x - L, my = y - T;
  const s = stageOn(document.body, 'lennokki', w, h, k, 1.5e6), { e, root, cv } = s;
  Object.assign(cv.style, { left: `${Math.round(L)}px`, top: `${Math.round(T)}px`, width: `${w}px`, height: `${h}px` });
  const base = parts(e), page = blank(), front = base.front.clone(), back = base.back.clone();
  front.map = page.t;
  const ink = write(page.cv, code, task), p = paper(front, back), plane = new Group(), wall = s.ground(80);
  plane.add(p.nose);
  wall.position.z = -0.6;
  root.add(plane, wall);
  const vw = 2 * Math.max(mx, w - mx), vh = 2 * Math.max(my, h - my), cam = new PerspectiveCamera((Math.atan(vh / 2 / DIST) * 360) / Math.PI, vw / vh, 100, 3400);
  cam.position.z = DIST;
  cam.setViewOffset(vw, vh, vw / 2 - mx, vh / 2 - my, w, h);

  // reitti: hetki taaksepäin, sitten kaaressa yläkautta ulos
  const side1 = (dir > 0 ? w - mx : mx) / k, hover = new Vector3(dir * Math.min(1.7, side1 - 1.3), 2.35, 0.5);
  const goal = new Vector3(dir * Math.min(side1 + 2.6, 17), my / k + 3, 4.5);
  const path = new CubicBezierCurve3(hover, new Vector3(hover.x - dir * 1.2, hover.y - 0.3, 0.9), new Vector3(mix(hover.x, goal.x, 0.78), hover.y - 0.5, 2.4), goal);
  const rest = path.getTangent(0.12), face = new Vector3(), Q = new Quaternion(), flat = new Quaternion(), M = new Matrix4(), X = new Vector3(1, 0, 0), side = new Vector3(), nose = new Vector3(), top = new Vector3();
  let shown = -1;
  const draw = (t: number) => {
    const o = Math.round((1 - inOut(seg(t, 0.36, 0.2))) * 12) / 12;
    if (o !== shown) ink((shown = o)), (page.t.needsUpdate = true);
    const f = seg(t, FLY, LAST - FLY), u = f * mix(0.6, 1, f), turn = inOut(seg(t, 0.5, 0.4)), up = out(seg(t, 0, 0.62));
    p.fold(inOut(seg(t, 0.2, 0.26)), inOut(seg(t, 0.38, 0.26)), inOut(seg(t, 0.56, 0.32)));
    path.getTangent(Math.max(0.12, u), nose);
    nose.lerp(rest, 1 - clamp(u * 5)).normalize();
    // kallistuu kaarteeseen kuten oikea lennokki
    face.set(dir * -0.45, 0.62, 0.8).applyAxisAngle(nose, dir * 0.55 * Math.sin(Math.min(1, u * 1.3) * Math.PI));
    side.crossVectors(nose, face).normalize();
    top.crossVectors(side, nose).normalize();
    Q.setFromRotationMatrix(M.makeBasis(side, nose, top));
    flat.setFromAxisAngle(X, -1.15 * (1 - out(seg(t, 0, 0.3)))); // lappu irtoaa listasta alareuna edellä
    plane.quaternion.copy(flat).slerp(Q, turn);
    path.getPoint(u, plane.position).multiplyScalar(mix(up, 1, seg(t, 0.62, 0.05)));
    plane.scale.setScalar(mix(0.45, 0.92, out(seg(t, 0, 0.34))));
    const l = turn * 3.4;
    s.paint(cam, { at: [-dir * (4 + l), 7, 9 - l], look: [plane.position.x, plane.position.y, 0], r: 4.6, opacity: 0.24 * (1 - clamp(f * 2.6)) }); // varjo jää taakse, kun lennokki nousee
    cv.style.opacity = String(seg(t, 0, 0.09));
  };
  let t = 0, over = false, late = performance.now();
  const play: Play = {
    step(dt) {
      t = frozen() ?? t + dt;
      if (t >= LAST || (frozen() === undefined && performance.now() - late > 4000)) return false;
      draw(t);
      return true;
    },
    end() {
      if (over) return;
      over = true;
      e.drop(play);
      e.keep(240000);
      s.close();
      p.dispose();
      page.t.dispose();
    },
  };
  draw(0);
  late = performance.now();
  e.add(play);
}
