// Putken mitali: metallinen kolikko, johon luku on kohokuvioitu. Kolikko pyörähtää ja pysähtyy; viimeinen kuva jää sivulle
// tavallisena kuvana, joten levossa mitali ei kuluta mitään.
import { CanvasTexture, CircleGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera, SRGBColorSpace, Vector2, type Texture } from 'three';
import { frozen, getEngine, type Play } from './engine';
import { clamp, easeOut } from './stage';

export type Taso = 7 | 30 | 100;
const METAL: Record<Taso, string> = { 7: '#6FB0B0', 30: '#CBD5DC', 100: '#FF8A4E' };
const S = 512, TIME = 2.3;

/** Korkeuskartta piirretään tekstinä ja muutetaan pinnan suunniksi, jolloin valo osuu numeroihin oikein. */
function relief(draw: (c: CanvasRenderingContext2D) => void): { normal: Texture; tone: Texture } {
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  c.fillStyle = '#000';
  c.fillRect(0, 0, S, S);
  c.fillStyle = c.strokeStyle = '#fff';
  c.textAlign = 'center';
  draw(c);
  const src = c.getImageData(0, 0, S, S);
  let h = new Float32Array(S * S);
  for (let i = 0; i < h.length; i++) h[i] = src.data[i * 4] / 255;
  // kaksi kevyttä sumennusta pyöristää reunat
  for (let round = 0; round < 2; round++)
    for (const step of [1, S]) {
      const o = new Float32Array(h.length);
      for (let i = 2 * step; i < h.length - 2 * step; i++) o[i] = (h[i - 2 * step] + h[i - step] + h[i] + h[i + step] + h[i + 2 * step]) / 5;
      h = o;
    }
  const tone = c.createImageData(S, S);
  for (let i = S; i < h.length - S; i++) {
    const x = (h[i - 1] - h[i + 1]) * 5, y = (h[i + S] - h[i - S]) * 5, l = Math.hypot(x, y, 1), j = i * 4;
    src.data[j] = (x / l) * 127.5 + 127.5;
    src.data[j + 1] = (y / l) * 127.5 + 127.5;
    src.data[j + 2] = (1 / l) * 127.5 + 127.5;
    src.data[j + 3] = tone.data[j + 3] = 255;
    tone.data[j] = tone.data[j + 1] = tone.data[j + 2] = 142 + 113 * h[i];
  }
  const tex = (d: ImageData) => {
    const k = document.createElement('canvas');
    k.width = k.height = S;
    k.getContext('2d')!.putImageData(d, 0, 0);
    const t = new CanvasTexture(k);
    t.anisotropy = 8;
    return t;
  };
  const out = { normal: tex(src), tone: tex(tone) };
  out.tone.colorSpace = SRGBColorSpace;
  return out;
}

const front = (n: Taso) => (c: CanvasRenderingContext2D) => {
  c.lineWidth = 5;
  c.beginPath();
  c.arc(S / 2, S / 2, S * 0.452, 0, 7);
  c.stroke();
  c.font = `italic ${n === 100 ? 262 : 340}px 'Instrument Serif', Georgia, serif`;
  const m = c.measureText(String(n)); // keskitys piirtyvän muodon mukaan, ei fontin mittojen
  c.fillText(String(n), S / 2 - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, S / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
};
/** Kääntöpuoli: pöllön sydännaama. */
const back = (c: CanvasRenderingContext2D) => {
  c.lineWidth = 5;
  c.beginPath();
  c.arc(S / 2, S / 2, S * 0.452, 0, 7);
  c.stroke();
  c.beginPath();
  c.moveTo(256, 204);
  c.bezierCurveTo(214, 120, 92, 152, 104, 250);
  c.bezierCurveTo(112, 326, 214, 340, 256, 392);
  c.bezierCurveTo(298, 340, 400, 326, 408, 250);
  c.bezierCurveTo(420, 152, 298, 120, 256, 204);
  c.fill();
  c.fillStyle = '#000';
  for (const x of [188, 324]) c.beginPath(), c.arc(x, 236, 41, 0, 7), c.fill();
  c.beginPath();
  c.moveTo(256, 262);
  c.lineTo(276, 288);
  c.lineTo(256, 322);
  c.lineTo(236, 288);
  c.fill();
};

/** Pinnat lasketaan kerran ja pidetään tallessa, jotta uusi pyöräytys lähtee heti. */
const pinnat = new Map<number, ReturnType<typeof relief>>();
const pinta = (n: Taso | 0) => pinnat.get(n) ?? pinnat.set(n, relief(n ? front(n) : back)).get(n)!;
/** Mitalit valmistellaan vuorotellen eri kuvien aikana, ei kaikkia kerralla. */
let vuoro: Promise<unknown> = Promise.resolve();
const frame = () => new Promise((r) => (document.hidden ? setTimeout(r, 0) : requestAnimationFrame(r)));

/** Piirtää mitalin annetulle pinnalle. `spin` = pyörähdys, muuten heti levossa. Palauttaa lopetuksen. */
export async function medal(cv: HTMLCanvasElement, n: Taso, spin: boolean, onReady: () => void, delay = 0): Promise<() => void> {
  await document.fonts.load("italic 200px 'Instrument Serif'", '7').catch(() => {});
  if (!pinnat.has(n) || !pinnat.has(0))
    await (vuoro = vuoro.then(async () => {
      for (const x of [0, n] as const) if (!pinnat.has(x)) pinta(x), await frame();
    }));
  const e = getEngine(), box = cv.clientWidth || 120, px = Math.min(2.5, Math.max(2, devicePixelRatio || 1));
  cv.width = cv.height = Math.round(box * px);
  const ctx = cv.getContext('2d')!;
  e.fit(cv.width, cv.height);
  const cam = new PerspectiveCamera(22, 1, 1, 40);
  cam.position.set(0, 0, 6.05);
  const faces = [pinta(n), pinta(0)];
  const metal = { color: METAL[n], metalness: 0.92, envMap: e.scene.environment, envMapIntensity: 1.45 };
  const rim = new MeshStandardMaterial({ ...metal, roughness: 0.24 });
  const mats = faces.map((f) => new MeshStandardMaterial({ ...metal, metalness: 0.42, envMapIntensity: 1.7, roughness: 0.38, normalMap: f.normal, map: f.tone }));
  const t2 = 0.09, edge: [number, number][] = [[0.86, 0.05], [0.885, t2], [0.905, t2 + 0.012], [0.965, t2 + 0.012], [0.99, t2 - 0.006], [1, t2 - 0.03]];
  const ring = new LatheGeometry([...edge.map(([x, y]) => [x, -y] as [number, number]), ...[...edge].reverse()].map(([x, y]) => new Vector2(x, y)), 128).rotateX(Math.PI / 2);
  const disc = new CircleGeometry(0.872, 96), g = new Group();
  const a = new Mesh(disc, mats[0]), b = new Mesh(disc, mats[1]);
  a.position.z = 0.05;
  b.position.z = -0.05;
  b.rotation.y = Math.PI;
  g.add(new Mesh(ring, rim), a, b);
  g.visible = false;
  e.scene.add(g);
  const draw = (t: number) => {
    const u = clamp(t / TIME), left = (1 - u) ** 3.2, rise = easeOut(t / 0.55);
    g.rotation.set(0.1 + left * 0.25, -0.3 - left * Math.PI * 5, left * 0.12);
    g.scale.setScalar(0.55 + 0.45 * rise);
    g.position.set(0, (1 - rise) * -0.5, 0);
    e.sun.position.set(-3, 4, 6);
    g.visible = true;
    e.paint(cv, ctx, cam);
    g.visible = false;
  };
  let t = -delay, over = false, late = performance.now();
  const p: Play = {
    step(dt) {
      t = frozen() ?? t + dt;
      if (t >= TIME || (frozen() === undefined && performance.now() - late > (TIME + delay) * 2500)) return false;
      if (t >= 0) draw(t);
      return true;
    },
    end() {
      if (over) return;
      over = true;
      if (cv.isConnected) draw(TIME); // jää lepoon täyteen tarkkuuteen
      e.drop(p);
      e.scene.remove(g);
      ring.dispose();
      disc.dispose();
      [rim, ...mats].forEach((m) => m.dispose());
    },
  };
  await e.gl.compileAsync(g, cam, e.scene).catch(() => {}); // varjostimet valmiiksi pysäyttämättä sivua
  if (e.dead) return () => {};
  draw(spin ? 0 : TIME);
  onReady();
  if (spin) (late = performance.now()), e.add(p);
  else p.end();
  return p.end;
}
