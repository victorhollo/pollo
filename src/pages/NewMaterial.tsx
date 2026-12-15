import { useEffect, useRef, useState } from 'react';
import { canSee, hasKey, loadAi, PROVIDERS, readImage } from '../lib/ai';
import { addPage, inJakso, jaksoLabel, useData } from '../lib/db';
import { imageText, pdfImages, pdfText, tidy } from '../lib/extract';
import { shrink } from '../lib/files';
import { OFFICE, officeText } from '../lib/office';
import { startJob } from '../lib/jobs';
import { go, href } from '../lib/router';

type Src = 'text' | 'pdf' | 'photo';

export function NewMaterial({ moduleId, folderId }: { moduleId?: string; folderId?: string }) {
  const d = useData()!;
  const now = d.modules.filter((m) => inJakso(m, d.settings.current));
  const rest = d.modules.filter((m) => !now.includes(m)).sort((a, b) => (b.jakso ?? '').localeCompare(a.jakso ?? '') || a.code.localeCompare(b.code, 'fi'));
  const [mod, setMod] = useState(moduleId ?? now[0]?.id ?? rest[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [src, setSrc] = useState<Src>('text');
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

  const save = (thenAi: boolean) => {
    if (!mod) return setErr('Valitse moduuli.');
    const m = addPage({ moduleId: mod, folderId: mod === moduleId ? folderId : undefined, type: 'materiaali', title: title.trim(), body: text.trim() });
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
        ← Takaisin
      </a>
      <h1>
        Uusi materiaali. <span className="g">Kirjan luku, moniste tai omat muistiinpanot.</span>
      </h1>
      <div className="hero nm gap24">
        <div className="card stack">
          <div className="seg">
            {(
              [
                ['text', 'Liitä teksti'],
                ['pdf', 'Tiedosto'],
                ['photo', 'Kuvat'],
              ] as [Src, string][]
            ).map(([k, t]) => (
              <button key={k} className={src === k ? 'on' : ''} onClick={() => setSrc(k)}>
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
                  <h3>Valitse kuvat kirjan sivuista</h3>
                  <div className="small">
                    {viaAi ? `Tekoäly (${service}) lukee kuvat. Otsikot, luettelot ja kaavat säilyvät.` : 'Teksti tunnistetaan tällä laitteella. Ensimmäisellä kerralla tunnistus latautuu hetken.'}
                  </div>
                </>
              )}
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
                const files = [...e.clipboardData.files];
                if (files.length) (e.preventDefault(), void read(files));
              }}
              style={{ minHeight: src === 'text' ? 360 : 220 }}
              placeholder={src === 'text' ? 'Liitä tähän kirjan luku, moniste tai omat muistiinpanosi.' : ''}
            />
          </label>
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
