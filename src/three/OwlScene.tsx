// 3D-pöllö. "koti" = pöllö päivän korttipinon päällä yötaivaalla, "yksin" = pelkkä pöllö (tekoäly, kuulustelu, kertauksen loppu).
// Ladataan omana palanaan vasta, kun sivu on jo näkyvissä.
import { useEffect, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, ExtrudeGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Points, PointsMaterial, Quaternion, ShaderMaterial, ShadowMaterial, Shape, SphereGeometry, Vector3, Euler, DirectionalLight } from 'three';
import { makeOwl, type Mood } from './owlModel';
import { makeBranch, makeLumi, makePinolumi } from './branch';
import { makePudonneet, makeSaa, vuodenaika } from './saa';
import { C, clamp, easeOut, Stage } from './stage';

export interface OwlSceneProps {
  mood?: Mood;
  /** Etusivu: kertauksessa olevat kortit ja osuus päivän korteista, joka on jo tehty (täyttää kuun). */
  home?: { due: number; share: number };
  /** Pöllö istuu oksalla kuun edessä; oksa tulee paneelin oikeasta reunasta. */
  oksa?: boolean;
  /** Keskity-ajastin: iso kuu täyttyy (0–1), pöllö valvoo oksalla sen vieressä. `foot` = tekstille varattu tila alhaalla (px). */
  kuu?: { share: number; foot?: number };
  onReady?: () => void;
  onFail?: () => void;
}

const MAX = 12;
const STARS = 46;
const CARD = 0.092;
/** Etusivu, kuvapisteinä: maan korkeus piirtopinnan alareunasta ja pinon väli oikeaan reunaan. Vastaa styles.css:n .today-gr::before-kaarta. */
const GROUND = 62, EDGE = 26;
/** Tekstin alue vasemmassa yläkulmassa: pöllö, kuu ja tähdet väistävät sitä. */
const TEXT = { w: 142, h: 246 };
/** Laskeutuminen näytetään kerran käynnillä; sen jälkeen pöllö on jo paikallaan. */
let landed = false;

function cardGeometry() {
  const w = 2.5, h = 1.62, r = 0.2, s = new Shape();
  s.moveTo(-w / 2 + r, -h / 2).lineTo(w / 2 - r, -h / 2).quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r).lineTo(w / 2, h / 2 - r).quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2).quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r).lineTo(-w / 2, -h / 2 + r).quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const g = new ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelSize: 0.026, bevelThickness: 0.026, bevelSegments: 5, curveSegments: 14 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0.026, 0);
  return g;
}

/** Kuu täyttyy sitä mukaa kuin päivän kortit tulevat kerratuiksi. */
function moon(share: number) {
  const m = new ShaderMaterial({
    uniforms: { k: { value: share }, lit: { value: new Color(C.platinum) }, dark: { value: new Color('#0E4763') } },
    vertexShader: 'varying vec3 n; void main(){ n = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 n; uniform float k; uniform vec3 lit, dark;
      float crater(vec3 c, float r){ float d = distance(n, normalize(c)); return smoothstep(r, r * .72, d) - .55 * smoothstep(r * .8, r * .3, d); }
      void main(){
        float a = acos(clamp(2. * k - 1., -1., 1.));
        float l = smoothstep(-.05, .09, dot(n, vec3(sin(a), 0., cos(a))));
        float c = crater(vec3(.5,.35,.8), .2) + crater(vec3(.72,-.12,.7), .13) + crater(vec3(.2,.72,.7), .15) + crater(vec3(-.35,.5,.8), .24) + crater(vec3(-.6,-.1,.8), .17) + crater(vec3(.42,-.55,.75), .18) + crater(vec3(-.2,-.5,.85), .12) + crater(vec3(.88,.3,.45), .12);
        vec3 col = mix(dark, lit, l) * (1. - .085 * c) * (.9 + .1 * n.z);
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  });
  return new Mesh(new SphereGeometry(1.42, 64, 48), m);
}

export default function OwlScene({ mood = 'lepo', home, oksa: branch = false, kuu: ajastin, onReady, onFail }: OwlSceneProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const api = useRef<{ mood: (m: Mood) => void; moon: (share: number) => void } | null>(null);
  const timer = !!ajastin, oksa = branch || timer, foot = ajastin?.foot ?? 0, start = useRef(0);
  start.current = ajastin?.share ?? 1;
  const cb = useRef({ onReady, onFail });
  cb.current = { onReady, onFail };
  const due = home?.due ?? -1, share = home ? Math.round(home.share * 100) / 100 : 0, isHome = !!home;

  useEffect(() => {
    const canvas = ref.current!;
    let st: Stage;
    try {
      st = new Stage(canvas, { fov: 24, env: 0.5, onLost: () => cb.current.onFail?.() });
    } catch {
      return cb.current.onFail?.(); // ei WebGL:ää: tilalle jää litteä pöllö
    }
    const { scene, camera, sun } = st;
    const owl = makeOwl();
    const world = new Group();
    world.add(owl.root);
    scene.add(world);
    sun.position.set(-3.2, 6.5, 6);
    Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.7, bottom: -2.4, near: 1, far: 18 }); // tiukka rajaus = terävä varjo
    const rim = new DirectionalLight('#CFE6EE', isHome ? 3.2 : 1.6);
    rim.position.set(4, 5, -5);
    scene.add(rim);

    const n = Math.min(MAX, Math.max(0, due));
    const top = isHome ? (n ? n * CARD : 0.4) : 0;
    const perched = oksa || (isHome && !n);
    const seatX = isHome && n ? 0.24 : 0; // pöllö seisoo pinon oikealla puolella, teksti mahtuu viereen
    const night = isHome || oksa; // kuu ja tähdet taustalla
    const season = night ? vuodenaika() : null, saa = season && !st.calm ? makeSaa(season) : null;
    if (saa) scene.add(camera.add(saa.root));
    const intro = isHome && !landed && !st.calm && n > 0;
    let clock = intro ? 0 : 99;

    // korttipino: yksi kortti = yksi kerrattava kortti (enintään 12)
    const M = new Matrix4(), Q = new Quaternion(), P = new Vector3(), S = new Vector3(1, 1, 1);
    let cards: InstancedMesh | null = null, peite: { top: Group; foot: Group } | null = null;
    const seat = Array.from({ length: n }, (_, i) => ({ x: Math.sin(i * 2.4) * 0.07, z: Math.cos(i * 1.9) * 0.05, r: Math.sin(i * 1.7 + 0.6) * 0.06 }));
    const FALL = 0.36, GAP = 0.055;
    const placeCards = () => {
      if (!cards) return;
      for (let i = 0; i < n; i++) {
        const u = clamp((clock - 0.1 - i * GAP) / FALL), s = seat[i];
        const y = i * CARD + (1 - u * u) * 4.6; // putoaa kiihtyen
        cards.setMatrixAt(i, M.compose(P.set(s.x, u > 0 ? y : 40, s.z), Q.setFromEuler(new Euler((1 - u) * 0.35, s.r + (1 - u) * 0.9, (1 - u) * -0.25)), S));
      }
      cards.instanceMatrix.needsUpdate = true;
      if (!peite) return;
      // lumi tai lehdet tulevat viimeisen kortin mukana, juurella ne ovat valmiina
      const u = clamp((clock - 0.1 - (n - 1) * GAP) / FALL);
      peite.top.position.y = top - 0.03 + (1 - u * u) * 4.6;
      peite.top.visible = u > 0;
    };
    if (isHome && n) {
      cards = new InstancedMesh(cardGeometry(), new MeshStandardMaterial({ color: '#ffffff', roughness: 0.75 }), n);
      cards.castShadow = cards.receiveShadow = true;
      cards.frustumCulled = false;
      const a = new Color('#EEF1F4'), b = new Color('#A9C0CC');
      for (let i = 0; i < n; i++) cards.setColorAt(i, i % 2 ? b : a);
      world.add(cards);
      if (season) world.add((peite = season === 'talvi' ? makePinolumi() : makePudonneet()).top, peite.foot);
      placeCards();
    }
    if (perched) {
      const b = makeBranch(season === 'syksy');
      if (season === 'talvi') b.add(makeLumi());
      b.position.y = top;
      world.add(b);
      owl.perch();
    }
    let kuu: Mesh | null = null, stars: Points | null = null, starX = 0;
    const dust: number[] = [];
    if (night) {
      kuu = moon(isHome && n ? 0.14 + 0.86 * share : timer ? (st.calm ? start.current : 0) : 1);
      scene.add(kuu);
      const p = new Float32Array(STARS * 3), c = new Float32Array(STARS * 3);
      let r = 11;
      const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < STARS; i++) {
        dust.push(rnd(), rnd());
        if (oksa) p.set([dust[i * 2] * 4.6 - 1.9, dust[i * 2 + 1] * 5.6 + 0.3, -4 - rnd() * 2], i * 3);
        c.fill(0.25 + rnd() * 0.6, i * 3, i * 3 + 3);
      }
      const g = new BufferGeometry().setAttribute('position', new BufferAttribute(p, 3)).setAttribute('color', new BufferAttribute(c, 3));
      const m = new PointsMaterial({ size: 2.6, sizeAttenuation: false, vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false });
      m.onBeforeCompile = (sh) => void (sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.a *= smoothstep(.5, .3, length(gl_PointCoord - .5)); // pyöreä tähti'));
      stars = new Points(g, m);
      stars.frustumCulled = false;
      if (oksa) stars.position.x = 1;
      scene.add(stars);
    }
    if (!perched) {
      // maa, johon pino tai pöllö luo varjon; etusivulla kapea, ettei varjo nouse taivaalle
      const floor = new Mesh(new PlaneGeometry(9, isHome ? 1.9 : 9), new ShadowMaterial({ color: isHome ? '#00202F' : C.ink, opacity: isHome ? 0.4 : 0.2 }));
      floor.position.z = isHome ? 0.8 : 0;
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);
    }

    // Ajastin mitoitetaan kuvapisteinä: kuu vasemmalle vapaaseen tilaan, pöllö oikealle eikä koskaan kuun eteen.
    const timerSize = (w: number, h: number, tan: number) => {
      const H = h - foot, tallBox = H > w * 1.15, ow = clamp(Math.min(H * (tallBox ? 0.3 : 0.52), w * 0.36), 60, 380);
      const k = ow / 2.35, D = h / (2 * tan * k), half = h / 2;
      camera.position.set(0, 0, D);
      camera.lookAt(0, 0, 0);
      const feet = tallBox ? H * 0.9 : H * 0.5 + ow * 0.52, ox = w - ow * (w > 700 ? 0.95 : 0.68);
      world.position.set((ox - w / 2) / k, (half - feet) / k, 0);
      sun.target.position.set(world.position.x, world.position.y + 1, 0);
      const free = tallBox ? w : ox - ow * 0.6, R = Math.min(tallBox ? H * 0.23 : H * 0.36, free * 0.4, 290);
      const mx = tallBox ? w * 0.42 : free / 2 + (w > 700 ? 20 : 6), my = tallBox ? H * 0.32 : H * 0.5, far = (D + 2.6) / D / k;
      kuu!.position.set((mx - w / 2) * far, (half - my) * far, -2.6);
      kuu!.scale.setScalar((R * far) / 1.42);
      const p = stars!.geometry.attributes.position, deep = (D + 5) / D / k;
      for (let i = 0; i < p.count; i++) p.setXYZ(i, (w * (0.02 + 0.96 * dust[i * 2]) - w / 2) * deep, (half - 10 - (H - 20) * dust[i * 2 + 1]) * deep, -5);
      p.needsUpdate = true;
      stars!.position.x = starX = 0;
      saa?.place({ x0: -1, x1: 1, y0: 1 - (2 * H) / h, y1: 1, d: D, tan, aspect: w / h, h });
    };
    st.onSize = (w, h) => {
      const tan = Math.tan((camera.fov * Math.PI) / 360);
      if (timer) return timerSize(w, h, tan);
      const d = isHome ? 0 : oksa ? Math.max(8.4, 2.15 / (tan * (w / h))) : 9.2; // oksan kärki mahtuu aina
      const halfH = tan * d; // oksa ja pelkkä pöllö
      const halfW = halfH * (w / h);
      if (isHome) {
        // Kuvapistettä/yksikkö: pöllö mahtuu tekstin viereen, tai jos taivas on korkea, kasvaa tekstin alle.
        const tall = h - GROUND, side = Math.min((w - EDGE - TEXT.w) / (seatX ? 2.12 : 2.36), 140, tall / (top + 2.5));
        const k = Math.max(side, Math.min((tall - TEXT.h) / (top + 2.15), (w * 0.8) / 2.72, 150));
        const D = h / (2 * tan * k), half = h / (2 * k), y = half - GROUND / k;
        camera.position.set(0, y + D * 0.1, D);
        camera.lookAt(0, y, 0);
        const x = w / (2 * k) - EDGE / k - 1.36;
        const lift = n ? 0 : clamp(((tall - TEXT.h) / k) * 0.5, 0, 0.6); // oksa nousee, kun tilaa on
        world.position.set(x, lift, 0);
        sun.target.position.set(x, 1.5 + lift, 0);
        // kuu ja tähdet paikoilleen kuvapisteinä
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        const at = (px: number, py: number, z: number) => {
          const v = new Vector3((px / w) * 2 - 1, 1 - (py / h) * 2, 0.5).unproject(camera).sub(camera.position);
          return v.multiplyScalar((z - camera.position.z) / v.z).add(camera.position);
        };
        const R = Math.min(112, (w - TEXT.w) * 0.48, tall * 0.33), head = tall - (top + lift + 1.75) * k;
        kuu!.position.copy(at(w - R - 10, Math.max(R + 18, Math.min(head, R + 60 + Math.max(0, h - 440) * 0.4)), -2.6));
        kuu!.scale.setScalar((R * 2 * tan * (D + 2.6)) / (h * 1.42));
        const p = stars!.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const sx = w * (0.02 + 0.96 * dust[i * 2]), sy = 14 + (h - GROUND - 60) * dust[i * 2 + 1];
          const v = at(sx, sx < TEXT.w + 24 && sy < TEXT.h ? -50 : sy, -5);
          p.setXYZ(i, v.x, v.y, v.z);
        }
        p.needsUpdate = true;
        // sää pysyy tekstin oikealla puolella ja maan yläpuolella
        saa?.place({ x0: Math.min(0.2, (2 * (TEXT.w + 14)) / w - 1), x1: 1, y0: (2 * GROUND) / h - 1, y1: 1, d: D, tan, aspect: w / h, h });
      } else if (oksa) {
        // leveässä tilassa pöllö siirtyy oikealle, kapeassa keskelle
        const x = Math.max(0, halfW - 2.05);
        camera.position.set(0, 1.32, d);
        camera.lookAt(0, 0.98, 0);
        world.position.set(x, 0, 0);
        kuu!.position.set(x + 0.7, 1.75, -2.6);
        starX = x;
        saa?.place({ x0: Math.max(-1, (x - 2.3) / halfW), x1: 1, y0: -1, y1: 1, d, tan, aspect: w / h, h });
        sun.target.position.set(x, 1, 0);
      } else {
        camera.position.set(0, 1.9, d);
        camera.lookAt(0, 1.27, 0);
        sun.target.position.set(0, 1, 0);
      }
    };
    st.onSize(canvas.parentElement!.clientWidth || 1, canvas.parentElement!.clientHeight || 1);
    camera.updateProjectionMatrix();

    const LAND = 0.1 + n * GAP + FALL - 0.12;
    world.rotation.y = isHome ? -0.2 : oksa ? -0.12 : 0;
    owl.root.position.set(seatX, top, 0);
    owl.setMood(isHome && !n ? 'uni' : mood);
    if (st.calm) owl.settle();
    let was = false, lit = start.current;
    const fill = kuu ? (kuu.material as ShaderMaterial).uniforms.k : { value: 0 };
    st.step = (dt, now) => {
      saa?.step(dt, st.left(now) > 900); // häipyy ennen kuin piirto pysähtyy
      const wax = timer && Math.abs(lit - fill.value) > 0.0015;
      if (wax) fill.value += (lit - fill.value) * Math.min(1, dt * 2.6);
      if (clock < 6) {
        clock += dt;
        placeCards();
        const u = clamp((clock - LAND) / 0.62);
        owl.root.position.set(seatX + (1 - easeOut(u)) * 1.7, top + (1 - easeOut(u)) * 3.4, (1 - easeOut(u)) * 0.6);
        owl.root.rotation.z = (1 - u) * -0.3;
        owl.flap(u < 1 ? 0.75 + Math.sin(clock * 30) * 0.55 : 0);
        if (u >= 1 && !was) (was = true), owl.land();
        if (u >= 1 && clock > LAND + 1.2) (clock = 99), (landed = true);
      }
      const busy = st.calm ? false : owl.step(dt);
      if (stars) stars.position.x += (starX - owl.look.x * 0.16 - stars.position.x) * Math.min(1, dt * 3);
      return busy || wax || clock < 6;
    };

    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const r = canvas.getBoundingClientRect();
      const cx = night ? r.right - r.height * 0.42 : r.left + r.width / 2, cy = r.top + r.height * 0.4;
      owl.look.x = clamp((e.clientX - cx) / (innerWidth * 0.45), -1, 1);
      owl.look.y = clamp((e.clientY - cy) / (innerHeight * 0.5), -1, 1);
      st.wake(3500);
    };
    const tap = () => (owl.spin(), st.wake(1500));
    if (!st.calm) {
      addEventListener('pointermove', move, { passive: true });
      canvas.addEventListener('click', tap);
    }
    api.current = { mood: (m) => (owl.setMood(m), st.calm && owl.settle(), st.wake(6000)), moon: (s) => ((lit = s), st.calm && (fill.value = s), Math.abs(s - fill.value) > 0.004 && st.wake(60)) };
    let gone = false, ready = 0;
    const begin = () => {
      if (gone) return;
      st.wake(st.calm ? 200 : 9000);
      ready = requestAnimationFrame(() => requestAnimationFrame(() => cb.current.onReady?.()));
    };
    st.renderer.compileAsync(scene, camera).then(begin, begin); // litteä pöllö näkyy, kunnes varjostimet ovat valmiit
    return () => {
      gone = true;
      cancelAnimationFrame(ready);
      removeEventListener('pointermove', move);
      canvas.removeEventListener('click', tap);
      api.current = null;
      st.dispose();
    };
  }, [isHome, due, share, oksa, timer, foot]);

  useEffect(() => {
    if (ajastin) api.current?.moon(ajastin.share);
  }, [ajastin?.share]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isHome) api.current?.mood(mood);
  }, [mood, isHome]);

  return <canvas ref={ref} aria-hidden="true" />;
}
