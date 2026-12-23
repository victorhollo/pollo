// Yhteiset palat lyhyille 3D-kohtauksille (tekoälyn paja, läksyn lennokki, kirjahylly, jakson kansiot).
import { CanvasTexture, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, type PerspectiveCamera, PlaneGeometry, Shape, SRGBColorSpace } from 'three';
import { getEngine } from './engine';
import { C, clamp } from './stage';

export const V = { ...C, vaalea: '#A9C8D3', viiva: '#B9C9D1', huomio: '#AD343E' } as const;
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const inOut = (x: number) => ((x = clamp(x)), x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
export const out = (x: number) => 1 - (1 - clamp(x)) ** 3;
/** Kohdan `a` jälkeen kulunut osuus kestosta `d`, 0–1. */
export const seg = (t: number, a: number, d: number) => clamp((t - a) / d);
/** Pehmeä jousi 0 → 1. */
export const spring = (x: number) => (x <= 0 ? 0 : 1 - Math.exp(-6.5 * x) * Math.cos(9 * x));

/** Pyöristetty laatta edestä katsoen; reunat pehmeät. */
export function slab(w: number, h: number, d: number, r: number) {
  const s = new Shape(), x = w / 2, y = h / 2, b = Math.min(0.035, d * 0.3);
  s.moveTo(-x + r, -y).lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false).lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false).lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  const g = new ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 10 });
  g.translate(0, 0, -(d - 2 * b) / 2);
  return g;
}

interface Teksti { color?: string; size?: number; weight?: number; align?: 'left' | 'center'; num?: boolean; res?: number }
/** Teksti pinnalle; `size` ja mitat kohtauksen yksiköissä. Liian pitkä teksti kapenee mahtumaan. */
export function text(t: string, w: number, h: number, { color = C.ink, size = 0.3, weight = 700, align = 'center', num = false, res = 160 }: Teksti = {}) {
  const cv = document.createElement('canvas'), x = cv.getContext('2d')!;
  cv.width = Math.ceil(w * res);
  cv.height = Math.ceil(h * res);
  x.fillStyle = color;
  x.font = num ? `italic 400 ${size * res}px "Instrument Serif", Georgia, serif` : `${weight} ${size * res}px Archivo, system-ui, sans-serif`;
  x.textAlign = align;
  x.textBaseline = 'middle';
  x.fillText(t, align === 'center' ? cv.width / 2 : 0, cv.height / 2, cv.width);
  const map = new CanvasTexture(cv);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false }));
}

export interface Valo { at: [number, number, number]; r: number; look?: [number, number, number]; opacity?: number; dark?: boolean }

/** Näyttämö: oma piirtopinta sivulla, yhteinen moottori piirtää. Yksiköt ovat kohtauksen omia, `k` = kuvapistettä/yksikkö. */
export function stageOn(host: HTMLElement, cls: string, w: number, h: number, k: number, max = 1.6e6) {
  const e = getEngine(), px = Math.min(2, Math.max(devicePixelRatio || 1, 1.5), Math.sqrt(max / (w * h)));
  const cv = document.createElement('canvas');
  cv.className = cls;
  cv.setAttribute('aria-hidden', 'true');
  cv.width = Math.round(w * px);
  cv.height = Math.round(h * px);
  const ctx = cv.getContext('2d')!, root = new Group();
  root.scale.setScalar(k);
  root.visible = false;
  e.fit(cv.width, cv.height);
  e.scene.add(root);
  host.append(cv);
  const mats = new Map<string, MeshStandardMaterial>();
  return {
    e,
    cv,
    root,
    mat(color: string, roughness = 0.72) {
      const id = color + roughness;
      if (!mats.has(id)) mats.set(id, new MeshStandardMaterial({ color, roughness }));
      return mats.get(id)!;
    },
    /** Varjon saava lattia tai seinä. */
    ground(size = 40) {
      const m = new Mesh(new PlaneGeometry(size, size), e.shade);
      m.receiveShadow = true;
      return m;
    },
    paint(cam: PerspectiveCamera, v: Valo) {
      const s = e.sun, c = s.shadow.camera, [lx, ly, lz] = v.look ?? [0, 0, 0];
      s.target.position.set(lx * k, ly * k, lz * k);
      s.position.set((lx + v.at[0]) * k, (ly + v.at[1]) * k, (lz + v.at[2]) * k);
      e.flat.value = 0;
      e.shade.color.set(v.dark ? '#00131D' : C.ink);
      e.shade.opacity = v.opacity ?? 0.2;
      const far = Math.hypot(...v.at) * k;
      Object.assign(c, { left: -v.r * k, right: v.r * k, top: v.r * k, bottom: -v.r * k, near: far * 0.2, far: far * 2 });
      c.updateProjectionMatrix();
      root.visible = true;
      e.paint(cv, ctx, cam);
      root.visible = false;
      s.target.position.set(0, 0, 0);
    },
    /** `still` = viimeinen kuva jää näkyviin. */
    close(still = false) {
      e.scene.remove(root);
      if (!still) cv.remove();
      root.traverse((o) => {
        const m = o as Mesh;
        m.geometry?.dispose();
        const mt = m.material as MeshBasicMaterial | undefined;
        if (mt && (mt as unknown) !== e.shade) (mt.map?.dispose(), mt.dispose());
      });
      for (const m of mats.values()) m.dispose();
    },
  };
}
export type Nayttamo = ReturnType<typeof stageOn>;
