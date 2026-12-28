import { useEffect, useRef, useState } from 'react';
import { toast } from '../App';
import { canSee, hasKey, loadAi, PROVIDERS, readImage } from '../lib/ai';
import { addPage, inJakso, jaksoLabel, useData } from '../lib/db';
import { imageText, pdfImages, pdfText, tidy } from '../lib/extract';
import { shrink } from '../lib/files';
import { OFFICE, officeText } from '../lib/office';
import { startJob } from '../lib/jobs';
import { pastedMd } from '../lib/note';
import { go, href } from '../lib/router';
import { Ikoni } from '../components/Ikoni';

type Src = 'text' | 'pdf' | 'photo';

// Keskeneräinen teksti säilyy, vaikka sivulta poistuu vahingossa tai puhelin lataa sen uudelleen.
const DRAFT = 'pollo.uusimateriaali';
const loadDraft = (): { title: string; text: string } => {
  try {
    const v = JSON.parse(sessionStorage.getItem(DRAFT) ?? '{}');
    return { title: String(v.title ?? ''), text: String(v.text ?? '') };
  } catch {
    return { title: '', text: '' };
  }
};
const saveDraft = (title: string, text: string) => {
  try {
    if (text.trim()) sessionStorage.setItem(DRAFT, JSON.stringify({ title, text }));
    else sessionStorage.removeItem(DRAFT);
  } catch {
    /* tila täynnä: teksti säilyy vain tämän käynnin ajan */
  }
};

export function NewMaterial({ moduleId, folderId, tapa }: { moduleId?: string; folderId?: string; tapa?: string }) {
  const d = useData()!;
  const now = d.modules.filter((m) => inJakso(m, d.settings.current));
  const rest = d.modules.filter((m) => !now.includes(m)).sort((a, b) => (b.jakso ?? '').localeCompare(a.jakso ?? '') || a.code.localeCompare(b.code, 'fi'));
  const [mod, setMod] = useState(moduleId ?? now[0]?.id ?? rest[0]?.id ?? '');
  const [draft] = useState(loadDraft);
  const [title, setTitle] = useState(draft.title);
  const [text, setText] = useState(draft.text);
  const saved = useRef(false);
  useEffect(() => {
    if (!saved.current) saveDraft(title, text);
  }, [title, text]);
  useEffect(() => {
    if (draft.text) toast('Keskeneräinen teksti on tallessa.', { label: 'Tyhjennä', run: () => (setTitle(''), setText('')) });
  }, [draft]);
  const [src, setSrc] = useState<Src>(tapa === 'kuvat' ? 'photo' : tapa === 'tiedosto' ? 'pdf' : 'text');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [over, setOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const ai = hasKey();
  // Kuvat ja skannatut sivut voi lukea tekstiksi tekoälyllä (tarkempi) tai tällä laitteella (ei lähetä mitään).
  const see = canSee();
  const service = PROVIDERS[loadAi().provider].name;
  const [useAi, setUseAi] = useState(true);
  const viaAi = see && useAi;
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const readRef = useRef<(f: File[]) => Promise<void>>(async () => {});
  // Kuvan voi liittää (Ctrl+V / Liitä) missä kohtaa sivua tahansa, ei vain tekstikenttään.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      // Wordista kopioitaessa leikepöydällä on myös kuva tekstistä: teksti voittaa
      if (e.clipboardData?.getData('text/plain').trim()) return;
      const files = clipFiles(e.clipboardData);
      if (!files.length) return;
      e.preventDefault();
      if (files.some((f) => f.type.startsWith('image/'))) setSrc('photo');
      void readRef.current(files);
    };
    addEventListener('paste', onPaste);
    return () => removeEventListener('paste', onPaste);
  }, []);
  /** Liitä-nappi: lukee kuvat leikepöydältä (puhelimessa ja koneella). */
  const pasteBtn = async () => {
    setErr('');
    try {
      const items = await navigator.clipboard.read();
      const files: File[] = [];
      for (const it of items) {
        const t = it.types.find((x) => x.startsWith('image/'));
        if (t) files.push(new File([await it.getType(t)], `kuva-${files.length + 1}.${t.split('/')[1] || 'png'}`, { type: t }));
      }
      if (!files.length) return setErr('Leikepöydällä ei ole kuvaa. Kopioi ensin kuva (esim. kuvakaappaus) ja paina sitten Liitä.');
      void read(files);
    } catch {
      setErr('Selain ei antanut lukea leikepöytää. Paina Ctrl+V (Macissa Cmd+V) tällä sivulla, niin kuva liitetään.');
    }
  };

  /** Kuvat tekstiksi: tekoälyllä sivu kerrallaan tai tällä laitteella. Keskeytyksessä luettu osa säilyy. */
  const readPics = async (pics: (File | string)[], what: string) => {
    if (!viaAi) {
      setBusy(`Tunnistetaan tekstiä… ${what} 1/${pics.length}`);
      return { text: await imageText(pics, (a, b) => setBusy(`Tunnistetaan tekstiä… ${what} ${Math.min(a + 1, b)}/${b}`)), fail: '' };
    }
    abort.current = new AbortController();
    const parts: string[] = [];
    for (const [i, p] of pics.entries()) {
      setBusy(`Tekoäly lukee… ${what} ${i + 1}/${pics.length}`);
      try {
        const url = typeof p === 'string' ? p : await shrink(p);
        parts.push(await readImage(url, abort.current.signal));
      } catch (e) {
        const left = pics.length - i;
        return { text: parts.filter(Boolean).join('\n\n'), fail: `${left === pics.length ? 'Lukeminen epäonnistui' : `${i} / ${pics.length} luettiin, loput ${left} jäivät lukematta`}: ${(e as Error).message}` };
      }
    }
    return { text: parts.filter(Boolean).join('\n\n'), fail: '' };
  };

  const read = async (files: File[]) => {
    if (!files.length) return;
    setErr('');
    let fail = '';
    try {
      const pdf = files.find((f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
      const office = files.find((f) => OFFICE.test(f.name));
      const imgs = files.filter((f) => f.type.startsWith('image/'));
      const txt = files.find((f) => f.type.startsWith('text/') || /\.(txt|md)$/i.test(f.name));
      let got = '';
      if (pdf) {
        setBusy('Luetaan PDF…');
        got = await pdfText(pdf, (a, b) => setBusy(`Luetaan PDF… sivu ${Math.min(a + 1, b)}/${b}`));
        if (!got.trim()) {
          // skannattu PDF: sivut kuviksi ja luetaan kuten valokuvat
          setBusy('PDF on skannattu. Muutetaan sivut kuviksi…');
          const pages = await pdfImages(pdf, (a, b) => setBusy(`Muutetaan sivut kuviksi… ${Math.min(a + 1, b)}/${b}`));
          ({ text: got, fail } = await readPics(pages, 'sivu'));
        }
      } else if (office) {
        setBusy('Luetaan tiedostoa…');
        got = await officeText(office);
      } else if (imgs.length) {
        ({ text: got, fail } = await readPics(imgs, 'kuva'));
      } else if (txt) got = tidy(await txt.text());
      else if (files.some((f) => /\.(ppt|doc|pps)$/i.test(f.name))) throw new Error('Vanhaa .ppt- tai .doc-muotoa ei osata lukea. Tallenna tiedosto PDF:ksi tai uuteen muotoon (.pptx, .docx) ja kokeile uudelleen.');
      else throw new Error('Tätä tiedostoa ei osata lukea. Käytä PDF:ää, kuvaa, e-kirjaa (EPUB), PowerPointia (PPTX), Word-tiedostoa (DOCX) tai tekstitiedostoa.');
      if (!got.trim() && !fail) throw new Error(imgs.length || pdf ? 'Tekstiä ei löytynyt. Kokeile tarkempaa kuvaa.' : 'Tiedostosta ei löytynyt tekstiä.');
      if (got.trim()) {
        setText((t) => (t.trim() ? t.trim() + '\n\n' : '') + got.trim());
        if (!title.trim()) setTitle(files[0].name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' '));
      }
      if (fail) setErr(fail);
    } catch (e) {
      setErr((e as Error).message || 'Tiedoston lukeminen epäonnistui.');
    } finally {
      abort.current = null;
      setBusy('');
    }
  };

  readRef.current = read;

  const save = (thenAi: boolean) => {
    if (!mod) return setErr('Valitse moduuli.');
    const m = addPage({ moduleId: mod, folderId: mod === moduleId ? folderId : undefined, type: 'materiaali', title: title.trim(), body: text.trim() });
    saved.current = true;
    saveDraft('', '');
    if (thenAi) {
      void startJob(m.id, 'notes');
      void startJob(m.id, 'cards');
    }
    go(`sivu/${m.id}`);
  };

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const ok = text.trim().length > 40 && !!mod;

  return (
    <>
      <a className="crumb" href={moduleId ? href(`moduuli/${moduleId}`) : href('')}>
        <Ikoni n="vasen" s={16} /> Takaisin
      </a>
      <h1>
        Uusi materiaali. <span className="g">Kirjan luku, moniste tai omat muistiinpanot.</span>
      </h1>
      <div className="hero nm gap24">
        <div className="card stack">
          <div className="seg" role="group" aria-label="Lisäystapa">
            {(
              [
                ['text', 'Liitä teksti'],
                ['pdf', 'Tiedosto'],
                ['photo', 'Kuvat'],
              ] as [Src, string][]
            ).map(([k, t]) => (
              <button key={k} aria-pressed={src === k} onClick={() => setSrc(k)}>
                {t}
              </button>
            ))}
          </div>
          {src !== 'text' && (
            <div
              className={`drop ${over ? 'over' : ''}`}
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => (e.preventDefault(), setOver(true))}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => (e.preventDefault(), setOver(false), void read([...e.dataTransfer.files]))}
            >
              <input
                ref={fileRef}
                type="file"
                multiple={src === 'photo'}
                accept={src === 'pdf' ? '.pdf,.epub,.pptx,.docx,.txt,.md,application/pdf' : 'image/*'}
                onChange={(e) => (void read([...(e.target.files ?? [])]), (e.target.value = ''))}
              />
              {busy ? (
                <div className="progress" style={{ justifyContent: 'center' }}>
                  <div className="spin" /> {busy}
                  {abort.current && <button className="btn ghost" onClick={(e) => (e.stopPropagation(), abort.current?.abort())}>Keskeytä</button>}
                </div>
              ) : src === 'pdf' ? (
                <>
                  <h3>Valitse tiedosto tai pudota se tähän</h3>
                  <div className="small">PDF, e-kirja (EPUB), PowerPoint (PPTX), Word (DOCX) tai teksti. Teksti luetaan tällä laitteella.{viaAi ? ` Skannatun PDF:n sivut luetaan tekoälyllä (${service}).` : ''}</div>
                </>
              ) : (
                <>
                  <h3>Valitse kuvat kirjan sivuista tai liitä kuva</h3>
                  <div className="small">
                    {viaAi ? `Tekoäly (${service}) lukee kuvat. Otsikot, luettelot ja kaavat säilyvät.` : 'Teksti tunnistetaan tällä laitteella. Ensimmäisellä kerralla tunnistus latautuu hetken.'}
                  </div>
                </>
              )}
            </div>
          )}
          {src === 'photo' && !busy && (
            <div className="row small" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn" onClick={() => void pasteBtn()}>Liitä kuva leikepöydältä</button>
              <span className="muted">tai paina Ctrl+V (Macissa Cmd+V)</span>
            </div>
          )}
          {src !== 'text' && see && (
            <label className="row small" style={{ gap: 8 }}>
              <input type="checkbox" checked={useAi} disabled={!!busy} onChange={(e) => setUseAi(e.target.checked)} />
              <span>Lue kuvat ja skannatut sivut tekoälyllä (tarkempi; kuvat lähetetään palveluun {service}). Ilman tätä teksti tunnistetaan tällä laitteella.</span>
            </label>
          )}
          <label className="field">
            <span>{src === 'text' ? 'Teksti' : 'Luettu teksti (voit korjata sitä)'}</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onPaste={(e) => {
                const html = e.clipboardData.getData('text/html');
                if (!html) return;
                const md = pastedMd(html);
                if (!md.trim()) return;
                e.preventDefault();
                const el = e.currentTarget;
                const a = el.selectionStart, z = el.selectionEnd;
                setText(el.value.slice(0, a) + md + el.value.slice(z));
                requestAnimationFrame(() => el.setSelectionRange(a + md.length, a + md.length));
                if (!title.trim()) { const h = md.match(/^#{1,3} (.+)$/m); if (h) setTitle(h[1].replace(/\*\*/g, '').trim()); }
              }}
              style={{ minHeight: src === 'text' ? 360 : 220 }}
              placeholder={src === 'text' ? 'Liitä tähän kirjan luku, moniste tai omat muistiinpanosi.' : ''}
            />
          </label>
          {src === 'text' && !text && <div className="small muted">Digikirjasta (Nova, Kampus)? <a href={href('kirjanmerkki')}>Käytä Pöllö-kirjanmerkkiä</a>.</div>}
          <div className="small muted">{words ? `${words.toLocaleString('fi')} sanaa` : ''}</div>
          {err && <div className="err">{err}</div>}
        </div>

        <div className="card stack">
          <label className="field">
            <span>Moduuli</span>
            {d.modules.length === 0 ? (
              <span className="small">Ei vielä moduuleja. <a href={href('jakso')}>Valitse jakson moduulit</a> ensin.</span>
            ) : (
              <select value={mod} onChange={(e) => setMod(e.target.value)}>
                {now.length > 0 && (
                  <optgroup label="Tämä jakso">
                    {now.map((m) => <option key={m.id} value={m.id}>{m.code} {m.name}</option>)}
                  </optgroup>
                )}
                <optgroup label="Muut">
                  {rest.map((m) => <option key={m.id} value={m.id}>{m.code} {m.name}{m.jakso ? ` · ${jaksoLabel(d, m.jakso)}` : ''}</option>)}
                </optgroup>
              </select>
            )}
          </label>
          <label className="field">
            <span>Otsikko (vapaaehtoinen)</span>
            <input type="text" value={title} placeholder="esim. Luku 4: Solun rakenne" onChange={(e) => setTitle(e.target.value)} />
          </label>
          <div className="stack gap24">
            {ai ? (
              <>
                <button className="btn go big" disabled={!ok || !!busy} onClick={() => save(true)}>
                  Tallenna ja tee muistiinpanot + kortit
                </button>
                <button className="btn" disabled={!ok || !!busy} onClick={() => save(false)}>
                  Tallenna vain teksti
                </button>
              </>
            ) : (
              <>
                <button className="btn main big" disabled={!ok || !!busy} onClick={() => save(false)}>
                  Tallenna
                </button>
                <p className="small muted" style={{ margin: 0 }}>
                  Muistiinpanot, kortit ja visat tehdään tekoälyllä. Lisää ilmainen avain <a href={href('asetukset')}>asetuksiin</a>. Kortteja voi tehdä myös itse.
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

/** Liitetyt tiedostot. Osa selaimista antaa kuvan vain items-listassa, ei files-listassa. */
function clipFiles(c: DataTransfer | null): File[] {
  if (!c) return [];
  const fs = [...c.files];
  if (fs.length) return fs;
  return [...c.items].filter((i) => i.kind === 'file').map((i) => i.getAsFile()).filter((f): f is File => !!f);
}
