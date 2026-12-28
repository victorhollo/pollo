import { AiButton } from '../components/AiKey';
import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { MathText } from '../components/MathText';
import { toast } from '../App';
import { hasKey } from '../lib/ai';
import {
  addCards, addCardsUndo, addPage, addQuizResult, duplicatePage, flushEditors, folderOf, foldersOf, getData, moduleOfPage, movePage, purgePage, restorePage, unmovePage, setPinned, subjectOf, trashPage, updateCard, updatePage, useData,
  type Card, type Page,
  deleteCards,
  restoreCard,
} from '../lib/db';
import { cancelJob, clearJob, linkedMap, linkedNote, running, startJob, useJob, type JobKind } from '../lib/jobs';
import { go, href, useRoute } from '../lib/router';
import { findKohta } from '../lib/kysy';
import { cardStatus, plural } from '../lib/stats';
import { create, FolderIco, Missing, type NewKind } from './Module';
import { nextName } from '../lib/mbImport';
import { FolderPicker, ModulePicker } from '../components/ModulePicker';
import { History } from '../components/History';
import { Export } from '../components/Export';
import { pageDoc } from '../lib/export';
import { Vihko } from '../components/Vihko';
import { isVihko } from '../lib/vihko';
import { Harjoitus } from '../components/Harjoitus';
import { newHarjoitus, readH } from '../lib/harjoitus';
import { QuizRun } from '../components/QuizRun';
import { CardImg } from '../components/CardImg';
import { CardAdd } from '../components/CardAdd';
import { OccEditor, OccImg } from '../components/Occlusion';
import { CardEdit } from '../components/CardEdit';
import { CardExport } from '../components/CardExport';
import { FoundCards, MuistaKohdat } from '../components/FoundCards';
import { Muistista } from '../components/Muistista';
import { Drop } from '../components/Drop';
import { autoTitle, pageTitle } from '../lib/title';
import { noteHtml, noteMd } from '../lib/note';
import { ShareDialog } from '../components/Share';
import { writeKartta } from '../lib/kartta';
import { langOf } from '../lib/speak';
import { ReadAloud } from '../components/ReadAloud';
import { clozeCards, exampleSentences, hasGap, isLangCode } from '../lib/cards';
import { Ikoni } from '../components/Ikoni';
import { Paja } from '../components/Paja';

const Editor = lazy(() => import('../components/Editor'));
const Kartta = lazy(() => import('../components/Kartta'));

/** Jos editorin tai kartan lataus epäonnistuu (ei verkkoa eikä vielä talteen), näytetään viesti eikä tyhjää sivua. */
class Lataus extends Component<{ children: ReactNode }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() {
    return { err: true };
  }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="card inset stack" role="alert">
        <p style={{ margin: 0 }}>Tätä osaa ei saatu ladattua. {navigator.onLine ? 'Yritä uudelleen.' : 'Se tarvitsee kerran verkkoyhteyden, sen jälkeen se toimii ilman verkkoa.'}</p>
        <button className="btn main" style={{ alignSelf: 'flex-start' }} onClick={() => location.reload()}>
          Yritä uudelleen
        </button>
      </div>
    );
  }
}

const TABS: Record<string, [string, string][]> = {
  muistiinpano: [['muistiinpano', 'Muistiinpano'], ['kortit', 'Kortit'], ['visa', 'Visa']],
  materiaali: [['teksti', 'Teksti'], ['kortit', 'Kortit'], ['visa', 'Visa']],
  ajatuskartta: [['kartta', 'Kartta'], ['kortit', 'Kortit']],
  laskuvihko: [['tehtavat', 'Vihko'], ['kortit', 'Kortit']],
  harjoitus: [['harjoitus', 'Harjoitus'], ['kortit', 'Kompastuskivet']],
};

/** Lähdeviitteestä tultaessa (?kohta=…) vieritetään kohtaan ja korostetaan se hetkeksi. */
function useKohta(id?: string) {
  const at = useRoute().query.get('kohta');
  useEffect(() => {
    if (!id || !at) return;
    let tries = 0;
    let el: HTMLElement | null = null;
    const t = window.setInterval(() => {
      const root = document.querySelector<HTMLElement>('main') ?? document.body;
      el = findKohta(root, at);
      if (!el && ++tries < 20) return;
      window.clearInterval(t);
      if (!el) return;
      if (el instanceof HTMLTextAreaElement) {
        const i = el.value.toLowerCase().indexOf(at.split(' ')[0].toLowerCase());
        if (i > 0) el.scrollTop = (i / el.value.length) * el.scrollHeight - 40;
      }
      el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      // korostus erillisenä kerroksena, ettei editorin sisältöön kosketa
      const r = el.getBoundingClientRect();
      const mark = document.createElement('div');
      mark.className = 'kohta';
      Object.assign(mark.style, { top: `${r.top + scrollY - 6}px`, left: `${r.left + scrollX - 8}px`, width: `${r.width + 16}px`, height: `${Math.min(r.height, 400) + 12}px` });
      document.body.append(mark);
      window.setTimeout(() => mark.classList.add('pois'), 2600);
      window.setTimeout(() => mark.remove(), 4000);
    }, 150);
    return () => window.clearInterval(t);
  }, [id, at]);
}

export function PageView({ id, tab }: { id: string; tab?: string }) {
  const d = useData()!;
  const p = d.pages.find((x) => x.id === id);
  const [moving, setMoving] = useState(false);
  const [toMod, setToMod] = useState<string | null>(null);
  const [vie, setVie] = useState(false);
  const [hist, setHist] = useState(false);
  const [reading, setReading] = useState(false);
  const [sharing, setSharing] = useState(false);
  useEffect(() => (setReading(false), setSharing(false)), [id]);
  const { query } = useRoute();
  useKohta(p?.id);
  if (!p) return <Missing />;
  const fold = folderOf(d, p);
  const next = fold ? nextName(pageTitle(p)) : '';
  const nv = d.versions.filter((v) => v.pageId === id).length;
  const mod = moduleOfPage(d, id);
  const subj = subjectOf(d, mod);
  const tabs = (p.type === 'laskuvihko' && p.body.trim() && !isVihko(p.body) ? null : TABS[p.type]) ?? TABS.muistiinpano;
  const t = tabs.some(([k]) => k === tab) ? tab! : tabs[0][0];
  // kirjoita muistista: muistiinpanon välilehden alla, oma osoite, jotta paluu ja uudelleenlataus toimivat
  const recall = tab === 'muistista' && p.type === 'muistiinpano' && !p.deleted;
  const n = d.cards.filter((c) => c.pageId === id).length;
  const moved = (mid: string, fid?: string) => {
    const f = fid ? d.folders.find((x) => x.id === fid) : undefined;
    const to = d.modules.find((m) => m.id === mid);
    toast(f ? `Siirretty kansioon ${f.name}.` : `Siirretty moduuliin ${to?.code ?? ''}.`, { label: 'Kumoa', run: () => unmovePage(p) });
  };
  const src = p.sourceId ? d.pages.find((x) => x.id === p.sourceId) : undefined;
  return (
    <>
      <div className={'crumb' + (fold ? ' has-f' : '')}>
        <a href={href(subj ? `oppiaine/${subj.id}` : '')}>{subj?.name ?? 'Etusivu'}</a>
        <span>›</span>
        <a href={href(`moduuli/${p.moduleId}`)}>{mod ? (
            <>
              {mod.code}
              {mod.name && <span className="crumb-n">&nbsp;{mod.name}</span>}
            </>
          ) : (
            'Moduuli'
          )}
        </a>
        {fold && (
          <>
            <span>›</span>
            <a className="crumb-f" href={href(`moduuli/${p.moduleId}?kansio=${fold.id}`)}>
              <FolderIco /> {fold.name}
            </a>
          </>
        )}
      </div>
      {p.deleted && (
        <div className="err spread gap24">
          <span>Tämä sivu on roskakorissa.</span>
          <button className="btn" onClick={() => restorePage(id)}>Palauta</button>
        </div>
      )}
      <h1 className="sr">{pageTitle(p)}</h1>
      <input
        className="title-in"
        aria-label="Sivun otsikko"
        key={'ot-' + p.id + p.title}
        defaultValue={p.title}
        autoFocus={query.get('nimi') === '1' && !p.title}
        placeholder={autoTitle(p)}
        title="Otsikko tulee itsestään ensimmäisestä rivistä. Voit kirjoittaa oman."
        onBlur={(e) => e.target.value.trim() !== p.title && updatePage(id, { title: e.target.value.trim() })}
        onKeyDown={(e) => e.key === 'Enter' && ((e.target as HTMLInputElement).blur(), document.querySelector<HTMLElement>('.ProseMirror')?.focus())}
      />
      {src && (
        <p className="small muted" style={{ margin: '0 0 8px' }}>
          Tehty {src.type === 'materiaali' ? 'materiaalista' : 'sivusta'} <a href={href(`sivu/${src.id}`)}>{pageTitle(src)}</a>
          {src.deleted ? ' (roskakorissa – palauta avaamalla)' : ''}
        </p>
      )}
      <div className="pbar">
        <nav className="tabs" aria-label="Sivun näkymät">
          {tabs.map(([k, label]) => (
            <a key={k} href={href(`sivu/${id}/${k}`)} className={t === k ? 'on' : ''}>
              {label}
              {k === 'kortit' && n > 0 ? ` ${n}` : ''}
            </a>
          ))}
        </nav>
        <div className="acts">
          {t !== 'kortit' && tabs.some(([k]) => k === 'kortit') && !p.deleted && (
            <AiButton
              className="btn ai-cards"
              disabled={!p.body.trim()}
              title={p.body.trim() ? 'Tekoäly tekee tästä sivusta kertauskortit' : 'Sivulla ei ole vielä tekstiä.'}
              run={() => {
                flushEditors();
                void startJob(id, 'cards');
                go(`sivu/${id}/kortit`);
              }}
            >
              <Ikoni n="tekoaly" s={18} className="hide-ph" /> Tee kortit
            </AiButton>
          )}
          {fold && (
            <button
              className="btn ghost next"
              title={`Uusi ${p.type === 'laskuvihko' ? 'laskuvihko' : 'sivu'} kansioon ${fold.name}${next ? ` nimellä ${next}` : ''}`}
              onClick={() => newNext(p, next)}
            >
              + {next || 'Uusi'}
            </button>
          )}
          <MoreMenu
            p={p}
            versions={nv}
            onHist={() => setHist(true)}
            onMove={() => setMoving(true)}
            onExport={() => setVie(true)}
            onTrash={() => {
              trashPage(id);
              toast('Siirretty roskakoriin.', { label: 'Kumoa', run: () => restorePage(id) });
              go(`moduuli/${p.moduleId}`);
            }}
            onShare={!p.deleted && (p.type === 'muistiinpano' || p.type === 'materiaali') ? () => (flushEditors(), setSharing(true)) : undefined}
            onRead={!p.deleted && (p.type === 'muistiinpano' || p.type === 'materiaali') && t === tabs[0][0] && !recall && typeof speechSynthesis !== 'undefined' ? () => setReading(true) : undefined}
          />
          <Export open={vie} onClose={() => setVie(false)} doc={() => pageDoc(d, p)} />
        </div>
      </div>
      {hist && <History page={p} onClose={() => setHist(false)} />}
      {sharing && (
        <ShareDialog p={p} cards={d.cards.filter((c) => c.pageId === p.id)} empty={!(p.type === 'materiaali' ? p.body : noteMd(p.body)).trim()} onClose={() => setSharing(false)} />
      )}
      {reading && t === tabs[0][0] && <ReadAloud key={'luku-' + id} langs={[...new Set(['fi-FI', langOf(subj?.code)].filter(Boolean))]} onClose={() => setReading(false)} />}
      {moving && (
        <ModulePicker
          title="Siirrä sivu kortteineen"
          prefer={p.moduleId}
          onPick={(mid) => {
            setMoving(false);
            if (foldersOf(d, mid).length) return setToMod(mid);
            movePage(id, mid);
            moved(mid);
          }}
          onClose={() => setMoving(false)}
        />
      )}
      {toMod && (
        <FolderPicker
          moduleId={toMod}
          current={toMod === p.moduleId ? fold?.id ?? '' : undefined}
          onPick={(fid) => {
            setToMod(null);
            movePage(id, toMod, fid);
            moved(toMod, fid);
          }}
          onClose={() => setToMod(null)}
        />
      )}
      {t === 'kortit' ? <Cards key={'k-' + p.id} m={p} /> : t === 'visa' ? <Quiz key={'v-' + p.id} m={p} /> : t === 'teksti' ? <Source key={'t-' + p.id} m={p} /> : t === 'tehtavat' ? <Vihko key={'vihko-' + p.id} page={p} /> : t === 'harjoitus' ? <Harjoitus key={'hj-' + p.id} page={p} /> : t === 'kartta' ? (
        <Lataus key={'k-' + p.id}>
          <Suspense fallback={<div className="progress"><div className="spin" /> Avataan karttaa…</div>}>
            <Kartta key={'k-' + p.id} page={p} />
          </Suspense>
        </Lataus>
      ) : recall ? <Muistista key={'mu-' + p.id} page={p} /> : <Notes m={p} />}
      {t !== 'kortit' && t !== 'visa' && <Backlinks id={p.id} />}
    </>
  );
}

/** Sivun toiminnot yhdessä valikossa. Roskakorissa olevalla sivulla vain historia, siirto ja vienti. */
function MoreMenu({ p, versions, onHist, onMove, onExport, onTrash, onRead, onShare }: { p: Page; versions: number; onHist: () => void; onMove: () => void; onExport: () => void; onTrash: () => void; onRead?: () => void; onShare?: () => void }) {
  const dup = () => {
    const copy = duplicatePage(p.id, `${pageTitle(p)} (kopio)`);
    if (!copy) return;
    go(`sivu/${copy.id}`);
    toast('Sivu monistettu. Kortit eivät tule kopioon.', {
      label: 'Kumoa',
      run: () => {
        // koskematon kopio pois kokonaan, muokattu roskakoriin (mitään kirjoitettua ei katoa)
        flushEditors();
        const now = getData().pages.find((x) => x.id === copy.id);
        if (now && now.body === copy.body && now.title === copy.title) purgePage(copy.id);
        else trashPage(copy.id);
        go(`sivu/${p.id}`);
      },
    });
  };
  return (
    <Drop btnClass="btn ghost" title="Sivun toiminnot" label="Lisää">
      {(close) => (
        <>
          {onRead && (
            <button role="menuitem" className="mi" onClick={() => (close(), onRead())}>
              <b>Lue ääneen</b>
              <span className="small muted">Kappale kerrallaan, kohdasta jossa kursori on</span>
            </button>
          )}
          {onShare && (
            <button role="menuitem" className="mi" onClick={() => (close(), onShare())}>
              <b>Jaa linkkinä</b>
              <span className="small muted">Kaverille: sivu ja kortit linkissä</span>
            </button>
          )}
          {!p.deleted && (
            <button role="menuitem" className="mi" onClick={() => (close(), setPinned(p.id, !p.pinned), toast(p.pinned ? 'Kiinnitys poistettu.' : 'Kiinnitetty moduulin alkuun.'))}>
              <b>{p.pinned ? 'Poista kiinnitys' : 'Kiinnitä moduulin alkuun'}</b>
              <span className="small muted">{p.pinned ? 'Sivu jää paikalleen moduuliin' : 'Löytyy moduulin sivulta ensimmäisenä'}</span>
            </button>
          )}
          <button role="menuitem" className="mi" onClick={() => (close(), onHist())}>
            <b>Historia{versions ? ` ${versions}` : ''}</b>
            <span className="small muted">Aiemmat versiot, palauta halutessasi</span>
          </button>
          <div className="mi-sep" />
          <button role="menuitem" className="mi" onClick={() => (close(), onMove())}>
            <b>Siirrä…</b>
            <span className="small muted">Toiseen moduuliin tai kansioon</span>
          </button>
          {!p.deleted && (
            <button role="menuitem" className="mi" onClick={() => (close(), dup())}>
              <b>Monista sivu</b>
              <span className="small muted">Kopio samaan paikkaan, ilman kortteja</span>
            </button>
          )}
          <button role="menuitem" className="mi" onClick={() => (close(), onExport())}>
            <b>Vie…</b>
            <span className="small muted">PDF tai tiedosto</span>
          </button>
          {!p.deleted && (
            <button role="menuitem" className="mi" onClick={() => (close(), onTrash())}>
              <b>Roskakoriin</b>
              <span className="small muted">Voit palauttaa sivun myöhemmin</span>
            </button>
          )}
        </>
      )}
    </Drop>
  );
}

/** Sivut, joissa on linkki tai upotus tähän sivuun. */
function Backlinks({ id }: { id: string }) {
  const d = useData()!;
  const mark = `data-page="${id}"`;
  const from = d.pages.filter((x) => !x.deleted && x.id !== id && x.body.includes(mark));
  if (!from.length) return null;
  return (
    <div className="backlinks">
      <span className="small muted">Tähän sivuun viittaavat</span>
      {from.map((x) => (
        <a key={x.id} className="pagelink" href={href(`sivu/${x.id}`)}>
          {pageTitle(x)}
        </a>
      ))}
    </div>
  );
}

function JobBox({ id, kind, label, children }: { id: string; kind: JobKind; label: string; children?: React.ReactNode }) {
  const job = useJob(id, kind);
  const page = getData().pages.find((x) => x.id === id), nimi = page ? pageTitle(page) : '';
  if (running(job))
    return (
      <div className="card inset">
        <Paja laji={kind} title={nimi}>
          <div className="progress">
            <div className="spin" />
            {label}
            {job!.total > 1 ? ` (osa ${Math.min(job!.done + 1, job!.total)}/${job!.total})` : '…'}
          </div>
          <button className="btn ghost" onClick={() => cancelJob(id, kind)}>
            Keskeytä
          </button>
        </Paja>
      </div>
    );
  if (job?.error)
    return (
      <div className="err spread">
        <span>{job.error}</span>
        <div className="row">
          {/asetuksiin|asetuksista/.test(job.error) && (
            <a className="btn" href={href('asetukset')}>
              Asetukset
            </a>
          )}
          <button className="btn" onClick={() => void startJob(id, kind)}>
            Yritä uudelleen
          </button>
          <button className="btn ghost" onClick={() => clearJob(id, kind)}>
            Sulje
          </button>
        </div>
      </div>
    );
  if (job?.result)
    return (
      <div className="ok spread">
        <span>{job.result}</span>
        <button className="btn ghost" onClick={() => clearJob(id, kind)}>
          Sulje
        </button>
      </div>
    );
  return <>{children}</>;
}

/** Ajatuskartta sivusta: avaa valmiin tai tekee uuden tekoälyllä. */
function MapButton({ m }: { m: Page }) {
  const job = useJob(m.id, 'map');
  useData();
  const map = linkedMap(m.id);
  if (map)
    return (
      <a className="btn" href={href(`sivu/${map.id}`)}>
        Avaa ajatuskartta
      </a>
    );
  const empty = !(m.type === 'materiaali' ? m.body : noteMd(m.body)).trim();
  const fromHeads = async () => {
    flushEditors();
    const page = getData().pages.find((x) => x.id === m.id) ?? m;
    const [{ outlineFromHtml, outlineOk }, { fromOutline }] = await Promise.all([import('../lib/outline'), import('../components/mindmap')]);
    const o = outlineFromHtml(pageTitle(page), noteHtml(page.body));
    if (!outlineOk(o)) return toast('Kartta tehdään otsikoista ja luetteloista. Lisää muistiinpanoon ainakin kaksi otsikkoa tai luettelon kohtaa.');
    const body = writeKartta({ kartta: 1, elements: fromOutline(o) as never, files: {} });
    const p = addPage({ moduleId: page.moduleId, type: 'ajatuskartta', title: pageTitle(page), body, sourceId: page.id });
    go(`sivu/${p.id}`);
    toast('Ajatuskartta tehty otsikoista. Voit muokata sitä vapaasti.');
  };
  const ai = hasKey();
  return (
    <>
      <button className="btn" disabled={empty} title={empty ? 'Sivulla ei ole vielä tekstiä.' : 'Kartta otsikoista ja luetteloista, ilman tekoälyä.'} onClick={() => void fromHeads()}>
        {ai ? 'Kartta otsikoista' : 'Tee ajatuskartta'}
      </button>
      {ai && (
        <button className="btn" disabled={running(job) || empty} title={empty ? 'Sivulla ei ole vielä tekstiä.' : 'Tekoäly tekee sivusta ajatuskartan.'} onClick={() => void startJob(m.id, 'map')}>
          Kartta tekoälyllä
        </button>
      )}
    </>
  );
}

function NoKey() {
  return (
    <p className="small muted">
      Tähän tarvitaan tekoälyavain. Ilmaisen avaimen saa minuutissa, ohje on <a href={href('asetukset')}>asetuksissa</a>.
    </p>
  );
}

/* ---------- notes ---------- */

function Notes({ m }: { m: Page }) {
  const job = useJob(m.id, 'notes');
  const ai = hasKey();
  return (
    <div className="stack">
      <JobBox id={m.id} kind="notes" label="Kirjoitetaan muistiinpanoja uudelleen" />
      <JobBox id={m.id} kind="map" label="Tehdään ajatuskarttaa" />
      <Lataus key={m.id}>
        <Suspense fallback={<div className="ed-load muted">Avataan editoria…</div>}>
          <Editor key={m.id} page={m} />
        </Suspense>
      </Lataus>
      {!m.deleted && <MuistaKohdat page={m} />}
      <div className="row">
        <a className="btn main" href={href(`sivu/${m.id}/kortit`)}>
          Kortit
        </a>
        <a className="btn" href={href(`sivu/${m.id}/visa`)}>
          Testaa itsesi visalla
        </a>
        <MapButton m={m} />
        {m.type === 'muistiinpano' && !m.deleted && (
          <a className="btn" href={href(`sivu/${m.id}/muistista`)} onClick={() => flushEditors()} title="Vain otsikot näkyvät. Kirjoita muistista ja vertaa muistiinpanoon.">
            Kirjoita muistista
          </a>
        )}
        {m.sourceId && (
          <button className="btn ghost" disabled={!ai || running(job)} onClick={() => confirm('Kirjoitetaanko muistiinpanot uudelleen lähteestä? Nykyiset jäävät versiohistoriaan.') && void startJob(m.id, 'notes')}>
            Tee uudelleen
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------- cards ---------- */

function Cards({ m }: { m: Page }) {
  const d = useData()!;
  const cards = d.cards.filter((c) => c.pageId === m.id).sort((a, b) => a.created - b.created);
  const lang = isLangCode(subjectOf(d, moduleOfPage(d, m.id))?.code);
  const [bulk, setBulk] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  /** peittokorttien editori: '' = uusi, muuten ryhmän tunniste */
  const [occ, setOcc] = useState<string | null>(null);
  const [exBusy, setExBusy] = useState(false);
  const [found, setFound] = useState(false);
  const canFind = m.type === 'muistiinpano' || m.type === 'materiaali';
  const mod = moduleOfPage(d, m.id);
  const job = useJob(m.id, 'cards');
  const ai = hasKey();
  const noEx = cards.filter((c) => c.kind === 'sana' && !c.example);

  const removeAll = () => {
    const old = cards;
    deleteCards(old.map((c) => c.id));
    toast(`${plural(old.length, 'kortti', 'korttia')} poistettu.`, { label: 'Kumoa', run: () => old.forEach(restoreCard) });
  };
  const importBulk = () => {
    const rows = (bulk ?? '')
      .split('\n')
      .flatMap((l): Parameters<typeof addCards>[0] => {
        if (hasGap(l)) return clozeCards(l).map((c) => ({ ...c, pageId: m.id, kind: 'aukko' as const }));
        const p = l.split(/\t| [-–—=:;] |;/);
        return p.length >= 2 ? [{ pageId: m.id, front: p[0], back: p.slice(1).join(' – '), ...(lang ? { kind: 'sana' as const } : {}) }] : [];
      });
    const { n, undo } = addCardsUndo(rows);
    const had = rows.filter((r) => r.front.trim() && r.back.trim()).length - n; // sama kysymys oli jo sivulla
    toast(n ? `${n === 1 ? 'Kortti' : n + ' korttia'} lisätty${had ? `, ${had} oli jo` : ''}.` : rows.length ? 'Kortit olivat jo olemassa.' : 'Kortteja ei löytynyt. Kirjoita joka riville "kysymys - vastaus" tai lause, jossa [[aukko]].', n ? { label: 'Kumoa', run: undo } : undefined);
    if (n) setBulk(null);
  };
  const examples = async (list: Card[]) => {
    setExBusy(true);
    try {
      for (let i = 0; i < list.length; i += 25) {
        const part = list.slice(i, i + 25);
        const got = await exampleSentences(part);
        part.forEach((c, k) => got[k] && updateCard(c.id, { example: got[k] }));
      }
      toast('Esimerkkilauseet lisätty.');
    } catch (e) {
      toast(`Tekoäly ei vastannut: ${(e as Error).message}`);
    } finally {
      setExBusy(false);
    }
  };
  const counts = { new: 0, due: 0, learn: 0, know: 0 };
  cards.forEach((c) => !c.paused && counts[cardStatus(c)]++);
  const paused = cards.filter((c) => c.paused).length;

  return (
    <div className="stack">
      <JobBox id={m.id} kind="cards" label="Tehdään kortteja" />
      <CardAdd page={m} lang={lang} />
      <div className="card spread">
        <div>
          <h2 style={{ margin: 0 }}>{plural(cards.length, 'kortti', 'korttia')}</h2>
          <div className="small muted row" style={{ gap: 16, marginTop: 6 }}>
            <span><i className="dot" />{counts.new} uutta</span>
            <span><i className="dot due" />{counts.due} kerrattavana</span>
            <span><i className="dot learn" />{counts.learn} opettelussa</span>
            <span><i className="dot know" />{counts.know} osattu</span>
            {paused > 0 && <span>{paused} tauolla</span>}
          </div>
          {m.type === 'muistiinpano' && cards.length < 10 && (
            <p className="small muted" style={{ margin: '8px 0 0' }}>
              Nopein tapa: kirjoita muistiinpanoon rivi <code>termi :: selitys</code>, niin siitä tulee kortti yhdellä napilla.
            </p>
          )}
        </div>
        <div className="row">
          <button className="btn go" disabled={!cards.length} onClick={() => go(`kertaa?sivu=${m.id}&kaikki=1`)}>
            Harjoittele nämä
          </button>
          {canFind && (
            <button className="btn" disabled={!m.body.trim()} onClick={() => setFound(true)}>
              Kortit muistiinpanosta
            </button>
          )}
          <AiButton className="btn main" disabled={running(job)} run={() => void startJob(m.id, 'cards')}>
            <Ikoni n="tekoaly" /> {cards.length ? 'Tee lisää tekoälyllä' : 'Tee kortit tekoälyllä'}
          </AiButton>
          <Drop btnClass="btn ghost" label="Muut tavat" title="Muut tavat tehdä kortteja">
            {(close) => (
              <>
                <button className="mi" onClick={() => (setBulk(''), close())}>
                  <b>Tuo listana</b> <span className="muted">Monta korttia kerralla, myös Quizletista</span>
                </button>
                <button className="mi" onClick={() => (setOcc(''), close())}>
                  <b>Kuvan peittokortit</b> <span className="muted">Peitä kuvasta kohtia, esim. kartta tai kaavio</span>
                </button>
                {cards.length > 0 && (
                  <button className="mi" onClick={() => (removeAll(), close())}>
                    <b>Poista kaikki kortit</b> <span className="muted">Tämän sivun {plural(cards.length, 'kortti', 'korttia')}</span>
                  </button>
                )}
              </>
            )}
          </Drop>
          <CardExport cards={cards} name={pageTitle(m)} tags={[subjectOf(d, mod)?.code ?? '', mod?.code ?? ''].filter(Boolean)} />
        </div>
      </div>
      {found && <FoundCards page={m} sana={lang} onClose={() => setFound(false)} />}
      {!ai && !cards.length && <NoKey />}
      {ai && noEx.length > 0 && (
        <div className="card inset spread">
          <span className="small">{plural(noEx.length, 'sanakortti', 'sanakorttia')} ilman esimerkkilausetta.</span>
          <button className="btn" disabled={exBusy} onClick={() => void examples(noEx)}>
            {exBusy ? 'Tehdään lauseita…' : 'Tee esimerkkilauseet tekoälyllä'}
          </button>
        </div>
      )}
      {bulk !== null && (
        <div className="card stack">
          <h3>Tuo kortit listana</h3>
          <p className="small muted" style={{ margin: 0 }}>
            Joka riville yksi kortti: kysymys ja vastaus viivalla, puolipisteellä tai sarkaimella erotettuna. Quizletin vienti käy suoraan. Rivi, jossa on [[hakasulkeissa]] sana, tekee täydennettävän kortin.
          </p>
          <textarea aria-label="Monta korttia kerralla" value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={'mitokondrio - solun energiantuottaja\nfotosynteesi; valon energia sokeriksi\nSuomi itsenäistyi vuonna [[1917]].'} />
          <div className="row">
            <button className="btn main" onClick={importBulk}>
              Lisää kortit
            </button>
            <button className="btn ghost" onClick={() => setBulk(null)}>
              Peruuta
            </button>
          </div>
        </div>
      )}
      {occ !== null && <OccEditor key={occ} pageId={m.id} g={occ || undefined} onClose={() => setOcc(null)} />}
      <div className="cards-tbl">
        {[...cards].reverse().map((c) =>
          editing === c.id ? (
            <CardEdit key={c.id} card={c} onDone={() => setEditing(null)} />
          ) : (
            <div key={c.id} className={'ct view' + (c.paused ? ' paused' : '')}>
              <div className="f">
                {c.paused ? <span className="pill tiny">Tauolla</span> : <i className={`dot ${cardStatus(c) === 'new' ? '' : cardStatus(c)}`} />}
                {c.kind === 'sana' && <span className="pill tiny">Sana</span>}
                {c.kind === 'aukko' && <span className="pill tiny">Täydennä</span>}
                {c.occ && <span className="pill tiny">Kuva</span>}
                <MathText text={c.front} />
                {c.occ ? <OccImg card={c} thumb /> : c.img && <CardImg id={c.img} className="card-img thumb" />}
              </div>
              <div className="b">
                <MathText text={c.back} />
                {c.example && <div className="small muted" style={{ fontStyle: 'italic', marginTop: 4 }}>{c.example}</div>}
              </div>
              {c.occ ? (
                <button className="btn ghost" onClick={() => setOcc(c.occ!.g)} aria-label={`Muokkaa peittoja: ${c.front}`}>
                  Muokkaa peittoja
                </button>
              ) : (
                <button className="btn ghost" onClick={() => setEditing(c.id)}>
                  Muokkaa
                </button>
              )}
            </div>
          ),
        )}
      </div>
    </div>
  );
}

/* ---------- quiz ---------- */

function Quiz({ m }: { m: Page }) {
  const [count, setCount] = useState(10);
  const [mix, setMix] = useState(true);
  const [run, setRun] = useState(0);
  const job = useJob(m.id, 'quiz');
  const ai = hasKey();
  const make = () => (setRun(0), void startJob(m.id, 'quiz', { quizCount: count, quizMix: mix }));
  if (!m.quiz?.length || running(job))
    return (
      <JobBox id={m.id} kind="quiz" label="Tehdään visaa">
        <div className="card empty">
          <h2>Testaa, mitä osaat</h2>
          <p>Kysymyksiä tästä sivusta. Väärät vastaukset voi lisätä korteiksi.</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <div className="seg" role="group" aria-label="Kysymysten määrä">
              {[5, 10, 15].map((n) => (
                <button key={n} aria-pressed={count === n} onClick={() => setCount(n)}>
                  {n} kysymystä
                </button>
              ))}
            </div>
            <div className="seg" role="group" aria-label="Kysymystyypit">
              <button aria-pressed={mix} onClick={() => setMix(true)} title="Monivalinta, täydennä ja avoimet kysymykset">Sekalainen</button>
              <button aria-pressed={!mix} onClick={() => setMix(false)}>Vain monivalinta</button>
            </div>
            <button className="btn go" disabled={!ai} onClick={make}>
              Tee visa
            </button>
          </div>
          {!ai && <NoKey />}
        </div>
      </JobBox>
    );
  return (
    <QuizRun
      key={run + ':' + m.quiz.length + m.quiz[0].q}
      pageId={m.id}
      qs={m.quiz}
      again={() => setRun((r) => r + 1)}
      fresh={make}
      onFinish={(right, total) => addQuizResult({ pageId: m.id, at: Date.now(), right, total })}
    />
  );
}


/* ---------- materiaalin teksti ---------- */

function Source({ m }: { m: Page }) {
  const [text, setText] = useState(m.body);
  // tallentamaton teksti talteen myös sivulta poistuttaessa; toiselta laitteelta tullut näkyviin, jos tässä ei ole muutettu
  const alku = useRef(m.body), nyt = useRef(text);
  nyt.current = text;
  useEffect(() => {
    if (nyt.current === alku.current) setText(m.body);
    alku.current = m.body;
  }, [m.body]);
  useEffect(() => {
    const talteen = () => {
      if (nyt.current !== alku.current) updatePage(m.id, { body: (alku.current = nyt.current) });
    };
    addEventListener('pagehide', talteen);
    return () => (removeEventListener('pagehide', talteen), talteen());
  }, [m.id]);
  const note = linkedNote(m.id);
  const job = useJob(m.id, 'notes');
  const ai = hasKey();
  return (
    <div className="stack">
      <JobBox id={m.id} kind="notes" label="Kirjoitetaan muistiinpanoja">
        <div className="card inset spread">
          {note ? (
            <span>
              Muistiinpano tästä: <a href={href(`sivu/${note.id}`)}>{note.title}</a>
            </span>
          ) : (
            <span>Tästä materiaalista ei ole vielä muistiinpanoa.</span>
          )}
          <div className="row">
            {!note && (
              <button className="btn go" disabled={!ai || running(job)} onClick={() => void startJob(m.id, 'notes')}>
                Tee muistiinpanot tekoälyllä
              </button>
            )}
            {!note && (
              <button
                className="btn"
                onClick={() => {
                  const p = addPage({ moduleId: m.moduleId, type: 'muistiinpano', title: m.title, sourceId: m.id });
                  go(`sivu/${p.id}`);
                }}
              >
                Kirjoita itse
              </button>
            )}
            {note && (
              <a className="btn main" href={href(`sivu/${note.id}`)}>
                Avaa muistiinpano
              </a>
            )}
            <MapButton m={m} />
          </div>
        </div>
      </JobBox>
      <JobBox id={m.id} kind="map" label="Tehdään ajatuskarttaa" />
      {!ai && !note && <NoKey />}
      <div className="card stack">
        <label className="field">
          <span>Teksti, josta muistiinpanot, kortit ja visat tehdään</span>
          <textarea aria-label="Teksti" value={text} onChange={(e) => setText(e.target.value)} style={{ minHeight: 480 }} />
        </label>
        <div>
          <button className="btn main" disabled={text === m.body} onClick={() => (updatePage(m.id, { body: text }), toast('Tallennettu.'))}>
            Tallenna
          </button>
        </div>
      </div>
    </div>
  );
}


/** Seuraava sivu samaan kansioon: sama tyyppi, nimi seuraavalla numerolla (3.14 → 3.15). */
export function newNext(p: Page, next: string) {
  if (!next || p.type === 'materiaali') return create(p.type as NewKind, p.moduleId, undefined, p.folderId);
  const h = p.type === 'harjoitus' ? readH(p.body) : null;
  const body = h ? JSON.stringify(newHarjoitus(h.kind)) : '';
  go(`sivu/${addPage({ moduleId: p.moduleId, folderId: p.folderId, type: p.type, title: next, body }).id}`);
}
