// 3D → 2D: kaavion palat nousevat pystyyn, ja koko kaavio kääntyy lopuksi tasoksi täsmälleen sivun oman kaavion päälle.
// Yksi piirtäjä riittää kaikille kaavioille: jokainen kuva kopioidaan kaavion omalle piirtopinnalle.
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, DirectionalLight, DynamicDrawUsage, Group, Matrix4, Mesh, MeshStandardMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShadowMaterial, SRGBColorSpace, Vector3, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { C, clamp, easeOut } from './stage';

export type Kind = 'tiles' | 'cols' | 'rows' | 'stack';
/** Katselukulma alussa: kallistus, kierto ja pyöräytys (rad). Lopussa kaikki ovat nollia. */
type Pose = { rx: number; ry: number; rz: number };
type Chart = { n: number; from: Pose; to: Pose; turn: number; time: number; floor?: number; /** Lisätila korkeudessa ja leveydessä (px) sekä valon suunta. */ air?: number; side?: number; light?: [number, number, number]; draw: (b: Boxes, t: number, k: number) => void };

const D = 1500; // katseluetäisyys (px)
const inOut = (t: number) => ((t = clamp(t)), t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);
const back = (t: number, s = 1.5) => ((t = clamp(t) - 1), 1 + (s + 1) * t ** 3 + s * t ** 2);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/* ---------- Pyöristetyt palikat, koko lasketaan joka kuvaan uudelleen, jotta kulmat eivät veny ---------- */
const cube = (() => {
  const SEG = 7, g = new BoxGeometry(2, 2, 2, SEG, SEG, SEG), p = g.attributes.position, n: number[] = [], s: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const a = [p.getX(i), p.getY(i), p.getZ(i)];
    const v = a.map((c) => Math.sign(c) * Math.tan((((Math.abs(c) - 1 / SEG) / (1 - 1 / SEG)) * Math.PI) / 4));
    const l = Math.hypot(...v);
    n.push(...v.map((c) => c / l));
    s.push(...a.map(Math.sign));
  }
  return { n, s, idx: [...g.index!.array], count: p.count };
})();

class Boxes extends BufferGeometry {
  private p: Float32Array;
  private c: Float32Array;
  constructor(readonly n: number) {
    super();
    const V = cube.count, nor = new Float32Array(n * V * 3), idx = new Uint32Array(n * cube.idx.length);
    this.p = new Float32Array(n * V * 3);
    this.c = new Float32Array(n * V * 3);
    for (let i = 0; i < n; i++) {
      nor.set(cube.n, i * V * 3);
      for (let j = 0; j < cube.idx.length; j++) idx[i * cube.idx.length + j] = cube.idx[j] + i * V;
    }
    this.setAttribute('position', new BufferAttribute(this.p, 3).setUsage(DynamicDrawUsage));
    this.setAttribute('normal', new BufferAttribute(nor, 3));
    this.setAttribute('color', new BufferAttribute(this.c, 3).setUsage(DynamicDrawUsage));
    this.setIndex(new BufferAttribute(idx, 1));
  }
  /** Palikka reunoineen; `cut` leikkaa pohjan suoraksi (pylväs seisoo viivalla). */
  set(i: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, r: number, cut = false) {
    if (cut) y0 -= r;
    const h = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], m = [(x1 + x0) / 2, (y1 + y0) / 2, (z1 + z0) / 2];
    const q = h.map((v) => Math.max(0, Math.min(r, v)));
    const { n, s, count } = cube, o = i * count * 3;
    for (let j = 0; j < count * 3; j += 3)
      for (let a = 0; a < 3; a++) this.p[o + j + a] = m[a] + s[j + a] * (h[a] - q[a]) + n[j + a] * q[a];
    if (cut) for (let j = 1; j < count * 3; j += 3) this.p[o + j] = Math.max(this.p[o + j], y0 + r);
  }
  hide(i: number) {
    this.p.fill(0, i * cube.count * 3, (i + 1) * cube.count * 3);
  }
  tint(i: number, c: Color) {
    const o = i * cube.count * 3;
    for (let j = 0; j < cube.count * 3; j += 3) (this.c[o + j] = c.r), (this.c[o + j + 1] = c.g), (this.c[o + j + 2] = c.b);
  }
  flush() {
    this.attributes.position.needsUpdate = this.attributes.color.needsUpdate = true;
  }
  /** Rajojen kulmat (kaavion sovittamiseen ruutuun). */
  bounds(f: (v: Vector3) => void) {
    const v = new Vector3();
    for (let i = 0; i < this.p.length; i += 9) f(v.set(this.p[i], this.p[i + 1], this.p[i + 2]));
  }
}

/* ---------- Kaaviot: mitat luetaan sivun omasta kaaviosta ---------- */
/** Elementin väri; läpikuultava väri lasketaan valkoisen kortin päälle. */
const colorOf = (el: Element) => {
  const [r, g, b, a = 1] = (getComputedStyle(el).backgroundColor.match(/[\d.]+/g) ?? ['0', '0', '0']).map(Number);
  const w = (v: number) => (v * a + 255 * (1 - a)) / 255;
  return new Color().setRGB(w(r), w(g), w(b), SRGBColorSpace);
};
const ORANGE = new Color(C.tangerine), WHITE = new Color(C.white);

type Rect = { x0: number; x1: number; y0: number; y1: number };
function reader(host: HTMLElement) {
  const h = host.getBoundingClientRect(), cx = h.left + h.width / 2, cy = h.top + h.height / 2;
  return (el: Element): Rect => {
    const r = el.getBoundingClientRect();
    return { x0: r.left - cx, x1: r.right - cx, y0: cy - r.bottom, y1: cy - r.top };
  };
}

/** Aktiivisuus: päivät ladotaan aaltona, opiskelupäivät nousevat torneiksi. */
function tiles(host: HTMLElement): Chart {
  const at = reader(host), W = host.clientWidth, tmp = new Color();
  const list = [...host.querySelectorAll<HTMLElement>('.ti-c:not(.fut)')].map((el) => ({ ...at(el), c: colorOf(el), n: Number(el.dataset.n), now: el.classList.contains('now'), r: parseFloat(getComputedStyle(el).borderRadius) }));
  const now = list.findIndex((x) => x.now), max = Math.max(1, ...list.map((x) => x.n));
  const top = clamp(W * 0.17, 54, 104), wave = W * 0.045, thick = W * 0.011;
  const order = list.map((x) => ((x.x0 + W / 2) / W) * 0.95 + ((host.clientHeight / 2 - x.y1) / host.clientHeight) * 0.28);
  const T = 2.05;
  return {
    n: list.length + 2,
    from: { rx: -0.92, ry: 0, rz: -0.72 },
    to: { rx: -0.98, ry: 0, rz: -0.44 },
    turn: T,
    time: 3.35,
    side: 0,
    light: [-420, 980, 1020],
    draw(b, t) {
      list.forEach((x, i) => {
        const u = t - order[i], q = easeOut(u / 0.4);
        if (q <= 0) return b.hide(i);
        const w = ((x.x1 - x.x0) / 2) * (0.3 + 0.7 * q), h = ((x.y1 - x.y0) / 2) * (0.3 + 0.7 * q), cx = (x.x0 + x.x1) / 2, cy = (x.y0 + x.y1) / 2;
        const p = clamp(u / 0.75), bump = Math.sin(p * Math.PI) * (1 - p * 0.55) * wave;
        const tall = x.n ? (0.16 + 0.84 * (x.n / max) ** 0.8) * top * back((u - 0.12) / 0.85) : 0;
        const sink = 1 - inOut((t - T - 0.16 - order[i] * 0.12) / 0.85);
        const z = Math.max(0, thick * q + bump + tall) * sink;
        b.set(i, cx - w, cx + w, cy - h, cy + h, 0.7, 0.75 + z, x.r);
        b.tint(i, x.now && x.n ? tmp.copy(ORANGE).lerp(x.c, inOut((t - T - 0.45) / 0.7)) : x.c);
      });
      // tämän päivän oranssi kehys: kaksi ohutta levyä laatan alla
      [[3, ORANGE, 0], [1.5, WHITE, 0.35]].forEach(([g, c, z], j) => {
        const i = list.length + j, x = list[now];
        const q = x ? easeOut((t - order[now] - 0.25) / 0.4) : 0;
        if (q <= 0) return b.hide(i);
        const e = (g as number) * q;
        b.set(i, x.x0 - e, x.x1 + e, x.y0 - e, x.y1 + e, 0, (z as number) + 0.3, x.r + e);
        b.tint(i, c as Color);
      });
    },
  };
}

/** Pystypylväät: seisovat laatoilla, ja laatat kutistuvat lopuksi kaavion pohjaviivaksi. */
function cols(host: HTMLElement): Chart {
  const at = reader(host);
  const list = [...host.querySelectorAll('li')].map((li) => {
    const bar = li.querySelector('.bar'), plot = li.querySelector('.plot')!;
    return { p: at(plot), line: new Color(), b: bar && at(bar), c: bar ? colorOf(bar) : WHITE, r: bar ? parseFloat(getComputedStyle(bar).borderTopLeftRadius) : 0, now: li.classList.contains('now') };
  });
  const lineC = new Color(getComputedStyle(host.querySelector('.plot')!).borderBottomColor), pale = new Color(C.platinum), tmp = new Color();
  const side = list.findIndex((x) => x.now) < list.length / 2 ? 1 : -1; // tämä päivä lähimpänä katsojaa
  const wide = Math.max(12, ...list.map((x) => (x.b ? x.b.x1 - x.b.x0 : 0))), base = list[0].p.y0 + 1, T = 1.45, N = list.length;
  return {
    n: N * 2,
    from: { rx: 0.5, ry: side * 0.82, rz: 0 },
    to: { rx: 0.4, ry: side * 0.48, rz: 0 },
    air: 34,
    turn: T,
    time: 2.65,
    floor: base - 5,
    draw(b, t, k) {
      list.forEach((x, i) => {
        const o = (side > 0 ? i : N - 1 - i) * 0.075, q = easeOut((t - o) / 0.45);
        if (q <= 0) return b.hide(i), b.hide(N + i);
        const deep = mix(0.5, wide + 10, k) * q, m = (x.p.x0 + x.p.x1) / 2, w = ((x.p.x1 - x.p.x0) / 2) * (0.4 + 0.6 * q);
        b.set(N + i, m - w, m + w, base - mix(1, 5, k), base, -deep, 7 * k, mix(0, 2.5, k));
        b.tint(N + i, tmp.copy(lineC).lerp(pale, k));
        const u = back((t - o - 0.16) / 0.8, 1.25);
        if (!x.b || u <= 0) return b.hide(i);
        const d = mix(0.5, x.b.x1 - x.b.x0, k) * (0.5 + 0.5 * q);
        b.set(i, x.b.x0, x.b.x1, base, base + (x.b.y1 - x.b.y0) * u, -d - 2 * k, -2 * k, x.r, true);
        b.tint(i, x.c);
      });
    },
  };
}

/** Vaakapalkit: tangot kasvavat kohti katsojaa ja painuvat lopuksi viivoiksi. */
function rows(host: HTMLElement): Chart {
  const at = reader(host);
  const list = [...host.querySelectorAll('.track, .bar')].map((el) => {
    const fill = el.querySelector('.fill') ?? el, track = fill !== el;
    return { t: track ? at(el) : null, tc: colorOf(el), f: at(fill), c: colorOf(fill) };
  });
  const N = list.length, T = 1.3, r = 4;
  return {
    n: N * 2,
    from: { rx: 0.44, ry: -0.76, rz: 0 },
    to: { rx: 0.36, ry: -0.44, rz: 0 },
    light: [-420, 640, 1300],
    turn: T,
    time: 2.4,
    draw(b, t, k) {
      list.forEach((x, i) => {
        const o = i * 0.08, q = easeOut((t - o) / 0.5), fat = 3.5 * k;
        if (q <= 0 || !x.t) b.hide(N + i);
        else b.set(N + i, x.t.x0, mix(x.t.x0, x.t.x1, q), x.t.y0 - fat, x.t.y1 + fat, 0, 0.3 + 3 * k, r + fat), b.tint(N + i, x.tc);
        const u = easeOut((t - o - 0.15) / 0.95), w = (x.f.x1 - x.f.x0) * u;
        if (w < 1) return b.hide(i);
        const z = 0.35 + 3 * k;
        b.set(i, x.f.x0, x.f.x0 + Math.max(w, 2), x.f.y0 - fat * 0.7, x.f.y1 + fat * 0.7, z, z + 0.3 + 15 * k, r + fat * 0.7);
        b.tint(i, x.c);
      });
    },
  };
}

/** Pinottu palkki: lohkot liukuvat paikoilleen ja napsahtavat kiinni toisiinsa. */
function stack(host: HTMLElement): Chart {
  const at = reader(host);
  const list = [...host.children].map((el) => ({ ...at(el), c: colorOf(el), r: parseFloat(getComputedStyle(el).borderRadius) }));
  const T = 1.35;
  return {
    n: list.length,
    from: { rx: 0.62, ry: -0.36, rz: 0 },
    to: { rx: 0.5, ry: -0.17, rz: 0 },
    air: 24,
    light: [-300, 420, 1400],
    turn: T,
    time: 2.45,
    draw(b, t, k) {
      list.forEach((x, i) => {
        const o = i * 0.16, q = easeOut((t - o) / 0.35), u = 1 - back((t - o) / 0.75, 1.1);
        if (q <= 0) return b.hide(i);
        const dx = u * 70, dz = Math.max(0, u) * 40, g = ((1 - q) * (x.x1 - x.x0)) / 2;
        b.set(i, x.x0 + dx + g, x.x1 + dx - g, x.y0, x.y1, dz, dz + 0.4 + (x.y1 - x.y0) * 1.15 * k, x.r);
        b.tint(i, x.c);
      });
    },
  };
}
const CHART = { tiles, cols, rows, stack };

/* ---------- Yhteinen piirtäjä ---------- */
type Play = { step: (dt: number) => boolean; end: () => void };
let engine: Engine | null = null;

class Engine {
  gl: WebGLRenderer;
  scene = new Scene();
  sun = new DirectionalLight('#ffffff', 2.5);
  flat = { value: 0 };
  mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0 });
  shade = new ShadowMaterial({ color: C.ink, opacity: 0.2 });
  plays = new Set<Play>();
  private raf = 0;
  private last = 0;
  private rest = 0;
  private dead = false;
  private w = 0;
  private h = 0;

  constructor() {
    const gl = (this.gl = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' }));
    gl.setClearColor(0, 0);
    gl.setPixelRatio(1);
    gl.outputColorSpace = SRGBColorSpace;
    gl.toneMapping = NeutralToneMapping;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = PCFShadowMap;
    const pm = new PMREMGenerator(gl), room = new RoomEnvironment();
    this.scene.environment = pm.fromScene(room, 0.04).texture;
    this.scene.environmentIntensity = 0.62;
    room.dispose();
    pm.dispose();
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.radius = 5;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.7;
    this.scene.add(this.sun, this.sun.target);
    // lopussa valo häipyy ja jäljelle jää sivun oma väri
    this.mat.onBeforeCompile = (s) => {
      s.uniforms.uFlat = this.flat;
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uFlat;\nvoid main() {').replace('#include <dithering_fragment>', '#include <dithering_fragment>\n\tgl_FragColor.rgb = mix(gl_FragColor.rgb, sRGBTransferOETF(vec4(vColor.rgb, 1.0)).rgb, uFlat);');
    };
    gl.domElement.addEventListener('webglcontextlost', () => this.dispose());
  }

  /** Piirtopinta kasvaa tarvittaessa, muttei kutistu kesken. */
  fit(w: number, h: number) {
    if (w > this.w || h > this.h) this.gl.setSize((this.w = Math.max(w, this.w)), (this.h = Math.max(h, this.h)), false);
  }

  add(p: Play) {
    clearTimeout(this.rest);
    this.plays.add(p);
    if (!this.raf) (this.last = 0), (this.raf = requestAnimationFrame(this.tick));
  }

  drop(p: Play) {
    this.plays.delete(p);
    clearTimeout(this.rest);
    if (!this.plays.size) this.rest = window.setTimeout(() => this.dispose(), 6000); // vapauta näytönohjain, kun kaikki on valmista
  }

  private tick = (now: number) => {
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0;
    this.last = now;
    for (const p of [...this.plays]) if (!p.step(dt)) p.end();
    this.raf = this.plays.size ? requestAnimationFrame(this.tick) : 0;
  };

  dispose() {
    if (this.dead) return;
    this.dead = true;
    if (engine === this) engine = null;
    clearTimeout(this.rest);
    cancelAnimationFrame(this.raf);
    for (const p of [...this.plays]) p.end();
    clearTimeout(this.rest);
    this.scene.environment?.dispose();
    this.mat.dispose();
    this.shade.dispose();
    this.sun.dispose();
    this.gl.dispose();
    this.gl.forceContextLoss();
  }
}

/** Kääntää three-matriisin CSS:ksi (y-akseli osoittaa sivulla alas). */
const css = (m: Matrix4) => `perspective(${D}px) matrix3d(${m.elements.map((v, i) => (i === 1 || i === 4 || i === 6 || i === 9 || i === 13 ? -v : v).toFixed(6)).join()})`;

/** Pysäytettävä kohta testikuville (vain kehityksessä). */
const frozen = () => (import.meta.env.DEV ? (window as { __m3at?: number }).__m3at : undefined);

/** Soittaa animaation kaavion päällä. Palauttaa lopetuksen; `done` kutsutaan aina kerran. */
export function play(host: HTMLElement, kind: Kind, delay: number, done: () => void): () => void {
  const e = (engine ??= new Engine());
  const chart = CHART[kind](host);
  if (!chart.n) return done(), () => {};
  const card = host.closest<HTMLElement>('.card')!;
  const h = host.getBoundingClientRect(), c = card.getBoundingClientRect();
  // piirtopinta: kortin leveys, kaavion korkeus ja vähän ilmaa; ei koskaan kortin yli
  const air = 90, x0 = 0, x1 = c.width, y0 = Math.max(0, h.top - c.top - air), y1 = Math.min(c.height, h.bottom - c.top + air), w = x1 - x0, H = y1 - y0;
  const px = Math.min(2, Math.max(devicePixelRatio || 1, 1.5), Math.sqrt(2.6e6 / (w * H)));
  const cv = document.createElement('canvas');
  cv.className = 'm3-cv';
  cv.setAttribute('aria-hidden', 'true');
  cv.width = Math.round(w * px);
  cv.height = Math.round(H * px);
  Object.assign(cv.style, { left: `${x0}px`, top: `${y0}px`, width: `${w}px`, height: `${H}px` });
  const ctx = cv.getContext('2d')!;
  card.append(cv);
  e.fit(cv.width, cv.height);

  // kamera katsoo kaavion keskipistettä: 1 yksikkö = 1 px, kun kaavio on suorassa
  const mx = h.left - c.left + h.width / 2 - x0, my = h.top - c.top + h.height / 2 - y0;
  const vw = 2 * Math.max(mx, w - mx), vh = 2 * Math.max(my, H - my);
  const cam = new PerspectiveCamera((Math.atan(vh / 2 / D) * 360) / Math.PI, vw / vh, 200, 3400);
  cam.position.z = D;
  cam.setViewOffset(vw, vh, vw / 2 - mx, vh / 2 - my, w, H);

  const g = new Group(), boxes = new Boxes(chart.n), mesh = new Mesh(boxes, e.mat);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const ground = new Mesh(new PlaneGeometry(3000, 3000), e.shade);
  ground.receiveShadow = true;
  if (chart.floor !== undefined) (ground.rotation.x = -Math.PI / 2), (ground.position.y = chart.floor);
  g.add(ground, mesh);
  g.visible = false;
  e.scene.add(g);
  const R = Math.hypot(h.width, h.height) * 0.62 + 60;

  // sovitus: kallistettu kaavio mahtuu omaan tilaansa
  let S = 1, OX = 0, OY = 0;
  chart.draw(boxes, chart.turn - 0.01, 1);
  const room = { w: h.width + Math.min(chart.side ?? 40, 2 * Math.min(h.left - c.left, c.right - h.right)), h: h.height + (chart.air ?? 28) };
  // pylväskaavion yläosa on tyhjää, joten sovitukseen riittää sen alareuna
  const feet = kind === 'cols' ? [[-1, -1], [1, -1]] : [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  const v = new Vector3(), M = new Matrix4();
  for (let round = 0; round < 3; round++) {
    g.rotation.set(chart.to.rx, chart.to.ry, chart.to.rz);
    g.scale.setScalar(S);
    g.position.set(OX, OY, 0);
    g.updateMatrix();
    let a = 1e9, b = -1e9, d = 1e9, f = -1e9;
    const see = (p: Vector3) => {
      p.applyMatrix4(g.matrix);
      const s = D / (D - p.z);
      (a = Math.min(a, p.x * s)), (b = Math.max(b, p.x * s)), (d = Math.min(d, p.y * s)), (f = Math.max(f, p.y * s));
    };
    boxes.bounds(see);
    for (const [x, y] of feet) see(v.set((x * h.width) / 2, (y * h.height) / 2, 0));
    OX -= (a + b) / 2;
    OY -= (d + f) / 2;
    S = Math.min(1.12, S * Math.min(room.w / (b - a), room.h / (f - d)));
  }

  let t = -delay, over = false, real = performance.now();
  const draw = () => {
    const k = 1 - inOut((t - chart.turn) / (chart.time - chart.turn - 0.08)); // 1 = kallistettu, 0 = suora
    const o = easeOut(t / chart.turn);
    g.rotation.set(mix(chart.from.rx, chart.to.rx, o) * k, mix(chart.from.ry, chart.to.ry, o) * k, mix(chart.from.rz, chart.to.rz, o) * k);
    g.scale.setScalar(mix(1, S, k));
    g.position.set(OX * k, OY * k, 0);
    g.updateMatrix();
    host.style.transform = css(M.copy(g.matrix));
    host.style.opacity = String(easeOut(t / 0.5));
    chart.draw(boxes, t, k);
    boxes.flush();
    e.sun.position.set(...(chart.light ?? [-620, 1050, 820]));
    e.flat.value = clamp((0.42 - k) / 0.4);
    e.shade.opacity = 0.2 * clamp(k * 1.6 - 0.12);
    Object.assign(e.sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 100, far: 3000 });
    e.sun.shadow.camera.updateProjectionMatrix();
    g.visible = true;
    e.gl.setViewport(0, 0, cv.width, cv.height);
    e.gl.render(e.scene, cam);
    g.visible = false;
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(e.gl.domElement, 0, e.gl.domElement.height - cv.height, cv.width, cv.height, 0, 0, cv.width, cv.height);
  };
  const p: Play = {
    step(dt) {
      t = frozen() ?? t + dt;
      if (frozen() === undefined && performance.now() - real > (delay + chart.time) * 2200) return false; // liian hidas laite: suoraan valmiiseen
      if (t >= chart.time) return false;
      if (t >= 0) draw();
      return true;
    },
    end() {
      if (over) return;
      over = true;
      e.drop(p);
      removeEventListener('resize', p.end);
      document.removeEventListener('visibilitychange', p.end);
      host.style.transform = host.style.opacity = '';
      cv.remove();
      e.scene.remove(g);
      boxes.dispose();
      ground.geometry.dispose();
      done();
    },
  };
  addEventListener('resize', p.end);
  document.addEventListener('visibilitychange', p.end);
  // ensimmäinen kuva kääntää varjostimet; kello lähtee vasta sen jälkeen
  try {
    const keep = t;
    t = 0;
    draw();
    t = keep;
    real = performance.now();
  } catch {
    p.end();
    return p.end;
  }
  e.add(p);
  return p.end;
}
