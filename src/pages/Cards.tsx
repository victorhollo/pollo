// Korttiselain: moduulin, oppiaineen tai kaikki kortit yhdessä listassa. Haku, suodattimet, järjestys, muokkaus ja vienti.
// Tauolla olevat kortit näkyvät myös, jotta ne löytää ja voi palauttaa. Roskakorissa olevien sivujen kortit eivät näy.
import { useState } from 'react';
import { CardEdit } from '../components/CardEdit';
import { CardExport } from '../components/CardExport';
import { CardImg } from '../components/CardImg';
import { OccImg } from '../components/Occlusion';
import { MathText } from '../components/MathText';
import { deleteCards, restoreCard, useData, type Card, type Data } from '../lib/db';
import { go, href } from '../lib/router';
import { endOfDay, type Srs } from '../lib/srs';
import { cardStatus, plural } from '../lib/stats';
import { pageTitle } from '../lib/title';
import { LEECH } from './Review';
import { Ikoni } from '../components/Ikoni';
import { Drop } from '../components/Drop';
import { toast } from '../App';

type Filter = 'all' | 'new' | 'due' | 'learn' | 'know' | 'leech' | 'paused';
type Sort = 'uusin' | 'vanhin' | 'seuraava' | 'unohtuu' | 'aakkos';
const FILTERS: [Filter, string][] = [
  ['all', 'Kaikki'],
  ['new', 'Uudet'],
  ['due', 'Kerrattavat'],
  ['learn', 'Opettelussa'],
  ['know', 'Osatut'],
  ['leech', 'Usein unohtuvat'],
  ['paused', 'Tauolla'],
];
const SORTS: [Sort, string][] = [
  ['uusin', 'Uusin ensin'],
  ['vanhin', 'Vanhin ensin'],
  ['seuraava', 'Seuraava kertaus'],
  ['unohtuu', 'Eniten unohtunut'],
  ['aakkos', 'Aakkosjärjestys'],
];
const STEP = 200;
const DAY = 864e5;

const sides = (c: Card) => [c.srs, c.rev].filter((s): s is Srs => !!s);
const lapses = (c: Card) => Math.max(...sides(c).map((s) => s.lapses));
/** Sanakortti on kerrattavana, jos jompikumpi suunta on. */
function status(c: Card, until: number): Exclude<Filter, 'all' | 'leech'> {
  if (c.paused) return 'paused';
  const s = cardStatus(c);
  return s !== 'new' && sides(c).some((x) => x.state !== 0 && x.due <= until) ? 'due' : s;
}
/** Seuraavan kertauksen hetki; uudet ja tauolla olevat loppuun. */
function nextAt(c: Card) {
  if (c.paused) return Infinity;
  const seen = sides(c).filter((s) => s.state !== 0);
  return seen.length ? Math.min(...seen.map((s) => s.due)) : Number.MAX_VALUE;
}
function nextTxt(c: Card, until: number) {
  if (c.paused) return 'Tauolla, ei tule kertaukseen';
  const at = nextAt(c);
  if (at === Number.MAX_VALUE) return 'Ei vielä kerrattu';
  if (at <= until) return 'Kerrataan tänään';
  const days = Math.ceil((at - until) / DAY);
  if (days === 1) return 'Seuraava kertaus huomenna';
  if (days < 60) return `Seuraava kertaus ${days} päivän päästä`;
  return `Seuraava kertaus noin ${Math.round(days / 30)} kk päästä`;
}
const BY: Record<Sort, (a: Card, b: Card) => number> = {
  uusin: (a, b) => b.created - a.created,
  vanhin: (a, b) => a.created - b.created,
  seuraava: (a, b) => nextAt(a) - nextAt(b) || a.created - b.created,
  unohtuu: (a, b) => lapses(b) - lapses(a) || b.created - a.created,
  aakkos: (a, b) => a.front.localeCompare(b.front, 'fi', { sensitivity: 'base' }),
};
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** Mistä kortit: moduuli, oppiaine tai kaikki. */
function scopeOf(d: Data, query: URLSearchParams) {
  const mod = d.modules.find((m) => m.id === query.get('moduuli'));
  const sub = mod ? d.subjects.find((s) => s.id === mod.subjectId) : d.subjects.find((s) => s.id === query.get('aine'));
  const mods = mod ? [mod] : sub ? d.modules.filter((m) => m.subjectId === sub.id) : d.modules;
  const modIds = new Set(mods.map((m) => m.id));
  const pages = new Map(d.pages.filter((p) => !p.deleted && modIds.has(p.moduleId)).map((p) => [p.id, p] as const));
  return { mod, sub, pages, cards: d.cards.filter((c) => pages.has(c.pageId)) };
}

export function CardsPage({ query }: { query: URLSearchParams }) {
  const d = useData()!;
  const { mod, sub, pages, cards } = scopeOf(d, query);
  const [q, setQ] = useState(query.get('haku') ?? '');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('uusin');
  const [shown, setShown] = useState(STEP);
  const [editing, setEditing] = useState<string | null>(null);
  const until = endOfDay();

  const counts: Record<Filter, number> = { all: cards.length, new: 0, due: 0, learn: 0, know: 0, leech: 0, paused: 0 };
  for (const c of cards) {
    counts[status(c, until)]++;
    if (lapses(c) >= LEECH) counts.leech++;
  }
  const words = norm(q).split(' ').filter(Boolean);
  const list = cards
    .filter((c) => {
      if (filter === 'leech' ? lapses(c) < LEECH : filter !== 'all' && status(c, until) !== filter) return false;
      const text = norm(`${c.front} ${c.back} ${c.example ?? ''}`);
      return words.every((w) => text.includes(w));
    })
    .sort(BY[sort]);

  const removeAll = () => {
    const old = cards;
    deleteCards(old.map((c) => c.id));
    toast(`${plural(old.length, 'kortti', 'korttia')} poistettu.`, { label: 'Kumoa', run: () => old.forEach(restoreCard) });
  };
  const pick = (f: Filter) => (setFilter(f), setShown(STEP));
  const what = mod ? `${mod.code} ${mod.name}`.trim() : sub ? sub.name : 'Kaikki aineet';
  const many = !mod; // usean moduulin listassa näytetään moduulin tunnus
  const crumb = mod ? { to: `moduuli/${mod.id}`, label: mod.code || mod.name } : sub ? { to: `oppiaine/${sub.id}`, label: sub.name } : { to: '', label: 'Etusivu' };
  const msub = mod ? d.subjects.find((s) => s.id === mod.subjectId) : undefined;
  const scopes: [string, string][] = [
    ...(mod ? [[`kortit?moduuli=${mod.id}`, mod.code] as [string, string]] : []),
    ...(msub ?? sub ? [[`kortit?aine=${(msub ?? sub)!.id}`, (msub ?? sub)!.name] as [string, string]] : []),
    ['kortit', 'Kaikki aineet'],
  ];
  const here = mod ? scopes[0][0] : sub ? `kortit?aine=${sub.id}` : 'kortit';

  return (
    <div className="narrow kb">
      <div className="crumb-row">
        <div className="crumb">
          <a href={href(crumb.to)}>{crumb.label}</a>
        </div>
        <div className="acts">
          <a className="btn ghost" href={href(mod ? `sanasto?moduuli=${mod.id}` : 'sanasto')}><Ikoni n="plus" s={16} /> Sanasto</a>
          <CardExport cards={list} name={`Kortit ${mod?.code ?? sub?.name ?? 'kaikki'}`} tags={[(msub ?? sub)?.code, mod?.code].filter((x): x is string => !!x)} label={list.length < cards.length ? `Vie nämä ${list.length} tekstinä…` : 'Vie tekstinä…'} />
          {mod && cards.length > 0 && (
            <Drop btnClass="btn ghost" label="Poista kaikki" title="Poista kurssin kortit">
              {(close) => (
                <button className="mi" onClick={() => (removeAll(), close())}>
                  <b>Poista {plural(cards.length, 'kortti', 'korttia')}</b> <span className="muted">Kaikki kurssin {mod.code || mod.name} kortit ja niiden kertaustiedot. Muistiinpanot säilyvät.</span>
                </button>
              )}
            </Drop>
          )}
        </div>
      </div>
      <h1 className="h1">
        Kortit <span className="g">{what}</span>
      </h1>
      {scopes.length > 1 && (
        <div className="seg kb-scope" role="group" aria-label="Mistä kortit">
          {scopes.map(([to, label]) => (
            <button key={to} aria-pressed={to === here} onClick={() => to !== here && go(to)}>
              {label}
            </button>
          ))}
        </div>
      )}

      {cards.length === 0 ? (
        <div className="card empty">
          <h2>Ei vielä kortteja</h2>
          <p>
            Kirjoita muistiinpanoon rivi <code>termi :: selitys</code>, niin siitä tulee kortti yhdellä napilla. Kortteja voi tehdä myös sivun Kortit-välilehdellä.
          </p>
        </div>
      ) : (
        <>
          <div className="kb-tools">
            <input type="search" className="kb-q" aria-label="Hae korteista" placeholder="Hae korteista…" value={q} onChange={(e) => (setQ(e.target.value), setShown(STEP))} />
            <label className="kb-sort">
              <span className="sr">Järjestys</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                {SORTS.map(([k, l]) => (
                  <option key={k} value={k}>{l}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="kb-chips" role="group" aria-label="Näytä">
            {FILTERS.filter(([k]) => k === 'all' || counts[k] > 0 || k === filter).map(([k, l]) => (
              <button key={k} className={k === 'leech' ? 'leech' : ''} aria-pressed={filter === k} onClick={() => pick(k)}>
                {l} <small>{counts[k]}</small>
              </button>
            ))}
          </div>
          {filter === 'leech' && list.length > 0 && (
            <p className="small muted kb-note">Nämä ovat unohtuneet vähintään {LEECH} kertaa. Usein auttaa, kun kortin kirjoittaa uudelleen lyhyemmäksi tai jakaa kahdeksi.</p>
          )}
          <p className="small muted kb-n" aria-live="polite">
            {list.length === cards.length ? plural(cards.length, 'kortti', 'korttia') : `${list.length} / ${cards.length} korttia`}
          </p>

          {list.length === 0 ? (
            <div className="card empty">
              <p style={{ margin: 0 }}>Ei kortteja näillä ehdoilla.</p>
              <button className="btn" onClick={() => (setQ(''), pick('all'))}>Näytä kaikki kortit</button>
            </div>
          ) : (
            <div className="cards-tbl kb-list">
              {list.slice(0, shown).map((c) => {
                const p = pages.get(c.pageId)!;
                const m = many ? d.modules.find((x) => x.id === p.moduleId) : undefined;
                const st = status(c, until);
                const lp = lapses(c);
                return editing === c.id ? (
                  <CardEdit key={c.id} card={c} onDone={() => setEditing(null)} />
                ) : (
                  <div key={c.id} className={'ct view' + (c.paused ? ' paused' : '')}>
                    <div className="f">
                      {c.paused ? <span className="pill tiny">Tauolla</span> : <i className={`dot ${st === 'new' ? '' : st}`} />}
                      {c.kind === 'sana' && <span className="pill tiny">Sana</span>}
                      {c.kind === 'aukko' && <span className="pill tiny">Täydennä</span>}
                      <MathText text={c.front} />
                      {c.occ ? <OccImg card={c} thumb /> : c.img && <CardImg id={c.img} className="card-img thumb" />}
                    </div>
                    <div className="b">
                      <MathText text={c.back} />
                      {c.example && <div className="small muted" style={{ fontStyle: 'italic', marginTop: 4 }}>{c.example}</div>}
                    </div>
                    <button className="btn ghost" onClick={() => setEditing(c.id)} aria-label={`Muokkaa: ${c.front}`}>
                      Muokkaa
                    </button>
                    <div className="kb-meta small muted">
                      <a href={href(`sivu/${p.id}/kortit`)}>
                        {m ? `${m.code} · ` : ''}
                        {pageTitle(p)}
                      </a>
                      <span>{nextTxt(c, until)}</span>
                      {lp >= LEECH && <span className="kb-leech">Unohtunut {lp} kertaa</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {list.length > shown && (
            <button className="btn kb-more" onClick={() => setShown(shown + STEP)}>
              Näytä lisää ({list.length - shown} jäljellä)
            </button>
          )}
        </>
      )}
    </div>
  );
}
