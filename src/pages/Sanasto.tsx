// Uusi sanasto: sanalista liittämällä tai kuvista → kappale kerrallaan omaksi sivuksi sanakortteineen.
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from '../App';
import { canSee, loadAi, PROVIDERS } from '../lib/ai';
import { addCards, addPage, inJakso, jaksoLabel, useData } from '../lib/db';
import { shrink } from '../lib/files';
import { pastedMd } from '../lib/note';
import { go, href } from '../lib/router';
import { markDups, onlyTables, parseWords, readWords, wordTable } from '../lib/sanasto';
import { plural } from '../lib/stats';
import { Ikoni } from '../components/Ikoni';

const LANG = /^(EN|RU|SA|RA|ES|IT|VE|JA|KI|PO|LA|B[123]|S2)/i;

// kirjanmerkistä tultaessa moduuli ei ole tiedossa: ehdotetaan viimeksi käytettyä
const LAST = 'pollo.sanasto.moduuli';
const lastMod = () => {
  try {
    return localStorage.getItem(LAST);
  } catch {
    return null;
  }
};

export function SanastoPage({ moduleId, words }: { moduleId?: string; /** kirjanmerkin tuomat sanat */ words?: string }) {
  const d = useData()!;
  const isLang = (id: string) => LANG.test(d.subjects.find((s) => s.id === id)?.code ?? '');
  // kielten moduulit ensin, niistä tämän jakson ensimmäisenä
  const mods = [...d.modules].sort((a, b) => {
    const r = (m: typeof a) => (isLang(m.subjectId) ? 0 : 2) + (inJakso(m, d.settings.current) ? 0 : 1);
    return r(a) - r(b) || a.code.localeCompare(b.code, 'fi');
  });
  const [mod, setMod] = useState(moduleId ?? mods.find((m) => m.id === lastMod())?.id ?? mods[0]?.id ?? '');
  const [name, setName] = useState('');
  const [text, setText] = useState(words ?? '');
  const [swap, setSwap] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const see = canSee();

  const { chapters, skipped } = useMemo(() => parseWords(text, swap), [text, swap]);
  const marked = useMemo(() => markDups(chapters, d, mod), [chapters, d, mod]);
  const fresh = marked.reduce((n, c) => n + c.words.filter((w) => !w.dup).length, 0);
  const dups = marked.reduce((n, c) => n + c.words.filter((w) => w.dup).length, 0);
  const titleOf = (t: string, i: number) => t || (i === 0 && name.trim()) || (marked.length > 1 ? `Sanasto ${i + 1}` : 'Sanasto');

  const read = async (files: File[]) => {
    const pics = files.filter((f) => f.type.startsWith('image/'));
    if (!pics.length || busy) return;
    if (!see) return setErr('Kuvien lukeminen tarvitsee tekoälyavaimen. Lisää se asetuksissa tai liitä sanat tekstinä.');
    setErr('');
    const ac = (abort.current = new AbortController());
    let i = 0;
    try {
      for (; i < pics.length; i++) {
        setBusy(`Tekoäly lukee sanoja… kuva ${i + 1}/${pics.length}`);
        const got = await readWords(await shrink(pics[i]), ac.signal);
        // jokainen kuva talteen heti: virhe seuraavassa ei hukkaa luettuja
        if (got) setText((t) => (t.trim() ? t.trim() + '\n' : '') + got);
        else setErr(`Kuvasta ${i + 1} ei löytynyt sanastoa.`);
      }
    } catch (e) {
      if (!ac.signal.aborted) setErr(`Kuva ${i + 1}/${pics.length} jäi lukematta: ${(e as Error).message}`);
    } finally {
      abort.current = null;
      setBusy('');
    }
  };
  const readRef = useRef(read);
  readRef.current = read;
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const c = e.clipboardData;
      if (!c || c.getData('text/plain').trim()) return;
      const files = [...c.items].filter((x) => x.kind === 'file').map((x) => x.getAsFile()).filter((f): f is File => !!f);
      if (!files.length) return;
      e.preventDefault();
      void readRef.current(files);
    };
    addEventListener('paste', onPaste);
    return () => removeEventListener('paste', onPaste);
  }, []);

  const save = () => {
    let first = '';
    let n = 0;
    marked.forEach((c, i) => {
      const words = c.words.filter((w) => !w.dup);
      if (!words.length) return;
      const title = titleOf(c.title, i);
      // sama kappale uudestaan: sanat lisätään vanhalle sivulle, sen tekstiin ei kosketa
      const old = d.pages.find((p) => !p.deleted && p.moduleId === mod && p.type === 'muistiinpano' && p.title.trim().toLowerCase() === title.toLowerCase());
      const p = old ?? addPage({ moduleId: mod, type: 'muistiinpano', title, body: wordTable(words) });
      n += addCards(words.map((w) => ({ pageId: p.id, front: w.front, back: w.back, kind: 'sana' as const })));
      first ||= p.id;
    });
    if (!first) return;
    try {
      localStorage.setItem(LAST, mod);
    } catch {
      /* ei haittaa */
    }
    toast(`${plural(n, 'sana', 'sanaa')} lisätty kertaukseen.`);
    go(`sivu/${first}/kortit`);
  };

  return (
    <>
      <a className="crumb" href={href(moduleId ? `moduuli/${moduleId}` : 'kortit')}><Ikoni n="vasen" s={16} /> Takaisin</a>
      <h1>
        Uusi sanasto. <span className="g">Kappaleen sanat korteiksi.</span>
      </h1>
      <div className="hero nm gap24">
        <div className="card stack">
          <label className="field">
            <span>Sanat</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onPaste={(e) => {
                const html = e.clipboardData.getData('text/html');
                if (!/<(table|li|h[1-6])\b/i.test(html)) return;
                const md = onlyTables(pastedMd(html));
                if (!parseWords(md).chapters.length) return; // muotoilusta ei apua: tavallinen liitos
                e.preventDefault();
                const el = e.currentTarget;
                setText(el.value.slice(0, el.selectionStart) + md + el.value.slice(el.selectionEnd));
              }}
              style={{ minHeight: 300 }}
              placeholder={'Kpl 1\nen miljö = ympäristö\natt skydda = suojella\n\nKpl 2\nett samhälle = yhteiskunta'}
            />
          </label>
          <div className="small muted">
            Yksi sana riville, väliin = tai viiva. Rivi ”Kpl 2” aloittaa uuden kappaleen. Helpoin tapa Studeosta: <a href={href('kirjanmerkki')}>Pöllö-kirjanmerkki</a> tuo sanat yhdellä painalluksella. Myös kopioitu taulukko ja Quizletin lista käyvät.
          </div>
          <input ref={fileRef} type="file" multiple hidden accept="image/*" onChange={(e) => (void read([...(e.target.files ?? [])]), (e.target.value = ''))} />
          {busy ? (
            <div className="progress">
              <div className="spin" /> {busy}
              <button className="btn ghost" onClick={() => abort.current?.abort()}>Keskeytä</button>
            </div>
          ) : (
            <div className="row small" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn" disabled={!see} onClick={() => fileRef.current?.click()}><Ikoni n="tekoaly" /> Lue kuvista</button>
              <span className="muted">
                {see ? `Voit valita monta kuvaa. Kuvat lähetetään palveluun ${PROVIDERS[loadAi().provider].name}.` : <>Tarvitsee tekoälyavaimen. <a href={href('asetukset')}>Lisää avain</a></>}
              </span>
            </div>
          )}
          {err && <div className="err" role="alert">{err}</div>}
        </div>
        <div className="card stack">
          <label className="field">
            <span>Moduuli</span>
            <select value={mod} onChange={(e) => setMod(e.target.value)}>
              {!mods.length && <option value="">Lisää ensin moduuli</option>}
              {mods.map((m) => (
                <option key={m.id} value={m.id}>{`${m.code} ${m.name}`.trim()}{m.jakso ? ` · ${jaksoLabel(d, m.jakso)}` : ''}</option>
              ))}
            </select>
          </label>
          {!marked[0]?.title && (
            <label className="field">
              <span>Kappaleen nimi</span>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Kpl 1" />
            </label>
          )}
          <label className="row small" style={{ gap: 8 }}>
            <input type="checkbox" checked={swap} onChange={(e) => setSwap(e.target.checked)} />
            <span>Suomi on listassa ensin (vaihda puolet)</span>
          </label>
          <div className="sana-list" aria-live="polite">
            {marked.map((c, i) => (
              <section key={i}>
                <h3>
                  {titleOf(c.title, i)} <span className="muted small">{plural(c.words.length, 'sana', 'sanaa')}</span>
                </h3>
                <ul>
                  {c.words.map((w, k) => (
                    <li key={k} className={w.dup ? 'dup' : ''}>
                      <b>{w.front}</b>
                      <span>{w.back}</span>
                      {w.dup && <span className="small muted">on jo: {w.dup}</span>}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {!marked.length && <p className="muted small" style={{ margin: 0 }}>Sanat näkyvät tässä ennen tallennusta.</p>}
          </div>
          {skipped.length > 0 && (
            <div className="small muted">
              {plural(skipped.length, 'rivi', 'riviä')} ei tunnistettu sanapariksi: {skipped.slice(0, 3).map((s) => `”${s.slice(0, 40)}”`).join(', ')}{skipped.length > 3 ? '…' : ''}
            </div>
          )}
          <button className="btn main" disabled={!fresh || !mod || !!busy} onClick={save}>
            {fresh ? `Lisää ${plural(fresh, 'sana', 'sanaa')}` : 'Lisää sanat'}
          </button>
          {dups > 0 && <div className="small muted">{plural(dups, 'tupla', 'tuplaa')} jätetään pois.</div>}
        </div>
      </div>
    </>
  );
}
