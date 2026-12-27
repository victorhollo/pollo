// "Kortit muistiinpanosta": Pöllö etsii muistiinpanosta termit ja selitykset ilman tekoälyä.
// Ehdotukset katsotaan läpi ennen lisäämistä: ruksi pois turhista, teksti korjattavissa. Jo tehdyt kortit näkyvät harmaina.
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from '../App';
import { addCardsUndo, getData, useData, type Page } from '../lib/db';
import { noteMd } from '../lib/note';
import { findCards, isMade, muistaCards, sameFront, type Found, type Kohta } from '../lib/quickCards';
import { plural } from '../lib/stats';
import { pageTitle } from '../lib/title';
import { MathText } from './MathText';

type Row = Found & { on: boolean; dup: boolean };

// pitkä selitys näkyy kokonaan: kenttä kasvaa tekstin mukaan. Enter ei tee rivinvaihtoa korttiin.
const grow = (el: HTMLTextAreaElement | null) => {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = el.scrollHeight + 2 + 'px';
};
const noEnter = (e: React.KeyboardEvent) => e.key === 'Enter' && e.preventDefault();

export function FoundCards({ page, sana, onClose }: { page: Page; sana: boolean; onClose: () => void }) {
  const [rows, setRows] = useState<Row[]>(() => {
    const have = new Set(getData().cards.filter((c) => c.pageId === page.id).map((c) => sameFront(c.front)));
    return findCards(noteMd(page.body)).map((f) => {
      const dup = have.has(sameFront(f.front));
      return { ...f, dup, on: !dup };
    });
  });
  const main = useRef<HTMLButtonElement>(null);
  const shut = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    (main.current && !main.current.disabled ? main.current : shut.current)?.focus();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    addEventListener('keydown', k);
    return () => (removeEventListener('keydown', k), back?.focus());
  }, []);

  const fresh = rows.filter((r) => !r.dup);
  const picked = fresh.filter((r) => r.on && r.front.trim() && r.back.trim());
  const dups = rows.length - fresh.length;
  const set = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const all = fresh.length > 0 && fresh.every((r) => r.on);
  const add = () => {
    const { n, undo } = addCardsUndo(
      picked.map((r) => ({ pageId: page.id, front: r.front, back: r.back, quote: r.line, ...(r.kind ? { kind: r.kind } : sana ? { kind: 'sana' as const } : {}) })),
    );
    toast(n ? (n === 1 ? 'Kortti lisätty kertaukseen.' : `${n} korttia lisätty kertaukseen.`) : 'Kortit olivat jo olemassa.', n ? { label: 'Kumoa', run: undo } : undefined);
    onClose();
  };

  return (
    <div className="modal" onClick={onClose}>
      <div className="dlg fcd" role="dialog" aria-modal="true" aria-labelledby="fcd-h" onClick={(e) => e.stopPropagation()}>
        <div className="spread">
          <h2 id="fcd-h" style={{ margin: 0 }}>Kortit muistiinpanosta</h2>
          <button ref={shut} className="btn ghost" onClick={onClose}>Sulje</button>
        </div>
        {rows.length > 0 ? (
          <>
            <p className="small muted" style={{ margin: 0 }}>
              {fresh.length
                ? `Löytyi ${plural(fresh.length, 'kohta', 'kohtaa')}, joista saa kortin. Ota ruksi pois turhista ja korjaa tekstiä, jos tarvitsee.`
                : 'Kaikki löytyneet kohdat ovat jo kortteina.'}
              {dups > 0 && fresh.length > 0 && ` ${dups} on jo kortteina.`}
            </p>
            <ul className={'fcd-list' + (rows.some((r) => r.dup || r.kind) ? ' tags' : '')} aria-label="Löytyneet kortit">
              {rows.map((r, i) => (
                <li key={i} className={'fcd-row' + (r.dup ? ' dup' : r.on ? '' : ' off')}>
                  <input type="checkbox" checked={r.on} disabled={r.dup} onChange={(e) => set(i, { on: e.target.checked })} aria-label={`Ota mukaan: ${r.front}`} />
                  <textarea rows={1} ref={grow} onKeyDown={noEnter} aria-label={`Kysymys ${i + 1}`} value={r.front} readOnly={r.dup} onChange={(e) => set(i, { front: e.target.value, on: true })} />
                  <textarea rows={1} ref={grow} onKeyDown={noEnter} aria-label={`Vastaus ${i + 1}`} value={r.back} readOnly={r.dup} onChange={(e) => set(i, { back: e.target.value, on: true })} />
                  <span className="fcd-tag small">{r.dup ? 'on jo kortti' : r.kind ? 'täydennä' : ''}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="stack" style={{ gap: 8 }}>
            <p style={{ margin: 0 }}>Muistiinpanosta ei löytynyt kortiksi sopivia rivejä.</p>
            <Tips />
          </div>
        )}
        <div className="row">
          <button ref={main} className="btn main" disabled={!picked.length} onClick={add}>
            {picked.length === 1 ? 'Lisää kortti' : `Lisää ${picked.length} korttia`}
          </button>
          {fresh.length > 1 && (
            <button className="btn ghost" onClick={() => setRows((rs) => rs.map((r) => (r.dup ? r : { ...r, on: !all })))}>
              {all ? 'Poista ruksit' : 'Valitse kaikki'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Yksi kortti kohdasta heti, Kumoa ilmoituksessa. Samaa korttia ei tehdä kahdesti. */
export function oneCard(page: Page, k: Kohta) {
  if (isMade(k, getData().cards.filter((c) => c.pageId === page.id))) return toast('Tästä on jo kortti.');
  const { n, undo } = addCardsUndo([{ pageId: page.id, front: k.front, back: k.back, ...(k.line ? { quote: k.line } : {}) }]);
  toast(n ? 'Kortti lisätty kertaukseen.' : 'Tästä on jo kortti.', n ? { label: 'Kumoa', run: undo } : undefined);
}

/** Nappi "Kortiksi", tai "On kortti", kun sama kortti on jo sivulla. */
export function Kortiksi({ page, k }: { page: Page; k: Kohta }) {
  const d = useData();
  const made = isMade(k, (d?.cards ?? []).filter((c) => c.pageId === page.id));
  return made ? (
    <span className="small muted mk-made">On kortti</span>
  ) : (
    <button className="btn mk-go" aria-label={`Tee kortti: ${k.front}`} onClick={() => oneCard(page, k)}>
      Kortiksi
    </button>
  );
}

/** Muistiinpanon Muista-laatikot ja -rivit, kukin kortiksi yhdellä napilla. Ilman tekoälyä. */
export function MuistaKohdat({ page }: { page: Page }) {
  const title = pageTitle(page);
  const list = useMemo(() => (page.body.trim() ? muistaCards(noteMd(page.body), title) : []), [page.body, title]);
  if (!list.length) return null;
  return (
    <section className="card inset mk" aria-labelledby="mk-h">
      <h2 id="mk-h" className="eyebrow">Muista-kohdat kortiksi</h2>
      <ul className="mk-list">
        {list.map((k) => (
          <li key={k.front} className="mk-row">
            <div className="mk-t">
              <MathText className="mk-q" text={k.front} />
              <MathText className="mk-a small muted" text={k.back} />
            </div>
            <Kortiksi page={page} k={k} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Mistä riveistä kortti löytyy. Näytetään myös Kortit-välilehdellä. */
export function Tips() {
  return (
    <ul className="fcd-tips small">
      <li><code>termi :: selitys</code> tekee kortin suoraan muistiinpanossa</li>
      <li><code>termi – selitys</code> tai <code>termi: selitys</code></li>
      <li><code>Kysymys? Vastaus.</code> samalla tai seuraavalla rivillä</li>
      <li>kahden sarakkeen taulukko</li>
      <li>lause, jossa <code>[[aukko]]</code></li>
    </ul>
  );
}
