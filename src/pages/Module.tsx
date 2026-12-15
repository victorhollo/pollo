import { useState } from 'react';
import { Export } from '../components/Export';
import { moduleDoc } from '../lib/export';
import { Ring, hueStyle, ICON, pct, shortDate } from '../components/ui';
import { addPage, cardsOfModule, examDateOf, examNear, jaksoKey, jaksoLabel, KESTOT, kestoLabel, kestoOf, ownExam, pagesOf, reorderPages, setKesto, type Kesto, subjectOf, updateModule, useData, type Data } from '../lib/db';
import { DatePick, longDay } from '../components/DatePick';
import { go, href } from '../lib/router';
import { cardCounts, examLabel, memory, plural } from '../lib/stats';
import { TYPE_LABEL, pageTitle } from '../lib/title';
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
/** Laskuaineet: laskuvihko tarjotaan heti muistiinpanon jälkeen, muissa vastausharjoitus. */
export const MATHS = /^(MA[AB]?|FY|KE)$/i;
export const newHj = (moduleId: string, code?: string) =>
  go(`sivu/${addPage({ moduleId, type: 'harjoitus', title: '', body: JSON.stringify(newHarjoitus(kindFor(code))) }).id}`);
export const newVihko = (moduleId: string) => go(`sivu/${addPage({ moduleId, type: 'laskuvihko', title: '' }).id}`);
export const newMaterial = (moduleId: string) => go(`uusi?moduuli=${moduleId}`);
export const newKartta = (moduleId: string) => go(`sivu/${addPage({ moduleId, type: 'ajatuskartta', title: '' }).id}`);

export type NewKind = 'muistiinpano' | 'ajatuskartta' | 'laskuvihko' | 'materiaali' | 'harjoitus';
export const NEW_KINDS: Record<NewKind, { label: string; hint: string; icon: string }> = {
  muistiinpano: { label: 'Muistiinpano', hint: 'Kirjoita omin sanoin', icon: ICON.muistiinpano },
  ajatuskartta: { label: 'Ajatuskartta', hint: 'Aihe ja haarat yhdellä silmäyksellä', icon: ICON.ajatuskartta },
  laskuvihko: { label: 'Laskuvihko', hint: 'Laske tehtäviä kaavoilla', icon: ICON.laskuvihko },
  materiaali: { label: 'Materiaali', hint: 'Kuva, PDF tai kalvot', icon: ICON.materiaali },
  harjoitus: { label: 'Vastausharjoitus', hint: 'Harjoittele koevastausta', icon: ICON.harjoitus },
};
/** Sivutyypit siinä järjestyksessä, kuin ne tähän aineeseen sopivat. */
export const kindsFor = (code = ''): NewKind[] =>
  MATHS.test(code) ? ['muistiinpano', 'laskuvihko', 'ajatuskartta', 'materiaali', 'harjoitus'] : ['muistiinpano', 'ajatuskartta', 'materiaali', 'harjoitus', 'laskuvihko'];
export function create(kind: NewKind, moduleId: string, code?: string) {
  if (kind === 'muistiinpano') newNote(moduleId);
  else if (kind === 'laskuvihko') newVihko(moduleId);
  else if (kind === 'ajatuskartta') newKartta(moduleId);
  else if (kind === 'materiaali') newMaterial(moduleId);
  else newHj(moduleId, code);
}

function NewTiles({ moduleId, code, compact }: { moduleId: string; code?: string; compact: boolean }) {
  return (
    <div className={'tiles' + (compact ? ' compact' : '')} role="group" aria-label="Uusi sivu">
      {kindsFor(code).map((k, i) => (
        <button key={k} className={'tile' + (i === 0 ? ' main' : '')} onClick={() => create(k, moduleId, code)}>
          <span className="ti" aria-hidden="true">{NEW_KINDS[k].icon}</span>
          <b>{compact ? '+\u00A0' : ''}{NEW_KINDS[k].label}</b>
          <span className="th">{NEW_KINDS[k].hint}</span>
        </button>
      ))}
    </div>
  );
}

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
      <div className="crumb-row">
        <div className="crumb">
          <a href={href(s ? `oppiaine/${s.id}` : '')}>{s?.name ?? 'Etusivu'}</a>
        </div>
        <div className="acts">
          <button className="btn ghost" aria-expanded={edit} onClick={() => setEdit(!edit)}>{edit ? 'Valmis' : 'Muokkaa'}</button>
          {pages.length > 0 && <a className="btn ghost" href={href(`kysy?moduuli=${id}`)}>Kysy</a>}
          {pages.length > 0 && <Export doc={() => moduleDoc(d, id)} />}
        </div>
      </div>
      <div className="mod-head" style={hueStyle(s?.hue)}>
        <div>
          <div className="eyebrow">
            {s?.name}
            {m.jakso ? ` · ${jaksoLabel(d, m.jakso)}` : ''}
            {m.palkki ? ` · palkki ${m.palkki}` : ''}
            {kestoLabel(m) ? ` · ${kestoLabel(m)}` : ''}
          </div>
          <h1 className="h1">
            {m.code} <span className="g">{m.name}</span>
          </h1>
          <div className="small muted">
            {plural(pages.length, 'sivu', 'sivua')} · {plural(cc.total, 'kortti', 'korttia')}
            {cc.total > 0 ? ` · muisti ${pct(mem)}` : ''}
            {ex ? ` · ${ex.toLowerCase()}` : exam ? ` · koe oli ${new Date(exam).toLocaleDateString('fi-FI')}` : ''}
          </div>
        </div>
        {cc.total > 0 && (
          <div className="row">
            <Ring v={mem} hue={s?.hue} />
            <a className="btn" href={href(`kertaa?moduuli=${id}`)}>Kertaa moduuli</a>
          </div>
        )}
      </div>

      {(() => {
        const u = upcoming(d).find((x) => x.m.id === id);
        if (!u) return null;
        const r = readiness(d, m, u.date);
        return (
          <div className="card inset spread" style={{ marginBottom: 20 }}>
            <div>
              <b>{u.yo ? 'YO-koeviikko' : 'Koeviikko'}</b>
              <div className="small muted">
                {u.yo && <>YO-koe {longDay(u.date)}. </>}Muistat koepäivänä arviolta {Math.round(r.recall * 100)} % · kortit {Math.round(r.coverage * 100)} %:lla sivuista. Kortit ajastetaan {u.yo ? 'YO-päivään' : 'koepäivään'}.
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
              <select value={kestoOf(m)} onChange={(e) => setKesto(m, e.target.value as Kesto)}>
                {KESTOT.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                    {v === '1' ? ' (koe jakson puolivälissä)' : v === 'j' ? ' (koe seuraavan jakson puolivälissä)' : v === '2j' ? ' (koe seuraavan jakson lopussa)' : ''}
                  </option>
                ))}
              </select>
            </label>
            <div className="field">
              <span>{ownExam(m) ? 'Koepäivä' : 'Oma koepäivä (jos eri kuin palkin)'}</span>
              <DatePick
                label="Moduulin koepäivä"
                value={m.examDate}
                near={exam ?? examNear(d, m)}
                placeholder={!m.examDate && exam ? `Palkin mukaan ${longDay(exam)}` : 'Valitse päivä'}
                onChange={(v) => updateModule(id, { examDate: v })}
              />
            </div>
          </div>
          <div className="small muted">Muutokset tallentuvat heti.</div>
        </div>
      )}

      <NewTiles moduleId={id} code={s?.code} compact={pages.length > 0} />
      {pages.length === 0 && <p className="small muted center">Muistiinpanon voi aloittaa myös mistä tahansa painamalla N.</p>}
      <div className="pages">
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
            <span className="ptitle ell">{pageTitle(p)}</span>
            {p.type !== 'muistiinpano' && <span className="pill">{TYPE_LABEL[p.type]}</span>}
            <span className="date">{shortDate(p.updated)}</span>
          </a>
        ))}
      </div>
    </div>
  );
}
