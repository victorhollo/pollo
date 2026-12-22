// Aktiivisuus maisemana: jokainen päivä on pylväs, korkeus = vastausten määrä. Vedä pyörittääksesi.
import { useEffect, useRef, type ReactNode } from 'react';
import { Color, DirectionalLight, ExtrudeGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, Raycaster, ShadowMaterial, Shape, Vector2, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { level, type Day } from '../lib/stats';
import { C, clamp, easeOut, Spring, Stage } from './stage';

const LV = ['#D5DAE0', '#A6B8C0', '#738E9B', '#385F71', '#003249'];
const W = 0.8, CAP = 0.2;

function rounded(w: number, h: number, r: number, depth: number) {
  const s = new Shape();
  s.moveTo(-w / 2 + r, -h / 2).lineTo(w / 2 - r, -h / 2).absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0).lineTo(w / 2, h / 2 - r).absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2);
  s.lineTo(-w / 2 + r, h / 2).absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI).lineTo(-w / 2, -h / 2 + r).absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5);
  const g = new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 6 });
  g.rotateX(-Math.PI / 2);
  return g;
}

export default function HeatScene({ weeks, months, days, tip, onTip, onReady, onFail }: {
  weeks: Day[][];
  months: string[];
  days: string[];
  tip: (x: Day) => ReactNode;
  onTip: (at: { x: number; y: number; body: ReactNode } | null) => void;
  onReady?: () => void;
  onFail?: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const lab = useRef<HTMLDivElement>(null);
  const cb = useRef({ tip, onTip, onReady, onFail });
  cb.current = { tip, onTip, onReady, onFail };
  const sig = weeks.flat().map((x) => x.n + (x.future ? 'f' : '')).join();

  useEffect(() => {
    const canvas = ref.current!;
    let st: Stage;
    try {
      st = new Stage(canvas, { fov: 22, env: 0.62, onLost: () => cb.current.onFail?.() });
    } catch {
      return cb.current.onFail?.();
    }
    const { scene, camera, sun } = st;
    const list = weeks.flat().filter((x) => !x.future);
    const cols = weeks.length, cx = (cols - 1) / 2, cz = 3;
    const max = Math.max(20, ...list.map((x) => x.n));
    const H = list.map((x) => (x.n ? 0.16 + (x.n / max) * 3.3 : 0.07));

    sun.position.set(-7, 12, 7);
    sun.intensity = 2.1;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, near: 1, far: 34 });
    const fill = new DirectionalLight('#DCEBF0', 0.7);
    fill.position.set(8, 4, 6);
    scene.add(fill);

    const world = new Group();
    scene.add(world);
    const slab = new Mesh(rounded(cols + 0.7, 7.7, 0.5, 0.22), new MeshStandardMaterial({ color: C.platinum, roughness: 0.9 }));
    slab.position.y = -0.22;
    slab.receiveShadow = true;
    world.add(slab);
    const floor = new Mesh(new PlaneGeometry(60, 60), new ShadowMaterial({ color: C.ink, opacity: 0.13 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.23;
    floor.receiveShadow = true;
    scene.add(floor);

    // runko venyy korkeuden mukaan, pyöristetty hattu ei
    const mat = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.55 });
    const body = new InstancedMesh(rounded(W, W, 0.13, 1), mat, list.length);
    const cap = new InstancedMesh(new RoundedBoxGeometry(W, CAP, W, 4, 0.09), mat, list.length);
    const col = new Color();
    list.forEach((x, i) => {
      body.setColorAt(i, col.set(LV[level(x.n)]));
      cap.setColorAt(i, col.set(x.today ? C.tangerine : LV[level(x.n)]));
    });
    for (const m of [body, cap]) {
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      world.add(m);
    }
    const M = new Matrix4(), P = new Vector3(), Q = new Quaternion(), S = new Vector3();
    const pos = list.map((x) => {
      const w = weeks.findIndex((v) => v.includes(x));
      return { x: w - cx, z: weeks[w].indexOf(x) - cz, w };
    });
    let clock = st.calm ? 9 : 0, hot = -1;
    const lift = new Spring(0, 0, 300, 24);
    const place = () => {
      list.forEach((_, i) => {
        const p = pos[i];
        const u = easeOut((clock - p.w * 0.035 - (p.z + cz) * 0.02) / 0.7);
        const h = 0.05 + (H[i] - 0.05) * u + (i === hot ? lift.x : 0);
        body.setMatrixAt(i, M.compose(P.set(p.x, 0, p.z), Q, S.set(1, Math.max(0.01, h - CAP / 2), 1)));
        const flat = clamp(h / CAP, 0.12, 1); // matala laatta, jos päivä oli tyhjä
        cap.setMatrixAt(i, M.compose(P.set(p.x, Math.max(h - (CAP / 2) * flat, 0), p.z), Q, S.set(1, flat, 1)));
      });
      body.instanceMatrix.needsUpdate = cap.instanceMatrix.needsUpdate = true;
      body.boundingSphere = cap.boundingSphere = null;
    };
    place();

    const az = new Spring(st.calm ? -0.5 : -0.95, -0.5, 26, 9), el = new Spring(0.6, 0.6, 60, 14);
    let dist = 30, slim = false;
    st.onSize = (w, h) => {
      const f = Math.tan((camera.fov * Math.PI) / 360);
      const narrow = w < 440; // puhelimella maisema kulmittain, jotta se mahtuu isona
      if (narrow !== slim) (slim = narrow), (az.to = narrow ? -1.02 : -0.5);
      if (st.calm) az.x = az.to;
      dist = Math.max((narrow ? 8.3 : 10) / (f * (w / h)), 5.1 / f);
    };
    st.onSize(canvas.parentElement!.clientWidth || 1, canvas.parentElement!.clientHeight || 1);

    const V = new Vector3();
    const toScreen = (x: number, y: number, z: number) => {
      V.set(x, y, z).applyMatrix4(world.matrixWorld).project(camera);
      return { x: ((V.x + 1) / 2) * canvas.clientWidth, y: ((1 - V.y) / 2) * canvas.clientHeight };
    };
    const tags = [...lab.current!.children] as HTMLElement[];
    const placeTags = () => {
      for (const t of tags) {
        const [x, z] = t.dataset.at!.split(',').map(Number);
        const s = toScreen(x, -0.1, z);
        t.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -50%)`;
      }
    };
    const showTip = () => {
      if (hot < 0) return cb.current.onTip(null);
      const s = toScreen(pos[hot].x, H[hot] + 0.25, pos[hot].z);
      cb.current.onTip({ ...s, body: cb.current.tip(list[hot]) });
    };

    st.step = (dt) => {
      const grow = clock < 2.2;
      if (grow) clock += dt;
      lift.step(dt);
      if (grow || lift.moving) place();
      az.step(dt);
      el.step(dt);
      camera.position.set(Math.sin(az.x) * Math.cos(el.x) * dist, Math.sin(el.x) * dist, Math.cos(az.x) * Math.cos(el.x) * dist);
      camera.lookAt(-0.25, 0.7, 0);
      camera.updateMatrixWorld();
      placeTags();
      return grow || lift.moving || az.moving || el.moving;
    };

    const ray = new Raycaster(), at = new Vector2();
    const pick = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      ray.setFromCamera(at.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
      const hit = ray.intersectObjects([body, cap])[0]?.instanceId ?? -1;
      if (hit === hot) return;
      hot = hit;
      lift.x = lift.v = 0;
      lift.to = hot < 0 ? 0 : 0.18;
      place();
      showTip();
      st.wake(400);
    };
    let drag: { x: number; y: number; a: number; e: number; id: number; moved: boolean } | null = null;
    const down = (e: PointerEvent) => (drag = { x: e.clientX, y: e.clientY, a: az.to, e: el.to, id: e.pointerId, moved: false });
    const move = (e: PointerEvent) => {
      if (!drag) return void (e.pointerType !== 'touch' && pick(e));
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved) {
        if (Math.hypot(dx, dy) < 6) return;
        drag.moved = true;
        canvas.setPointerCapture(drag.id);
        canvas.classList.add('grab');
        hot = -1;
        lift.to = 0;
        showTip();
      }
      az.to = clamp(drag.a - dx * 0.008, -1.35, 1.35);
      if (e.pointerType !== 'touch') el.to = clamp(drag.e + dy * 0.006, 0.3, 1.35);
      st.wake(400);
    };
    const up = (e: PointerEvent) => {
      if (drag && !drag.moved) pick(e);
      drag = null;
      canvas.classList.remove('grab');
    };
    const leave = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || drag || hot < 0) return;
      hot = -1;
      lift.to = lift.x = 0;
      place();
      showTip();
      st.wake(300);
    };
    const on: [string, (e: PointerEvent) => void][] = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', () => ((drag = null), canvas.classList.remove('grab'))], ['pointerleave', leave]];
    for (const [k, f] of on) canvas.addEventListener(k, f as EventListener);
    st.wake(600);
    const ready = requestAnimationFrame(() => requestAnimationFrame(() => cb.current.onReady?.()));
    return () => {
      cancelAnimationFrame(ready);
      for (const [k, f] of on) canvas.removeEventListener(k, f as EventListener);
      st.dispose();
    };
  }, [sig]);

  const cx = (weeks.length - 1) / 2;
  return (
    <>
      <canvas ref={ref} aria-hidden="true" />
      <div ref={lab} className="hs-lab" aria-hidden="true">
        {months.map((m, i) => m && <span key={i} data-at={`${i - cx},4.65`}>{m}</span>)}
        {days.map((x, i) => x && <span key={'d' + i} data-at={`${-cx - 1.1},${i - 3}`}>{x}</span>)}
      </div>
    </>
  );
}
