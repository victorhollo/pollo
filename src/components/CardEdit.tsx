// Kortin muokkaus: sivun korttilistassa, korttiselaimessa ja kesken kertauksen. Ctrl+Enter tallentaa, Esc peruu.
import { useState } from 'react';
import { toast } from '../App';
import { hasKey } from '../lib/ai';
import { exampleSentences } from '../lib/cards';
import { deleteCard, restoreCard, setPaused, updateCard, type Card } from '../lib/db';
import { CardImg, pasteImage, pickImage } from './CardImg';

/** Poisto, jonka voi kumota ilmoituksesta. */
export function removeCard(c: Card) {
  deleteCard(c.id);
  toast('Kortti poistettu.', { label: 'Kumoa', run: () => restoreCard(c) });
}

/** Tauolle ja takaisin, kumottavissa. */
export function pauseCard(c: Card, on: boolean, after?: () => void) {
  setPaused(c.id, on);
  toast(on ? 'Kortti on tauolla. Se ei tule kertaukseen.' : 'Kortti on taas kertauksessa.', { label: 'Kumoa', run: () => (setPaused(c.id, !on), after?.()) });
}

/** onPause / onDelete korvaavat oletustoiminnon (kertaus hoitaa itse perumisen). */
export function CardEdit({ card, onDone, onPause, onDelete }: { card: Card; onDone: () => void; onPause?: () => void; onDelete?: () => void }) {
  const [ef, setEf] = useState(card.front);
  const [eb, setEb] = useState(card.back);
  const [ex, setEx] = useState(card.example ?? '');
  const [img, setImg] = useState<string | null>(card.img ?? null);
  const [busy, setBusy] = useState(false);
  const ok = !!ef.trim() && (!!eb.trim() || card.kind === 'aukko');
  const save = () => {
    if (!ok) return;
    updateCard(card.id, { front: ef.trim(), back: eb.trim(), img: img ?? undefined, ...(card.kind === 'sana' ? { example: ex.trim() || undefined } : {}) });
    onDone();
  };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') (e.preventDefault(), e.stopPropagation(), onDone());
    else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) (e.preventDefault(), e.stopPropagation(), save());
  };
  return (
    <div className="ct edit" onKeyDown={keys} onClick={(e) => e.stopPropagation()}>
      <div className="stack" style={{ gap: 6 }}>
        <textarea aria-label="Kysymys" autoFocus value={ef} onChange={(e) => setEf(e.target.value)} onPaste={pasteImage(setImg)} />
        {card.occ ? (
          <span className="small muted">Peittokortti. Laatikoita voi muokata sivun Kortit-välilehdellä.</span>
        ) : img ? (
          <span className="row" style={{ gap: 8 }}>
            <CardImg id={img} className="card-img thumb" />
            <button className="btn ghost" onClick={() => setImg(null)}>Poista kuva</button>
          </span>
        ) : (
          <span><button className="btn ghost" onClick={() => pickImage(setImg)}>Lisää kuva</button></span>
        )}
      </div>
      <div className="stack" style={{ gap: 6 }}>
        <textarea aria-label="Vastaus" value={eb} onChange={(e) => setEb(e.target.value)} />
        {card.kind === 'sana' && (
          <>
            <input type="text" aria-label="Esimerkkilause" value={ex} placeholder="Esimerkkilause" onChange={(e) => setEx(e.target.value)} />
            {hasKey() && (
              <span>
                <button
                  className="btn ghost"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const [s] = await exampleSentences([{ front: ef, back: eb }]);
                      if (s) setEx(s);
                    } catch (e) {
                      toast(`Tekoäly ei vastannut: ${(e as Error).message}`);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {busy ? 'Tehdään…' : 'Esimerkkilause tekoälyllä'}
                </button>
              </span>
            )}
          </>
        )}
      </div>
      <div className="stack ct-acts" style={{ gap: 6 }}>
        <button className="btn main" disabled={!ok} onClick={save} title="Ctrl+Enter">
          Tallenna
        </button>
        <button className="btn ghost" onClick={onDone} title="Esc">
          Peruuta
        </button>
        <button className="btn ghost" onClick={() => (onPause ? onPause() : pauseCard(card, !card.paused), onDone())}>
          {card.paused ? 'Pois tauolta' : 'Tauolle'}
        </button>
        <button className="btn ghost" onClick={() => (onDelete ? onDelete() : removeCard(card), onDone())}>
          Poista
        </button>
      </div>
    </div>
  );
}
