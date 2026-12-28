// Automaattinen synkka käyttäjän omaan Google Driveen (piilotettu sovelluskansio, jonka näkee vain tämä sovellus).
// Sama Google-sovellus ja kirjautumistapa kuin Ratsussa. Kirjautuminen kestää tunnin; sen jälkeen yksi klikkaus jatkaa.
import { korjaaVanhat } from './aakkosetVanhat';
import { del, get, set } from 'idb-keyval';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { applySync, exportData, importData, onSave, syncSnapshot, uid, usedFiles } from './db';
import { fileAge, isImageUrl, localFileIds, putFile, readFiles } from './files';
import { changedFor, mergeSnaps, type Snap } from './syncMerge';

/** OAuth-asiakastunnus (julkinen, ei salaisuus). Tyhjä = synkkaa ei tarjota. */
export const GOOGLE_CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '';
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const FILE = 'pollo-sync.json.gz';

export interface SyncState {
  on: boolean; // tällä laitteella on otettu synkka käyttöön
  last?: number; // viimeisin onnistunut synkka
  error?: string;
  busy?: boolean;
  /** Montako kertaa synkka on peräkkäin epäonnistunut (muusta syystä kuin vanhentuneesta kirjautumisesta). */
  fails?: number;
  /** Google-tili, johon synkataan. Näytetään asetuksissa ja ohittaa tilin valinnan, kun kirjautuminen uusitaan. */
  account?: string;
}

function localStore<T>(key: string, initial: T) {
  let v: T = initial;
  try {
    const raw = localStorage.getItem(key);
    if (raw) v = JSON.parse(raw) as T;
  } catch {
    /* tyhjä */
  }
  const subs = new Set<() => void>();
  // toinen välilehti kirjautui, synkkasi tai katkaisi synkan
  addEventListener('storage', (e) => {
    if (e.key !== key) return;
    try {
      v = e.newValue ? (JSON.parse(e.newValue) as T) : initial;
    } catch {
      return;
    }
    subs.forEach((f) => f());
  });
  return {
    get: () => v,
    set(next: T | ((x: T) => T)) {
      v = typeof next === 'function' ? (next as (x: T) => T)(v) : next;
      try {
        // "kesken" on vain tämän välilehden tieto: tallennettuna se jäisi päälle, jos sovellus suljetaan kesken synkan
        localStorage.setItem(key, JSON.stringify(v, (k, x) => (k === 'busy' ? undefined : x)));
      } catch {
        /* täynnä */
      }
      subs.forEach((f) => f());
    },
    subscribe: (f: () => void) => (subs.add(f), () => void subs.delete(f)),
  };
}
export const syncState = localStore<SyncState>('pollo.sync', { on: false });
if (syncState.get().busy) syncState.set((s) => ({ ...s, busy: false })); // vanhan version jäljiltä
const token = localStore<{ t: string; exp: number } | null>('pollo.syncToken', null);
const validToken = () => {
  const x = token.get();
  return x && x.exp > Date.now() + 60_000 ? x.t : null;
};
export const canAutoSync = () => !!GOOGLE_CLIENT_ID && syncState.get().on && !!validToken() && navigator.onLine !== false;
/** Synkka on käytössä, mutta kirjautuminen on vanhentunut. */
export const needsLogin = () => !!GOOGLE_CLIENT_ID && syncState.get().on && !validToken();

// ---------------------------------------------- Google-kirjautuminen (Google Identity Services)

type TokenResp = { access_token?: string; expires_in?: number; error?: string };
let gis: Promise<void> | null = null;
function loadGis() {
  gis ??= new Promise<void>((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = () => res();
    s.onerror = () => {
      gis = null;
      rej(new Error('Googlen kirjautumista ei saatu ladattua. Tarkista verkkoyhteys.'));
    };
    document.head.appendChild(s);
  });
  return gis;
}

/** Avaa Googlen kirjautumisen (vaatii klikkauksen). */
async function signIn(): Promise<string> {
  await loadGis();
  return new Promise((res, rej) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const g = (window as any).google;
    const client = g.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPE,
      prompt: syncState.get().on ? '' : 'consent',
      login_hint: syncState.get().account || undefined,
      callback: (r: TokenResp) => {
        if (!r.access_token) return rej(new Error(r.error === 'access_denied' ? 'Kirjautuminen peruttiin.' : 'Kirjautuminen ei onnistunut.'));
        token.set({ t: r.access_token, exp: Date.now() + (r.expires_in ?? 3600) * 1000 });
        res(r.access_token);
      },
      error_callback: () => rej(new Error('Kirjautumisikkuna suljettiin.')),
    });
    client.requestAccessToken();
  });
}

// ---------------------------------------------- Drive

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Virhe, joka kertoo käyttäjälle, mitä tehdä. */
async function driveError(r: Response) {
  const why = await r.text().catch(() => '');
  if (why.includes('storageQuotaExceeded')) return new Error('Google Drive on täynnä. Vapauta tilaa Drivesta, niin synkka jatkuu. Tiedot ovat tallessa tällä laitteella.');
  if (r.status === 403 && /insufficient|PERMISSION_DENIED/i.test(why)) return new Error('Pöllö ei saanut lupaa Driveen. Katkaise synkka, ota se uudelleen käyttöön ja hyväksy Googlen kysymä lupa.');
  return new Error(r.status >= 500 || r.status === 429 ? 'Google Drive ei vastaa juuri nyt. Pöllö yrittää pian uudelleen.' : `Google Drive vastasi virheellä ${r.status}.`);
}
/** Kutsu Driveen. Ruuhka ja hetkellinen virhe yritetään uudelleen, jumiin jäänyt yhteys katkaistaan. */
async function drive(t: string, url: string, init: RequestInit = {}) {
  for (let i = 0; ; i++) {
    let r: Response;
    try {
      r = await fetch(url, { ...init, signal: AbortSignal.timeout(90_000), headers: { ...(init.headers ?? {}), Authorization: `Bearer ${t}` } });
    } catch (e) {
      // uutta tiedostoa ei lähetetä sokkona toiseen kertaan: ensimmäinen on voinut mennä perille
      if (i < 2 && init.method !== 'POST' && navigator.onLine) {
        await wait(1000 * 3 ** i);
        continue;
      }
      throw new Error((e as Error).name === 'TimeoutError' ? 'Yhteys Driveen on liian hidas juuri nyt. Pöllö yrittää pian uudelleen.' : 'Driveen ei saatu yhteyttä. Pöllö yrittää pian uudelleen.');
    }
    if (r.ok) return r;
    if (r.status === 401) {
      token.set(null);
      throw new Error('Kirjautuminen vanheni.');
    }
    const busy = r.status === 429 || r.status >= 500 || (r.status === 403 && /rateLimitExceeded/i.test(await r.clone().text().catch(() => '')));
    if (!busy || i >= 2) throw await driveError(r);
    await wait(1000 * 3 ** i + Math.random() * 500);
  }
}
const gz = (s: string) => new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
const gunzip = (b: Blob) => new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).text();

type CloudFile = { id: string; name?: string; md5Checksum?: string; createdTime?: string };
const API = 'https://www.googleapis.com/drive/v3/files';

/** Synkkatiedosto Drivessa. Niitä voi olla kaksi, jos kaksi laitetta aloitti yhtä aikaa: vanhin ensin. */
async function findFiles(t: string): Promise<CloudFile[]> {
  const q = encodeURIComponent(`name='${FILE}'`);
  const r = await drive(t, `${API}?spaces=appDataFolder&q=${q}&orderBy=createdTime&fields=files(id,md5Checksum)`);
  return ((await r.json()) as { files: CloudFile[] }).files;
}
const sign = (f: CloudFile[]) => f.map((x) => `${x.id}:${x.md5Checksum}`).join();

async function download(t: string, id: string): Promise<Snap> {
  const b = await (await drive(t, `${API}/${id}?alt=media`)).blob();
  let s: Snap;
  try {
    s = JSON.parse(await gunzip(b)) as Snap;
  } catch {
    throw new Error('Driven synkkatiedosto ei auennut. Mitään ei muutettu tällä laitteella.');
  }
  if (s.app !== 'pollo' || s.v !== 1) throw new Error('Driven synkkatiedosto on tuntematonta muotoa. Mitään ei muutettu.');
  return s;
}

async function upload(t: string, id: string | null, s: Snap, name = FILE): Promise<CloudFile> {
  const meta = id ? {} : { name, parents: ['appDataFolder'] };
  const body = new FormData();
  body.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
  body.append('file', await gz(JSON.stringify(s)), name);
  const url = id
    ? `https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=multipart&fields=id,md5Checksum`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,md5Checksum';
  return (await (await drive(t, url, { method: id ? 'PATCH' : 'POST', body })).json()) as CloudFile;
}

// ---------------------------------------------- aiemmat tilat: Driven tila talteen kerran päivässä ennen päivän ensimmäistä muutosta
const COPY = 'pollo-varmuus-';
const COPIES = 10;
export interface CloudCopy {
  id: string;
  at: number; // milloin tila on tallentunut
}
async function copies(t: string): Promise<CloudCopy[]> {
  const q = encodeURIComponent(`name contains '${COPY}'`);
  const r = await drive(t, `${API}?spaces=appDataFolder&q=${q}&fields=files(id,name)&pageSize=100`);
  return ((await r.json()) as { files: CloudFile[] }).files
    .filter((f) => f.name?.startsWith(COPY))
    .map((f) => ({ id: f.id, at: Number(f.name!.slice(COPY.length)) || 0 }))
    .sort((a, b) => b.at - a.at);
}
const dayOf = (at: number) => new Date(at).toDateString();
async function keepCopy(t: string, cloud: Snap) {
  const today = dayOf(Date.now());
  if ((await get('pollo.sync.copyDay')) === today) return;
  const have = await copies(t);
  // samasta päivästä riittää yksi, vaikka laitteita olisi monta
  if (!have.some((c) => dayOf(c.at) === dayOf(cloud.at))) {
    await upload(t, null, cloud, COPY + cloud.at);
    for (const c of have.slice(COPIES - 1)) await drive(t, `${API}/${c.id}`, { method: 'DELETE' });
  }
  await set('pollo.sync.copyDay', today);
}
const loggedIn = async () => validToken() ?? (await signIn());

/** Drivessa olevat aiemmat tilat, uusin ensin (klikkauksesta). */
export const listCopies = async () => copies(await loggedIn());
/** Palauttaa aiemman tilan. Sen jälkeen lisätyt sivut ja kortit jäävät, koska synkka tuo ne takaisin. Palauttaa funktion, joka kumoaa. */
export async function restoreCopy(id: string) {
  const s = await download(await loggedIn(), id);
  const was = await exportData();
  await importData(JSON.stringify({ app: 'pollo', version: 2, ...s.data }));
  return () => importData(was);
}

/** Poistaa kaiken, minkä Pöllö on tallentanut Driveen, ja katkaisee synkan. Tämän laitteen tiedot jäävät. */
export async function deleteCloud() {
  const t = await loggedIn();
  stopping = true; // ei uutta synkkaa kesken poiston: se veisi tiedot heti takaisin
  try {
    while (running) await running;
    for (;;) {
      const r = await drive(t, `${API}?spaces=appDataFolder&fields=files(id)&pageSize=1000`);
      const { files } = (await r.json()) as { files: CloudFile[] };
      if (!files.length) break;
      await pool(files, (f) => drive(t, `${API}/${f.id}`, { method: 'DELETE' }));
    }
    stopSync();
  } finally {
    stopping = false;
  }
}

/** Neljä kerrallaan. Yhden epäonnistuminen ei estä muita, ensimmäinen virhe kerrotaan lopuksi. */
async function pool<T>(list: Iterable<T>, f: (x: T) => Promise<unknown>) {
  const it = [...list];
  let err: unknown;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let x = it.shift(); x !== undefined; x = it.shift())
        try {
          await f(x);
        } catch (e) {
          err ??= e;
          if (!validToken()) return;
        }
    }),
  );
  if (err) throw err;
}

// Kuvat ovat omia tiedostojaan (pollo-file-<tunniste>). Ne eivät muutu, joten riittää siirtää puuttuvat.
const PRE = 'pollo-file-';
async function cloudFiles(t: string) {
  const out = new Map<string, string>();
  let page = '';
  do {
    const q = encodeURIComponent(`name contains '${PRE}'`);
    const r = await drive(t, `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=nextPageToken,files(id,name)&pageSize=1000${page && '&pageToken=' + encodeURIComponent(page)}`);
    const j = (await r.json()) as { files: { id: string; name: string }[]; nextPageToken?: string };
    for (const f of j.files) if (f.name.startsWith(PRE)) out.set(f.name.slice(PRE.length), f.id);
    page = j.nextPageToken ?? '';
  } while (page);
  return out;
}

/** Lähettää kuvat, jotka ovat vain täällä. */
async function sendFiles(t: string, used: Set<string>, cloud: Map<string, string>) {
  const local = (await localFileIds()).filter((id) => used.has(id) && !cloud.has(id));
  await pool(local, async (id) => {
    const body = new FormData();
    body.append('metadata', new Blob([JSON.stringify({ name: PRE + id, parents: ['appDataFolder'] })], { type: 'application/json' }));
    body.append('file', new Blob([(await readFiles([id]))[id]], { type: 'text/plain' }), PRE + id);
    await drive(t, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', { method: 'POST', body });
  });
}

/** Hakee puuttuvat kuvat. Kuva voi puuttua vielä Drivestakin, jos toinen laite ei ole saanut sitä lähetettyä. */
let missing = false;
let missingAt = 0;
async function getFiles(t: string, used: Set<string>, cloud: Map<string, string>) {
  const local = new Set(await localFileIds());
  const need = [...used].filter((id) => !local.has(id));
  missing = need.some((id) => !cloud.has(id));
  missingAt = Date.now();
  await pool(need.filter((id) => cloud.has(id)), async (id) => {
    const u = await (await drive(t, `${API}/${cloud.get(id)}?alt=media`)).text();
    if (isImageUrl(u)) await putFile(u, id);
  });
}

// ---------------------------------------------- synkka

let note: (t: string) => void = () => {};
/** Ilmoitukset käyttäjälle (sovellus kytkee tähän toastin). */
export const setSyncNote = (f: (t: string) => void) => void (note = f);
let running: Promise<void> | null = null;
let stopping = false;
/** Tällä laitteella voi olla jotain, mitä Drivessa ei ole. Käynnistyksessä ei tiedetä, joten kyllä. */
let dirty = true;
let again = false;
const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
/** Driven tiedosto, jonka sisältö on jo kokonaan tällä laitteella. */
const HEAD = 'pollo.sync.head';

/** Yksi kierros: Driven tila tänne, yhdistäminen ja tulos molempiin. */
async function round(t: string): Promise<number> {
  for (let i = 0; ; i++) {
    const files = await findFiles(t);
    // mikään ei ole muuttunut täällä eikä Drivessa: ei ladata mitään
    if (!dirty && files.length === 1 && files[0].md5Checksum && (await get(HEAD)) === sign(files)) {
      if (missing && Date.now() - missingAt > 10 * 60_000) await getFiles(t, usedFiles(), await cloudFiles(t));
      return 0;
    }
    const mine = syncSnapshot();
    dirty = false;
    const clouds = await Promise.all(files.map((f) => download(t, f.id)));
    const base = ((await get('pollo.sync.base')) as Record<string, number>) ?? {};
    let snap: Snap = { app: 'pollo', v: 1, at: Date.now(), ...mine };
    let conflicts = 0;
    for (const c of clouds) {
      const m = mergeSnaps(snap, c, base, Date.now(), uid);
      snap = m.snap;
      conflicts += m.conflicts;
    }
    const cloud = clouds[0];
    let head = files;
    // kuvat ensin, jotta toinen laite löytää ne heti sivun saatuaan. Kuvan virhe ei estä tekstien synkkaa.
    const used = usedFiles(snap.data);
    const images = await cloudFiles(t);
    let imageError: unknown;
    await sendFiles(t, used, images).catch((e) => (imageError = e));
    if (clouds.length !== 1 || !same(snap.data, cloud.data) || !same(snap.gone, cloud.gone)) {
      if (cloud) await keepCopy(t, cloud);
      // toinen laite ehti tallentaa sillä välin: yhdistetään ensin sen muutokset
      if (i < 3 && sign(await findFiles(t)) !== sign(files)) {
        dirty = true;
        continue;
      }
      head = [await upload(t, files[0]?.id ?? null, snap)];
      for (const f of files.slice(1)) await drive(t, `${API}/${f.id}`, { method: 'DELETE' });
    }
    // jos tällä laitteella muokattiin synkan aikana, mitään ei korvata nyt, vaan uusi kierros tulee heti perään
    const edited = syncSnapshot().data !== mine.data;
    if (edited) again = dirty = true;
    else if (changedFor(mine, snap) || !same(mine.stamps, snap.stamps) || !same(mine.gone, snap.gone)) applySync(snap);
    // Ristiriidan tunnistus: mikä versio sivusta on molemmilla. Jos Driven uudempi sivu jäi ottamatta, sen vanha aika säilyy,
    // muuten seuraava kierros korvaisi toisen laitteen tekstin huomaamatta.
    const own = edited ? new Set(mine.data.pages) : null;
    await set('pollo.sync.base', { ...(edited ? base : {}), ...Object.fromEntries(snap.data.pages.filter((p) => !own || own.has(p)).map((p) => [p.id, p.updated])) });
    await getFiles(t, used, images);
    // kuva, johon mikään ei ole viitannut kuukauteen, poistetaan Drivesta (laite, jolla se vielä on, lähettää sen uudelleen)
    for (const [id, did] of images) if (!used.has(id) && fileAge(id) > 30 * 864e5) await drive(t, `${API}/${did}`, { method: 'DELETE' });
    if (imageError) throw imageError;
    if (edited) await del(HEAD);
    else await set(HEAD, sign(head));
    return conflicts;
  }
}

/** Vain yksi välilehti synkkaa kerrallaan. Palauttaa false, jos toinen on jo työssä. */
async function alone(f: () => Promise<void>): Promise<boolean> {
  if (!navigator.locks) return f().then(() => true);
  return navigator.locks.request('pollo.sync', { ifAvailable: true }, async (l) => (l ? (await f(), true) : false));
}

/** Yhdistää tämän laitteen ja Driven tilan ja tallentaa tuloksen molempiin. `interactive`: saa avata kirjautumisen (vain klikkauksesta). */
export function syncNow(interactive = false): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  if (stopping) return Promise.resolve();
  running = (async () => {
    syncState.set((s) => ({ ...s, busy: true, error: undefined }));
    try {
      const mine = await alone(async () => {
        const t = validToken() ?? (interactive ? await signIn() : null);
        if (!t) throw new Error('Kirjautuminen vanheni.');
        const conflicts = await round(t);
        const account = syncState.get().account ?? (await whoAmI(t)) ?? '';
        syncState.set({ on: true, last: Date.now(), account });
        void korjaaVanhat(); // vasta nyt, ettei korjaus syrjäytä toisen laitteen uudempaa tekstiä
        if (conflicts) note(`${conflicts === 1 ? 'Sivu oli' : `${conflicts} sivua oli`} muuttunut kahdella laitteella. Uudempi jäi voimaan, vanhempi on sivun versiohistoriassa.`);
      });
      if (!mine) {
        syncState.set((s) => ({ ...s, busy: false }));
        later(20_000);
      }
    } catch (e) {
      dirty = true;
      const error = !navigator.onLine ? 'Ei verkkoyhteyttä. Synkka jatkuu, kun verkko palaa.' : e instanceof Error ? e.message : String(e);
      const fails = needsLogin() || !navigator.onLine ? 0 : (syncState.get().fails ?? 0) + 1;
      syncState.set((s) => ({ ...s, busy: false, error, fails }));
      if (fails) later(Math.min(30_000 * 2 ** (fails - 1), 5 * 60_000));
    } finally {
      running = null;
    }
    if (again) {
      again = false;
      if (canAutoSync()) void syncNow();
    }
  })();
  return running;
}

/** Tilin osoite näytettäväksi. Tallentuu vain tähän selaimeen. Jos sitä ei saa, synkka toimii silti. */
async function whoAmI(t: string): Promise<string | undefined> {
  try {
    const r = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', { headers: { Authorization: `Bearer ${t}` } });
    return r.ok ? ((await r.json()) as { user?: { emailAddress?: string } }).user?.emailAddress : undefined;
  } catch {
    return undefined;
  }
}

let timer = 0;
/** Synkka hetken päästä. Uusi pyyntö siirtää edellistä. */
function later(ms: number) {
  clearTimeout(timer);
  timer = window.setTimeout(() => canAutoSync() && void syncNow(), ms);
}

/** Ota käyttöön (klikkauksesta). */
export const startSync = () => syncNow(true);

/** Katkaise synkka tällä laitteella. Driven kopio jää. */
export function stopSync() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const t = token.get()?.t, g = (window as any).google;
  if (t && g) g.accounts.oauth2.revoke(t, () => {});
  token.set(null);
  syncState.set({ on: false });
  dirty = true;
  void del(HEAD);
}

/** Käynnistää automaattisen synkan: heti, pian muutosten jälkeen, kun sovellus tulee näkyviin tai jää taustalle, ja minuutin välein. */
export function startAutoSync() {
  if (!GOOGLE_CLIENT_ID) return;
  onSave(() => {
    dirty = true;
    later(8000);
  });
  const old = (ms: number) => Date.now() - (syncState.get().last ?? 0) > ms;
  document.addEventListener('visibilitychange', () => {
    if (!canAutoSync()) return;
    if (document.visibilityState === 'hidden' ? dirty : old(10_000)) void syncNow();
  });
  // toisen laitteen muutokset: yksi pieni kysely, tiedot ladataan vain, kun ne ovat muuttuneet
  setInterval(() => document.visibilityState === 'visible' && canAutoSync() && !syncState.get().fails && old(50_000) && void syncNow(), 60_000);
  addEventListener('online', () => later(3000)); // verkon palattua heti, ettei muutos jää odottamaan
  if (canAutoSync()) void syncNow();
}

/** Synkan tila Reactille. Päivittyy myös minuutin välein, koska kirjautuminen vanhenee ajan myötä. */
export function useSync() {
  const s = useSyncExternalStore(syncState.subscribe, syncState.get);
  const [, tick] = useState(0);
  useEffect(() => {
    const i = setInterval(() => tick((x) => x + 1), 60_000);
    return () => clearInterval(i);
  }, []);
  return { ...s, needsLogin: needsLogin() };
}
