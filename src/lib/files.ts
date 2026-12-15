// Muistiinpanojen kuvat. Kuva on oma tiedostonsa (selaimen tietokannassa ja Drivessa), sivulla on vain viittaus
// data-file="tunniste". Näin versiohistoria ja synkattava tila pysyvät kevyinä. Kuvaa ei muuteta tallennuksen jälkeen.
import { delMany, getMany, keys, set, setMany } from 'idb-keyval';

const K = (id: string) => `pollo.file.${id}`;
const ID = /^[a-z0-9]{8,30}$/;
const URL_OK = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const cache = new Map<string, string>();
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

/** Ilmoitus, kun kuvia tuli saataville (näkymät päivittävät itsensä). */
export const onFiles = (f: () => void) => (subs.add(f), () => void subs.delete(f));
export const fileUrl = (id: string) => cache.get(id);
export const isImageUrl = (u: unknown): u is string => typeof u === 'string' && URL_OK.test(u);

/** Tunnisteen alussa on luontiaika, jotta siivous voi jättää tuoreet kuvat rauhaan. */
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
export const fileAge = (id: string, now = Date.now()) => now - (parseInt(id.slice(0, 8), 36) || 0);

/** Viitatut kuvat HTML:ssä tai JSON-tekstissä. */
export const filesIn = (s: string) =>
  [...new Set([...s.matchAll(/data-file=\\?"([a-z0-9]+)|\\?"pf\\?"\s*:\s*\\?"([a-z0-9]+)/g)].map((m) => m[1] ?? m[2]))].filter((x) => ID.test(x));

export async function loadFiles(ids: string[]) {
  const miss = ids.filter((id) => !cache.has(id) && ID.test(id));
  if (!miss.length) return;
  const vals = await getMany(miss.map(K));
  let n = 0;
  miss.forEach((id, i) => isImageUrl(vals[i]) && (cache.set(id, vals[i]), n++));
  if (n) emit();
}

export async function putFile(url: string, id = newId()) {
  if (!ID.test(id) || !isImageUrl(url)) throw new Error('Kuva on tuntematonta muotoa.');
  await set(K(id), url);
  cache.set(id, url);
  emit();
  return id;
}

export async function putFiles(files: Record<string, unknown>) {
  const ok = Object.entries(files).filter(([id, u]) => ID.test(id) && isImageUrl(u)) as [string, string][];
  if (!ok.length) return;
  await setMany(ok.map(([id, u]) => [K(id), u]));
  ok.forEach(([id, u]) => cache.set(id, u));
  emit();
}

export async function localFileIds() {
  return (await keys()).map(String).filter((k) => k.startsWith('pollo.file.')).map((k) => k.slice(11));
}

export async function readFiles(ids: string[]): Promise<Record<string, string>> {
  await loadFiles(ids);
  return Object.fromEntries(ids.flatMap((id) => (cache.has(id) ? [[id, cache.get(id)!]] : [])));
}

/** Poistaa tältä laitteelta kuvat, joihin mikään sivu tai versio ei enää viittaa (ei tuoreita). */
export async function dropUnused(used: Set<string>, minAge = 864e5) {
  const old = (await localFileIds()).filter((id) => !used.has(id) && fileAge(id) > minAge);
  if (!old.length) return;
  await delMany(old.map(K));
  old.forEach((id) => cache.delete(id));
}

/** Kuvatiedosto tallennettavaksi: pienennetään enintään 1600 px:iin. */
export async function shrink(f: Blob): Promise<string> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type)) throw new Error('Vain kuvat (PNG, JPG, WebP, GIF) käyvät.');
  const asUrl = () =>
    new Promise<string>((ok, no) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result));
      r.onerror = () => no(r.error);
      r.readAsDataURL(f);
    });
  const bmp = await createImageBitmap(f);
  const s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  if (s === 1 && f.size < 400_000) return asUrl();
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  const g = c.getContext('2d')!;
  g.drawImage(bmp, 0, 0, c.width, c.height);
  if (f.type === 'image/png') {
    const png = c.toDataURL('image/png');
    if (png.length < 700_000) return png;
  }
  g.globalCompositeOperation = 'destination-over';
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}

/** Kuva ladattuna. Ei img.decode(): Chrome hylkää sillä SVG-kuvia joskus turhaan ("cannot be decoded"). */
export const loadImg = (src: string) =>
  new Promise<HTMLImageElement>((ok, fail) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => fail(new Error('Kuvaa ei saatu auki.'));
    i.src = src;
  });
