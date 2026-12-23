// YO-tila: kirjoitettavat aineet ja päivät, viikkosuunnitelma YO-päivään ja aineiden kokonaiskuva.
import { useState } from 'react';
import { Kalenteri } from '../components/Kalenteri';
import { DatePick, longDay } from '../components/DatePick';
import { Ring, SubTabs, memClass, pct } from '../components/ui';
import { cardsOfModule, jaksoLabel, pagesOf, updateSubject, useData, type Data, type Subject } from '../lib/db';
import { href } from '../lib/router';
import { daysTo, memory, plural } from '../lib/stats';
import { pageTitle } from '../lib/title';
import { CHECKED, clashes, combinedPlan, defaultTerm, EXAM_NAME, examsOf, monday, nextYo, OWN, termDates, termOf, TERMS, yoDays, yoModules, yoQueue, type PlanItem } from '../lib/yo';
import { Ikoni } from '../components/Ikoni';

const DAY = 864e5;
const short = (t: number, year = false) => new Date(t).toLocaleDateString('fi-FI', { day: 'numeric', month: 'numeric', ...(year ? { year: 'numeric' } : {}) });
const thisYear = new Date().getFullYear();
const inDays = (n: number) => (n === 0 ? 'tänään' : n === 1 ? 'huomenna' : `${n} päivän päästä`);

export function YoPage() {
  const d = useData()!;
  const [all, setAll] = useState(false);
  const can = d.subjects.filter((s) => examsOf(s.code).length).sort((a, b) => a.name.localeCompare(b.name, 'fi'));
  const chosen = can.filter((s) => s.yo);
  const days = yoDays(d);
  const first = days[0];
  const { plans, weeks } = combinedPlan(d);
  const shown = all ? weeks : weeks.slice(0, 6);
  const mon = monday();

  const picker = (
    <section className="sheet" aria-labelledby="yo-pick">
      <div className="sec-h">
        <h2 id="yo-pick">Kirjoitettavat aineet</h2>
        <p className="muted">
          Valitse, milloin kirjoitat kunkin aineen. Päivät ovat Ylioppilastutkintolautakunnan alustavia päiviä (tarkistettu {CHECKED}). Voit muuttaa niitä.
        </p>
      </div>
      {can.length === 0 && <p className="muted">YO-aineet näkyvät tässä, kun lisäät niiden moduuleja jaksoihin.</p>}
      <ul className="yo-pick">
        {can.map((s) => (
          <Pick key={s.id} d={d} s={s} />
        ))}
      </ul>
      {clashes(d).map((c) => (
        <p key={c.date} className="small bad" role="alert">
          {c.ss.map((s) => s.name).join(' ja ')} ovat samana päivänä ({longDay(c.date)}). Ne pitää kirjoittaa eri kerroilla.
        </p>
      ))}
      <p className="small muted">
        Lopulliset päivät: <a href="https://www.ylioppilastutkinto.fi/fi/tutkinnon-suorittaminen/koepaivat" target="_blank" rel="noreferrer">ylioppilastutkinto.fi</a>
        {chosen.map((s) => termOf(s.yo?.term)).filter((t, i, a) => t && a.indexOf(t) === i).map((t) => ` · ${t!.label}: tulokset ${longDay(t!.results)}`)}
      </p>
    </section>
  );

  return (
    <div className="narrow yo">
      <div className="crumb"><a href={href('')}>Etusivu</a></div>
      <div className="eyebrow">Ylioppilaskokeet</div>
      <h1 className="h1">YO-kokeet</h1>
      <SubTabs items={[['opinnot', 'Opinnot'], ['yo', 'YO-kokeet']]} on="yo" label="Opinnot" />
      {first ? (
        <div className="yo-eka">
        <Kalenteri date={first.date} days={first.days} />
        <p className="lead">
          Ensimmäinen koe on {inDays(first.days)}: <b>{first.s.name}</b>
          {examsOf(first.s.code).length > 1 ? `, ${EXAM_NAME[first.exam]}` : ''} {longDay(first.date)}.
        </p>
        </div>
      ) : (
        <p className="lead">Merkitse aineet, jotka kirjoitat. Pöllö tekee kertaussuunnitelman ja ajastaa kortit YO-päivään.</p>
      )}

      {!chosen.length && picker}

      {plans.length > 0 && (
        <section className="sheet" aria-labelledby="yo-plan">
          <div className="sec-h">
            <h2 id="yo-plan">Kertaussuunnitelma</h2>
            <p className="muted">
              Joka viikko muutama vanha moduuli, heikoimmin muistetut ensin. Moduuli on kerrattu, kun puolet sen korteista on käyty. Kaksi viikkoa ennen koetta kortit ajastetaan
              YO-päivään ja ne tulevat etusivun kertaukseen.
            </p>
          </div>
          {weeks.length > 0 ? (
            <ol className="yo-weeks">
              {shown.map((w) => (
                <li key={w.start} className={w.start === mon ? 'now' : ''}>
                  <span className="wk">
                    {w.start === mon ? 'Tämä viikko' : w.start === mon + 7 * DAY ? 'Ensi viikko' : `${short(w.start)}–${short(w.start + 6 * DAY, new Date(w.start + 6 * DAY).getFullYear() !== thisYear)}`}
                  </span>
                  <span className="its">
                    {w.items.map((x) => (
                      <Chip key={x.m.id} x={x} many={plans.length > 1} />
                    ))}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted">Viikkosuunnitelmaa ei ole: koeviikko on jo alkanut tai kerrattavia moduuleja ei vielä ole.</p>
          )}
          {weeks.length > 6 && (
            <button className="btn ghost" onClick={() => setAll(!all)}>
              {all ? 'Näytä vähemmän' : `Näytä koko suunnitelma (${weeks.length} viikkoa)`}
            </button>
          )}
          <ul className="yo-miles">
            {plans.map((p) => (
              <li key={p.s.id}>
                <b>{p.s.name}</b>
                <span>
                  {p.total ? `${p.doneCount}/${p.total} moduulia kerrattu` : 'ei vielä käytyjä moduuleja'}
                  {' · '}koeviikko alkaa {short(p.examWeek, new Date(p.examWeek).getFullYear() !== thisYear)} · koe {longDay(p.date)}
                </span>
                {p.total > 0 && p.doneCount === p.total && (
                  <button className="btn" onClick={() => updateSubject(p.s.id, { yo: { ...p.s.yo!, from: Date.now() } })}>
                    Aloita uusi kierros
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {chosen.map((s) => (
        <SubjectCard key={s.id} d={d} s={s} />
      ))}

      {chosen.length > 0 && picker}
    </div>
  );
}

function Chip({ x, many }: { x: PlanItem; many: boolean }) {
  const label = x.m.code || x.m.name;
  if (!x.cards)
    return (
      <a className="yo-chip plan" href={href(`moduuli/${x.m.id}`)} title={`${x.m.name}: tee ensin kortit`}>
        {label} <small>tee kortit</small>
      </a>
    );
  return (
    <a
      className={'yo-chip ' + (x.done ? 'done' : memClass(x.mem))}
      href={href(`kertaa?moduuli=${x.m.id}&yo=1`)}
      title={`${x.m.name}${many ? ` (${x.s.name})` : ''} · muisti ${pct(x.mem)}${x.done ? ' · kerrattu' : ''}`}
    >
      {x.done && <><Ikoni n="ok" s={16} title="kerrattu" /> </>}
      {label} <small>{x.done ? 'kerrattu' : pct(x.mem)}</small>
    </a>
  );
}

function Pick({ d, s }: { d: Data; s: Subject }) {
  const ex = examsOf(s.code);
  const val = s.yo ? s.yo.term : '';
  const set = (term: string) => {
    if (!term) return updateSubject(s.id, { yo: undefined });
    const t = termOf(term) ?? defaultTerm(d.settings.startYear);
    updateSubject(s.id, { yo: { term, dates: s.yo && term === OWN ? s.yo.dates : termDates(t, s.code), from: s.yo?.from ?? Date.now() } });
  };
  return (
    <li>
      <div className="nm">
        <b>{s.name}</b>
        <span className="small muted">{ex.map((e) => EXAM_NAME[e]).join(' ja ')}</span>
      </div>
      <select className="mini" aria-label={`${s.name}: kirjoituskerta`} value={val} onChange={(e) => set(e.target.value)}>
        <option value="">Ei kirjoiteta</option>
        {TERMS.map((t) => (
          <option key={t.key} value={t.key}>{t.label}</option>
        ))}
        <option value={OWN}>Omat päivät</option>
      </select>
      {s.yo && (
        <div className="dates">
          {ex.map((e, i) => (
            <DatePick
              key={e}
              label={`${s.name}: ${EXAM_NAME[e]}`}
              clearable={false}
              value={s.yo!.dates[i]}
              near={s.yo!.dates[i]}
              placeholder={ex.length > 1 ? EXAM_NAME[e] : 'Koepäivä'}
              onChange={(v) => {
                if (!v) return;
                const dates = [...s.yo!.dates];
                dates[i] = v;
                const t = termOf(s.yo!.term);
                updateSubject(s.id, { yo: { ...s.yo!, dates, term: t && termDates(t, s.code).every((x, j) => x === dates[j]) ? t.key : OWN } });
              }}
            />
          ))}
        </div>
      )}
    </li>
  );
}

function SubjectCard({ d, s }: { d: Data; s: Subject }) {
  const mods = d.modules.filter((m) => m.subjectId === s.id).sort((a, b) => (a.jakso ?? '9').localeCompare(b.jakso ?? '9') || a.code.localeCompare(b.code, 'fi'));
  const ids = new Set(mods.map((m) => m.id));
  const cards = mods.flatMap((m) => cardsOfModule(d, m.id));
  const mem = new Map(mods.map((m) => [m.id, memory(cardsOfModule(d, m.id))]));
  const date = nextYo(s);
  const n = daysTo(date);
  const old = new Set(yoModules(d, s).map((m) => m.id));
  const weakest = mods.filter((m) => old.has(m.id) && mem.get(m.id) != null && mem.get(m.id)! < 0.75).sort((a, b) => mem.get(a.id)! - mem.get(b.id)!).slice(0, 3);
  const maps = d.pages.filter((p) => p.type === 'ajatuskartta' && !p.deleted && ids.has(p.moduleId) && p.body.trim());
  const pageModule = new Map(d.pages.map((p) => [p.id, p.moduleId]));
  const q = date ? yoQueue(d, date, (c) => ids.has(pageModule.get(c.pageId) ?? '')).length : 0;
  const ex = examsOf(s.code);
  return (
    <section className="sheet yo-sub" aria-label={s.name}>
      <div className="yo-h">
        <div>
          <h2>{s.name}</h2>
          <p className="muted">
            {s.yo!.dates.map((x, i) => `${ex.length > 1 ? EXAM_NAME[ex[i]] + ' ' : 'YO-koe '}${longDay(x)}`).join(' · ')}
            {n !== null && n >= 0 ? ` · ${inDays(n)}` : date ? '' : ' · koe on pidetty'}
          </p>
        </div>
        <div className="yo-mem">
          <Ring v={memory(cards)} />
          <span className="small muted">{plural(cards.length, 'kortti', 'korttia')}</span>
        </div>
      </div>
      {mods.length ? (
        <div className="yo-mods">
          {mods.map((m) => (
            <a key={m.id} className={'yo-m ' + memClass(mem.get(m.id))} href={href(`moduuli/${m.id}`)} title={`${m.name}${m.jakso ? ' · ' + jaksoLabel(d, m.jakso) : ''} · muisti ${pct(mem.get(m.id) ?? null)}`}>
              <b>{m.code || m.name}</b>
              <span>{mem.get(m.id) != null ? pct(mem.get(m.id)!) : pagesOf(d, m.id).length ? 'ei kortteja' : 'tyhjä'}</span>
            </a>
          ))}
        </div>
      ) : (
        <p className="muted">Aineella ei vielä ole moduuleja.</p>
      )}
      {weakest.length > 0 && (
        <div className="weak">
          Heikoimmat
          {weakest.map((m) => (
            <a key={m.id} href={href(`kertaa?moduuli=${m.id}&yo=1`)}>
              {m.code} {pct(mem.get(m.id)!)}
            </a>
          ))}
        </div>
      )}
      {maps.length > 0 && (
        <div className="yo-maps">
          <span className="small muted">Ajatuskartat</span>
          {maps.map((p) => (
            <a key={p.id} className="pill" href={href(`sivu/${p.id}`)}>
              ✺ {pageTitle(p)}
            </a>
          ))}
        </div>
      )}
      <div className="row">
        {date && cards.length > 0 && (
          q > 0 ? (
            <a className="btn go" href={href(`kertaa?aine=${s.id}&yo=1`)}>Kertaa YO-päivää varten · {plural(q, 'kortti', 'korttia')}</a>
          ) : (
            <span className="small muted">Kaikki kortit ovat nyt hyvässä muistissa.</span>
          )
        )}
        <a className="btn ghost" href={href(`oppiaine/${s.id}`)}>Avaa oppiaine</a>
      </div>
    </section>
  );
}
