// Pöllö: yksi sileä hahmo. Vartalo, pää ja korvat on muovailtu samaan pintaan, naama ja vatsa maalataan varjostimessa.
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshBasicMaterial, MeshDepthMaterial, MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector3, type Material } from 'three';
import { cone, ellipsoid, sculpt, smin, type Sdf } from './sculpt';
import { C, clamp, Spring } from './stage';

/** `oikein` = nyökkää, `vajaa` = kallistaa päätään (kuulustelun vastaukset). */
export type Mood = 'lepo' | 'mietti' | 'ilo' | 'uni' | 'oikein' | 'vajaa';

/* ---------- muoto ---------- */
/** Sydännaaman reuna edestä katsottuna (alle 0 = naaman sisällä). Sama kaava on varjostimessa. */
const face = (x: number, y: number) => {
  x = Math.abs(x);
  const a = Math.hypot(x - 0.345, y - 1.44) - 0.385;
  const dx = -0.22, dy = -0.27, t = clamp(((x - 0.22) * dx + (y - 1.3) * dy) / (dx * dx + dy * dy));
  const b = Math.hypot(x - 0.22 - dx * t, y - 1.3 - dy * t) - (0.33 - 0.1 * t);
  return smin(a, b, 0.12);
};
const ss = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const torso = ellipsoid(0, 0.87, 0, 0.87, 0.81, 0.78), skull = ellipsoid(0, 1.35, 0, 0.85, 0.63, 0.76);
const ear = cone([0.43, 1.66, 0], [0.665, 2.04, -0.02], 0.26, 0.05);
const body: Sdf = (x, y, z) => {
  let d = smin(torso(x, y, z), skull(x, y, z), 0.34);
  if (y > 1.3) d = smin(d, ear(Math.abs(x), y, z), 0.14);
  if (z > 0 && y > 0.6) d -= 0.04 * ss(0.05, -0.08, face(x, y)) * ss(0, 0.25, z); // naama koholla
  return d;
};
/** Pinnan syvyys kohdassa (x, y): silmät ja nokka istuvat tarkalleen pinnassa. */
const zAt = (x: number, y: number) => {
  let a = 0, b = 1.6;
  for (let i = 0; i < 24; i++) body(x, y, (a + b) / 2) < 0 ? (a = (a + b) / 2) : (b = (a + b) / 2);
  return a;
};

/* Siipi: pitkä ja ohut kuori kylkeä vasten, alkaa heti pään alta ja kapenee vatsan alareunaan. Vähän eteenpäin käännetty, jotta se näkyy suoraan edestä. */
const TURN = 0.43, TC = Math.cos(TURN), TS = Math.sin(TURN);
/** Olkapää, jonka ympäri siipi kääntyy (oikea puoli). */
const PIVOT = [0.78 * TC, 1.16, 0.78 * TS];
/** Siiven keskiviiva olkapäästä kärkeen (y, z, puolileveys). Samat luvut ovat varjostimessa. */
const ROOT = [0.92, 0.02, 0.3], TIP = [0.27, -0.13, 0.07];
/** Vartalon pinta siiven kohdalla. Olkapää uppoaa vartaloon, kärki irtoaa siitä vähän. */
const side = (y: number, z: number) => {
  const h = y + 0.2 * (0.87 - y) * ss(1.05, 0.45, y);
  let x = 0.86;
  for (let i = 0; i < 5; i++) x -= body(x * TC - z * TS, h, x * TS + z * TC);
  return x + 0.026 - 0.09 * ss(0.66, 1.3, y + 2.2 * (z - 0.02) ** 2); // uppoaa kaarena, joten olkapäähän ei jää suoraa saumaa
};
function wingShape(): BufferGeometry {
  const FLAT = 3, dy = TIP[0] - ROOT[0], dz = TIP[1] - ROOT[1], l = dy * dy + dz * dz;
  const g = sculpt((x, y, z) => {
    const t = clamp(((y - ROOT[0]) * dy + (z - ROOT[1]) * dz) / l), edge = Math.hypot(y - ROOT[0] - dy * t, z - ROOT[1] - dz * t) - (ROOT[2] + (TIP[2] - ROOT[2]) * t ** 1.7);
    return -smin(-edge, 0.13 - Math.abs(x), 0.11); // tasapaksu levy, jonka reuna on pyöristetty
  }, [0, 0.8, 0], 104, 84); // paksuna ja suorana, sitten litistys ja taivutus
  const pos = g.attributes.position, nor = g.attributes.normal, uv = new Float32Array(pos.count * 2), n = new Vector3(), e = 0.01;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), z = pos.getZ(i), s = side(y, z), x = pos.getX(i) / FLAT + s;
    n.fromBufferAttribute(nor, i);
    n.x *= FLAT;
    n.y -= ((side(y + e, z) - s) / e) * n.x;
    n.z -= ((side(y, z + e) - s) / e) * n.x;
    nor.setXYZ(i, n.x * TC - n.z * TS, n.y, n.x * TS + n.z * TC);
    pos.setXYZ(i, x * TC - z * TS - PIVOT[0], y - PIVOT[1], x * TS + z * TC - PIVOT[2]);
    uv.set([z, y], i * 2);
  }
  g.normalizeNormals();
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  return g;
}

let shapes: Record<'body' | 'wing' | 'foot' | 'tail' | 'beak', BufferGeometry> | null = null;
/** Muovaillaan kerran, sen jälkeen samat muodot kelpaavat joka sivulle. */
const geometry = () =>
  (shapes ??= (() => {
    const toes = [-1, 0, 1].map((k) => ellipsoid(k * 0.125, 0.075, k ? 0 : 0.03, 0.072, 0.075, 0.15));
    const b1 = ellipsoid(0, 0, 0.06, 0.092, 0.1, 0.11), b2 = cone([0, -0.02, 0.09], [0, -0.13, 0.1], 0.07, 0.026);
    return {
      body: sculpt(body, [0, 0.85, 0], 190, 130),
      wing: wingShape(),
      foot: sculpt((x, y, z) => smin(Math.min(toes[0](x, y, z), toes[2](x, y, z)), toes[1](x, y, z), 0.035), [0, 0.075, 0.01], 96, 40),
      tail: sculpt(ellipsoid(0, 0, 0, 0.27, 0.36, 0.13), [0, 0, 0], 40, 28),
      beak: sculpt((x, y, z) => smin(b1(x, y, z), b2(x, y, z), 0.07), [0, 0, 0.07], 48, 40),
    };
  })());
/** Muovailee pöllön valmiiksi joutilaana hetkenä. */
export const prebuildOwl = () => void geometry();

/* ---------- pinta ---------- */
/** Pää kääntyy kiertämällä samaa pintaa: kaulan kohdalla kierto alkaa vähitellen. */
const TWIST = `
  uniform vec3 uHead;
  mat3 headTurn(float y){
    float w = smoothstep(.46, .84, y);
    vec3 s = sin(uHead * w), c = cos(uHead * w);
    return mat3(c.x,0.,-s.x, 0.,1.,0., s.x,0.,c.x) * mat3(1.,0.,0., 0.,c.y,s.y, 0.,-s.y,c.y) * mat3(c.z,s.z,0., -s.z,c.z,0., 0.,0.,1.);
  }`;
const NECK = 1.02;
const PLACE = `#include <begin_vertex>
  transformed = headTurn(position.y) * (transformed - vec3(0., ${NECK}, 0.)) + vec3(0., ${NECK}, 0.);`;

const RIM = `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(.32, .5, .6) * pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.) * .22; // pehmeä reunavalo`;
const u = (c: string) => ({ value: new Color(c) });

/** Siiven pinta: vartalon väri olkapään kohdalta, joten olkapää sulautuu ja alaosa erottuu tummemmasta kyljestä. Kaksi pitkää sulan viivaa. */
function wingSkin() {
  const m = new MeshStandardMaterial({ roughness: 0.78, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { cTop: u('#2A7898'), cLow: u('#17516B') });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vW = uv;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vW; uniform vec3 cTop, cLow;
        // sulan reuna: terävä ylhäältä, pehmeä varjo alempaan sulkaan
        float quill(float v, float at, float t, float from){ float d = v - at, w = max(fwidth(v), .004); return smoothstep(-w, w, d) * smoothstep(.42, 0., d) * smoothstep(from, from + .3, t); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 col = mix(cLow, cTop, smoothstep(.1, 1.9, mix(vW.y, 1.16, .85 * smoothstep(1.08, .7, vW.y))));
        vec2 a = vec2(.92, .02), d = vec2(.27, -.13) - a, p = vW.yx - a;
        float t = clamp(dot(p, d) / dot(d, d), 0., 1.), v = (p.x * d.y - p.y * d.x) / length(d) / mix(.3, .07, pow(t, 1.7));
        col *= 1. - .3 * max(quill(v, -.3, t, .3), quill(v, .28, t, .12));
        diffuseColor.rgb = col;`,
      )
      .replace('#include <emissivemap_fragment>', RIM);
  };
  return m;
}

function skin(uHead: { value: Vector3 }) {
  const m = new MeshStandardMaterial({ roughness: 0.78, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uHead, cTop: u('#2A7898'), cLow: u('#17516B'), cFace: u('#F5F7F9'), cBelly: u('#DDE6EB'), cMark: u('#A9C0CC') });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vO, vP;' + TWIST)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal = headTurn(position.y) * objectNormal; vO = position;')
      .replace('#include <begin_vertex>', PLACE + ' vP = transformed;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vO, vP; uniform vec3 cTop, cLow, cFace, cBelly, cMark;
        float smn(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
        float face(vec2 p){ p.x = abs(p.x); float a = length(p - vec2(.345, 1.44)) - .385; vec2 d = vec2(-.22, -.27), q = p - vec2(.22, 1.3); float t = clamp(dot(q, d) / dot(d, d), 0., 1.); return smn(a, length(q - d * t) - (.33 - .1 * t), .12); }
        float mark(vec2 p, vec2 c){ p -= c; float a = clamp(atan(p.x, -p.y), -1.1, 1.1); return length(p - .062 * vec2(sin(a), -cos(a))) - .013; }
        float cut(float d){ float w = max(fwidth(d), .0015); return 1. - smoothstep(-w, w, d); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 col = mix(cLow, cTop, smoothstep(.1, 1.9, vO.y));
        float front = step(0., vP.z), fore = step(0., vO.z);
        float b = length((vP.xy - vec2(0., .52)) / vec2(.52, .46)) - 1.;
        col = mix(col, cBelly, cut(b * .5) * front);
        float k = min(min(mark(vec2(abs(vP.x), vP.y), vec2(.2, .62)), mark(vP.xy, vec2(0., .62))), mark(vec2(abs(vP.x), vP.y), vec2(.1, .47)));
        col = mix(col, cMark, cut(k) * front);
        col *= 1. - .26 * fore * smoothstep(.14, 0., face(vO.xy + vec2(0., .05))); // leuan varjo
        vec3 fc = cFace * (1. - .09 * smoothstep(.35, .23, length(vec2(abs(vO.x) - .335, vO.y - 1.42)))); // silmäkuoppa
        col = mix(col, fc, cut(face(vO.xy)) * fore);
        diffuseColor.rgb = col;`,
      )
      .replace('#include <emissivemap_fragment>', RIM);
  };
  return m;
}

export function makeOwl() {
  const G = geometry();
  const plain = (color: string, roughness = 0.75) => new MeshStandardMaterial({ color, roughness, metalness: 0 });
  const uHead = { value: new Vector3() };
  const M = { skin: skin(uHead), wing: wingSkin(), tail: plain('#154D67', 0.8), beak: plain(C.tangerine, 0.42), foot: plain(C.tangerine, 0.55), lid: plain('#E9EEF1', 0.8), lash: plain('#134C67', 0.7), pupil: plain('#031A26', 0.32), iris: plain('#FF8A3D', 0.35), shine: new MeshBasicMaterial({ color: '#ffffff', toneMapped: false }) };
  const add = (to: Group, g: BufferGeometry, m: Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const o = new Mesh(g, m);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.castShadow = o.receiveShadow = true;
    to.add(o);
    return o;
  };

  const root = new Group(); // jalat origossa
  const bod = new Group();
  root.add(bod);
  const hull = add(bod, G.body, M.skin);
  const depth = new MeshDepthMaterial();
  depth.onBeforeCompile = (s) => {
    s.uniforms.uHead = uHead;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + TWIST).replace('#include <begin_vertex>', PLACE);
  };
  hull.customDepthMaterial = depth;

  const tail = add(bod, G.tail, M.tail, 0, 0.3, -0.62, 0.62);
  const feet = [-1, 1].map((s) => add(bod, G.foot, M.foot, s * 0.3, 0, 0.44, 0, s * 0.12));
  const arms = new Group(); // hartiat kääntyvät vähän pään mukana, ettei siipi peitä naamaa
  bod.add(arms);
  const wings = [-1, 1].map((s) => {
    const g = new Group();
    g.position.set(s * PIVOT[0], PIVOT[1], PIVOT[2]);
    add(g, G.wing, M.wing).scale.x = s; // vasen on oikean peilikuva
    arms.add(g);
    return g;
  });

  const head = new Group();
  head.position.y = NECK;
  bod.add(head);
  const R = 0.275, EX = 0.335, EY = 1.42;
  const eyes = [-1, 1].map((s) => {
    const g = new Group(), ball = new Group();
    g.position.set(s * EX, EY - NECK, zAt(EX, EY) - 0.09);
    g.rotation.set(-0.05, s * 0.26, 0);
    g.scale.z = 0.66;
    g.add(ball);
    add(ball, new SphereGeometry(R, 48, 32), M.iris);
    add(ball, new SphereGeometry(R * 1.012, 56, 20, 0, Math.PI * 2, 0, 0.84), M.pupil, 0, 0, 0, Math.PI / 2).castShadow = false;
    // heijastukset pysyvät paikallaan, kun silmä kääntyy
    for (const [x, y, r] of [[-0.082, 0.088, 0.056], [0.078, -0.08, 0.024]]) {
      const z = Math.sqrt((R * 1.02) ** 2 - x * x - y * y), h = add(g, new SphereGeometry(r, 24, 16), M.shine, x, y, z, -Math.atan2(y, z), Math.atan2(x, z));
      h.scale.z = 0.14;
      h.castShadow = h.receiveShadow = false;
    }
    const shine = g.children.slice(1);
    const lids = [0, 1].map((low) => {
      const L = new Group();
      add(L, new SphereGeometry(R * 1.05, 48, 20, 0, Math.PI * 2, low ? Math.PI / 2 : 0, Math.PI / 2), M.lid);
      g.add(L);
      return L;
    });
    // kiinni oleva silmä = yksi kaari
    const arc = add(lids[0], new TorusGeometry(R * 1.05, 0.024, 12, 40, Math.PI * 0.66), M.lash, 0, 0, 0, Math.PI / 2, 0, Math.PI * 0.17);
    arc.castShadow = false;
    head.add(g);
    return { s, g, ball, up: lids[0], low: lids[1], arc, shine };
  });
  const BY = 1.3;
  add(head, G.beak, M.beak, 0, BY - NECK, zAt(0, BY) - 0.035);

  /* ---------- liike ---------- */
  const yaw = new Spring(0, 0, 60, 12), pitch = new Spring(0, 0, 60, 12), roll = new Spring(0, 0, 60, 11);
  const px = new Spring(0, 0, 160, 22), py = new Spring(0, 0, 160, 22);
  const lid = new Spring(0, 0, 520, 40), flap = new Spring(0, 0, 200, 14), squash = new Spring(0, 0, 260, 13), smile = new Spring(0, 0, 140, 18);
  let mood: Mood = 'lepo', t = 0, nextBlink = 2.2, blink = 0, hop = -1, spin = -1, joy = 0, act = -1;
  const look = { x: 0, y: 0 };

  const owl = {
    root,
    look,
    setMood: (m: Mood) => {
      if (m === 'ilo' && mood !== 'ilo') hop = joy = 0;
      if (m !== mood) act = m === 'oikein' || m === 'vajaa' ? 0 : -1;
      mood = m;
    },
    /** Istuu oksalla: varpaat kaartuvat oksan yli ja pyrstö roikkuu takana. */
    perch() {
      for (const f of feet) f.rotation.set(0.42, 0, 0), (f.position.y = -0.02);
      tail.position.set(0, 0.06, -0.5);
      tail.rotation.x = 0.3;
    },
    /** Laskeutumisen painauma. */
    land: () => void (squash.v = -3.2),
    flap: (a: number) => void (flap.to = a),
    /** Pöllön kuuluisa temppu: pää pyörähtää ympäri. */
    spin: () => void (spin < 0 && mood !== 'uni' && (spin = 0)),
    /** Asennot suoraan perille (liikkeen vähennys). */
    settle() {
      nextBlink = 1e9;
      for (let i = 0; i < 150; i++) owl.step(1 / 60);
    },
    step(dt: number): boolean {
      t += dt;
      const uni = mood === 'uni', mietti = mood === 'mietti';
      yaw.to = uni ? 0.1 : mietti ? Math.sin(t * 1.7) * 0.36 : look.x * 0.62;
      pitch.to = uni ? 0.13 : mietti ? -0.12 : look.y * 0.24;
      roll.to = uni ? 0.1 : mietti ? Math.sin(t * 1.7) * -0.1 : look.x * -0.05;
      if (act >= 0) {
        act += dt;
        if (mood === 'oikein') pitch.to += act > 0.12 && act < 1.72 ? Math.sin((act - 0.12) * 3.927) ** 2 * 0.4 : 0; // kaksi nyökkäystä
        else {
          const k = clamp(act * 5) * clamp((3.4 - act) * 3);
          roll.to += 0.42 * k;
          yaw.to -= 0.2 * k;
        }
        if (act > 3.8) act = -1;
      }
      px.to = mietti ? Math.sin(t * 1.7 + 0.4) * 0.26 : look.x * 0.24;
      py.to = mietti ? -0.24 : look.y * 0.22;
      smile.to = hop >= 0 || (mood === 'ilo' && (joy += dt) < 2.6) ? 1 : 0; // ilosta silmät sirrilleen, sitten taas auki
      if (!uni && (nextBlink -= dt) < 0) (blink = 0.13), (nextBlink = 2.4 + Math.random() * 3.4);
      if (blink > 0) blink -= dt;
      lid.to = uni || blink > 0 ? 1 : 0;

      let spinA = 0;
      if (spin >= 0) {
        spin += dt / 1.05;
        const e = spin < 0.5 ? 4 * spin ** 3 : 1 - (-2 * spin + 2) ** 3 / 2;
        spinA = clamp(e) * Math.PI * 2;
        if (spin >= 1) (spin = -1), (spinA = 0);
      }
      let up = 0;
      if (hop >= 0) {
        hop += dt / 0.95;
        const h = clamp(hop) * 2, k = h % 1;
        up = hop < 1 ? Math.sin(k * Math.PI) * (h < 1 ? 0.4 : 0.18) : 0;
        flap.to = hop < 1 ? 1.15 + Math.sin(hop * 30) * 0.5 : 0;
        if (hop >= 1) (hop = -1), (flap.to = 0);
      }
      const breathe = Math.sin(t * (uni ? 1.5 : 2.1)) * (uni ? 0.02 : 0.01);
      const q = squash.step(dt);
      bod.position.y = up;
      bod.scale.set(1 - q * 0.45 - breathe * 0.4, 1 + q + breathe, 1 - q * 0.45 - breathe * 0.4);
      head.rotation.set(pitch.step(dt), yaw.step(dt) + spinA, roll.step(dt), 'YXZ');
      // kaula kiertyy aina lyhintä tietä, ettei vyötärö mene ruttuun pyörähdyksessä
      const turn = head.rotation.y;
      uHead.value.set(turn - Math.round(turn / (Math.PI * 2)) * Math.PI * 2, head.rotation.x, head.rotation.z);
      arms.rotation.y = yaw.x * 0.5;
      const L = clamp(lid.step(dt)), f = flap.step(dt), sm = clamp(smile.step(dt));
      px.step(dt);
      py.step(dt);
      for (const e of eyes) {
        e.ball.rotation.set(py.x - 0.06, px.x - e.s * 0.12, 0);
        // luomet kohtaavat: unessa alhaalla (alaspäin kaareva), ilossa ylhäällä (ylöspäin kaareva)
        const shut = Math.max(L, sm), meet = 0.5 - 1.2 * sm;
        e.up.rotation.x = -1.4 + shut * (1.4 + meet);
        e.low.rotation.x = 1.4 + shut * (meet - 1.4);
        e.up.visible = e.low.visible = shut > 0.01;
        e.arc.visible = shut > 0.6;
        e.g.scale.z = 0.66 - 0.12 * shut; // kiinni oleva silmä ei pullota
        for (const h of e.shine) h.visible = shut < 0.5;
      }
      wings[0].rotation.z = -f - breathe * 1.5;
      wings[1].rotation.z = f + breathe * 1.5;
      return blink > 0 || (!uni && L > 0.02) || hop >= 0 || spin >= 0 || act >= 0 || roll.moving || smile.moving || yaw.moving || pitch.moving || mietti || squash.moving;
    },
  };
  return owl;
}
export type OwlModel = ReturnType<typeof makeOwl>;
