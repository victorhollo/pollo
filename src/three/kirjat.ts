// Moduulien kirjahylly: kirjat laskeutuvat hyllyyn, ja napautettu kirja tulee esiin ja kääntää kantensa.
// Kirjojen selät ovat täsmälleen sivun nappien kohdalla, joten napautus osuu aina oikeaan kirjaan.
import { BoxGeometry, BufferGeometry, CanvasTexture, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Shape, SRGBColorSpace } from 'three';
import { frozen, getEngine, type Play } from './engine';
import { inOut, mix, out, seg, slab, spring, stageOn, type Nayttamo } from './palat';
import { clamp } from './stage';

export interface Kirja { code: string; name: string; grade: string; op: string; color: string; ink: string; x: number; y: number; w: number; h: number }

const K = 60, DEEP = 1.62, DIST = 1500, TOP = 70, MAG = 1.3, OUT = 0.7; // sekuntia esiin

const pinta = (cv: HTMLCanvasElement, w: number, h: number) => {
  const map = new CanvasTexture(cv);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false }));
};

/** Kannet ja selkä yhtenä kappaleena: selkä on pyöreä ja kansien väliin jää tila sivuille. */
function kannet(w: number, h: number) {
  const s = new Shape(), x = w / 2, z = DEEP / 2, r = Math.min(0.17, w * 0.32), t = 0.055, b = 0.014;
  s.moveTo(-x, -z).lineTo(-x + t, -z).lineTo(-x + t, z - 0.1).lineTo(x - t, z - 0.1).lineTo(x - t, -z).lineTo(x, -z).lineTo(x, z - r);
  s.absarc(x - r, z - r, r, 0, Math.PI / 2, false).lineTo(-x + r, z).absarc(-x + r, z - r, r, Math.PI / 2, Math.PI, false).lineTo(-x, -z);
  const g = new ExtrudeGeometry(s, { depth: h - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 2, curveSegments: 8 });
  g.rotateX(Math.PI / 2);
  g.translate(0, h / 2 - b, 0);
  return g;
}

/** Selän teksti ja kaksi koristeraitaa. */
function selka(b: Kirja) {
  const cv = document.createElement('canvas'), R = 3, x = cv.getContext('2d')!, w = b.h, h = b.w * 0.62;
  cv.width = Math.ceil(w * R);
  cv.height = Math.ceil(h * R);
  x.scale(R, R);
  x.fillStyle = b.ink;
  x.globalAlpha = 0.5;
  for (const at of [9, 13, w - 11, w - 15]) x.fillRect(at, 0, 2, h);
  x.globalAlpha = 1;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = '700 16px Archivo, system-ui, sans-serif';
  x.fillText(b.code, w / 2, h / 2 + 1, w - 44);
  const m = pinta(cv, w / K, h / K);
  m.rotation.z = Math.PI / 2;
  m.position.z = DEEP / 2 + 0.004;
  return m;
}

function cover(b: Kirja) {
  const cv = document.createElement('canvas'), R = 4, w = DEEP * K, h = b.h, x = cv.getContext('2d')!;
  cv.width = w * R;
  cv.height = h * R;
  x.scale(R, R);
  x.fillStyle = b.ink;
  x.textBaseline = 'alphabetic';
  x.font = '700 20px Archivo, system-ui, sans-serif';
  x.fillText(b.code, 11, 29, w - 20);
  x.globalAlpha = 0.86;
  x.font = '500 10.5px Archivo, system-ui, sans-serif';
  const lines: string[] = [];
  for (const word of b.name.split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last !== undefined && x.measureText(`${last} ${word}`).width <= w - 20) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  if (lines.length > 3) lines.splice(2, lines.length, `${lines[2]}…`);
  lines.forEach((l, i) => x.fillText(l, 11, 45 + i * 12.5, w - 20));
  x.fillText(b.op, 11, h - 13);
  x.globalAlpha = 1;
  x.font = 'italic 400 46px "Instrument Serif", Georgia, serif';
  x.textAlign = 'right';
  x.fillText(b.grade, w - 12, h - 13);
  const m = pinta(cv, DEEP, h / K);
  m.rotation.y = Math.PI / 2;
  return m;
}

/** `shelves` = hyllylautojen yläreunat, `from` = ensimmäinen kirja, joka vasta laskeutuu hyllyyn. */
export function hylly(host: HTMLElement, books: Kirja[], shelves: number[], from: number, gone: () => void) {
  const w = host.clientWidth, h = host.clientHeight, cx = w / 2;
  const X = (px: number) => (px - cx) / K, Y = (px: number) => (-TOP - px) / K;
  const cam = new PerspectiveCamera((Math.atan((h + TOP) / DIST) * 360) / Math.PI, w / (2 * (h + TOP)), 200, 3600);
  cam.position.z = DIST;
  cam.setViewOffset(w, 2 * (h + TOP), 0, h + 2 * TOP, w, h);
  const gap = Math.min(0.09, 1 / Math.max(1, books.length - from)), done = books.length > from ? (books.length - from) * gap + 0.7 : 0;
  const pulled = books.map(() => 0);
  let s: Nayttamo | undefined, parts: { o: Group; cover?: Mesh }[] = [], pick = -1, t = 0, over = false, live = false;

  const build = () => {
    const old = s?.cv;
    s?.close(true);
    s = stageOn(host, 'kh-c', w, h, K, 2.4e6);
    s.e.hold++;
    const { root, mat } = s, add = (m: Mesh, to: Group = root) => ((m.castShadow = m.receiveShadow = true), to.add(m), m);
    const back = add(new Mesh(slab(w / K + 1.4, h / K + 1.4, 0.1, 0.2), mat('#C2CFD7')));
    back.castShadow = false;
    back.position.set(0, Y(h / 2), -DEEP - 0.12);
    for (const y of shelves) {
      const m = add(new Mesh(slab((w - 20) / K, 0.17, DEEP + 0.16, 0.07), mat('#5F8E95')));
      m.position.set(0, Y(y) - 0.085, -DEEP / 2);
    }
    for (const side of [-1, 1]) {
      const m = add(new Mesh(slab(0.17, h / K + 1.4, DEEP + 0.16, 0.05), mat('#5F8E95')));
      m.position.set(side * X(w - 7), Y(h / 2), -DEEP / 2); // hyllyn sivut kehystävät kirjat
    }
    const geos = new Map<string, [BufferGeometry, BufferGeometry]>();
    parts = books.map((b) => {
      const id = `${b.w}/${b.h}`, o = new Group(), bw = b.w / K, bh = b.h / K;
      if (!geos.has(id)) geos.set(id, [kannet(bw, bh), new BoxGeometry(bw - 0.1, bh - 0.1, DEEP - 0.16).translate(0, 0, 0.01)]);
      const [shell, block] = geos.get(id)!;
      add(new Mesh(shell, mat(b.color)), o);
      add(new Mesh(block, mat('#F1F4F5', 0.95)), o).castShadow = false; // sivut
      o.add(selka(b));
      root.add(o);
      return { o };
    });
    old?.remove();
  };

  const draw = () => {
    parts.forEach((p, i) => {
      const b = books[i], e = i < from ? 1 : seg(t, 0.05 + (i - from) * gap, 0.5), k = pulled[i], fwd = inOut(seg(k, 0, 0.5)), v = inOut(seg(k, 0.25, 0.75));
      const hx = X(b.x + b.w / 2), hy = Y(b.y + b.h / 2), half = (b.h * MAG) / 2 + 8;
      // esiin tullut kirja asettuu oman paikkansa kohdalle, mutta pysyy kokonaan näkyvissä
      const tx = X(clamp(b.x + b.w / 2, 92, w - 92)) / MAG, ty = Y(clamp(b.y + b.h / 2 - 6, half, h - half)) / MAG, tz = (DIST * (1 - 1 / MAG)) / K - DEEP / 2;
      p.o.visible = e > 0;
      p.o.position.set(mix(hx, tx, v), mix(hy, ty, v) + (1 - out(e)) * 1.25, -DEEP / 2 + (1 - out(e)) * 1.2 + mix(fwd * 1.7, tz + DEEP / 2, v));
      p.o.rotation.set(v * 0.03, -v * (Math.PI / 2 - 0.26), (1 - spring(e * 1.2)) * -0.12);
      if (k > 0 && !p.cover) {
        p.cover = cover(b);
        p.cover.position.x = b.w / 2 / K + 0.012;
        p.o.add(p.cover);
      }
    });
    s!.paint(cam, { at: [-3.5, 7, 9], look: [0, Y(h / 2), 0], r: Math.max(w, h) / 2 / K + 1.6, opacity: 0.2 });
  };

  const play: Play = {
    step(dt) {
      const f = frozen();
      t = f ?? Math.min(done, t + dt);
      let moving = f !== undefined || t < done;
      pulled.forEach((k, i) => {
        const to = i === pick && t >= done ? 1 : 0;
        if (k !== to) (pulled[i] = to ? Math.min(1, k + dt / OUT) : Math.max(0, k - dt / (OUT * 0.8))), (moving = true);
      });
      draw();
      if (!moving) rest();
      return moving;
    },
    // näytönohjain nollautui tai liike loppui: viimeinen kuva jää paikalleen
    end: () => void (live = false),
  };
  const rest = () => {
    live = false;
    s!.e.drop(play);
  };
  const run = () => {
    if (over || live) return;
    if (!s || getEngine() !== s.e) build();
    live = true;
    s!.e.add(play);
  };
  build();
  draw();
  run();
  return {
    pick(i: number) {
      pick = i;
      run();
    },
    stop() {
      over = true;
      if (live) rest();
      if (s) (s.e.hold--, s.close(), s.e.keep(6000));
      gone();
    },
  };
}
