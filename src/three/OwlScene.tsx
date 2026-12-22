// 3D-pöllö. "koti" = pöllö päivän korttipinon päällä yötaivaalla, "yksin" = pelkkä pöllö (tekoäly, kuulustelu, kertauksen loppu).
// Ladataan omana palanaan vasta, kun sivu on jo näkyvissä.
import { useEffect, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, ExtrudeGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Points, PointsMaterial, Quaternion, ShaderMaterial, ShadowMaterial, Shape, SphereGeometry, Vector3, Euler, DirectionalLight } from 'three';
import { makeOwl, type Mood } from './owlModel';
import { makeBranch } from './branch';
import { C, clamp, easeOut, Stage } from './stage';

export interface OwlSceneProps {
  mood?: Mood;
  /** Etusivu: kertauksessa olevat kortit ja osuus päivän korteista, joka on jo tehty (täyttää kuun). */
  home?: { due: number; share: number };
  /** Pöllö istuu oksalla kuun edessä; oksa tulee paneelin oikeasta reunasta. */
  oksa?: boolean;
  onReady?: () => void;
  onFail?: () => void;
}

const MAX = 12;
const CARD = 0.105;
/** Laskeutuminen näytetään kerran käynnillä; sen jälkeen pöllö on jo paikallaan. */
let landed = false;

function cardGeometry() {
  const w = 2.5, h = 1.62, r = 0.2, s = new Shape();
  s.moveTo(-w / 2 + r, -h / 2).lineTo(w / 2 - r, -h / 2).quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r).lineTo(w / 2, h / 2 - r).quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2).quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r).lineTo(-w / 2, -h / 2 + r).quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const g = new ExtrudeGeometry(s, { depth: 0.045, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 5, curveSegments: 14 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0.03, 0);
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

export default function OwlScene({ mood = 'lepo', home, oksa = false, onReady, onFail }: OwlSceneProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const api = useRef<{ mood: (m: Mood) => void } | null>(null);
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
    Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 5, bottom: -2, near: 1, far: 18 });
    const rim = new DirectionalLight('#CFE6EE', isHome ? 3.2 : 1.6);
    rim.position.set(4, 5, -5);
    scene.add(rim);

    const n = Math.min(MAX, Math.max(0, due));
    const top = isHome ? (n ? n * CARD : 0.62) : 0;
    const perched = oksa || (isHome && !n);
    const night = isHome || oksa; // kuu ja tähdet taustalla
    const intro = isHome && !landed && !st.calm && n > 0;
    let clock = intro ? 0 : 99;

    // korttipino: yksi kortti = yksi kerrattava kortti (enintään 12)
    const M = new Matrix4(), Q = new Quaternion(), P = new Vector3(), S = new Vector3(1, 1, 1);
    let cards: InstancedMesh | null = null;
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
    };
    if (isHome && n) {
      cards = new InstancedMesh(cardGeometry(), new MeshStandardMaterial({ color: '#ffffff', roughness: 0.75 }), n);
      cards.castShadow = cards.receiveShadow = true;
      cards.frustumCulled = false;
      const a = new Color('#EEF1F4'), b = new Color('#A9C0CC');
      for (let i = 0; i < n; i++) cards.setColorAt(i, i % 2 ? b : a);
      world.add(cards);
      placeCards();
    }
    if (perched) {
      const b = makeBranch();
      b.position.y = top;
      world.add(b);
      owl.perch();
    }
    let kuu: Mesh | null = null, stars: Points | null = null, starX = 0;
    if (night) {
      kuu = moon(isHome && n ? 0.14 + 0.86 * share : 1);
      scene.add(kuu);
      const p = new Float32Array(46 * 3), c = new Float32Array(46 * 3);
      let r = 11;
      const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 46; i++) {
        p.set([rnd() * 4.6 - 1.9, rnd() * 5.6 + 0.3, -4 - rnd() * 2], i * 3); // pöllön puolella, ei tekstin alla
        c.fill(0.25 + rnd() * 0.6, i * 3, i * 3 + 3);
      }
      const g = new BufferGeometry().setAttribute('position', new BufferAttribute(p, 3)).setAttribute('color', new BufferAttribute(c, 3));
      stars = new Points(g, new PointsMaterial({ size: 2.4, sizeAttenuation: false, vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false }));
      stars.position.x = 1;
      scene.add(stars);
    } else {
      const floor = new Mesh(new PlaneGeometry(9, 9), new ShadowMaterial({ color: C.ink, opacity: 0.2 }));
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);
    }

    st.onSize = (w, h) => {
      const tan = Math.tan((camera.fov * Math.PI) / 360);
      const d = isHome ? 13 : oksa ? Math.max(8.4, 2.15 / (tan * (w / h))) : 9.2; // oksan kärki mahtuu aina
      const halfH = tan * d;
      const halfW = halfH * (w / h);
      if (isHome) {
        // pohja = kortit seisovat alareunassa olevan napin päällä, oikeassa laidassa
        camera.position.set(0, halfH + 0.35, d);
        camera.lookAt(0, halfH - 0.12, 0);
        const x = Math.max(0, halfW - 1.62);
        world.position.set(x, 0.0, 0);
        kuu!.position.set(x + 0.42, top + 2.05, -2.6);
        starX = x;
        sun.target.position.set(x, 1, 0);
      } else if (oksa) {
        // leveässä tilassa pöllö siirtyy oikealle, kapeassa keskelle
        const x = Math.max(0, halfW - 2.05);
        camera.position.set(0, 1.32, d);
        camera.lookAt(0, 0.98, 0);
        world.position.set(x, 0, 0);
        kuu!.position.set(x + 0.7, 1.75, -2.6);
        starX = x;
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
    owl.root.position.y = top;
    owl.setMood(isHome && !n ? 'uni' : mood);
    if (st.calm) owl.settle();
    let was = false;
    st.step = (dt) => {
      if (clock < 6) {
        clock += dt;
        placeCards();
        const u = clamp((clock - LAND) / 0.62);
        owl.root.position.set((1 - easeOut(u)) * 1.7, top + (1 - easeOut(u)) * 3.4, (1 - easeOut(u)) * 0.6);
        owl.root.rotation.z = (1 - u) * -0.3;
        owl.flap(u < 1 ? 0.75 + Math.sin(clock * 30) * 0.55 : 0);
        if (u >= 1 && !was) (was = true), owl.land();
        if (u >= 1 && clock > LAND + 1.2) (clock = 99), (landed = true);
      }
      const busy = st.calm ? false : owl.step(dt);
      if (stars) stars.position.x += (starX - owl.look.x * 0.16 - stars.position.x) * Math.min(1, dt * 3);
      return busy || clock < 6;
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
    api.current = { mood: (m) => (owl.setMood(m), st.calm && owl.settle(), st.wake(6000)) };
    st.wake(st.calm ? 200 : 9000);
    const ready = requestAnimationFrame(() => requestAnimationFrame(() => cb.current.onReady?.()));
    return () => {
      cancelAnimationFrame(ready);
      removeEventListener('pointermove', move);
      canvas.removeEventListener('click', tap);
      api.current = null;
      st.dispose();
    };
  }, [isHome, due, share, oksa]);

  useEffect(() => {
    if (!isHome) api.current?.mood(mood);
  }, [mood, isHome]);

  return <canvas ref={ref} aria-hidden="true" />;
}
