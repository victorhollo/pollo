// 3D → 2D: kaavion palat nousevat pystyyn, ja koko kaavio kääntyy lopuksi tasoksi täsmälleen sivun oman kaavion päälle.
// Yksi piirtäjä riittää kaikille kaavioille: jokainen kuva kopioidaan kaavion omalle piirtopinnalle.
import { Color, Group, Matrix4, Mesh, PerspectiveCamera, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three';
import { Boxes, frozen, getEngine, type Play } from './engine';
import { C, clamp, easeOut } from './stage';

export type Kind = 'tiles' | 'cols' | 'rows' | 'stack' | 'decks' | 'piles' | 'blocks' | 'parts';
/** Katselukulma alussa: kallistus, kierto ja pyöräytys (rad). Lopussa kaikki ovat nollia. */
type Pose = { rx: number; ry: number; rz: number };
type Chart = { n: number; from: Pose; to: Pose; turn: number; time: number; floor?: number; /** Lisätila korkeudessa ja leveydessä (px) sekä valon suunta. */ air?: number; side?: number; light?: [number, number, number]; draw: (b: Boxes, t: number, k: number) => void };

const D = 1500; // katseluetäisyys (px)
const inOut = (t: number) => ((t = clamp(t)), t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);
const back = (t: number, s = 1.5) => ((t = clamp(t) - 1), 1 + (s + 1) * t ** 3 + s * t ** 2);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/* ---------- Kaaviot: mitat luetaan sivun omasta kaaviosta ---------- */
const rgba = (el: Element) => (getComputedStyle(el).backgroundColor.match(/[\d.]+/g) ?? ['0', '0', '0']).map(Number);
/** Elementin väri; läpikuultava väri lasketaan kaavion oman kortin (valkoinen tai tumma) päälle. */
const colorOf = (el: Element) => {
  const [r, g, b, a = 1] = rgba(el), under = rgba(el.closest('.card')!);
  const w = (v: number, i: number) => (v * a + under[i] * (1 - a)) / 255;
  return new Color().setRGB(w(r, 0), w(g, 1), w(b, 2), SRGBColorSpace);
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

/** Pinotut pystypylväät (annuiteetti, päivät kokeeseen): pylvään kaikki `.bar`-osat nousevat yhdessä samalta laatalta. */
function parts(host: HTMLElement): Chart {
  const at = reader(host);
  let n = 0;
  const list = [...host.querySelectorAll('li')].map((li) => {
    const bars = [...li.querySelectorAll('.bar')]
      .map((el) => ({ b: at(el), c: colorOf(el), r: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 }))
      .filter((x) => x.b.y1 - x.b.y0 >= 0.5);
    const x = { p: at(li.querySelector('.plot')!), bars, o: n };
    n += bars.length;
    return x;
  });
  const N = list.length, lineC = new Color(getComputedStyle(host.querySelector('.plot')!).borderBottomColor), pale = new Color(C.platinum), tmp = new Color();
  const wide = Math.max(12, ...list.flatMap((x) => x.bars.map((y) => y.b.x1 - y.b.x0))), base = list[0].p.y0 + 1, T = 1.45;
  const step = Math.min(0.075, 0.9 / N); // monta pylvästä: kaikki ehtivät nousta ennen kääntöä
  return {
    n: n + N,
    from: { rx: 0.5, ry: 0.82, rz: 0 },
    to: { rx: 0.4, ry: 0.48, rz: 0 },
    air: 34,
    turn: T,
    time: 2.65,
    floor: base - 5,
    draw(b, t, k) {
      list.forEach((x, i) => {
        const o = i * step, q = easeOut((t - o) / 0.45), j = n + i;
        if (q <= 0) return b.hide(j), x.bars.forEach((_, a) => b.hide(x.o + a));
        const deep = mix(0.5, wide + 10, k) * q, m = (x.p.x0 + x.p.x1) / 2, w = ((x.p.x1 - x.p.x0) / 2) * (0.4 + 0.6 * q);
        b.set(j, m - w, m + w, base - mix(1, 5, k), base, -deep, 7 * k, mix(0, 2.5, k));
        b.tint(j, tmp.copy(lineC).lerp(pale, k));
        const u = back((t - o - 0.16) / 0.8, 1.25);
        x.bars.forEach((y, a) => {
          if (u <= 0) return b.hide(x.o + a);
          const d = mix(0.5, y.b.x1 - y.b.x0, k) * (0.5 + 0.5 * q);
          b.set(x.o + a, y.b.x0, y.b.x1, base + (y.b.y0 - base) * u, base + (y.b.y1 - base) * u, -d - 2 * k, -2 * k, y.r, true);
          b.tint(x.o + a, y.c);
        });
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
/** Viikko päivä kerrallaan: kortit putoavat pinoiksi, ja pinot tiivistyvät lopuksi pylväiksi. */
function decks(host: HTMLElement): Chart {
  const at = reader(host);
  let first = 0;
  const list = [...host.querySelectorAll('li')].map((li, i) => {
    const bar = li.querySelector('.bar'), b = bar && at(bar), k = b ? Math.max(1, Math.min(18, Math.round((b.y1 - b.y0) / 7.5))) : 0;
    const x = { p: at(li.querySelector('.plot')!), b, k, first, o: i * 0.19, c: bar ? colorOf(bar) : WHITE, r: bar ? parseFloat(getComputedStyle(bar).borderTopLeftRadius) : 0 };
    first += k;
    return x;
  });
  const N = first, lineC = new Color(getComputedStyle(host.querySelector('.plot')!).borderBottomColor), pale = new Color(C.platinum), tmp = new Color();
  const wide = Math.max(12, ...list.map((x) => (x.b ? x.b.x1 - x.b.x0 : 0))), base = list[0].p.y0 + 1, STEP = 0.042, FALL = 0.27;
  const deep = wide * 0.86 + 16, T = Math.max(...list.map((x) => x.o + 0.16 + x.k * STEP + FALL)) + 0.12;
  return {
    n: N + list.length,
    from: { rx: 0.56, ry: -0.7, rz: 0 },
    to: { rx: 0.44, ry: -0.36, rz: 0 },
    air: 18,
    turn: T,
    time: T + 1.2,
    floor: base - 5,
    draw(b, t, k) {
      list.forEach((x, i) => {
        const q = easeOut((t - x.o) / 0.4), m = (x.p.x0 + x.p.x1) / 2, w = ((x.p.x1 - x.p.x0) / 2) * (0.4 + 0.6 * q);
        if (q <= 0) b.hide(N + i);
        else b.set(N + i, m - w, m + w, base - mix(1, 5, k), base, -mix(0.5, deep + 8, k) * q, 6 * k, mix(0, 2.5, k)), b.tint(N + i, tmp.copy(lineC).lerp(pale, k));
        if (!x.b) return;
        const h = (x.b.y1 - x.b.y0) / x.k, hw = mix(x.b.x1 - x.b.x0, x.b.x1 - x.b.x0 + 12, k) / 2;
        for (let j = 0; j < x.k; j++) {
          const id = x.first + j, u = (t - x.o - 0.16 - j * STEP) / FALL;
          if (u <= 0) {
            b.hide(id);
            continue;
          }
          const v = clamp(u), left = 1 - v, y = base + j * h + (1 - v * v) * 62, dx = Math.sin(i * 7.1 + j * 2.4) * 1.8 * k, top = j === x.k - 1;
          // päällimmäinen yltää litistyessään alemman kortin yli, ettei väliin jää rakoa
          b.set(id, m + dx - hw, m + dx + hw, y - (top && j ? h * (1 - k) : 0), y + h - 1.1 * k, -mix(0.5, deep, k), -0.5 * k, mix(top ? x.r : 0, 4.5, k), !j && k < 0.02);
          b.turn(id, left * 0.42, (Math.sin(i * 3 + j * 1.9) * 0.075 + left * 0.7) * k, left * -0.22);
          b.tint(id, j % 2 ? tmp.copy(x.c).lerp(WHITE, 0.055 * k) : x.c);
        }
      });
    },
  };
}

/** Kertauksen tulos: arvioidut kortit pinoissa, ja pinot jaetaan lopuksi rinnakkain palkiksi. */
function piles(host: HTMLElement): Chart {
  const at = reader(host), els = [...host.children] as HTMLElement[], W = host.clientWidth;
  let first = 0;
  const gap = Math.min(128, W / els.length);
  const list = els.map((el, i) => {
    const k = Math.min(16, Math.max(1, Number(el.dataset.n)));
    const x = { ...at(el), c: colorOf(el), r: el.offsetHeight / 2, k, first, m: (i - (els.length - 1) / 2) * gap };
    first += k;
    return x;
  });
  const most = Math.max(...list.map((x) => x.k)), thick = Math.min(6, 62 / most), tmp = new Color();
  const cw = Math.min(62, gap * 0.62) / 2, ch = cw * 0.68, FALL = 0.3, STEP = Math.min(0.07, 0.75 / most), T = 0.3 + most * STEP + FALL + list.length * 0.07;
  return {
    n: first,
    from: { rx: -0.98, ry: 0, rz: -0.52 },
    to: { rx: -1.02, ry: 0, rz: -0.2 },
    air: 92,
    light: [-420, 980, 1020],
    turn: T,
    time: T + 1.25,
    draw(b, t) {
      list.forEach((x, i) => {
        for (let j = 0; j < x.k; j++) {
          const id = x.first + j, u = (t - 0.05 - i * 0.07 - j * STEP) / FALL;
          if (u <= 0) {
            b.hide(id);
            continue;
          }
          const v = clamp(u), left = 1 - v, s = inOut((t - T - (x.k - 1 - j) * 0.016) / 0.95), far = 1 - s;
          const end = x.x0 + ((x.x1 - x.x0) * (j + 1)) / x.k, dx = Math.sin(i * 5 + j * 2.3) * 1.7 * far, dy = Math.cos(i * 3 + j * 1.7) * 1.4 * far;
          const z = j * thick * far + (1 - v * v) * 74 + Math.sin(s * Math.PI) * 12;
          b.set(id, mix(x.m - cw + dx, x.x0, s), mix(x.m + cw + dx, end, s), mix(-ch + dy, x.y0, s), mix(ch + dy, x.y1, s), 0.3 + z, 0.3 + z + mix(0.4, thick - 0.9, far) + (j / x.k) * 0.3, mix(x.r, 5, far));
          b.turn(id, left * -0.5, left * 0.35, (Math.sin(i * 2 + j * 1.9) * 0.07 + left * 0.9) * far);
          b.tint(id, j % 2 ? tmp.copy(x.c).lerp(WHITE, 0.12 * far) : x.c);
        }
      });
    },
  };
}

/** Opintopisteet: palikat putoavat torniksi, ja tornin kerrokset liukuvat vierekkäin ruudukoksi (1 ruutu = 1 op). */
function blocks(host: HTMLElement): Chart {
  const at = reader(host);
  const list = ([...host.children] as HTMLElement[]).map((el) => ({ ...at(el), c: colorOf(el), dn: el.className === 'dn', pl: el.className === 'pl' }));
  const r = parseFloat(getComputedStyle(host.children[0]).borderRadius), W = host.clientWidth;
  const rows = Math.max(1, list.filter((x) => Math.abs(x.x0 - list[0].x0) < 1).length), cell = list[0].x1 - list[0].x0, pitch = (list[rows]?.x0 ?? list[0].x0 + cell) - list[0].x0;
  const done = list.filter((x) => x.dn).length;
  // neliön muotoinen torni, enintään seitsemän kerrosta
  const F = clamp(Math.ceil(Math.sqrt(done / 7)), 1, Math.max(1, Math.min(rows, Math.floor(done / rows)))), floors = Math.max(1, Math.ceil(done / (F * F)));
  const mid = (list[0].y0 + list[rows - 1].y1) / 2, tx = list[0].x0 + Math.min(1, done / rows / F - 1) * pitch * 0.5;
  const FALL = 0.3, STEP = Math.min(0.05, 1.15 / Math.max(1, done)), T = 0.35 + done * STEP + FALL + 0.1, tmp = new Color();
  return {
    n: list.length,
    from: { rx: -0.94, ry: 0, rz: -0.5 },
    to: { rx: -1, ry: 0, rz: -0.2 },
    air: 36,
    light: [-520, 900, 1050],
    turn: T,
    time: T + 1.35 + floors * 0.05,
    draw(b, t, k) {
      list.forEach((x, i) => {
        if (!x.dn) {
          // suunnitellut ja puuttuvat: matalat laatat aaltona vasemmalta
          const q = easeOut((t - 0.1 - ((x.x0 + W / 2) / W) * 0.6) / 0.45);
          if (q <= 0) return b.hide(i);
          const g = ((1 - q) * cell) / 2;
          b.set(i, x.x0 + g, x.x1 - g, x.y0 + g, x.y1 - g, 0, 0.4 + (x.pl ? 5 : 1.5) * k, mix(r, 1.8, k));
          return b.tint(i, x.c);
        }
        const u = (t - 0.3 - i * STEP) / FALL;
        if (u <= 0) return b.hide(i);
        const floor = Math.floor(i / (F * F)), at = i % (F * F), v = clamp(u), left = 1 - v;
        // ylin kerros lähtee ensin ja kulkee pisimmän matkan
        const s = inOut((t - T + 0.05 - (floors - 1 - floor) * 0.05) / 0.95), far = 1 - s;
        const x0 = mix(tx + (at % F) * pitch, x.x0, s), y0 = mix(mid + ((F - 1) / 2 - Math.floor(at / F)) * pitch - cell / 2, x.y0, s), z = floor * pitch * far + (1 - v * v) * 96 + Math.sin(s * Math.PI) * floor * 5;
        b.set(i, x0, x0 + cell, y0, y0 + cell, z, z + mix(0.5, cell, Math.min(far + k * 0.35, 1) * k), mix(r, 3.4, k));
        b.turn(i, left * -0.5, left * 0.6, left * 0.4);
        b.tint(i, floor % 2 ? tmp.copy(x.c).lerp(SHADE, 0.16 * far) : x.c);
      });
    },
  };
}
const SHADE = new Color(C.cyan);
const CHART = { tiles, cols, rows, stack, decks, piles, blocks, parts };

/** Kääntää three-matriisin CSS:ksi (y-akseli osoittaa sivulla alas). */
const css = (m: Matrix4) => `perspective(${D}px) matrix3d(${m.elements.map((v, i) => (i === 1 || i === 4 || i === 6 || i === 9 || i === 13 ? -v : v).toFixed(6)).join()})`;

/** Soittaa animaation kaavion päällä. Palauttaa lopetuksen; `done` kutsutaan aina kerran. */
export { warm } from './engine';

export function play(host: HTMLElement, kind: Kind, delay: number, done: () => void): () => void {
  const e = getEngine();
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
  mesh.customDepthMaterial = e.depth;
  mesh.frustumCulled = false;
  const ground = new Mesh(new PlaneGeometry(3000, 3000), e.shade);
  ground.receiveShadow = true;
  if (chart.floor !== undefined) (ground.rotation.x = -Math.PI / 2), (ground.position.y = chart.floor);
  g.add(ground, mesh);
  g.visible = false;
  e.scene.add(g);
  const R = Math.hypot(h.width, h.height) * 0.62 + 60, dark = card.classList.contains('dark');

  // sovitus: kallistettu kaavio mahtuu omaan tilaansa
  let S = 1, OX = 0, OY = 0;
  chart.draw(boxes, chart.turn - 0.01, 1);
  const room = { w: h.width + Math.min(chart.side ?? 40, 2 * Math.min(h.left - c.left, c.right - h.right)), h: h.height + (chart.air ?? 28) };
  // pylväskaavion yläosa on tyhjää, joten sovitukseen riittää sen alareuna
  const feet = kind === 'cols' || kind === 'decks' || kind === 'parts' ? [[-1, -1], [1, -1]] : [[-1, -1], [1, -1], [-1, 1], [1, 1]];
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
    e.shade.color.set(dark ? '#00131D' : C.ink);
    e.shade.opacity = (dark ? 0.5 : 0.2) * clamp(k * 1.6 - 0.12);
    Object.assign(e.sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 100, far: 3000 });
    e.sun.shadow.camera.updateProjectionMatrix();
    g.visible = true;
    e.paint(cv, ctx, cam);
    g.visible = false;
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
