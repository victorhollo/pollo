// "Jaa linkkinä": sivu ja/tai sen kortit linkkiin, jonka saaja voi tallentaa omaan moduuliinsa.
import { useEffect, useRef, useState } from 'react';
import { toast } from '../App';
import type { Card, Page } from '../lib/db';
import { encode, makeJako, PITKA, shareUrl } from '../lib/share';
import { plural } from '../lib/stats';
import { pageTitle } from '../lib/title';

export function ShareDialog({ p, cards, empty, onClose }: { p: Page; cards: Card[]; empty: boolean; onClose: () => void }) {
  const [body, setBody] = useState(!empty);
  const [withCards, setWithCards] = useState(cards.length > 0);
  const [url, setUrl] = useState('');
  const first = useRef<HTMLButtonElement>(null);
  const made = makeJako(p, cards, { body, cards: withCards });
  const nothing = !made.jako.body.trim() && !made.jako.cards.length;
  const key = `${body}|${withCards}`;
  useEffect(() => {
    let live = true;
    setUrl('');
    if (!nothing) void encode(made.jako).then((c) => live && setUrl(shareUrl(c)));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    first.current?.focus();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onClose]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast('Linkki kopioitu. Liitä se viestiin.');
    } catch {
      toast('Kopiointi ei onnistunut. Maalaa linkki ja kopioi se.');
    }
  };
  const share = () => void navigator.share({ title: pageTitle(p), url }).catch(() => {});
  return (
    <div className="modal" onClick={onClose}>
      <div className="dlg sh-dlg" role="dialog" aria-modal="true" aria-labelledby="sh-h" onClick={(e) => e.stopPropagation()}>
        <div className="spread">
          <h2 id="sh-h" style={{ margin: 0 }}>Jaa linkkinä</h2>
          <button ref={first} className="btn ghost" onClick={onClose}>Sulje</button>
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          Saaja voi tallentaa sivun omaan Pöllöönsä. Tiedot ovat vain linkissä, eivätkä ne kulje minkään palvelimen kautta.
        </p>
        <fieldset className="sh-what">
          <legend className="small">Mitä jaetaan</legend>
          <label className="row small" style={{ gap: 6 }}>
            <input type="checkbox" checked={body} disabled={empty} onChange={(e) => setBody(e.target.checked)} /> {p.type === 'materiaali' ? 'Materiaali' : 'Muistiinpano'}
            {empty && <span className="muted"> (tyhjä)</span>}
          </label>
          <label className="row small" style={{ gap: 6 }}>
            <input type="checkbox" checked={withCards} disabled={!cards.length} onChange={(e) => setWithCards(e.target.checked)} /> Kortit ({cards.length})
          </label>
        </fieldset>
        {(made.imgs > 0 || made.left > 0) && (
          <p className="small muted" style={{ margin: 0 }}>
            {made.imgs > 0 && `Kuvat eivät siirry linkissä (${made.imgs}). `}
            {made.left > 0 && `${plural(made.left, 'kuvakortti jää', 'kuvakorttia jää')} pois.`}
          </p>
        )}
        {nothing ? (
          <p className="small" role="status">Valitse ainakin yksi jaettava osa.</p>
        ) : (
          <>
            <input className="sh-url" aria-label="Linkki" readOnly value={url || 'Tehdään linkkiä…'} onFocus={(e) => e.currentTarget.select()} />
            {url.length > PITKA && (
              <p className="small sh-long" role="status">
                Linkki on pitkä ({url.length.toLocaleString('fi-FI')} merkkiä), eikä se välttämättä mahdu viestiin.{body && withCards ? ' Kokeile jakaa vain kortit.' : ''}
              </p>
            )}
            <div className="row">
              <button className="btn main" disabled={!url} onClick={() => void copy()}>Kopioi linkki</button>
              {typeof navigator.share === 'function' && (
                <button className="btn" disabled={!url} onClick={share}>Jaa…</button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
