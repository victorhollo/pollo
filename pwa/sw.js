// Pöllön service worker: sovellus aukeaa ja toimii ilman verkkoa.
// vite.config.ts täyttää listat ja version julkaisuversiota tehdessä (dist/sw.js).
// Tiedot (muistiinpanot, kortit) ovat selaimen muistissa eivätkä kulje tämän kautta.
const VERSION = '__VERSION__';
const SHELL = __SHELL__; // tarvitaan heti: sivu, pääskripti, tyylit, fontit
const WARM = __WARM__; // loput (editori, kartta, PDF…) haetaan taustalla
const CACHE = 'pollo-' + VERSION;
const META = 'pollo-meta';
const BASE = new URL('./', self.location).href;
const abs = (u) => new URL(u, BASE).href;
const hashed = (u) => u.startsWith('assets/'); // nimessä sisällön tiiviste: sama nimi = sama sisältö

/** Hakee tiedostot välimuistiin. Tiivisteelliset otetaan edellisestä versiosta, jos ne ovat jo siellä. */
async function fill(list, strict) {
  const c = await caches.open(CACHE);
  const have = new Set((await c.keys()).map((r) => r.url));
  const todo = list.filter((u) => !have.has(abs(u)));
  const one = async (u) => {
    const url = abs(u);
    const old = hashed(u) && (await caches.match(url));
    const res = old || (await fetch(url, { cache: 'no-cache' }));
    if (!res.ok) throw new Error(u + ' ' + res.status);
    await c.put(url, res);
  };
  if (strict) return Promise.all(todo.map(one));
  // taustalla neljä kerrallaan; epäonnistuneet yritetään seuraavalla avauksella
  for (let i = 0; i < todo.length; i += 4) await Promise.allSettled(todo.slice(i, i + 4).map(one));
}

self.addEventListener('install', (e) => e.waitUntil(fill(SHELL, true)));

self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      // edellinen versio jää talteen, jotta jo auki olevat välilehdet saavat vielä vanhat tiedostonsa
      const meta = await caches.open(META);
      const prev = await (await meta.match('current'))?.text();
      if (prev !== CACHE) await meta.put('current', new Response(CACHE));
      const keepName = new Set([CACHE, META, prev !== CACHE ? prev : undefined]);
      for (const n of await caches.keys()) if (n.startsWith('pollo-') && !keepName.has(n)) await caches.delete(n);
      await self.clients.claim();
    })(),
  ),
);

self.addEventListener('message', (e) => {
  const t = e.data && e.data.type;
  if (t === 'skip') self.skipWaiting();
  else if (t === 'warm') e.waitUntil(fill(WARM, false));
  else if (t === 'status')
    e.waitUntil(
      (async () => {
        const c = await caches.open(CACHE);
        const have = new Set((await c.keys()).map((r) => r.url));
        const all = [...SHELL, ...WARM];
        e.ports[0]?.postMessage({ version: VERSION, ready: all.filter((u) => have.has(abs(u))).length, total: all.length });
      })(),
    );
});

async function page(req) {
  const hit = await (await caches.open(CACHE)).match(BASE);
  if (hit) return hit;
  try {
    return await fetch(req);
  } catch (err) {
    return (await caches.match(BASE)) || Promise.reject(err);
  }
}

async function file(req) {
  const c = await caches.open(CACHE);
  const hit = (await c.match(req)) || (await caches.match(req));
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.type === 'basic') await c.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(BASE) || req.headers.has('range')) return;
  const rel = new URL(req.url).pathname.slice(new URL(BASE).pathname.length);
  if (rel === 'sw.js') return;
  if (req.mode === 'navigate') {
    if (rel === '' || rel === 'index.html') e.respondWith(page(req));
    return; // muut sivut suoraan verkosta
  }
  e.respondWith(file(req));
});
