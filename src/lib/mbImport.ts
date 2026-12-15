// Mathbook-vihkojen tuonti: jokaisesta .mathbook-tiedostosta tulee laskuvihkosivu. Kansiosta tuotaessa
// alikansioista tulee moduulin kansiot. Sama vihko ei tule kahdesti, joten tuonnin voi tehdä uudelleen.
import { addFolder, addPage, foldersOf, getData, natCmp } from './db';
import { readDoc } from './vihko';

const OK = /\.(mathbook|laskuvihko|json)$/i;
const base = (n: string) => n.replace(/\.[^.]+$/, '');

export async function importMathbook(files: File[], moduleId: string, folderId?: string) {
  let added = 0;
  let same = 0;
  let bad = 0;
  const list = files.filter((f) => OK.test(f.name)).sort((a, b) => natCmp(a.webkitRelativePath || a.name, b.webkitRelativePath || b.name));
  for (const f of list) {
    const body = await f.text();
    const doc = readDoc(body.trimStart());
    if (!doc) {
      bad++;
      continue;
    }
    const d = getData();
    if (d.pages.some((p) => p.moduleId === moduleId && !p.deleted && p.body === body.trimStart())) {
      same++;
      continue;
    }
    // "Mathbook/Tehtävät/3.14.mathbook" → kansio "Tehtävät" (valitun kansion nimi itse ohitetaan)
    let fid = folderId;
    const dirs = (f.webkitRelativePath || '').split('/').slice(1, -1);
    if (!fid && dirs.length) {
      const name = dirs.join(' / ');
      fid = foldersOf(d, moduleId).find((x) => x.name.toLowerCase() === name.toLowerCase())?.id ?? addFolder(moduleId, name).id;
    }
    const t = f.lastModified || Date.now();
    addPage({ moduleId, folderId: fid, type: 'laskuvihko', title: typeof doc.title === 'string' && doc.title.trim() ? '' : base(f.name), body: body.trimStart(), created: t, updated: t });
    added++;
  }
  return { added, same, bad: bad + files.length - list.length };
}

/** "3.14" → "3.15", "214" → "215", "3.14a" → "3.14b". Ilman numeroa tyhjä. */
export function nextName(t: string) {
  const s = t.trim();
  const l = /^(.*\d\s?)([a-y])$/i.exec(s);
  if (l) return l[1] + String.fromCharCode(l[2].charCodeAt(0) + 1);
  const n = /^(.*?)(\d+)(\D*)$/.exec(s);
  if (!n) return '';
  const v = String(Number(n[2]) + 1).padStart(n[2].length, '0');
  return n[1] + v;
}
