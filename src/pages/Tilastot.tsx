// Tilastot: putki, viikon vastaukset, aktiivisuuskalenteri, tulevat päivät, korttien tila, aineiden muisti ja arvosanat.
// Kaikki lasketaan omista tiedoista tässä laitteessa.
import { lazy, Suspense, useEffect, useRef, useState, type PointerEvent as PE, type ReactNode } from 'react';
import { Safe, useIdle } from '../components/Owl';
import { liveCards, livePages, useData, type Data } from '../lib/db';
import { average, fmtAvg, overall } from '../lib/grades';
import { href } from '../lib/router';
import { SubTabs } from '../components/ui';
import { MuistiAikajana } from './Home';
import { hmin, studyStats } from '../lib/focus';
import { activity, bestStreak, cardCounts, forecast, LEVELS, level, memory, minutesFor, plural, streak, subjectMemory, weekAnswers, type Day } from '../lib/stats';

const DAY = ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la'];
const MONTH = ['tammi', 'helmi', 'maalis', 'huhti', 'touko', 'kesä', 'heinä', 'elo', 'syys', 'loka', 'marras', 'joulu'];
const dm = (t: number) => `${new Date(t).getDate()}.${new Date(t).getMonth() + 1}.`;
const wdm = (t: number) => `${DAY[new Date(t).getDay()]} ${dm(t)}`;
const vast = (n: number) => plural(n, 'vastaus', 'vastausta');

/** Vihjelaatikko kaavion päällä: hiiri tai napautus näyttää; hiiren poistuminen tai napautus muualle piilottaa. */
function useTip() {
  const box = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{
    x: number;
    y: number;
    edge: string;
    body: ReactNode;
  } | null>(null);
  const edge = (x: number, w: number) => (x < 110 ? ' l' : x > w - 110 ? ' r' : '');
  const at = (p: { x: number; y: number; body: ReactNode } | null) => setTip(p && { ...p, edge: edge(p.x, box.current?.clientWidth ?? 0) });
  const show = (el: Element, body: ReactNode) => {
    const b = box.current!.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2 - b.left;
    // reunoilla laatikko aukeaa sisäänpäin, ettei se mene ruudun ulkopuolelle
    setTip({
      x,
      y: r.top - b.top,
      edge: edge(x, b.width),
      body,
    });
  };
  useEffect(() => {
    if (!tip) return;
    const out = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setTip(null);
    document.addEventListener('pointerdown', out);
    return () => document.removeEventListener('pointerdown', out);
  }, [!tip]);
  const view = tip && (
    <div className={'ti-tip' + tip.edge} role="presentation" style={{ left: tip.x, top: tip.y }}>
      {tip.body}
    </div>
  );
  const leave = (e: PE) => e.pointerType !== 'touch' && setTip(null);
  return { box, show, at, leave, view };
}

export function Kpis({ d }: { d: Data }) {
  const s = streak(d);
  const best = bestStreak(d);
  const w = weekAnswers(d);
  const live = liveCards(d);
  const mem = memory(live);
  const seen = live.filter((c) => c.srs.state !== 0).length;
  const o = overall(d.modules);
  const today = activity(d, 1)[0].find((x) => x.today)!.n > 0;
  const sub = !today && s ? 'Kertaa tänään, niin putki jatkuu.' : !s ? 'Kertaa tänään, niin putki alkaa.' : best > s ? `Pisin putki ${best} pv` : 'Pisin tähän mennessä';
  return (
    <section className="card dark ti-kpis" aria-label="Yhteenveto">
      <div>
        <h2 className="eyebrow">Putki</h2>
        <p className="ti-v">
          <span className="num">{s}</span> {s === 1 ? 'päivä' : 'päivää'}
        </p>
        <p className="muted small">{sub}</p>
      </div>
      <div>
        <h2 className="eyebrow">7 päivää</h2>
        <p className="ti-v">
          <span className="num">{w.now}</span> {w.now === 1 ? 'vastaus' : 'vastausta'}
        </p>
        <p className="muted small">Edelliset 7 pv: {w.before}</p>
      </div>
      <div>
        <h2 className="eyebrow">Muisti</h2>
        <p className="ti-v">
          <span className="num">{mem === null ? '–' : Math.round(mem * 100)}</span> {mem === null ? '' : '%'}
        </p>
        <p className="muted small">{seen ? `${plural(seen, 'kortti', 'korttia')} kerrattu` : 'Ei vielä kerrattuja kortteja'}</p>
      </div>
      <div>
        <h2 className="eyebrow">Keskiarvo</h2>
        <p className="ti-v">
          <span className="num">{o ? fmtAvg(o.avg) : '–'}</span>
        </p>
        <p className="muted small">{o ? `${plural(o.n, 'arvosana', 'arvosanaa')} · ${plural(o.subjects, 'aine', 'ainetta')}` : 'Ei vielä arvosanoja'}</p>
      </div>
    </section>
  );
}

const tipOf = (x: Day) => (
  <>
    <b>{wdm(x.t)}</b> · {x.n ? vast(x.n) : 'ei opiskelua'}
    {x.cards > 0 && x.quiz > 0 && (
      <small>
        {plural(x.cards, 'kortti', 'korttia')}, {plural(x.quiz, 'visakysymys', 'visakysymystä')}
      </small>
    )}
    {!x.cards && x.quiz > 0 && <small>visakysymyksiä</small>}
  </>
);

const Heat3D = lazy(() => import('../three/HeatScene'));
const view3 = () => {
  try {
    return localStorage.getItem('pollo.heat') !== '2d';
  } catch {
    return true;
  }
};

export function Heat({ d }: { d: Data }) {
  const [d3, setD3] = useState(view3);
  const [ready, setReady] = useState(false);
  const idle = useIdle();
  const pick = (on: boolean) => {
    setReady(false);
    setD3(on);
    try {
      localStorage.setItem('pollo.heat', on ? '3d' : '2d');
    } catch {
      /* yksityinen selaus */
    }
  };
  const weeks = activity(d, 16);
  const days = weeks.flat().filter((x) => !x.future);
  const active = days.filter((x) => x.n > 0);
  const total = active.reduce((a, x) => a + x.n, 0);
  const top = active.reduce<Day | null>((a, x) => (!a || x.n > a.n ? x : a), null);
  const tip = useTip();
  // kuukauden nimi sen viikon kohdalle, jolla kuun 1. päivä on; ensimmäinen sarake saa nimen, jos tilaa on
  const months = weeks.map((w, i) => {
    const first = w.find((x) => new Date(x.t).getDate() === 1);
    if (first) return MONTH[new Date(first.t).getMonth()];
    if (i === 0 && !weeks.slice(1, 3).some((v) => v.some((x) => new Date(x.t).getDate() === 1))) return MONTH[new Date(w[0].t).getMonth()];
    return '';
  });
  const summary = `16 viikkoa: opiskelit ${plural(active.length, 'päivänä', 'päivänä')} ${days.length} päivästä, yhteensä ${vast(total)}.`;
  return (
    <section className="card ti-sec" aria-labelledby="ti-act">
      <div className="ti-head">
        <h2 id="ti-act">Aktiivisuus</h2>
        <span className="small muted">16 viikkoa</span>
        <div className="seg ti-seg" role="group" aria-label="Näkymä">
          <button aria-pressed={d3} onClick={() => pick(true)}>Maisema</button>
          <button aria-pressed={!d3} onClick={() => pick(false)}>Ruudukko</button>
        </div>
      </div>
      <div className="ti-act">
        <div className={'ti-heat-w' + (d3 ? ' d3' : '')} ref={tip.box} onPointerLeave={tip.leave}>
          {d3 ? (
            <div className={'hs' + (ready ? ' on' : '')} role="img" aria-label={summary}>
              {idle && (
                <Safe onFail={() => setD3(false)}>
                  <Suspense fallback={null}>
                    <Heat3D key={`${total}-${active.length}-${days.length}`} weeks={weeks} months={months} days={['ma', '', 'ke', '', 'pe', '', 'su']} tip={tipOf} onTip={tip.at} onReady={() => setReady(true)} onFail={() => setD3(false)} />
                  </Suspense>
                </Safe>
              )}
            </div>
          ) : (
          <div className="ti-heat" role="img" aria-label={summary}>
            <span />
            {months.map((m, i) => (
              <span key={'m' + i} className="ti-mo" aria-hidden="true">
                {m}
              </span>
            ))}
            {[0, 1, 2, 3, 4, 5, 6].map((r) => [
              <span key={'d' + r} className="ti-dn" aria-hidden="true">
                {DAY[(r + 1) % 7]}
              </span>,
              ...weeks.map((w) => {
                const x = w[r];
                if (x.future) return <span key={x.t} className="ti-c fut" />;
                return <span key={x.t} className={`ti-c l${level(x.n)}${x.today ? ' now' : ''}`} onPointerEnter={(e) => tip.show(e.currentTarget, tipOf(x))} />;
              }),
            ])}
          </div>
          )}
          {tip.view}
        </div>
        <dl className="ti-side">
          <div>
            <dt>Opiskelupäiviä</dt>
            <dd>
              <span className="num">{active.length}</span> / {days.length}
            </dd>
          </div>
          <div>
            <dt>Keskimäärin</dt>
            <dd>{active.length ? `${vast(Math.round(total / active.length))} opiskelupäivänä` : '–'}</dd>
          </div>
          <div>
            <dt>Vilkkain päivä</dt>
            <dd>{top ? `${wdm(top.t)} · ${vast(top.n)}` : '–'}</dd>
          </div>
        </dl>
      </div>
      <div className="ti-legend" aria-hidden="true">
        <span>Vastauksia päivässä</span>
        {['0', ...LEVELS.map((x, i) => (LEVELS[i + 1] ? `${x}–${LEVELS[i + 1] - 1}` : `${x}+`))].map((t, i) => (
          <span key={t}>
            <i className={`ti-c l${i}`} />
            {t}
          </span>
        ))}
      </div>
      <details className="ti-tbl">
        <summary>Näytä lukuina</summary>
        <div className="ti-scroll">
          <table>
            <caption className="sr">Vastaukset päivittäin, uusin viikko ensin</caption>
            <thead>
              <tr>
                <th scope="col">Viikko</th>
                {[1, 2, 3, 4, 5, 6, 0].map((i) => (
                  <th key={i} scope="col">
                    {DAY[i]}
                  </th>
                ))}
                <th scope="col">Yht.</th>
              </tr>
            </thead>
            <tbody>
              {[...weeks].reverse().map((w) => (
                <tr key={w[0].t}>
                  <th scope="row">{dm(w[0].t)}</th>
                  {w.map((x) => (
                    <td key={x.t} className={x.n ? '' : 'z'}>
                      {x.future ? '' : x.n}
                    </td>
                  ))}
                  <td className="sum">{w.reduce((a, x) => a + x.n, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

export function Forecast({ d }: { d: Data }) {
  const f = forecast(d, 7);
  const max = Math.max(1, ...f.map((x) => x.n));
  const sum = f.reduce((a, x) => a + x.n, 0);
  const peak = f.reduce((a, x) => (x.n > a.n ? x : a), f[0]);
  const tip = useTip();
  return (
    <section className="card ti-sec" aria-labelledby="ti-fc">
      <div className="ti-head">
        <h2 id="ti-fc">Tulevat 7 päivää</h2>
        {sum > 0 && <span className="small muted">{`${plural(sum, 'kortti', 'korttia')} · noin ${minutesFor(sum)} min`}</span>}
      </div>
      {!sum ? (
        <p className="muted">
          {liveCards(d).length ? 'Seuraavan viikon aikana ei tule kertauksia.' : 'Kun teet kortteja, näet täältä, montako kertausta tulee joka päivä.'}
        </p>
      ) : (
        <>
          <div className="ti-fc-w" ref={tip.box} onPointerLeave={tip.leave}>
            <ol className="ti-fc">
              {f.map((x) => {
                const label = x.today ? 'tänään' : DAY[new Date(x.t).getDay()];
                const say = `${x.today ? 'Tänään' : wdm(x.t)}: ${plural(x.n, 'kortti', 'korttia')}${x.n ? `, noin ${minutesFor(x.n)} min` : ''}`;
                return (
                  <li
                    key={x.t}
                    className={x.today ? 'now' : ''}
                    onPointerEnter={(e) =>
                      tip.show(
                        e.currentTarget.querySelector('.bar') ?? e.currentTarget,
                        <>
                          <b>{x.today ? 'Tänään' : wdm(x.t)}</b> · {plural(x.n, 'kortti', 'korttia')}
                          {x.n > 0 && <small>noin {minutesFor(x.n)} min</small>}
                        </>,
                      )
                    }
                  >
                    <span className="sr">{say}</span>
                    <span className="plot" aria-hidden="true">
                      {(x.today || (x === peak && x.n > 0)) && <b className="val">{x.n}</b>}
                      {x.n > 0 && (
                        <span
                          className="bar"
                          style={{
                            height: `${Math.max(3, (x.n / max) * 100)}%`,
                          }}
                        />
                      )}
                    </span>
                    <span className="lab" aria-hidden="true">
                      {label}
                    </span>
                  </li>
                );
              })}
            </ol>
            {tip.view}
          </div>
          <p className="small muted ti-note">Tänään mukana myös uudet kortit. Muina päivinä näkyvät kertaukset, jotka tulevat silloin.</p>
        </>
      )}
    </section>
  );
}

function Status({ d }: { d: Data }) {
  const live = liveCards(d);
  const c = cardCounts(live);
  const livePg = new Set(livePages(d).map((p) => p.id));
  const paused = d.cards.filter((x) => x.paused && livePg.has(x.pageId)).length;
  const parts = [
    { k: 'fresh', name: 'Uudet', n: c.fresh },
    { k: 'learning', name: 'Opettelussa', n: c.learning },
    { k: 'known', name: 'Osatut', n: c.known },
  ];
  const share = (n: number) => Math.round((n / c.total) * 100);
  return (
    <section className="card ti-sec" aria-labelledby="ti-st">
      <div className="ti-head">
        <h2 id="ti-st">Kortit</h2>
        {c.total > 0 && <span className="small muted">{plural(c.total, 'kortti', 'korttia')}</span>}
      </div>
      {c.total ? (
        <>
          <div className="ti-seg" aria-hidden="true">
            {parts
              .filter((p) => p.n)
              .map((p) => (
                <span key={p.k} className={p.k} style={{ flexGrow: p.n }}>
                  {share(p.n) >= 12 && `${share(p.n)} %`}
                </span>
              ))}
          </div>
          <ul className="ti-key">
            {parts.map((p) => (
              <li key={p.k}>
                <i className={p.k} aria-hidden="true" />
                <span>{p.name}</span>
                <b>{p.n}</b>
                <span className="muted">{share(p.n)} %</span>
              </li>
            ))}
          </ul>
          <p className="small muted ti-note">
            Osattu kortti pysyy muistissa ainakin kolme viikkoa.
            {paused ? ` ${plural(paused, 'kortti', 'korttia')} on tauolla, ne eivät ole mukana.` : ''}
          </p>
        </>
      ) : (
        <p className="muted">Kortteja ei vielä ole. Tee niitä muistiinpanoista, niin näet täällä, miten ne edistyvät.</p>
      )}
    </section>
  );
}

export function Muisti({ d }: { d: Data }) {
  const rows = subjectMemory(d);
  return (
    <section className="card ti-sec" aria-labelledby="ti-mem">
      <div className="ti-head">
        <h2 id="ti-mem">Aineiden muisti</h2>
        {rows.length > 1 && <span className="small muted">heikoin ensin</span>}
      </div>
      {rows.length ? (
        <>
          <ul className="ti-bars">
            {rows.map(({ s, n, mem }) => (
              <li key={s.id}>
                <a href={href(`oppiaine/${s.id}`)}>
                  <span className="nm">{s.name}</span>
                  <span className="small muted">{plural(n, 'kortti', 'korttia')}</span>
                  {mem === null ? (
                    <span className="v muted small">ei vielä kerrattu</span>
                  ) : (
                    <>
                      <span className="track" aria-hidden="true">
                        <span className={mem < 0.5 ? 'fill lo' : 'fill'} style={{ width: `${Math.max(2, mem * 100)}%` }} />
                      </span>
                      <span className="v">
                        {Math.round(mem * 100)} %{mem < 0.5 && <em> · heikko</em>}
                      </span>
                    </>
                  )}
                </a>
              </li>
            ))}
          </ul>
          <p className="small muted ti-note">Arvio siitä, kuinka varmasti muistat aineen kortit juuri nyt. Alle 50 % on heikko: kertaa se ensin.</p>
        </>
      ) : (
        <p className="muted">Kun kertaat kortteja, näet täällä, mikä aine on parhaiten ja mikä heikoimmin muistissa.</p>
      )}
    </section>
  );
}

export function Arvosanat({ d }: { d: Data }) {
  const rows = d.subjects
    .map((s) => ({
      s,
      a: average(d.modules.filter((m) => m.subjectId === s.id)),
    }))
    .filter(
      (
        x,
      ): x is { s: (typeof d.subjects)[number]; a: { avg: number; n: number } } => !!x.a,
    )
    .sort((a, b) => b.a.avg - a.a.avg || a.s.name.localeCompare(b.s.name, 'fi'));
  return (
    <section className="card ti-sec" aria-labelledby="ti-gr">
      <div className="ti-head">
        <h2 id="ti-gr">Arvosanat</h2>
        {rows.length > 0 && <a className="small" href={href('opinnot')}>Päättöarvosanojen arvio →</a>}
      </div>
      {rows.length ? (
        <ul className="ti-bars gr">
          {rows.map(({ s, a }) => (
            <li key={s.id}>
              <a href={href(`oppiaine/${s.id}`)}>
                <span className="nm">{s.name}</span>
                <span className="small muted">{plural(a.n, 'arvosana', 'arvosanaa')}</span>
                <span className="track" aria-hidden="true">
                  <span
                    className="fill"
                    style={{
                      width: `${Math.max(2, ((a.avg - 4) / 6) * 100)}%`,
                    }}
                  />
                </span>
                <span className="v">{fmtAvg(a.avg)}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Merkitse arvosana moduulin sivulle, kun saat sen. Täällä näet sitten aineiden keskiarvot.</p>
      )}
    </section>
  );
}

function Opiskelu({ d }: { d: Data }) {
  const st = studyStats(d);
  const max = Math.max(1, ...st.days.map((x) => x.min));
  const top = st.mods.slice(0, 5);
  const mmax = Math.max(1, ...top.map((x) => x.min));
  const tip = useTip();
  return (
    <section className="card ti-sec" aria-labelledby="ti-op">
      <div className="ti-head">
        <h2 id="ti-op">Opiskeluaika</h2>
        {st.total > 0 && <span className="small muted">{`7 päivää ${hmin(st.week)} · yhteensä ${hmin(st.total)}`}</span>}
      </div>
      {!st.total ? (
        <p className="muted">Paina moduulin sivulla Keskity, niin ajastin laskee 25 minuutin jaksot ja näet täällä, paljonko olet opiskellut.</p>
      ) : (
        <div className="ti-study">
          <div className="ti-fc-w" ref={tip.box} onPointerLeave={tip.leave}>
            <ol className="ti-fc">
              {st.days.map((x) => (
                <li
                  key={x.t}
                  className={x.today ? 'now' : ''}
                  onPointerEnter={(e) => tip.show(e.currentTarget.querySelector('.bar') ?? e.currentTarget, <><b>{x.today ? 'Tänään' : wdm(x.t)}</b> · {hmin(x.min)}</>)}
                >
                  <span className="sr">{`${x.today ? 'Tänään' : wdm(x.t)}: ${hmin(x.min)}`}</span>
                  <span className="plot" aria-hidden="true">
                    {x.today && <b className="val">{x.min}</b>}
                    {x.min > 0 && <span className="bar" style={{ height: `${Math.max(3, (x.min / max) * 100)}%` }} />}
                  </span>
                  <span className="lab" aria-hidden="true">{x.today ? 'tänään' : DAY[new Date(x.t).getDay()]}</span>
                </li>
              ))}
            </ol>
            {tip.view}
          </div>
          <div>
            <h3 className="eyebrow">Moduulit, 30 päivää</h3>
            {top.length ? (
              <ul className="ti-mods">
                {top.map((x) => (
                  <li key={x.m?.id ?? '-'}>
                    {x.m ? <a className="nm" href={href(`moduuli/${x.m.id}`)}>{x.m.code} {x.m.name}</a> : <span className="nm">Ilman moduulia</span>}
                    <span className="bar" style={{ width: `${(x.min / mmax) * 100}%` }} aria-hidden="true" />
                    <span className="v small">{hmin(x.min)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">Ei opiskelua viimeiseen 30 päivään.</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export function TilastotPage() {
  const d = useData()!;
  return (
    <div className="narrow ti">
      <div className="crumb">
        <a href={href('')}>Etusivu</a>
      </div>
      <h1 className="h1">Tilastot</h1>
      <SubTabs items={[['tilastot', 'Tilastot'], ['viikko', 'Viikko']]} on="tilastot" label="Tilastot" />
      <Kpis d={d} />
      <Heat d={d} />
      <Opiskelu d={d} />
      <div className="ti-two">
        <Forecast d={d} />
        <Status d={d} />
      </div>
      <div className="ti-two">
        <Muisti d={d} />
        <Arvosanat d={d} />
      </div>
      <MuistiAikajana />
    </div>
  );
}
