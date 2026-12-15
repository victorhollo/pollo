// Asennettava sovellus ja toiminta ilman verkkoa: service worker, päivitysilmoitus ja asennusnappi.
// Service worker on vain julkaisuversiossa (dist/sw.js tehdään vite.config.ts:ssä).
import { useSyncExternalStore } from 'react';
import { settle } from './db';

declare const __BUILD__: string;
/** Julkaisupäivä (vvvv-kk-pp). */
export const BUILD = import.meta.env.PROD && typeof __BUILD__ === 'string' ? __BUILD__ : '';

type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
export type PwaState = {
  /** Service worker on käytössä (julkaisuversio, https). */
  sw: boolean;
  /** Uusi versio on ladattu ja odottaa päivitystä. */
  waiting: boolean;
  /** Selain tarjoaa asennusikkunan (Chrome, Edge, Android). */
  canInstall: boolean;
  /** Avattu asennettuna sovelluksena. */
  installed: boolean;
};

const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
let state: PwaState = { sw: false, waiting: false, canInstall: false, installed: standalone() };
const subs = new Set<() => void>();
const patch = (p: Partial<PwaState>) => {
  state = { ...state, ...p };
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f));
export const usePwa = () => useSyncExternalStore(subscribe, () => state);

// Selain kertoo asennusmahdollisuudesta milloin tahansa sivun latauksen jälkeen. Oma minipalkkinsa saa näkyä (ei preventDefault).
let installEvt: InstallEvent | null = null;
addEventListener('beforeinstallprompt', (e) => {
  installEvt = e as InstallEvent;
  patch({ canInstall: true });
});
addEventListener('appinstalled', () => {
  installEvt = null;
  patch({ canInstall: false, installed: true });
});

/** Avaa selaimen asennusikkunan. Palauttaa true, jos sovellus asennettiin. */
export async function install() {
  const e = installEvt;
  if (!e) return false;
  installEvt = null;
  patch({ canInstall: false });
  await e.prompt();
  return (await e.userChoice).outcome === 'accepted';
}

let reg: ServiceWorkerRegistration | undefined;
let updating = false;

/** Rekisteröi service workerin ja kertoo päivityksistä. Kutsutaan kerran, kun äppi on käynnistynyt. */
export function startPwa(on: { update: () => void; elsewhere: () => void }) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  let controlled = !!sw.controller;
  sw.addEventListener('controllerchange', () => {
    if (!controlled) return void (controlled = true); // ensimmäinen asennus: ei uutta versiota
    patch({ waiting: false });
    if (updating) location.reload();
    else on.elsewhere(); // päivitys tehtiin toisessa välilehdessä
  });
  const found = () => {
    if (state.waiting || !sw.controller) return;
    patch({ waiting: true });
    on.update();
  };
  const go = async () => {
    reg = await sw.register('./sw.js', { scope: './' }).catch(() => undefined);
    if (!reg) return;
    patch({ sw: true });
    const watch = (w: ServiceWorker | null) => w?.addEventListener('statechange', () => w.state === 'installed' && found());
    if (reg.waiting) found();
    watch(reg.installing);
    reg.addEventListener('updatefound', () => watch(reg!.installing));
    // pitkään auki olleessa äpissä päivitykset tarkistetaan, kun se tulee taas näkyviin (enintään kerran puolessa tunnissa)
    let checked = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || Date.now() - checked < 30 * 60_000) return;
      checked = Date.now();
      void reg!.update().catch(() => {});
    });
    // loput tiedostot talteen hetken päästä, ellei laitteen datansäästö ole päällä
    if (!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) setTimeout(() => void warm(), 4000);
  };
  if (document.readyState === 'complete') void go();
  else addEventListener('load', () => void go(), { once: true });
}

/** Hakee taustalla kaikki tiedostot, joita tarvitaan ilman verkkoa. */
export async function warm() {
  (await navigator.serviceWorker?.ready)?.active?.postMessage({ type: 'warm' });
}

/** Montako tiedostoa on jo talteen ilman verkkoa käyttöä varten. */
export async function offlineStatus(): Promise<{ ready: number; total: number } | null> {
  const w = reg?.active;
  if (!w) return null;
  return new Promise((res) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = (e) => res(e.data);
    w.postMessage({ type: 'status' }, [ch.port2]);
    setTimeout(() => res(null), 3000);
  });
}

/** Ottaa uuden version käyttöön: tallentaa kesken olevat muokkaukset ja lataa sivun uudelleen. */
export async function applyUpdate() {
  const w = reg?.waiting;
  if (!w) return;
  updating = true;
  await settle();
  w.postMessage({ type: 'skip' });
  setTimeout(() => location.reload(), 4000); // varalla, jos vaihtoilmoitus ei tule
}

/** Lataa sivun uudelleen, kun kaikki on tallennettu. */
export async function reloadSafely() {
  await settle();
  location.reload();
}

/** Tarkistaa heti, onko uutta versiota. */
export async function checkUpdate(): Promise<'uusi' | 'ei' | 'virhe'> {
  if (!reg) return 'virhe';
  try {
    await reg.update();
  } catch {
    return 'virhe';
  }
  return reg.installing || reg.waiting ? 'uusi' : 'ei';
}
