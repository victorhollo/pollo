// Automaattinen synkka käyttäjän omaan Google Driveen (piilotettu sovelluskansio, jonka näkee vain tämä sovellus).
// Sama Google-sovellus ja kirjautumistapa kuin Ratsussa. Kirjautuminen kestää tunnin; sen jälkeen yksi klikkaus jatkaa.
import { get, set } from 'idb-keyval';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { applySync, onSave, syncSnapshot, uid, usedFiles } from './db';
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
  return {
    get: () => v,
    set(next: T | ((x: T) => T)) {
      v = typeof next === 'function' ? (next as (x: T) => T)(v) : next;
      try {
        localStorage.setItem(key, JSON.stringify(v));
      } catch {
        /* täynnä */
      }
      subs.forEach((f) => f());
    },
    subscribe: (f: () => void) => (subs.add(f), () => void subs.delete(f)),
  };
}
export const syncState = localStore<SyncState>('pollo.sync', { on: false });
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

async function drive(t: string, url: string, init: RequestInit = {}) {
  const r = await fetch(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${t}` } });
  if (r.status === 401) {
    token.set(null);
    throw new Error('Kirjautuminen vanheni.');
  }
  if (!r.ok) throw new Error(`Google Drive vastasi virheellä ${r.status}.`);
  return r;
}
const gz = (s: string) => new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
const gunzip = (b: Blob) => new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).text();

async function findFile(t: string): Promise<string | null> {
  const q = encodeURIComponent(`name='${FILE}'`);
  const r = await drive(t, `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id)`);
  return ((await r.json()) as { files: { id: string }[] }).files[0]?.id ?? null;
}

async function download(t: string, id: string): Promise<Snap | null> {
  const r = await drive(t, `https://www.googleapis.com/drive/v3/files/${id}?alt=media`);
  const s = JSON.parse(await gunzip(await r.blob())) as Snap;
  if (s.app !== 'pollo' || s.v !== 1) throw new Error('Driven synkkatiedosto on tuntematonta muotoa. Mitään ei muutettu.');
  return s;
}

async function upload(t: string, id: string | null, s: Snap) {
  const meta = id ? {} : { name: FILE, parents: ['appDataFolder'] };
  const body = new FormData();
  body.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
  body.append('file', await gz(JSON.stringify(s)), FILE);
  const url = id
    ? `https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=multipart`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
  await drive(t, url, { method: id ? 'PATCH' : 'POST', body });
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

async function syncFiles(t: string, used: Set<string>) {
  const cloud = await cloudFiles(t);
  const local = new Set(await localFileIds());
  for (const id of used) {
    if (local.has(id) && !cloud.has(id)) {
      const body = new FormData();
      body.append('metadata', new Blob([JSON.stringify({ name: PRE + id, parents: ['appDataFolder'] })], { type: 'application/json' }));
      body.append('file', new Blob([(await readFiles([id]))[id]], { type: 'text/plain' }), PRE + id);
      await drive(t, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', { method: 'POST', body });
    } else if (!local.has(id) && cloud.has(id)) {
      const r = await drive(t, `https://www.googleapis.com/drive/v3/files/${cloud.get(id)}?alt=media`);
      const u = await r.text();
      if (isImageUrl(u)) await putFile(u, id);
    }
  }
  // kuva, johon mikään ei ole viitannut kuukauteen, poistetaan Drivesta (laite, jolla se vielä on, lähettää sen uudelleen)
  for (const [id, did] of cloud) if (!used.has(id) && fileAge(id) > 30 * 864e5) await drive(t, `https://www.googleapis.com/drive/v3/files/${did}`, { method: 'DELETE' });
}

// ---------------------------------------------- synkka

let note: (t: string) => void = () => {};
/** Ilmoitukset käyttäjälle (sovellus kytkee tähän toastin). */
export const setSyncNote = (f: (t: string) => void) => void (note = f);
let running: Promise<void> | null = null;
let dirty = false;
let again = false;
const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);

/** Yhdistää tämän laitteen ja Driven tilan ja tallentaa tuloksen molempiin. `interactive`: saa avata kirjautumisen (vain klikkauksesta). */
export function syncNow(interactive = false): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    syncState.set((s) => ({ ...s, busy: true, error: undefined }));
    try {
      const t = validToken() ?? (interactive ? await signIn() : null);
      if (!t) throw new Error('Kirjautuminen vanheni.');
      const mine = syncSnapshot();
      dirty = false;
      const id = await findFile(t);
      const cloud = id ? await download(t, id) : null;
      const base = ((await get('pollo.sync.base')) as Record<string, number>) ?? {};
      const { snap, conflicts } = cloud
        ? mergeSnaps(mine, cloud, base, Date.now(), uid)
        : { snap: { app: 'pollo' as const, v: 1 as const, at: Date.now(), ...mine }, conflicts: 0 };
      if (!cloud || !same(snap.data, cloud.data) || !same(snap.gone, cloud.gone)) await upload(t, id, snap);
      if (syncSnapshot().data !== mine.data) {
        // tällä laitteella muokattiin synkan aikana: uusi kierros heti perään, mitään ei korvata nyt
        again = true;
      } else if (changedFor(mine, snap) || !same(mine.stamps, snap.stamps) || !same(mine.gone, snap.gone)) applySync(snap);
      await syncFiles(t, usedFiles(snap.data));
      await set('pollo.sync.base', Object.fromEntries(snap.data.pages.map((p) => [p.id, p.updated])));
      syncState.set({ on: true, last: Date.now() });
      if (conflicts) note(`${conflicts === 1 ? 'Sivu oli' : `${conflicts} sivua oli`} muuttunut kahdella laitteella. Uudempi jäi voimaan, vanhempi on sivun versiohistoriassa.`);
    } catch (e) {
      dirty = true;
      const error = !navigator.onLine ? 'Ei verkkoyhteyttä. Synkka jatkuu, kun verkko palaa.' : e instanceof Error ? e.message : String(e);
      syncState.set((s) => ({ ...s, busy: false, error }));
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

/** Ota käyttöön (klikkauksesta). */
export const startSync = () => syncNow(true);

/** Katkaise synkka tällä laitteella. Driven kopio jää. */
export function stopSync() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const t = token.get()?.t, g = (window as any).google;
  if (t && g) g.accounts.oauth2.revoke(t, () => {});
  token.set(null);
  syncState.set({ on: false });
}

/** Käynnistää automaattisen synkan: heti, pian muutosten jälkeen, kun sovellus tulee näkyviin tai jää taustalle, ja 5 min välein. */
export function startAutoSync() {
  if (!GOOGLE_CLIENT_ID) return;
  let timer = 0;
  const soon = (ms: number) => {
    clearTimeout(timer);
    timer = window.setTimeout(() => canAutoSync() && void syncNow(), ms);
  };
  onSave(() => {
    dirty = true;
    soon(15_000);
  });
  document.addEventListener('visibilitychange', () => {
    if (!canAutoSync()) return;
    if (document.visibilityState === 'hidden' ? dirty : Date.now() - (syncState.get().last ?? 0) > 60_000) void syncNow();
  });
  setInterval(() => document.visibilityState === 'visible' && canAutoSync() && void syncNow(), 5 * 60_000);
  addEventListener('online', () => soon(3000)); // verkon palattua heti, ettei muutos jää odottamaan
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
