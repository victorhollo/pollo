// Päänäkymä B "Arkki": tänään-palsta + jakson moduulit numeroituna arkilla + muistiaikajana (koko lukio).
import { MitaliJuhla } from '../components/Mitalit';
import { TuntiKysymykset } from '../components/Kysymykset';
import { BackupNudge } from '../components/BackupNudge';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ExamPlan } from '../components/ExamPlan';
import { HomeLaksyt, LaksyDialog, type LaksyOpen } from '../components/Laksyt';
import { Ring, ICON, memClass, pct } from '../components/ui';
import { updateSettings, cardsOfModule, examDateOf, folderOf, inJakso, jaksoEnd, jaksoKey, kestoLabel, nextJakso, pagesOf, parseJakso, subjectOf, useData, type Data, type Module } from '../lib/db';
import { go, href } from '../lib/router';
import { daysTo, memory, plural } from '../lib/stats';
import { create, kindsFor, NEW_KINDS } from './Module';
import { Drop } from '../components/Drop';
import { pageTitle } from '../lib/title';
import { yoDays } from '../lib/yo';
import { nextName } from '../lib/mbImport';
import { newNext } from './Page';
import { fmtTime, lessonNow } from '../lib/lukkari';
import { tasoOf } from '../lib/taso';
import { GeneralHome, TasoPick } from './Yleinen';
import { Ensiaskeleet } from '../components/Ensiaskeleet';
import { Widgets } from '../components/Widgets';
import { LaskeTanaan } from '../components/Harjoitussuunnitelma';
import { Tanaan } from '../components/Tanaan';
import { Owl3D } from '../components/Owl';
import { Ikoni } from '../components/Ikoni';

const index = (d: Data, k?: string) => {
  if (!k || !d.settings.startYear) return -1;
  const { year, n } = parseJakso(k);
  return (year - d.settings.startYear) * 5 + n - 1;
};
const dayFmt = (t: Date) => t.toLocaleDateString('fi-FI', { weekday: 'short', day: 'numeric', month: 'numeric' });
const isoDay = (iso: string) => {
  const [y, m, dd] = iso.split('-').map(Number);
  return dayFmt(new Date(y, m - 1, dd));
};
/** "BI2-kokeeseen", "BI2- ja KE2-kokeisiin", "BI2-, KE2- ja HI3-kokeisiin" */
const toExams = (ms: Module[]) => {
  const c = ms.map((m) => m.code || m.name);
  if (c.length === 1) return <span className="nw">{c[0]}-kokeeseen</span>;
  return (
    <>
      {c.slice(0, -1).map((x) => x + '-').join(', ')} ja <span className="nw">{c[c.length - 1]}-kokeisiin</span>
    </>
  );
};
/** "tänään 14.32", "eilen", "ma 14.12." */
const when = (t: number) => {
  const a = new Date(t);
  const y = new Date();
  if (a.toDateString() === y.toDateString()) return 'tänään ' + a.toLocaleTimeString('fi-FI', { hour: '2-digit', minute: '2-digit' });
  y.setDate(y.getDate() - 1);
  return a.toDateString() === y.toDateString() ? 'eilen' : dayFmt(a);
};
/** "MAA6", "MAA6 ja ÄI5", "MAA6, ÄI5 ja HI3" */
const joinCodes = (ms: Module[]) => {
  const c = ms.map((m) => m.code || m.name);
  return c.length === 1 ? c[0] : `${c.slice(0, -1).join(', ')} ja ${c[c.length - 1]}`;
};

/** Samana päivänä olevat kokeet yhdeksi riviksi. */
const groups = (xs: { m: Module; n: number | null; date: string }[]) => {
  const out: { date: string; n: number; ms: Module[] }[] = [];
  for (const x of xs) {
    const g = out.find((o) => o.date === x.date);
    if (g) g.ms.push(x.m);
    else out.push({ date: x.date, n: x.n!, ms: [x.m] });
  }
  return out;
};

/** Seuraavaa koetta myöhemmät kokeet Tänään-palstassa. */
export function Myohemmat({ xs }: { xs: { m: Module; n: number | null; date: string }[] }) {
  if (!xs.length) return null;
  return (
    <ul className="later">
      {groups(xs).slice(0, 4).map((g) => (
        <li key={g.date}>
          <span>{joinCodes(g.ms)}</span>
          <span>{isoDay(g.date)} · {g.n} pv</span>
        </li>
      ))}
    </ul>
  );
}

/** Koeviikon otsikko etusivun yläreunassa, kun seuraavaan kokeeseen on enintään kaksi viikkoa. */
function ExamBanner({ exams }: { exams: { m: Module; n: number | null; date: string }[] }) {
  const [a, ...rest] = groups(exams);
  return (
    <div className="exb" role="group" aria-label="Seuraava koe">
      {a.n > 1 && <span className="num">{a.n}</span>}
      <div className="exb-t">
        <h2>{a.n === 0 ? 'Koe tänään' : a.n === 1 ? 'Koe huomenna' : 'päivää kokeeseen'}</h2>
        <p>
          {a.ms.map((m, i) => (
            <span key={m.id}>
              {i > 0 && ', '}
              <a href={href(`moduuli/${m.id}`)}>{m.code || m.name}</a>
            </span>
          ))}{' '}
          · {isoDay(a.date)}
        </p>
      </div>
      {rest.length > 0 && (
        <ul>
          {rest.slice(0, 4).map((g) => (
            <li key={g.date}>
              <b>{joinCodes(g.ms)}</b> {isoDay(g.date)} · {g.n} pv
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Home() {
  const d = useData()!;
  const [lk, setLk] = useState<LaksyOpen | null>(null);
  const taso = tasoOf(d);
  if (!taso) return <TasoPick />;
  if (taso !== 'lukio') return <GeneralHome />;
  if (!d.settings.startYear || !d.settings.current)
    return (
      <div className="narrow gap48 hei">
        <Owl3D size={260} />
        <div className="eyebrow">Tervetuloa</div>
        <h1 className="h1">
          Pöllö pitää kirjaa moduuleistasi ja ajoittaa kertauksen koeviikkoja varten.
        </h1>
        <p className="lead">Kerro ensin, milloin lukio alkoi ja mitkä moduulit tässä jaksossa on. Vie minuutin.</p>
        <div className="row">
          <a className="btn go big" href={href('jakso')}>Aloita jakso</a>
          <button className="btn ghost" onClick={() => updateSettings({ taso: undefined })}>En ole lukiossa</button>
        </div>
        {d.modules.length > 0 && <p className="small muted gap24">Aiemmat tietosi ({plural(d.modules.length, 'moduuli', 'moduulia')}) ovat tallessa ja näkyvät, kun jakso on valittu.</p>}
      </div>
    );

  const cur = d.settings.current;
  const { year, n: jn } = parseJakso(cur);
  const vuosi = year - d.settings.startYear + 1;
  const mem = new Map(d.modules.map((m) => [m.id, memory(cardsOfModule(d, m.id))]));
  const nowMods = d.modules.filter((m) => inJakso(m, cur)).sort((a, b) => (a.palkki ?? 9) - (b.palkki ?? 9));
  const exams = nowMods
    .map((m) => ({ m, n: daysTo(examDateOf(d, m)), date: examDateOf(d, m)! }))
    .filter((x) => x.n !== null && x.n >= 0)
    .sort((a, b) => a.n! - b.n!);
  const first = exams.filter((x) => x.n === exams[0]?.n);
  const days = [...Object.values(d.jaksot.find((j) => j.key === cur)?.examDays ?? {}), ...nowMods.map((m) => m.examDate)].filter((x): x is string => !!x).sort();
  const over = days.length > 0 && (daysTo(days[days.length - 1]) ?? 0) < 0;
  const soon = exams.length > 0 && exams[0].n! <= 14;
  const yo = yoDays(d)[0];

  return (
    <>
      {!soon && <BackupNudge />}
      {(over || nowMods.length === 0) && (
        <div className="card inset spread gap24">
          <span>{over ? `Jakso ${jn} on päättynyt.` : 'Tähän jaksoon ei ole vielä valittu moduuleja.'}</span>
          <a className="btn go" href={href(over ? `jakso?k=${nextJakso(cur)}` : 'jakso')}>
            {over ? `Aloita jakso ${parseJakso(nextJakso(cur)).n}` : 'Valitse moduulit'}
          </a>
        </div>
      )}
      <Ensiaskeleet mods={nowMods} />
      <MitaliJuhla d={d} />
      {soon && <ExamPlan d={d} head={<ExamBanner exams={exams} />} />}
      {/* koe on tärkeämpi kuin varmuuskopio */}
      {soon && <BackupNudge />}
      <div className="board">
        <Tanaan
          d={d}
          label={`Tänään · ${dayFmt(new Date())}`}
          kokeet={
            <>
          {!soon && (
              <>
            <hr />
          {first.length ? (
            <div className="ex">
              <span className="num">{first[0].n === 0 ? 'Tänään' : `${first[0].n} pv`}</span>
              <p>
                {toExams(first.map((x) => x.m))}
                <small>{isoDay(first[0].date)}</small>
              </p>
            </div>
          ) : null}
          {first.length > 0 && <Myohemmat xs={exams.slice(first.length)} />}
          {first.length ? null : (
            <div className="ex">
              <span className="num">–</span>
              <p>
                {days.length ? 'Ei tulevia kokeita tässä jaksossa.' : 'Koepäiviä ei ole asetettu.'}
                {!days.length && <small><a href={href('jakso')}>Aseta koepäivät</a></small>}
              </p>
            </div>
          )}
              </>
            )}
            {yo && (
              <a className="yo-line" href={href('yo')}>
                <b>YO</b>
                <span>
                  {yo.days === 0 ? 'tänään' : `${yo.days} pv`} · {yo.s.name} {isoDay(yo.date)}
                </span>
              </a>
            )}
            </>
          }
        >
          <div className="lt"><LaskeTanaan d={d} className="btn" /></div>
          <NowLesson laksy={(moduleId) => setLk({ moduleId })} />
          <HomeLaksyt open={setLk} />
        </Tanaan>

        <div className="board-r">
        <section className={'sheet-t' + (nowMods.length ? '' : ' sheet-0')}>
          <div className="tab">
            <h1>Jakso {jn}</h1>
            <span className="eyebrow">
              <span className="hide-xs">{vuosi}. vuosi · </span><a href={href('jakso')}>muokkaa</a>
            </span>
          </div>
          <ol className="mlist">
            {nowMods.map((m, i) => (
              <ModRow key={m.id} d={d} m={m} i={i} mem={mem} laksy={(id) => setLk({ moduleId: id })} />
            ))}
          </ol>
          {nowMods.length > 0 && <Jatka d={d} mods={nowMods} />}
        </section>
        {!soon && <ExamPlan d={d} />}
        <Widgets />

        </div>
      </div>
      {lk && <LaksyDialog {...lk} onClose={() => setLk(null)} />}
    </>
  );
}

/** Lukujärjestyksestä: tunti nyt, seuraava tai juuri päättynyt (tunnin sisällä). Muistiinpano ja läksy yhdellä napilla. */
function NowLesson({ laksy }: { laksy: (moduleId: string) => void }) {
  const d = useData()!;
  const [, tick] = useState(0);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 30000);
    return () => clearInterval(t);
  }, []);
  const l = lessonNow(d);
  const show = l.cur ? { h: l.cur, what: 'Nyt tunnilla' } : l.next ? { h: l.next, what: 'Seuraavaksi' } : l.prev && l.since <= 60 ? { h: l.prev, what: 'Äsken tunnilla' } : null;
  if (!show) return null;
  const { m, t } = show.h;
  const after = l.cur && l.next;
  return (
    <section className={'tn' + (l.cur ? ' live' : '')} aria-labelledby="tn-h">
      <h2 id="tn-h" className="eyebrow">
        {show.what} · {fmtTime(t.start)}–{fmtTime(t.end)}
      </h2>
      <a className="tn-m" href={href(`moduuli/${m.id}`)}>
        <b>{m.code}</b> <span>{m.name}</span>
      </a>
      <div className="tn-acts">
        <button className="tn-b" aria-label={`Muistiinpano: ${m.code}`} onClick={() => create('muistiinpano', m.id, subjectOf(d, m)?.code)}>
          <Ikoni n="sivu" /> Muistiinpano
        </button>
        <button className="tn-b ghost" aria-label={`Läksy: ${m.code}`} onClick={() => laksy(m.id)}>
          <Ikoni n="laksy" /> Läksy
        </button>
        <button className="tn-b ghost" aria-label={`Kysymys opettajalle: ${m.code}`} aria-expanded={asking} onClick={() => setAsking(true)}>
          <Ikoni n="kysymys" /> Kysymys
        </button>
      </div>
      <TuntiKysymykset key={m.id} moduleId={m.id} code={m.code} adding={asking} done={() => setAsking(false)} />
      {after && (
        <p className="tn-next">
          Seuraavaksi {fmtTime(after.t.start)} · <b>{after.m.code}</b> {after.m.name}
        </p>
      )}
    </section>
  );
}

function Timeline({ d, now, mem }: { d: Data; now: number; mem: Map<string, number | null> }) {
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const w = wrap.current;
    const n = w?.querySelector<HTMLElement>('.tl-j.now');
    if (w && n && w.scrollWidth > w.clientWidth) w.scrollLeft = n.offsetLeft - w.clientWidth / 2;
  }, []);
  const y0 = d.settings.startYear!;
  const years = Math.max(3, ...d.modules.map((m) => Math.floor(index(d, m.jakso) / 5) + 1));
  const cols = years * 5;
  const placed = d.modules.filter((m) => index(d, m.jakso) >= 0 && index(d, m.jakso) < cols);
  const loose = d.modules.filter((m) => !placed.includes(m));
  const subjects = d.subjects.filter((s) => placed.some((m) => m.subjectId === s.id)).sort((a, b) => a.name.localeCompare(b.name, 'fi'));
  const click = (m: Module) => go(mem.get(m.id) != null && index(d, jaksoEnd(m)) < now ? `kertaa?moduuli=${m.id}` : `moduuli/${m.id}`);
  const cls = (j: number) => (j === now ? ' now' : '') + (j % 5 === 0 ? ' ys' : '');
  return (
    <>
      <div className="tl-wrap" ref={wrap}>
        <div className="tl" style={{ gridTemplateColumns: `var(--lw) repeat(${cols}, minmax(56px, 1fr))` }}>
          <div className="tl-k" />
          {Array.from({ length: years }, (_, y) => (
            <div key={y} className="tl-y" style={{ gridColumn: `${2 + y * 5} / span 5` }}>
              <span>{y + 1}. vuosi {y0 + y}–{String(y0 + y + 1).slice(2)}</span>
            </div>
          ))}
          {Array.from({ length: cols }, (_, j) => (
            <a key={j} className={'tl-j' + (j === now ? ' now' : '')} style={{ gridColumn: 2 + j }} href={href(`jakso?k=${jaksoKey(y0 + Math.floor(j / 5), (j % 5) + 1)}`)}>
              {j === now ? 'Nyt' : (j % 5) + 1}
            </a>
          ))}
          {subjects.map((s, r) => (
            <div key={s.id} style={{ display: 'contents' }}>
              <a className="tl-s" style={{ gridRow: 3 + r }} href={href(`oppiaine/${s.id}`)}>
                <span>{s.name}</span>
              </a>
              {Array.from({ length: cols }, (_, j) => (
                <div key={j} className={'tl-c' + cls(j)} style={{ gridRow: 3 + r, gridColumn: 2 + j }}>
                  {placed
                    .filter((m) => m.subjectId === s.id && index(d, m.jakso) === j)
                    .sort((a, b) => (a.half ?? 0) - (b.half ?? 0))
                    .map((m) => (
                      <button
                        key={m.id}
                        className={'tl-b ' + memClass(mem.get(m.id))}
                        style={{ '--j': j } as CSSProperties}
                        title={`${m.code} ${m.name}${kestoLabel(m) ? ` · ${kestoLabel(m)}` : ''} · muisti ${pct(mem.get(m.id) ?? null)}${m.grade != null ? ` · arvosana ${m.grade}` : ''}${index(d, jaksoEnd(m)) < now && mem.get(m.id) != null ? ' · klikkaa: kertaa' : ''}`}
                        onClick={() => click(m)}
                      >
                        {m.code}
                      </button>
                    ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      {subjects.length === 0 && <p className="small muted">Moduulit ilmestyvät tähän, kun valitset niitä jaksoihin.</p>}
      <div className="tl-foot">
        <span className="legend"><i className="sw hi" /> muistat hyvin</span>
        <span className="legend"><i className="sw mid" /> kohtalaisesti</span>
        <span className="legend"><i className="sw lo" /> heikosti</span>
        <span className="legend"><i className="sw plan" /> ei vielä kerrattu</span>
        <span className="muted">Vanhan moduulin klikkaus aloittaa sen kertauksen.</span>
      </div>
      {loose.length > 0 && (
        <div className="loose">
          <span className="small muted">Ilman jaksoa:</span>
          {loose.map((m) => (
            <a key={m.id} className="pill" href={href(`moduuli/${m.id}`)}>
              {m.code || m.name}
            </a>
          ))}
        </div>
      )}
    </>
  );
}

/** Yksi kurssi tai moduuli listassa: nimi, koe, viimeisin sivu, muistirengas ja lisäysvalikko. */
export function ModRow({ d, m, i, mem, laksy }: { d: Data; m: Module; i: number; mem: Map<string, number | null>; laksy: (moduleId: string) => void }) {
  const ex = examDateOf(d, m);
  const n = daysTo(ex);
  const last = pagesOf(d, m.id).sort((a, b) => b.updated - a.updated)[0];
  const code = subjectOf(d, m)?.code;
  return (
    <li className="mrow">
      <span className="no">{String(i + 1).padStart(2, '0')}</span>
      <a className="mname" href={href(`moduuli/${m.id}`)}>
        {m.code ? <b>{m.code}</b> : <b>{m.name}</b>}
        {m.code && <span>{m.name}</span>}
      </a>
      <span className={'exam' + (n !== null && n >= 0 && n <= 3 ? ' soon' : '')}>
        {ex && n !== null && n >= 0 ? `Koe ${isoDay(ex)}` : ex ? 'Koe pidetty' : kestoLabel(m) ? kestoLabel(m) : m.palkki ? `Palkki ${m.palkki}` : ''}
      </span>
      {last ? (
        <a className="last" href={href(`sivu/${last.id}`)}>
          <span className="ico"><Ikoni n={ICON[last.type]} s={16} /></span>
          {pageTitle(last)}
        </a>
      ) : (
        <span className="last">Ei vielä sivuja</span>
      )}
      {mem.get(m.id) != null ? <Ring v={mem.get(m.id)!} /> : <span aria-hidden="true" />}
      <Drop btnClass="add-c" caret={false} label={<i><Ikoni n="plus" /></i>} title="Uusi sivu tai läksy" ariaLabel={`Lisää: ${m.code || m.name}`} menuClass="kinds">
        {(close) => (
          <>
            {kindsFor(code).map((k) => (
              <button key={k} role="menuitem" className="mi kind" onClick={() => (close(), create(k, m.id, code))}>
                <span className="ki" aria-hidden="true"><Ikoni n={NEW_KINDS[k].icon} s={20} /></span>
                <span>
                  <b>{NEW_KINDS[k].label}</b>
                  <span className="small muted">{NEW_KINDS[k].hint}</span>
                </span>
              </button>
            ))}
            <div className="mi-sep" role="separator" />
            <button role="menuitem" className="mi kind" onClick={() => (close(), laksy(m.id))}>
              <span className="ki" aria-hidden="true"><Ikoni n="laksy" s={20} /></span>
              <span>
                <b>Läksy</b>
                <span className="small muted">Muista, mitä pitää tehdä ensi kerraksi</span>
              </span>
            </button>
          </>
        )}
      </Drop>
    </li>
  );
}

/** Arkin alaosa: viimeksi muokatut sivut ja kansion seuraava tehtävä, niin työ jatkuu yhdellä painalluksella. */
export function Jatka({ d, mods }: { d: Data; mods: Module[] }) {
  const ids = new Set(mods.map((m) => m.id));
  const code = (id: string) => mods.find((m) => m.id === id)?.code ?? '';
  const recent = d.pages.filter((p) => ids.has(p.moduleId) && !p.deleted).sort((a, b) => b.updated - a.updated).slice(0, 3);
  const p0 = recent[0];
  const fold = folderOf(d, p0);
  const nx = p0 && fold && p0.type !== 'materiaali' ? nextName(pageTitle(p0)) : '';
  const free = nx && !d.pages.some((x) => !x.deleted && x.folderId === p0.folderId && pageTitle(x) === nx);
  return (
    <div className="jatka">
      <div className="eyebrow">Jatka siitä, mihin jäit</div>
      {recent.length ? (
        <div className="jt-row">
          {free && (
            <button className="jt next" title={`Uusi ${p0.type === 'laskuvihko' ? 'laskuvihko' : 'sivu'} ${nx} kansioon ${fold!.name}`} onClick={() => newNext(p0, nx)}>
              <b>+ {nx}</b>
              <span className="th">Seuraava tehtävä</span>
              <span className="th">{code(p0.moduleId)} · {fold!.name}</span>
            </button>
          )}
          {recent.map((p) => {
            const f = folderOf(d, p);
            return (
              <a key={p.id} className="jt" href={href(`sivu/${p.id}`)}>
                <b>
                  <span className="ico" aria-hidden="true"><Ikoni n={ICON[p.type]} /></span>
                  {pageTitle(p)}
                </b>
                <span className="th">{code(p.moduleId)}{f ? ` · ${f.name}` : ''}</span>
                <span className="th">{when(p.updated)}</span>
              </a>
            );
          })}
        </div>
      ) : (
        <p className="jt-empty muted small">Viimeksi muokatut sivut tulevat tähän, niin pääset jatkamaan yhdellä painalluksella.</p>
      )}
    </div>
  );
}

/** Muistiaikajana: kaikki moduulit ja kuinka hyvin ne muistaa nyt (Tilastot-sivulla). */
export function MuistiAikajana() {
  const d = useData()!;
  const cur = d.settings.current;
  if (tasoOf(d) !== 'lukio' || !d.settings.startYear || !cur) return null;
  const now = index(d, cur);
  const mem = new Map(d.modules.map((m) => [m.id, memory(cardsOfModule(d, m.id))]));
  const weakest = d.modules
    .filter((m) => mem.get(m.id) != null && index(d, jaksoEnd(m)) < now && mem.get(m.id)! < 0.75)
    .sort((a, b) => mem.get(a.id)! - mem.get(b.id)!)
    .slice(0, 3);
  return (
    <section className="sheet">
      <div className="sec-h">
        <h2>Muistiaikajana</h2>
        <p className="muted">Kaikki moduulisi ja kuinka hyvin muistat ne nyt.</p>
        {weakest.length > 0 && (
          <div className="weak">
            Haalistumassa
            {weakest.map((m) => (
              <a key={m.id} href={href(`kertaa?moduuli=${m.id}`)}>
                {m.code} {pct(mem.get(m.id)!)}
              </a>
            ))}
          </div>
        )}
      </div>
      <Timeline d={d} now={now} mem={mem} />
    </section>
  );
}
