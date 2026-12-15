import { useState } from 'react';
import { Export } from '../components/Export';
import { moduleDoc } from '../lib/export';
import { Ring, hueStyle, ICON, pct, shortDate } from '../components/ui';
import { addPage, cardsOfModule, examDateOf, HALF_LABEL, jaksoKey, jaksoLabel, jaksoNear, pagesOf, reorderPages, setHalf, subjectOf, updateModule, useData, type Data } from '../lib/db';
import { DatePick, longDay } from '../components/DatePick';
import { go, href } from '../lib/router';
import { cardCounts, examLabel, memory, plural } from '../lib/stats';
import { TYPE_LABEL } from './Page';
import { Meter } from '../components/ExamPlan';
import { kindFor, newHarjoitus } from '../lib/harjoitus';
import { readiness, upcoming } from '../lib/exam';

export function Missing() {
  return (
    <div className="empty">
      <h2>Ei löytynyt</h2>
      <p>Tätä ei ole enää. Katso roskakori, jos poistit sen.</p>
      <div className="row" style={{ justifyContent: 'center' }}>
        <a className="btn main" href={href('')}>Etusivulle</a>
        <a className="btn" href={href('roskakori')}>Roskakori</a>
      </div>
    </div>
  );
}

export const newNote = (moduleId: string) => go(`sivu/${addPage({ moduleId, type: 'muistiinpano', title: '' }).id}`);
/** Laskuvihko tarjotaan matematiikkaan, fysiikkaan ja kemiaan. */
export const MATHS = /^(MA[AB]?|FY|KE)$/i;
const newHj = (moduleId: string, code?: string) =>
  go(`sivu/${addPage({ moduleId, type: 'harjoitus', title: '', body: JSON.stringify(newHarjoitus(kindFor(code))) }).id}`);
const newVihko = (moduleId: string) => go(`sivu/${addPage({ moduleId, type: 'laskuvihko', title: '' }).id}`);

/** Kaikki jaksot lukion alusta neljä vuotta eteenpäin. */
export function jaksoOptions(d: Data) {
  const y0 = d.settings.startYear ?? new Date().getFullYear() - 1;
  return Array.from({ length: 20 }, (_, i) => jaksoKey(y0 + Math.floor(i / 5), (i % 5) + 1));
}

export function ModulePage({ id }: { id: string }) {
  const d = useData()!;
  const m = d.modules.find((x) => x.id === id);
  const [edit, setEdit] = useState(false);
  const [drag, setDrag] = useState<string | null>(null);
  if (!m) return <Missing />;
  const s = subjectOf(d, m);
  const pages = pagesOf(d, id);
  const cards = cardsOfModule(d, id);
  const cc = cardCounts(cards);
  const exam = examDateOf(d, m);
  const ex = examLabel(exam);
  const mem = memory(cards);

  const drop = (target: string) => {
    if (!drag || drag === target) return;
    const ids = pages.map((p) => p.id).filter((x) => x !== drag);
    ids.splice(ids.indexOf(target), 0, drag);
    reorderPages(ids);
    setDrag(null);
  };

  return (
    <div className="narrow">
      <div className="crumb">
        <a href={href(s ? `oppiaine/${s.id}` : '')}>{s?.name ?? 'Etusivu'}</a>
      </div>
      <div className="mod-head" style={hueStyle(s?.hue)}>
        <div>
          <div className="eyebrow">
            {s?.name}
            {m.jakso ? ` · ${jaksoLabel(d, m.jakso)}` : ''}
            {m.palkki ? ` · palkki ${m.palkki}` : ''}
            {m.half ? ` · ${HALF_LABEL[m.half]}` : ''}
          </div>
          <h1 className="h1">
            {m.code} <span className="g">{m.name}</span>
          </h1>
          <div className="small muted row" style={{ gap: 4 }}>
            {plural(pages.length, 'sivu', 'sivua')} · {plural(cc.total, 'kortti', 'korttia')} · muisti {pct(mem)}
            {ex ? ` · ${ex.toLowerCase()}` : exam ? ` · koe oli ${new Date(exam).toLocaleDateString('fi-FI')}` : ''}
            <button className="btn ghost" onClick={() => setEdit(!edit)}>Muokkaa</button>
            {pages.length > 0 && <Export doc={() => moduleDoc(d, id)} />}
          </div>
        </div>
        <div className="row">
          <Ring v={mem} hue={s?.hue} />
          {cc.total > 0 && <a className="btn" href={href(`kertaa?moduuli=${id}`)}>Kertaa moduuli</a>}
          <a className="btn" href={href(`uusi?moduuli=${id}`)}>+ Materiaali</a>
          {s && MATHS.test(s.code) && <button className="btn" onClick={() => newVihko(id)}>+ Laskuvihko</button>}
          {!(s && MATHS.test(s.code)) && <button className="btn" onClick={() => newHj(id, s?.code)}>+ Vastausharjoitus</button>}
          <button className="btn main" onClick={() => newNote(id)}>+ Muistiinpano</button>
        </div>
      </div>

      {(() => {
        const u = upcoming(d).find((x) => x.m.id === id);
        if (!u) return null;
        const r = readiness(d, m, u.date);
        return (
          <div className="card inset spread" style={{ marginBottom: 20 }}>
            <div>
              <b>Koeviikko</b>
              <div className="small muted">
                Muistat koepäivänä arviolta {Math.round(r.recall * 100)} % · kortit {Math.round(r.coverage * 100)} %:lla sivuista. Kortit ajastetaan koepäivään.
              </div>
            </div>
            <Meter v={r.value} />
            {u.days >= 3 && u.days <= 10 && <a className="btn" href={href(`harjoituskoe?moduuli=${id}`)}>Harjoituskoe</a>}
          </div>
        );
      })()}
      {edit && (
        <div className="card stack" style={{ marginBottom: 20 }}>
          <div className="grid g2">
            <label className="field">
              <span>Koodi</span>
              <input type="text" defaultValue={m.code} onBlur={(e) => updateModule(id, { code: e.target.value.trim() })} />
            </label>
            <label className="field">
              <span>Nimi</span>
              <input type="text" defaultValue={m.name} onBlur={(e) => updateModule(id, { name: e.target.value.trim() })} />
            </label>
            <label className="field">
              <span>Jakso</span>
              <select value={m.jakso ?? ''} onChange={(e) => updateModule(id, { jakso: e.target.value || undefined })}>
                <option value="">Ei jaksoa</option>
                {jaksoOptions(d).map((k) => <option key={k} value={k}>{jaksoLabel(d, k)}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Palkki</span>
              <select value={m.palkki ?? ''} onChange={(e) => updateModule(id, { palkki: Number(e.target.value) || undefined })}>
                <option value="">–</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Kesto</span>
              <select value={m.half ?? ''} onChange={(e) => setHalf(m, (Number(e.target.value) || undefined) as 1 | 2 | undefined)}>
                <option value="">Koko jakso</option>
                <option value="1">{HALF_LABEL[1]} (koe jakson puolivälissä)</option>
                <option value="2">{HALF_LABEL[2]}</option>
              </select>
            </label>
            <div className="field">
              <span>{m.half === 1 ? 'Koepäivä' : 'Oma koepäivä (jos eri kuin palkin)'}</span>
              <DatePick
                label="Moduulin koepäivä"
                value={m.examDate}
                near={exam ?? (m.jakso ? jaksoNear(d, m.jakso, m.half) : undefined)}
                placeholder={!m.examDate && exam ? `Palkin mukaan ${longDay(exam)}` : 'Valitse päivä'}
                onChange={(v) => updateModule(id, { examDate: v })}
              />
            </div>
          </div>
          <div className="small muted">Muutokset tallentuvat heti.</div>
        </div>
      )}

      <div className="pages">
        {pages.length === 0 && <div className="empty">Ei vielä sivuja. Paina + Muistiinpano tai Ctrl+N.</div>}
        {pages.map((p) => (
          <a
            key={p.id}
            className={'pagerow' + (drag === p.id ? ' dragging' : '')}
            href={href(`sivu/${p.id}`)}
            draggable
            onDragStart={() => setDrag(p.id)}
            onDragEnd={() => setDrag(null)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => drop(p.id)}
          >
            <span className="drag" title="Vedä järjestääksesi">⋮⋮</span>
            <span className="ico">{ICON[p.type]}</span>
            <span className="ptitle ell">{p.title || shortDate(p.created)}</span>
            <span className="pill">{TYPE_LABEL[p.type]}</span>
            <span className="date">{shortDate(p.updated)}</span>
          </a>
        ))}
      </div>
    </div>
  );
}
