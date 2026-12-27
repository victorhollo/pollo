// Tarkista ratkaisu: kuva tai teksti omasta laskusta, tekoäly näyttää virheen paikan tai antaa vihjeen.
import { useEffect, useRef, useState } from 'react';
import { toast } from '../App';
import { LiveMd, useStream } from '../components/Live';
import { ModulePicker } from '../components/ModulePicker';
import { canSee, hasKey } from '../lib/ai';
import { checkSolution, type CheckMode } from '../lib/apuri';
import { addPage, useData } from '../lib/db';
import { shrink } from '../lib/files';
import { bookFacts } from '../lib/laskuaine';
import { aineOf } from '../lib/suunnitelma';
import { cleanHtml, mdToHtml } from '../lib/note';
import { go, href } from '../lib/router';
import { Ikoni } from '../components/Ikoni';

const MAX = 4;

export function RatkaisuPage({ query }: { query: URLSearchParams }) {
  const d = useData()!;
  const m = d.modules.find((x) => x.id === query.get('moduuli'));
  const [imgs, setImgs] = useState<string[]>([]);
  const [task, setTask] = useState('');
  const [own, setOwn] = useState('');
  const [book, setBook] = useState('');
  const [busy, setBusy] = useState<CheckMode | ''>('');
  const [done, setDone] = useState<{ mode: CheckMode; text: string; same?: boolean } | null>(null);
  const [err, setErr] = useState('');
  const [over, setOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const live = useStream();
  const abort = useRef<AbortController | null>(null);
  const out = useRef<HTMLElement>(null);
  const see = canSee();
  const aine = m ? aineOf(m) : null;
  useEffect(() => () => abort.current?.abort(), []);

  const add = async (fs: Iterable<File>) => {
    setErr('');
    try {
      const list = [...fs].filter((f) => f.type.startsWith('image/'));
      const urls = await Promise.all(list.map(shrink));
      setImgs((x) => [...x, ...urls].slice(0, MAX));
      if (imgs.length + urls.length > MAX) toast(`Enintään ${MAX} kuvaa kerralla.`);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const addRef = useRef(add);
  addRef.current = add;
  useEffect(() => {
    const p = (e: ClipboardEvent) => {
      const fs = [...(e.clipboardData?.items ?? [])].flatMap((i) => (i.kind === 'file' ? (i.getAsFile() ?? []) : []));
      if (fs.some((f) => f.type.startsWith('image/'))) (e.preventDefault(), void addRef.current(fs));
    };
    addEventListener('paste', p);
    return () => removeEventListener('paste', p);
  }, []);

  const run = async (mode: CheckMode) => {
    const c = new AbortController();
    abort.current = c;
    live.reset();
    setDone(null);
    setErr('');
    setBusy(mode);
    requestAnimationFrame(() => out.current?.scrollIntoView({ block: 'nearest' }));
    try {
      const text = await checkSolution(mode, task, own, see ? imgs : [], c.signal, live.push, { aine, book });
      setDone({ mode, text: text.trim(), same: !!book.trim() && !!own.trim() && bookFacts(own, book, aine ?? 'MA').r === 'sama' });
    } catch (e) {
      if (!c.signal.aborted) setErr((e as Error).message);
    } finally {
      setBusy('');
    }
  };
  const save = (mid: string) => {
    const t = task.trim().replace(/\s+/g, ' ');
    const p = addPage({ moduleId: mid, type: 'muistiinpano', title: t ? t.slice(0, 60) : 'Tarkistettu ratkaisu', body: cleanHtml(mdToHtml(`${t ? `**Tehtävä:** ${task.trim()}\n\n` : ''}${own.trim() ? `**Oma ratkaisu:**\n\n${own.trim()}\n\n` : ''}${book.trim() ? `**Kirjan vastaus:** ${book.trim()}\n\n` : ''}${done!.text}`)) });
    setSaving(false);
    toast('Tallennettu muistiinpanoksi.', { label: 'Avaa', run: () => go(`sivu/${p.id}`) });
  };
  const ready = hasKey() && !busy && ((see && imgs.length > 0) || !!own.trim());
  return (
    <div className="narrow rat">
      <div className="crumb"><a href={href(m ? `moduuli/${m.id}` : 'tekoaly')}><Ikoni n="vasen" s={16} /> {m ? `${m.code} ${m.name}` : 'Tekoäly'}</a></div>
      <h1>Tarkista ratkaisu</h1>
      <p className="lead">Ota kuva omasta laskustasi tai kirjoita se. Pöllö etsii kohdan, jossa meni vikaan.</p>
      <div className="rat-in card">
        <div>
          <label
            className={'drop' + (over ? ' over' : '') + (see || !hasKey() ? '' : ' off')}
            onDragOver={(e) => (e.preventDefault(), setOver(true))}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => (e.preventDefault(), setOver(false), void add(e.dataTransfer.files))}
          >
            <input type="file" accept="image/*" multiple aria-label="Lisää kuva ratkaisusta" onChange={(e) => (void add(e.target.files ?? []), (e.target.value = ''))} />
            <h3>{imgs.length ? 'Lisää toinen kuva' : 'Kuva ratkaisusta'}</h3>
            <span className="small"><span className="touch-only">Napauta ja ota kuva</span><span className="kb-only">Valitse, raahaa tai liitä (Ctrl+V)</span></span>
          </label>
          {imgs.length > 0 && (
            <ul className="rat-imgs">
              {imgs.map((u, i) => (
                <li key={i}>
                  <img src={u} alt={`Ratkaisun kuva ${i + 1}`} />
                  <button aria-label={`Poista kuva ${i + 1}`} onClick={() => setImgs(imgs.filter((_, j) => j !== i))}><Ikoni n="sulje" s={16} /></button>
                </li>
              ))}
            </ul>
          )}
          {hasKey() && !see && <p className="small muted">Valitsemasi palvelu ei näe kuvia. Kirjoita ratkaisu tai vaihda Geminiin <a href={href('asetukset')}>asetuksissa</a>.</p>}
        </div>
        <div className="stack">
          <label className="field"><span>Tehtävä (jos se ei näy kuvassa)</span><textarea rows={3} value={task} onChange={(e) => setTask(e.target.value)} placeholder="Esim. Ratkaise x² − 5x + 6 = 0" /></label>
          <label className="field"><span>Ratkaisu tekstinä (jos ei ole kuvaa)</span><textarea rows={4} value={own} onChange={(e) => setOwn(e.target.value)} /></label>
          <label className="field"><span>Kirjan vastaus (jos on)</span><input type="text" value={book} onChange={(e) => setBook(e.target.value)} placeholder="Esim. x = 2 tai x = 3" /></label>
        </div>
        <div className="row rat-go">
          <button className="btn main" disabled={!ready} onClick={() => void run('tarkista')}>Tarkista ratkaisu</button>
          <button className="btn" disabled={!ready} onClick={() => void run('vihje')}>Anna vain vihje</button>
        </div>
      </div>
      {!hasKey() && <p className="apu-key">Tekoäly tarvitsee avaimen. Ilmaisen saa minuutissa. <a href={href('asetukset')}>Lisää avain asetuksissa</a></p>}
      {err && <p className="err" role="alert">{err}</p>}
      {(busy || done) && (
        <section ref={out} className="card rat-out" aria-label="Palaute">
          {busy && !live.text ? (
            <div className="progress"><div className="spin" /> Pöllö laskee tehtävän itse ja vertaa…</div>
          ) : (
            <LiveMd text={done?.text ?? live.text} busy={!!busy} />
          )}
          <div className="row">
            {busy && <button className="btn ghost" onClick={() => abort.current?.abort()}>Keskeytä</button>}
            {done?.mode === 'vihje' && <button className="btn" onClick={() => void run('tarkista')}>Näytä koko tarkistus</button>}
            {done?.mode === 'tarkista' && <button className="btn" onClick={() => (m ? save(m.id) : setSaving(true))}>Tallenna muistiinpanoksi</button>}
          </div>
          {done?.same && <p className="small">Vastauksesi on sama kuin kirjan vastaus.</p>}
          {done && <p className="small muted">{book.trim() ? 'Tekoäly voi laskea väärin, ja kirjassakin voi olla virhe.' : 'Tekoäly voi laskea väärin. Vertaa kirjan vastaukseen.'}</p>}
        </section>
      )}
      {saving && <ModulePicker title="Tallenna muistiinpanoksi" onPick={save} onClose={() => setSaving(false)} />}
    </div>
  );
}
