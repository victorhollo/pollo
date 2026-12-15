import { useEffect, useRef, useState } from 'react';
import { toast } from '../App';
import { Drop } from '../components/Drop';
import { importMathbook } from '../lib/mbImport';
import { Export } from '../components/Export';
import { moduleDoc } from '../lib/export';
import { Ring, hueStyle, ICON, pct, shortDate } from '../components/ui';
import { addFolder, addPage, cardsOfModule, deleteFolder, getData, restoreFolder, foldersOf, movePage, natCmp, renameFolder, type Folder, type Page, examDateOf, examNear, jaksoKey, jaksoLabel, KESTOT, kestoLabel, kestoOf, ownExam, pagesOf, reorderPages, setKesto, type Kesto, subjectOf, updateModule, useData, type Data } from '../lib/db';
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

type In = { folderId?: string };
const open = (p: { id: string }, f?: In) => go(`sivu/${p.id}${f?.folderId ? '?nimi=1' : ''}`);
export const newNote = (moduleId: string, f?: In) => open(addPage({ moduleId, ...f, type: 'muistiinpano', title: '' }), f);
/** Laskuaineet: laskuvihko tarjotaan heti muistiinpanon jälkeen, muissa vastausharjoitus. */
export const MATHS = /^(MA[AB]?|FY|KE)$/i;
export const newHj = (moduleId: string, code?: string, f?: In) => open(addPage({ moduleId, ...f, type: 'harjoitus', title: '', body: JSON.stringify(newHarjoitus(kindFor(code))) }), f);
export const newVihko = (moduleId: string, f?: In) => open(addPage({ moduleId, ...f, type: 'laskuvihko', title: '' }), f);
export const newMaterial = (moduleId: string, f?: In) => go(`uusi?moduuli=${moduleId}${f?.folderId ? `&kansio=${f.folderId}` : ''}`);
export const newKartta = (moduleId: string, f?: In) => open(addPage({ moduleId, ...f, type: 'ajatuskartta', title: '' }), f);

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
export function create(kind: NewKind, moduleId: string, code?: string, folderId?: string) {
  const f = { folderId };
  if (kind === 'muistiinpano') newNote(moduleId, f);
  else if (kind === 'laskuvihko') newVihko(moduleId, f);
  else if (kind === 'ajatuskartta') newKartta(moduleId, f);
  else if (kind === 'materiaali') newMaterial(moduleId, f);
  else newHj(moduleId, code, f);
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

export function ModulePage({ id, open: openId }: { id: string; open?: string }) {
  const d = useData()!;
  const m = d.modules.find((x) => x.id === id);
  const [edit, setEdit] = useState(false);
  const [drag, setDrag] = useState<string | null>(null);
  if (!m) return <Missing />;
  const s = subjectOf(d, m);
  const pages = pagesOf(d, id);
  const cards = cardsOfModule(d, id);
  const cc = cardCounts(cards);
  const pageIds = new Set(pages.map((p) => p.id));
  const allCards = d.cards.filter((c) => pageIds.has(c.pageId)).length; // myös tauolla olevat
  const exam = examDateOf(d, m);
  const ex = examLabel(exam);
  const mem = memory(cards);

  const folders = foldersOf(d, id);
  const fids = new Set(folders.map((f) => f.id));
  const loose = pages.filter((p) => !p.folderId || !fids.has(p.folderId));
  const isMath = MATHS.test(s?.code ?? '');

  // vedetty sivu: irralliseen sivuun = järjestys (ja pois kansiosta), kansion otsikkoon = kansioon
  const drop = (target: string) => {
    if (!drag || drag === target) return;
    if (pages.find((p) => p.id === drag)?.folderId) movePage(drag, id);
    const ids = loose.map((p) => p.id).filter((x) => x !== drag);
    ids.splice(ids.indexOf(target), 0, drag);
    reorderPages(ids);
    setDrag(null);
  };
  const toFolder = (fid?: string) => {
    if (!drag) return;
    const p = pages.find((x) => x.id === drag);
    if (p && (p.folderId ?? '') !== (fid ?? '')) {
      movePage(drag, id, fid);
      toast(fid ? `Siirretty kansioon ${folders.find((f) => f.id === fid)?.name}.` : 'Siirretty pois kansiosta.');
    }
    setDrag(null);
  };
  const row = (p: Page, handle: boolean) => (
    <a
      key={p.id}
      className={'pagerow' + (drag === p.id ? ' dragging' : '')}
      href={href(`sivu/${p.id}`)}
      draggable
      onDragStart={(e) => (e.dataTransfer.setData('text/plain', p.id), setDrag(p.id))}
      onDragEnd={() => setDrag(null)}
      onDragOver={(e) => handle && e.preventDefault()}
      onDrop={() => handle && drop(p.id)}
    >
      <span className="drag" title={handle ? 'Vedä järjestääksesi tai kansioon' : 'Vedä toiseen kansioon'} aria-hidden="true">⋮⋮</span>
      <span className="ico">{ICON[p.type]}</span>
      <span className="ptitle ell">{pageTitle(p)}</span>
      {p.type !== 'muistiinpano' && <span className="pill">{TYPE_LABEL[p.type]}</span>}
      <span className="date">{shortDate(p.updated)}</span>
    </a>
  );

  return (
    <div className="narrow">
      <div className="crumb-row">
        <div className="crumb">
          <a href={href(s ? `oppiaine/${s.id}` : '')}>{s?.name ?? 'Etusivu'}</a>
        </div>
        <div className="acts">
          <button className="btn ghost" aria-expanded={edit} onClick={() => setEdit(!edit)}>{edit ? 'Valmis' : 'Muokkaa'}</button>
          {pages.length > 0 && <a className="btn ghost" href={href(`kysy?moduuli=${id}`)}>Kysy</a>}
          {allCards > 0 && <a className="btn ghost" href={href(`kortit?moduuli=${id}`)}>Kortit</a>}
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
      {pages.length === 0 && folders.length === 0 && <p className="small muted center">Muistiinpanon voi aloittaa myös mistä tahansa painamalla N.</p>}
      <FolderTools moduleId={id} isMath={isMath} hasPages={pages.length > 0 || folders.length > 0} />
      {folders.map((f) => (
        <FolderBox
          key={f.id}
          f={f}
          code={s?.code}
          pages={pages.filter((p) => p.folderId === f.id).sort((a, b) => natCmp(pageTitle(a), pageTitle(b)))}
          row={(p) => row(p, false)}
          dragging={!!drag && pages.find((p) => p.id === drag)?.folderId !== f.id}
          onDrop={() => toFolder(f.id)}
          isMath={isMath}
          focus={openId === f.id}
        />
      ))}
      {drag && pages.find((p) => p.id === drag)?.folderId && fids.has(pages.find((p) => p.id === drag)!.folderId!) && (
        <div className="fold-out" onDragOver={(e) => e.preventDefault()} onDrop={() => toFolder(undefined)}>
          Pudota tähän, niin sivu on suoraan moduulissa
        </div>
      )}
      <div className="pages">{loose.map((p) => row(p, true))}</div>
    </div>
  );
}

/** Mathbook-tiedostojen valinta: tiedostoja tai kokonainen kansio (alikansioista tulee kansiot). */
function useMbPick(moduleId: string, folderId?: string) {
  const files = useRef<HTMLInputElement>(null);
  const dir = useRef<HTMLInputElement>(null);
  const run = async (list: FileList | null) => {
    if (!list?.length) return;
    const r = await importMathbook([...list], moduleId, folderId);
    toast(
      r.added
        ? `Tuotu ${plural(r.added, 'vihko', 'vihkoa')}.${r.same ? ` ${r.same} oli jo täällä.` : ''}${r.bad ? ` ${r.bad} ei ollut Mathbook-vihko.` : ''}`
        : r.same
          ? 'Nämä vihkot ovat jo täällä.'
          : 'Valinnassa ei ollut Mathbook-vihkoja (.mathbook).',
    );
  };
  const inputs = (
    <>
      <input ref={files} type="file" multiple accept=".mathbook,.laskuvihko,.json" hidden onChange={(e) => (void run(e.target.files), (e.target.value = ''))} />
      <input ref={dir} type="file" multiple hidden {...{ webkitdirectory: '' }} onChange={(e) => (void run(e.target.files), (e.target.value = ''))} />
    </>
  );
  return { inputs, pickFiles: () => files.current?.click(), pickDir: () => dir.current?.click() };
}

function FolderTools({ moduleId, isMath, hasPages }: { moduleId: string; isMath: boolean; hasPages: boolean }) {
  const [naming, setNaming] = useState(false);
  const mb = useMbPick(moduleId);
  return (
    <div className="fold-tools">
      {hasPages && <h2 className="eyebrow">Sivut</h2>}
      <div className="row">
        {naming ? (
          <input
            autoFocus
            className="fold-name"
            aria-label="Uuden kansion nimi"
            placeholder={isMath ? 'esim. Tehtävät' : 'Kansion nimi'}
            onKeyDown={(e) => {
              const t = e.target as HTMLInputElement;
              if (e.key === 'Enter') t.blur();
              if (e.key === 'Escape') ((t.value = ''), t.blur());
            }}
            onBlur={(e) => (e.target.value.trim() && addFolder(moduleId, e.target.value.trim()), setNaming(false))}
          />
        ) : (
          <button className="btn ghost sm" onClick={() => setNaming(true)}>
            <FolderIco /> Uusi kansio
          </button>
        )}
        {isMath && (
          <Drop btnClass="btn ghost sm" caret title="Tuo Mathbookista" label={<>Tuo Mathbookista</>}>
            {(close) => (
              <>
                <button role="menuitem" className="mi" onClick={() => (close(), mb.pickFiles())}>
                  <b>Valitse vihkoja…</b>
                  <span className="small muted">Yksi tai useampi .mathbook-tiedosto</span>
                </button>
                <button role="menuitem" className="mi" onClick={() => (close(), mb.pickDir())}>
                  <b>Valitse kansio…</b>
                  <span className="small muted">Alikansioista tulee kansiot</span>
                </button>
              </>
            )}
          </Drop>
        )}
      </div>
      {mb.inputs}
    </div>
  );
}

export const FolderIco = () => (
  <svg className="fico" width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
    <path d="M2.5 5.5a1.5 1.5 0 0 1 1.5-1.5h3.6l1.8 2h6.6a1.5 1.5 0 0 1 1.5 1.5v7.5a1.5 1.5 0 0 1-1.5 1.5H4a1.5 1.5 0 0 1-1.5-1.5z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>
);

const closedKey = (id: string) => 'pollo.kansio.kiinni.' + id;
const isClosed = (id: string) => {
  try {
    return localStorage.getItem(closedKey(id)) === '1';
  } catch {
    return false;
  }
};

/** Tyypit kansioon: kansiossa eniten olevat ensin; tyhjä "Tehtävät"-kansio laskuaineessa → laskuvihko ensin. */
function folderKinds(code: string | undefined, f: Folder, pages: Page[]): NewKind[] {
  const base = kindsFor(code);
  const n = (k: NewKind) => pages.filter((p) => p.type === k).length;
  const hint = (k: NewKind) => (k === 'laskuvihko' && /teht|lask|harj/i.test(f.name) ? 0.5 : 0);
  return [...base].sort((a, b) => n(b) + hint(b) - (n(a) + hint(a)) || base.indexOf(a) - base.indexOf(b));
}

function FolderBox({ f, code, pages, row, dragging, onDrop, isMath, focus }: { f: Folder; code?: string; pages: Page[]; row: (p: Page) => React.ReactNode; dragging: boolean; onDrop: () => void; isMath: boolean; focus: boolean }) {
  const [closed, setClosed] = useState(() => !focus && isClosed(f.id));
  const [renaming, setRenaming] = useState(false);
  const [over, setOver] = useState(false);
  const box = useRef<HTMLElement>(null);
  const mb = useMbPick(f.moduleId, f.id);
  const kinds = folderKinds(code, f, pages);
  const toggle = () => {
    setClosed(!closed);
    try {
      if (closed) localStorage.removeItem(closedKey(f.id));
      else localStorage.setItem(closedKey(f.id), '1');
    } catch {
      /* ei tallennusta */
    }
  };
  useEffect(() => {
    if (focus) box.current?.scrollIntoView({ block: 'start' });
  }, [focus]);
  return (
    <section ref={box} className={'fold' + (dragging ? ' target' : '') + (over ? ' over' : '')} aria-label={`Kansio ${f.name}`}>
      <div
        className="fold-h"
        onDragOver={(e) => dragging && (e.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={() => (setOver(false), onDrop())}
      >
        {renaming ? (
          <input
            autoFocus
            className="fold-name"
            aria-label="Kansion nimi"
            defaultValue={f.name}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              if (e.key === 'Escape') ((e.target as HTMLInputElement).value = f.name, (e.target as HTMLInputElement).blur());
            }}
            onBlur={(e) => (renameFolder(f.id, e.target.value), setRenaming(false))}
          />
        ) : (
          <button className="fold-t" aria-expanded={!closed} onClick={toggle}>
            <svg className="chev" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M4 2.5 7.5 6 4 9.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <FolderIco />
            <b className="ell">{f.name}</b>
            <span className="n">{pages.length}</span>
          </button>
        )}
        <Drop btnClass="fold-b add" caret={false} title={`Uusi sivu kansioon ${f.name}`} label={<span aria-hidden="true">+</span>} menuClass="kinds">
          {(close) =>
            kinds.map((k) => (
              <button key={k} role="menuitem" className="mi kind" onClick={() => (close(), create(k, f.moduleId, code, f.id))}>
                <span className="ki" aria-hidden="true">{NEW_KINDS[k].icon}</span>
                <span>
                  <b>{NEW_KINDS[k].label}</b>
                  <span className="small muted">{NEW_KINDS[k].hint}</span>
                </span>
              </button>
            ))
          }
        </Drop>
        <Drop btnClass="fold-b" caret={false} title={`Kansion ${f.name} toiminnot`} label={<span aria-hidden="true">⋯</span>}>
          {(close) => (
            <>
              <button role="menuitem" className="mi" onClick={() => (close(), setRenaming(true))}>
                <b>Nimeä uudelleen</b>
              </button>
              {isMath && (
                <button role="menuitem" className="mi" onClick={() => (close(), mb.pickFiles())}>
                  <b>Tuo Mathbook-vihkoja tähän…</b>
                  <span className="small muted">.mathbook-tiedostot</span>
                </button>
              )}
              <button
                role="menuitem"
                className="mi"
                onClick={() => {
                  close();
                  // kaikki kansion sivut, myös roskakorissa olevat, jotta kumoaminen palauttaa ne kansioon
                  const ids = getData().pages.filter((x) => x.folderId === f.id).map((x) => x.id);
                  deleteFolder(f.id);
                  toast(pages.length ? `Kansio poistettu. Sen ${plural(pages.length, 'sivu', 'sivua')} ovat nyt suoraan moduulissa.` : 'Kansio poistettu.', { label: 'Kumoa', run: () => restoreFolder(f, ids) });
                }}
              >
                <b>Poista kansio</b>
                <span className="small muted">{pages.length ? 'Sivut jäävät moduuliin' : 'Kansio on tyhjä'}</span>
              </button>
            </>
          )}
        </Drop>
      </div>
      {!closed && (pages.length ? <div className="pages">{pages.map(row)}</div> : <p className="small muted fold-empty">Tyhjä kansio. Lisää sivu +:sta tai vedä sivu tähän.</p>)}
      {mb.inputs}
    </section>
  );
}
