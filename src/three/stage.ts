// 3D-näyttämö: yksi piirtopinta, joka lepää aina kun mikään ei liiku (akku) ja siivoaa jälkensä.
import { ACESFilmicToneMapping, DirectionalLight, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PMREMGenerator, Scene, SRGBColorSpace, WebGLRenderer, type BufferGeometry, type Material, type Mesh } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/** Samat värit kuin styles.css:ssä (design/style.md). */
export const C = { ink: '#003249', ink2: '#0B4460', ink3: '#17506C', platinum: '#E8E9ED', white: '#FFFFFF', cyan: '#558C8C', tangerine: '#FF7733' } as const;

export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Stage {
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  readonly renderer: WebGLRenderer;
  readonly sun = new DirectionalLight('#ffffff', 2.4);
  readonly calm = reduced();
  /** Palauttaa true, jos liike on kesken eikä piirtoa saa vielä pysäyttää. */
  step: (dt: number, now: number) => boolean = () => false;
  onSize: (w: number, h: number) => void = () => {};
  private raf = 0;
  private until = 0;
  private last = 0;
  private seen = true;
  private dead = false;
  private ro: ResizeObserver;
  private zoomT = 0;
  /** Piirtopinnan koon yläraja (kuvapisteitä). */
  private maxPx = matchMedia('(pointer: coarse)').matches ? 1.6e6 : 2.8e6;
  private io: IntersectionObserver;

  constructor(readonly canvas: HTMLCanvasElement, { fov = 26, env = 0.55, onLost }: { fov?: number; env?: number; onLost?: () => void } = {}) {
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    const r = this.renderer;
    r.setClearColor(0, 0);
    r.outputColorSpace = SRGBColorSpace;
    r.debug.checkShaderErrors = import.meta.env.DEV; // tarkistus pysäyttäisi piirron julkaistussa versiossa
    r.toneMapping = NeutralToneMapping ?? ACESFilmicToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    this.camera = new PerspectiveCamera(fov, 1, 0.1, 80);
    const pm = new PMREMGenerator(r);
    const room = new RoomEnvironment();
    this.scene.environment = pm.fromScene(room, 0.04).texture;
    this.scene.environmentIntensity = env;
    room.dispose();
    pm.dispose();
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.radius = 5;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun, this.sun.target);

    this.ro = new ResizeObserver(() => this.size());
    this.ro.observe(canvas.parentElement!);
    this.io = new IntersectionObserver(([e]) => ((this.seen = e.isIntersecting), this.seen && this.wake(1500)));
    this.io.observe(canvas);
    document.addEventListener('visibilitychange', this.vis);
    visualViewport?.addEventListener('resize', this.zoomed);
    canvas.addEventListener('webglcontextlost', (e) => (e.preventDefault(), !this.dead && onLost?.()));
    this.size();
  }

  private zoomed = () => {
    clearTimeout(this.zoomT);
    this.zoomT = window.setTimeout(() => this.size(), 180);
  };

  private vis = () => !document.hidden && this.wake(1500);

  private size() {
    const box = this.canvas.parentElement;
    const w = box?.clientWidth ?? 0, h = box?.clientHeight ?? 0;
    if (!w || !h || this.dead) return;
    // Piirretään näyttöä tarkemmin (reunat silottuvat) ja sormizoomaus mukaan: selain terävöittää vain tekstin, ei piirtopintaa.
    const px = devicePixelRatio || 1, zoom = visualViewport?.scale ?? 1;
    const want = Math.min(4, Math.max(2, px * zoom * (px < 3 ? 1.5 : 1)));
    this.renderer.setPixelRatio(Math.max(Math.min(px, 2), Math.min(want, Math.sqrt(this.maxPx / (w * h)))));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.onSize(w, h);
    this.camera.updateProjectionMatrix();
    this.wake(300);
  }

  /** Paljonko piirtoaikaa on jäljellä (ms), jos mikään ei enää liiku. */
  left = (now: number) => this.until - now;

  /** Piirrä ainakin näin kauan. */
  wake(ms = 4000) {
    this.until = Math.max(this.until, performance.now() + ms);
    if (!this.raf && !this.dead) {
      this.last = 0;
      this.raf = requestAnimationFrame(this.tick);
    }
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (this.dead || !this.seen || document.hidden) return;
    if (this.last && now - this.last < 13) return void (this.raf = requestAnimationFrame(this.tick)); // enintään ~60 kuvaa/s
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    const busy = this.step(dt, now);
    this.renderer.render(this.scene, this.camera);
    if (busy || now < this.until) this.raf = requestAnimationFrame(this.tick);
  };

  dispose() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.io.disconnect();
    document.removeEventListener('visibilitychange', this.vis);
    visualViewport?.removeEventListener('resize', this.zoomed);
    clearTimeout(this.zoomT);
    this.scene.traverse((o) => {
      const m = o as Mesh;
      (m.geometry as BufferGeometry | undefined)?.dispose();
      for (const x of ([] as Material[]).concat((m.material as Material) ?? [])) x.dispose();
    });
    this.scene.environment?.dispose();
    this.sun.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

/** Jousi: pehmeä seuranta ilman kirjastoa. */
export class Spring {
  v = 0;
  constructor(public x = 0, public to = x, private k = 90, private c = 15) {}
  step(dt: number) {
    this.v += ((this.to - this.x) * this.k - this.v * this.c) * dt;
    return (this.x += this.v * dt);
  }
  get moving() {
    return Math.abs(this.v) > 0.002 || Math.abs(this.to - this.x) > 0.002;
  }
}
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const easeOut = (t: number) => 1 - (1 - clamp(t)) ** 3;
