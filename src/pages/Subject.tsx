import { Ring, hueStyle } from '../components/ui';
import { cardsOfModule, jaksoLabel, pagesOf, updateSubject, useData } from '../lib/db';
import { href } from '../lib/router';
import { kindSummary, KINDS, readH, type HKind, type HResult } from '../lib/harjoitus';
import { upcoming } from '../lib/exam';
import { daysTo, memory, minutesFor, plural, todayQueue } from '../lib/stats';
import { examsOf, nextYo } from '../lib/yo';
import { longDay } from '../components/DatePick';
import { Missing } from './Module';
import { pageTitle } from '../lib/title';
import { average, fmtAvg } from '../lib/grades';
import { Ikoni } from '../components/Ikoni';

export function SubjectPage({ id }: { id: string }) {
  const d = useData()!;
  const s = d.subjects.find((x) => x.id === id);
  if (!s) return <Missing />;
  const mods = d.modules.filter((m) => m.subjectId === id).sort((a, b) => (a.jakso ?? '9').localeCompare(b.jakso ?? '9') || a.code.localeCompare(b.code, 'fi'));
  const subPages = new Set(mods.flatMap((m) => pagesOf(d, m.id).map((p) => p.id)));
  const cards = d.cards.filter((c) => subPages.has(c.pageId));
  const mem = memory(cards);
  const due = todayQueue(d, (c) => subPages.has(c.pageId)).length;
  const exam = upcoming(d).find((u) => u.m.subjectId === id);
  const avg = average(mods);
  return (
    <div className="narrow">
      <div className="crumb"><a href={href('')}>Etusivu</a></div>
      <div className="mod-head" style={hueStyle(s.hue)}>
        <div>
          <div className="eyebrow">Oppiaine</div>
          <h1 className="sr">{s.name}</h1>
          <input className="title-in" aria-label="Oppiaineen nimi" key={s.name} defaultValue={s.name} onBlur={(e) => e.target.value.trim() && updateSubject(id, { name: e.target.value.trim() })} />
        </div>
      </div>
      {examsOf(s.code).length > 0 && (
        <p className="small">
          <a href={href('yo')}>
            {nextYo(s) ? `YO-koe ${longDay(nextYo(s)!)} · ${plural(daysTo(nextYo(s))!, 'päivä', 'päivää')}` : s.yo ? 'YO-koe on pidetty' : <>Kirjoitatko tämän aineen YO-kokeessa? Merkitse se<Ikoni n="oikea" s={16} className="per" /></>}
          </a>
        </p>
      )}
      {subPages.size > 0 && (
        <section className="card dark sub-now" aria-label="Tilanne nyt">
          <dl>
            {mem !== null && <div><dt>Muistissa</dt><dd>{Math.round(mem * 100)}<small> %</small></dd></div>}
            <div><dt>Kerrattavana</dt><dd>{due}</dd></div>
            {exam && <div><dt>{exam.yo ? 'YO-koe' : `Koe, ${exam.m.code}`}</dt><dd>{exam.days ? <>{exam.days}<small> pv</small></> : <small>tänään</small>}</dd></div>}
            {avg && <div className="sub-avg"><dt>Keskiarvo</dt><dd>{fmtAvg(avg.avg)}</dd></div>}
          </dl>
          <div className="row">
            {due > 0 && <a className="btn go" href={href(`kertaa?aine=${id}`)}>Kertaa {due} · {minutesFor(due)} min</a>}
            <a className={'btn' + (due ? '' : ' go')} href={href(`kuulustelu?aine=${id}`)}>Kuulustelu</a>
            <a className="btn ghost" href={href(`kysy?aine=${id}`)}>Kysy materiaalista</a>
            {cards.length > 0 && <a className="btn ghost" href={href(`kortit?aine=${id}`)}>Kortit</a>}
          </div>
        </section>
      )}
      {!subPages.size && avg && <p className="small sub-avg">Keskiarvo <b>{fmtAvg(avg.avg)}</b> · {plural(avg.n, 'arvosana', 'arvosanaa')}</p>}
      <div className="pages stagger">
        {mods.map((m) => (
          <a key={m.id} className="pagerow subrow" href={href(`moduuli/${m.id}`)}>
            <b className="mcode">{m.code}</b>
            <span className="ptitle ell">{m.name}</span>
            <span className="date">{m.jakso ? jaksoLabel(d, m.jakso) : 'ei jaksoa'} · {plural(pagesOf(d, m.id).length, 'sivu', 'sivua')}</span>
            {m.grade != null && <b className="grade-b" aria-label={`Arvosana ${m.grade}`} title="Arvosana">{m.grade}</b>}
            <Ring v={memory(cardsOfModule(d, m.id))} hue={s.hue} />
          </a>
        ))}
      </div>
      {(() => {
        const mids = new Set(mods.map((m) => m.id));
        const rs = d.pages
          .filter((p) => p.type === 'harjoitus' && !p.deleted && mids.has(p.moduleId))
          .flatMap((p) => {
            const h = readH(p.body);
            return h ? h.results.map((r) => ({ p, h, r })) : [];
          })
          .sort((a, b) => a.r.at - b.r.at);
        if (!rs.length) return null;
        return (
          <section className="gap24" aria-label="Vastausharjoitusten pisteet">
            <h2>Vastausharjoitukset</h2>
            <ul className="hj-sum">
              {[...rs.reduce((m, x) => m.set(x.h.kind, [...(m.get(x.h.kind) ?? []), x.r]), new Map<HKind, HResult[]>())].map(([kind, list]) => {
                const k = kindSummary(list);
                return (
                  <li key={kind} className="small">
                    <b>{KINDS[kind].label.replace(/ \(\d+ p\)/, '')}</b>: viimeisimmät {k.now} % pisteistä
                    {k.change != null && <span className={'hj-d' + (k.change > 0 ? ' up' : k.change < 0 ? ' down' : '')}> ({k.change > 0 ? '+' : k.change < 0 ? '−' : '±'}{Math.abs(k.change)} %-yks.)</span>}
                    {k.weakest && <> · heikoin osa-alue: {k.weakest.name} ({k.weakest.pct} %)</>}
                  </li>
                );
              })}
            </ul>
            <ol className="hj-hist">
              {rs.map(({ p, r }) => (
                <li key={p.id + r.at}>
                  <span className="date">{new Date(r.at).toLocaleDateString('fi-FI')}{r.rev ? ' · korjattu' : ''}</span>
                  <a className="ell" href={href(`sivu/${p.id}`)}>{pageTitle(p)}</a>
                  <span className="bar"><i style={{ width: `${(100 * r.points) / r.max}%` }} /></span>
                  <b>{r.points.toLocaleString('fi-FI')}/{r.max}</b>
                </li>
              ))}
            </ol>
          </section>
        );
      })()}
    </div>
  );
}
