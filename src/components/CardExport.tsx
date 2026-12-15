// "Vie tekstinä…": kortit Quizletiin tai Ankiin. Teksti näkyy esikatseluna, ja sen voi kopioida tai ladata tiedostona.
import { useEffect, useState } from 'react';
import { toast } from '../App';
import { cardsText, type CardFormat } from '../lib/cardExport';
import type { Card } from '../lib/db';
import { download, safeName } from '../lib/export';
import { plural } from '../lib/stats';

const FORMAT_KEY = 'pollo.vientimuoto';
const HELP: Record<CardFormat, string> = {
  quizlet: 'Quizletissa: luo uusi opiskelusarja, valitse Tuo ja liitä teksti. Oletusasetukset (sarkain ja uusi rivi) käyvät sellaisenaan.',
  anki: 'Ankissa: Tiedosto › Tuo ja valitse ladattu tiedosto. Pakka ja tunnisteet tulevat tiedostosta.',
};

export function CardExport({ cards, name, tags = [], label = 'Vie tekstinä…' }: { cards: Card[]; name: string; tags?: string[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<CardFormat>(() => {
    try {
      return localStorage.getItem(FORMAT_KEY) === 'anki' ? 'anki' : 'quizlet';
    } catch {
      return 'quizlet';
    }
  });
  const [examples, setExamples] = useState(true);
  const hasEx = cards.some((c) => c.example?.trim());
  const imgs = cards.filter((c) => c.img).length;
  const text = open ? cardsText(cards, format, { examples: examples && hasEx, deck: name, tags: [...tags, 'Pöllö'] }) : '';
  const pick = (f: CardFormat) => {
    setFormat(f);
    try {
      localStorage.setItem(FORMAT_KEY, f);
    } catch {
      /* muisti vain tämän kerran */
    }
  };
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [open]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast(format === 'quizlet' ? 'Kopioitu. Liitä teksti Quizletin Tuo-kenttään.' : 'Kopioitu.');
    } catch {
      toast('Kopiointi ei onnistunut. Lataa tiedosto tai maalaa teksti ja kopioi se.');
    }
  };
  return (
    <>
      <button className="btn ghost" disabled={!cards.length} onClick={() => setOpen(true)}>
        {label}
      </button>
      {open && (
        <div className="modal" onClick={() => setOpen(false)}>
          <div className="dlg cx-dlg" role="dialog" aria-modal="true" aria-labelledby="cx-h" onClick={(e) => e.stopPropagation()}>
            <div className="spread">
              <h2 id="cx-h" style={{ margin: 0 }}>Vie kortit tekstinä</h2>
              <button className="btn ghost" onClick={() => setOpen(false)}>Sulje</button>
            </div>
            <p className="muted small" style={{ margin: 0 }}>
              {plural(cards.length, 'kortti', 'korttia')}: {name}.{imgs ? ` Kuvat eivät siirry (${imgs} kortissa on kuva).` : ''}
            </p>
            <div className="seg" role="group" aria-label="Muoto">
              <button aria-pressed={format === 'quizlet'} onClick={() => pick('quizlet')}>Quizlet</button>
              <button aria-pressed={format === 'anki'} onClick={() => pick('anki')}>Anki</button>
            </div>
            {hasEx && (
              <label className="row small" style={{ gap: 6 }}>
                <input type="checkbox" checked={examples} onChange={(e) => setExamples(e.target.checked)} /> Esimerkkilauseet mukaan vastaukseen
              </label>
            )}
            <textarea className="cx-text" aria-label="Vietävä teksti" readOnly value={text} onFocus={(e) => e.currentTarget.select()} spellCheck={false} />
            <p className="small muted" style={{ margin: 0 }}>{HELP[format]}</p>
            <div className="row">
              <button className="btn main" onClick={() => void copy()}>Kopioi</button>
              <button className="btn" onClick={() => download(safeName(name) + (format === 'anki' ? ' (Anki)' : ' (Quizlet)') + '.txt', text, 'text/plain')}>
                Lataa tiedosto
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
