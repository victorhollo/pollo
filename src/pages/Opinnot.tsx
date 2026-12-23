// Opinnot: opintopisteet, suunnitelma jaksoittain, päättöarvosanojen arvio ja YO-kokeiden kokoonpano.
import { Kirjahylly } from '../components/Kirjahylly';
import { useData, type Data } from '../lib/db';
import { fmtAvg } from '../lib/grades';
import { aineittain, OPPIMAARA, PAIKALLINEN_OP, ryhmaOf, suunnitelma, VALINNAISET_MIN, yhteensa, yoKokoonpano, type ModInfo, type Tila } from '../lib/opinnot';
import { useMorph } from '../lib/morph';
import { href } from '../lib/router';
import { SubTabs } from '../components/ui';
import { guessJakso } from './Jakso';
import { Ikoni } from '../components/Ikoni';

const TILA: Record<Tila, string> = { suoritettu: 'suoritettu', hylatty: 'hylätty', kesken: 'kesken', odottaa: 'odottaa arvosanaa', tuleva: 'suunniteltu' };
const op = (n: number) => `${n.toLocaleString('fi-FI')} op`;
/** Päättöarvosanan arvio: keskiarvo pyöristettynä (8,50 → 9). Opettaja päättää lopullisen. */
const pyorista = (x: number) => Math.min(10, Math.max(4, Math.floor(x + 0.5)));

function Chip({ x }: { x: ModInfo }) {
  return (
    <a className={'op-chip ' + x.tila} href={href(`moduuli/${x.m.id}`)} title={`${x.m.code} ${x.m.name}: ${TILA[x.tila]}, ${op(x.op)}`}>
      {x.m.code}
      <span className="sr">, {TILA[x.tila]}</span>
    </a>
  );
}

function Kpis({ d, current }: { d: Data; current: string }) {
  const y = yhteensa(d, current);
  const rows = aineittain(d, current).filter((r) => r.avg !== null);
  const arviot = rows.map((r) => pyorista(r.avg!));
  const ka = arviot.length ? arviot.reduce((a, b) => a + b, 0) / arviot.length : null;
  const m3 = useMorph<HTMLDivElement>('blocks');
  return (
    <section className="card dark op-kpis" aria-label="Yhteenveto">
      <div className="ti-kpis">
        <div>
          <h2 className="eyebrow">Opintopisteet</h2>
          <p className="ti-v">
            <span className="num">{y.done}</span> / {OPPIMAARA}
          </p>
          <p className="muted small">{y.planned > y.done ? `Suunnitelmassa ${op(y.planned)}` : 'Lukion oppimäärä on 150 op.'}</p>
        </div>
        <div>
          <h2 className="eyebrow">Pakolliset</h2>
          <p className="ti-v">
            <span className="num">{y.pakolliset.done}</span> / {y.pakolliset.target}
          </p>
          <p className="muted small">{y.pakolliset.target === 102 ? 'pitkällä matematiikalla' : 'lyhyellä matematiikalla'}</p>
        </div>
        <div>
          <h2 className="eyebrow">Valinnaiset</h2>
          <p className="ti-v">
            <span className="num">{y.valtakunnalliset.done}</span> / {VALINNAISET_MIN}
          </p>
          <p className="muted small">{y.valtakunnalliset.done >= VALINNAISET_MIN ? 'valtakunnalliset, vähimmäismäärä täynnä' : `valtakunnalliset, suunnitelmassa ${op(y.valtakunnalliset.planned)}`}</p>
        </div>
        <div>
          <h2 className="eyebrow">Keskiarvo, arvio</h2>
          <p className="ti-v">
            <span className="num">{ka === null ? '–' : fmtAvg(ka)}</span>
          </p>
          <p className="muted small">{ka === null ? 'Arvosanoista moduulien sivuilla' : `${rows.length} aineen päättöarvosanoista`}</p>
        </div>
      </div>
      <div className="op-w" ref={m3.ref} role="img" aria-label={`Suoritettu ${y.done} op, suunniteltu yhteensä ${y.planned} op, oppimäärä ${OPPIMAARA} op`}>
        {Array.from({ length: OPPIMAARA }, (_, i) => (
          <i key={i} className={i < y.done ? 'dn' : i < y.planned ? 'pl' : 'no'} />
        ))}
      </div>
      <p className="op-bar-k small">
        <span><i className="dn" /> suoritettu, 1 ruutu = 1 op</span>
        <span><i className="pl" /> suunniteltu</span>
        <span className="muted">{y.planned >= OPPIMAARA ? 'Suunnitelma riittää 150 opintopisteeseen.' : `Suunnitelmasta puuttuu vielä ${op(OPPIMAARA - y.planned)}.`}</span>
      </p>
    </section>
  );
}

function Suunnitelma({ d, current }: { d: Data; current: string }) {
  const s = suunnitelma(d, current);
  const start = s.rows[0]?.year ?? 0;
  return (
    <section className="card ti-sec" aria-labelledby="op-su">
      <div className="ti-head">
        <h2 id="op-su">Suunnitelma</h2>
        <span className="small muted">Moduulit jaksoittain. Jakson nimestä pääset lisäämään moduuleja.</span>
      </div>
      <div className="op-years">
        {s.rows.map((r) => (
          <div className="op-year" key={r.year}>
            <h3 className="op-yh">
              {r.year - start + 1}. vuosi <span className="muted">{r.year}–{String(r.year + 1).slice(2)}</span>
              <span className="op-ysum">{op(r.jaksot.reduce((t, j) => t + j.op, 0))}</span>
            </h3>
            <ol className="op-grid">
              {r.jaksot.map((j, i) => (
                <li key={j.key} className={j.key === current ? 'now' : ''}>
                  <a className="op-jh" href={href(`jakso?k=${j.key}`)}>
                    <span>Jakso {i + 1}</span>
                    <span className="sr">, {r.year - start + 1}. vuosi</span>
                    {j.key === current && <em>nyt</em>}
                    <b>{j.op ? op(j.op) : '–'}</b>
                  </a>
                  {j.mods.length > 0 && (
                    <div className="op-chips">
                      {j.mods.map((x) => (
                        <Chip key={x.m.id} x={x} />
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
      {s.ilman.length > 0 && (
        <p className="op-ilman small">
          <span className="muted">Ilman jaksoa:</span>
          {s.ilman.map((x) => (
            <Chip key={x.m.id} x={x} />
          ))}
        </p>
      )}
      <p className="op-key small muted" aria-hidden="true">
        {(['suoritettu', 'kesken', 'odottaa', 'tuleva', 'hylatty'] as Tila[]).map((t) => (
          <span key={t}>
            <i className={'op-chip ' + t} /> {TILA[t]}
          </span>
        ))}
      </p>
    </section>
  );
}

function Aineittain({ d, current }: { d: Data; current: string }) {
  const rows = aineittain(d, current);
  return (
    <section className="card ti-sec" aria-labelledby="op-ai">
      <div className="ti-head">
        <h2 id="op-ai">Aineittain</h2>
        <span className="small muted">Päättöarvosanan arvio on opintopisteillä painotettu keskiarvo.</span>
      </div>
      <ul className="op-aineet">
        {rows.map((r) => {
          const liikaa = r.hylatty > r.raja;
          return (
            <li key={r.s.id}>
              <a href={href(`oppiaine/${r.s.id}`)}>
                <span className="nm">{r.s.name}</span>
                <span className="meta small muted">
                  {op(r.done)} suoritettu{r.planned > r.done ? ` · suunnitelmassa ${op(r.planned)}` : ''}
                  {r.hylatty > 0 ? (
                    <span className={liikaa ? 'bad' : ''}>
                      {' '}
                      · hylätty {op(r.hylatty)}, sallitaan {op(r.raja)}
                      {liikaa ? ' – liikaa' : ''}
                    </span>
                  ) : null}
                </span>
                {r.puuttuu.length > 0 && <span className="miss small">Pakollisia lisäämättä: {r.puuttuu.join(', ')}</span>}
                <span className="gr">
                  {r.avg === null ? (
                    <span className="muted small">{r.mods.some((x) => x.m.grade === 'S') ? 'suoritettu (S)' : 'ei arvosanoja'}</span>
                  ) : (
                    <>
                      <span className="num">{pyorista(r.avg)}</span>
                      <span className="small muted">ka {fmtAvg(r.avg)}</span>
                    </>
                  )}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
      <p className="ti-note small muted">
        Hylättyjä moduuleja saa olla aineen laajuuden mukaan: 2–5 op ei yhtään, 6–11 op enintään 2 op, 12–17 op enintään 4 op ja 18 op tai yli enintään 6 op. Koulun omat moduulit (ei LOPSissa) lasketaan {PAIKALLINEN_OP} op:n laajuisiksi
        eivätkä ne vaikuta arvosanaan. Lopullisen arvosanan päättää opettaja.
      </p>
    </section>
  );
}

function Yo({ d }: { d: Data }) {
  const y = yoKokoonpano(d);
  const all = y.checks.every((c) => c.ok);
  return (
    <section className="card ti-sec" aria-labelledby="op-yo">
      <div className="ti-head">
        <h2 id="op-yo">YO-kokeet</h2>
        <a className="small" href={href('yo')}>
          Valitse kokeet ja kirjoituskerrat<Ikoni n="oikea" s={16} className="per" />
        </a>
      </div>
      {y.kokeet.length > 0 ? (
        <p className="op-yo-list">
          {y.kokeet.map((s) => (
            <span key={s.id} className="op-yo-k">
              <b>{s.name}</b> <span className="muted small">{ryhmaOf(s.code)}</span>
            </span>
          ))}
        </p>
      ) : (
        <p className="muted">Et ole vielä merkinnyt YO-kokeita. Merkitse ne YO-sivulla, niin näet täyttyykö tutkinto.</p>
      )}
      <ul className="op-checks">
        {y.checks.map((c) => (
          <li key={c.text} className={c.ok ? 'op-ok' : 'op-no'}>
            <span className="ic" aria-hidden="true">{c.ok ? <Ikoni n="ok" s={16} /> : '!'}</span>
            <span>
              <span className="sr">{c.ok ? 'Kunnossa: ' : 'Puuttuu: '}</span>
              {c.text}
              {c.hint && <span className="small muted"> {c.hint}</span>}
            </span>
          </li>
        ))}
      </ul>
      {all && <p className="ti-note small muted">Kokoonpano täyttää tutkinnon vaatimukset.</p>}
      {!all && y.ehdolla.length > 0 && <p className="ti-note small muted">Aineistasi YO-kokeen voi kirjoittaa myös: {y.ehdolla.map((s) => s.name).join(', ')}.</p>}
    </section>
  );
}

export function OpinnotPage() {
  const d = useData()!;
  const current = d.settings.current ?? guessJakso();
  return (
    <div className="narrow ti op">
      <div className="crumb">
        <a href={href('')}>Etusivu</a>
      </div>
      <h1 className="h1">Opinnot</h1>
      <SubTabs items={[['opinnot', 'Opinnot'], ['yo', 'YO-kokeet']]} on="opinnot" label="Opinnot" />
      {d.modules.length === 0 ? (
        <section className="card ti-sec">
          <p>Täällä näet opintopisteet, suunnitelman jaksoittain ja arvion päättöarvosanoista, kun lisäät moduuleja.</p>
          <a className="btn primary" href={href('jakso')}>
            Lisää jakson moduulit
          </a>
        </section>
      ) : (
        <>
          <Kpis d={d} current={current} />
          <Kirjahylly d={d} />
          <Suunnitelma d={d} current={current} />
          <Aineittain d={d} current={current} />
          <Yo d={d} />
        </>
      )}
    </div>
  );
}
