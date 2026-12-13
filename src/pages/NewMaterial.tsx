import { useRef, useState } from 'react';
import { hasKey } from '../lib/ai';
import { addCourse, addMaterial, useData } from '../lib/db';
import { imageText, pdfText, tidy } from '../lib/extract';
import { startJob } from '../lib/jobs';
import { go, href } from '../lib/router';

type Src = 'text' | 'pdf' | 'photo';

export function NewMaterial({ courseId }: { courseId?: string }) {
  const d = useData()!;
  const [course, setCourse] = useState(courseId ?? d.courses[d.courses.length - 1]?.id ?? '');
  const [newCourse, setNewCourse] = useState('');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [src, setSrc] = useState<Src>('text');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [over, setOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const ai = hasKey();
  const creating = course === '' || course === '__new';

  const read = async (files: File[]) => {
    if (!files.length) return;
    setErr('');
    try {
      const pdf = files.find((f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
      const imgs = files.filter((f) => f.type.startsWith('image/'));
      const txt = files.find((f) => f.type.startsWith('text/') || /\.(txt|md)$/i.test(f.name));
      let got = '';
      if (pdf) {
        setBusy('Luetaan PDF…');
        got = await pdfText(pdf, (a, b) => setBusy(`Luetaan PDF… sivu ${Math.min(a + 1, b)}/${b}`));
        if (!got.trim()) throw new Error('PDF:ssä ei ole tekstiä (se on ehkä skannattu kuva). Ota sivuista kuvat ja lisää ne Kuvat-kohdasta.');
      } else if (imgs.length) {
        setBusy('Tunnistetaan tekstiä kuvista…');
        got = await imageText(imgs, (a, b) => setBusy(`Tunnistetaan tekstiä… kuva ${Math.min(a + 1, b)}/${b}`));
        if (!got.trim()) throw new Error('Kuvista ei löytynyt tekstiä. Kokeile tarkempaa kuvaa.');
      } else if (txt) got = tidy(await txt.text());
      else throw new Error('Tätä tiedostoa ei osata lukea. Käytä PDF:ää, kuvaa tai tekstitiedostoa.');
      setText((t) => (t.trim() ? t.trim() + '\n\n' : '') + got);
      if (!title.trim()) setTitle(files[0].name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' '));
    } catch (e) {
      setErr((e as Error).message || 'Tiedoston lukeminen epäonnistui.');
    } finally {
      setBusy('');
    }
  };

  const save = (thenAi: boolean) => {
    let cid = course;
    if (creating) {
      if (!newCourse.trim()) return setErr('Anna kurssille nimi.');
      cid = addCourse(newCourse).id;
    }
    const m = addMaterial({ courseId: cid, title: title.trim() || 'Nimetön materiaali', text: text.trim() });
    if (thenAi) {
      void startJob(m.id, 'notes');
      void startJob(m.id, 'cards');
    }
    go(`materiaali/${m.id}`);
  };

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const ok = text.trim().length > 40 && (!creating || newCourse.trim());

  return (
    <>
      <a className="crumb" href={courseId ? href(`kurssi/${courseId}`) : href('')}>
        ← Takaisin
      </a>
      <h1>
        Uusi materiaali. <span className="g">Kirjan luku, moniste tai omat muistiinpanot.</span>
      </h1>
      <div className="hero gap24" style={{ gridTemplateColumns: '1fr 360px', alignItems: 'start' }}>
        <div className="card stack">
          <div className="seg">
            {(
              [
                ['text', 'Liitä teksti'],
                ['pdf', 'PDF'],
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
                accept={src === 'pdf' ? 'application/pdf,.pdf' : 'image/*'}
                onChange={(e) => (void read([...(e.target.files ?? [])]), (e.target.value = ''))}
              />
              {busy ? (
                <div className="progress" style={{ justifyContent: 'center' }}>
                  <div className="spin" /> {busy}
                </div>
              ) : src === 'pdf' ? (
                <>
                  <h3>Valitse PDF tai pudota se tähän</h3>
                  <div className="small">Teksti luetaan tällä laitteella. Mitään ei lähetetä minnekään.</div>
                </>
              ) : (
                <>
                  <h3>Valitse kuvat kirjan sivuista</h3>
                  <div className="small">Teksti tunnistetaan tällä laitteella. Ensimmäisellä kerralla tunnistus latautuu hetken.</div>
                </>
              )}
            </div>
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
            <span>Kurssi</span>
            <select value={creating ? '__new' : course} onChange={(e) => setCourse(e.target.value)}>
              {d.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value="__new">+ Uusi kurssi</option>
            </select>
          </label>
          {creating && (
            <label className="field">
              <span>Uuden kurssin nimi</span>
              <input type="text" value={newCourse} placeholder="esim. Historia 3" onChange={(e) => setNewCourse(e.target.value)} />
            </label>
          )}
          <label className="field">
            <span>Otsikko</span>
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
