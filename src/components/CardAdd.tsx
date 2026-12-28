// Kortin lisäys: kaksi kenttää, Enter vie eteenpäin. Kaavat $…$-merkeillä tai napista, kuva liittämällä, raahaamalla tai napista.
import { useLayoutEffect, useRef, useState } from 'react';
import { toast } from '../App';
import { clozeCards, hasGap } from '../lib/cards';
import { addCards, type Page } from '../lib/db';
import { hasMath } from '../lib/math';
import { plural } from '../lib/stats';
import { CardImg, pastedImage, pickImage, saveImage } from './CardImg';
import { Drop } from './Drop';
import { MathText } from './MathText';

type Kind = 'kysymys' | 'sana' | 'aukko';
const KINDS: [Kind, string][] = [['kysymys', 'Kysymys'], ['sana', 'Sanakortti'], ['aukko', 'Täydennä']];
/** Yleisimmät merkit kaavaan: [näkyvä, LaTeX, kursorin paikka lopusta]. */
const SYMS: [string, string, number][] = [
  ['x²', '^{2}', 0], ['xₙ', '_{}', 1], ['a/b', '\\frac{}{}', 3], ['√', '\\sqrt{}', 1], ['·', '\\cdot ', 0], ['π', '\\pi ', 0],
  ['≤', '\\le ', 0], ['≥', '\\ge ', 0], ['≠', '\\ne ', 0], ['≈', '\\approx ', 0], ['→', '\\to ', 0], ['∞', '\\infty ', 0],
  ['α', '\\alpha ', 0], ['β', '\\beta ', 0], ['Δ', '\\Delta ', 0], ['°', '^{\\circ}', 0],
];

/** Tekstikenttä, joka kasvaa sisällön mukana. */
function Grow(props: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { inRef: React.RefObject<HTMLTextAreaElement | null> }) {
  const { inRef, ...rest } = props;
  useLayoutEffect(() => {
    const t = inRef.current;
    if (!t) return;
    t.style.height = 'auto';
    t.style.height = t.scrollHeight + 2 + 'px';
  });
  return <textarea ref={inRef} rows={1} {...rest} />;
}

export function CardAdd({ page, lang }: { page: Page; lang: boolean }) {
  const [kind, setKind] = useState<Kind>(lang ? 'sana' : 'kysymys');
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [img, setImg] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [done, setDone] = useState(0);
  const fRef = useRef<HTMLTextAreaElement>(null);
  const bRef = useRef<HTMLTextAreaElement>(null);
  const last = useRef<'f' | 'b'>('f');
  /** kursorin paikka seuraavan piirron jälkeen (muuten kontrolloitu kenttä siirtää sen loppuun) */
  const caret = useRef<{ t: HTMLTextAreaElement; a: number; b: number } | null>(null);
  useLayoutEffect(() => {
    const c = caret.current;
    if (!c) return;
    caret.current = null;
    c.t.focus();
    c.t.setSelectionRange(c.a, c.b);
  });
  const gap = hasGap(front);
  const cloze = kind === 'aukko' || gap;
  const ready = !!front.trim() && (!!back.trim() || gap);

  const add = () => {
    if (!ready) {
      if (front.trim() && kind === 'aukko') toast('Laita ainakin yksi aukko [[hakasulkeisiin]] tai valitse sana ja paina Tee aukko.');
      (front.trim() ? bRef : fRef).current?.focus();
      return;
    }
    const extra = img ? { img } : {};
    const n = gap
      ? addCards(clozeCards(front).map((c) => ({ ...c, ...extra, pageId: page.id, kind: 'aukko' as const, back: back.trim() ? `${c.back}\n\n${back.trim()}` : c.back })))
      : addCards([{ pageId: page.id, front: front.trim(), back: back.trim(), ...extra, ...(kind === 'sana' ? { kind: 'sana' as const } : {}) }]);
    if (!n) return void (toast('Sama kortti on jo olemassa.'), fRef.current?.focus()); // teksti jää korjattavaksi
    setDone((x) => x + n);
    setFront('');
    setBack('');
    setImg(null);
    fRef.current?.focus();
  };
  const key = (f: 'f' | 'b') => (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (f === 'f' && !e.ctrlKey && !e.metaKey && !gap) bRef.current?.focus();
    else add();
  };
  const field = () => (last.current === 'f' ? ([fRef, front, setFront] as const) : ([bRef, back, setBack] as const));
  /** Lisää tekstiä kursorin kohdalle; `sel` = valitaan lisätystä tekstistä [alku, loppu] (suhteessa lisäyksen alkuun). */
  const put = (text: string, sel?: [number, number]) => {
    const [ref, val, set] = field();
    const t = ref.current!;
    const a = t.selectionStart ?? val.length;
    const b = t.selectionEnd ?? val.length;
    caret.current = { t, a: a + (sel?.[0] ?? text.length), b: a + (sel?.[1] ?? text.length) };
    set(val.slice(0, a) + text + val.slice(b));
  };
  const inMath = () => {
    const [ref, val] = field();
    return (val.slice(0, ref.current?.selectionStart ?? 0).match(/\$/g)?.length ?? 0) % 2 === 1;
  };
  const formula = () => {
    const [ref, val] = field();
    const t = ref.current!;
    const s = val.slice(t.selectionStart, t.selectionEnd);
    if (s) put(`$${s}$`);
    else put('$x$', [1, 2]);
  };
  const sym = (tex: string, back: number) => {
    const s = inMath() ? tex : `$${tex}$`;
    const end = s.length - back - (inMath() ? 0 : 1);
    put(s, [end, end]);
  };
  const makeGap = () => {
    const t = fRef.current!;
    const a = t.selectionStart;
    const b = t.selectionEnd;
    if (a === b) {
      toast('Valitse ensin sana tai kohta, josta tulee aukko.');
      t.focus();
      return;
    }
    const s = front.slice(a, b).trim();
    caret.current = { t, a: a + s.length + 4, b: a + s.length + 4 };
    setFront(front.slice(0, a) + `[[${s}]]` + front.slice(b));
  };
  const image = async (f?: File | null) => {
    if (!f) return;
    const id = await saveImage(f);
    if (id) setImg(id);
  };
  const paste = (e: React.ClipboardEvent) => {
    const f = pastedImage(e);
    if (!f) return;
    e.preventDefault();
    void image(f);
  };

  const fl = cloze ? 'Lause' : kind === 'sana' ? 'Sana' : 'Kysymys';
  const bl = cloze ? 'Lisätieto' : kind === 'sana' ? 'Käännös' : 'Vastaus';
  return (
    <div
      className={'cadd' + (over ? ' over' : '')}
      onDragOver={(e) => [...e.dataTransfer.items].some((i) => i.type.startsWith('image/')) && (e.preventDefault(), setOver(true))}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false)}
      onDrop={(e) => {
        const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('image/'));
        setOver(false);
        if (f) (e.preventDefault(), void image(f));
      }}
    >
      <div className="cadd-top">
        <h2>Uusi kortti</h2>
        <div className="seg" role="radiogroup" aria-label="Kortin tyyppi">
          {KINDS.map(([k, l]) => (
            <button key={k} role="radio" aria-checked={kind === k} onClick={() => (setKind(k), fRef.current?.focus())}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="cadd-sides">
        <label className="cadd-side">
          <span className="eyebrow">{fl}</span>
          <Grow
            id="nf"
            inRef={fRef}
            value={front}
            onChange={(e) => setFront(e.target.value)}
            onFocus={() => (last.current = 'f')}
            onKeyDown={key('f')}
            onPaste={paste}
            placeholder={cloze ? 'Suomi itsenäistyi vuonna [[1917]].' : kind === 'sana' ? 'the environment' : 'Mitä tarkoittaa korkoa korolle?'}
            autoFocus={false}
          />
          {hasMath(front) && <MathText className="cadd-prev" text={front.replace(/\[\[([^\]]+)\]\]/g, '[$1]')} />}
          {img && (
            <span className="cadd-img">
              <CardImg id={img} className="card-img thumb" />
              <button className="tb danger" onClick={(e) => (e.preventDefault(), setImg(null))}>Poista kuva</button>
            </span>
          )}
        </label>
        <label className="cadd-side">
          <span className="eyebrow">
            {bl}
            {cloze && <span className="muted"> · vapaaehtoinen</span>}
          </span>
          <Grow
            id="nb"
            inRef={bRef}
            value={back}
            onChange={(e) => setBack(e.target.value)}
            onFocus={() => (last.current = 'b')}
            onKeyDown={key('b')}
            onPaste={paste}
            placeholder={cloze ? 'Itsenäisyysjulistus 6.12.' : kind === 'sana' ? 'ympäristö' : 'Korko lasketaan myös aiemmille koroille.'}
          />
          {hasMath(back) && <MathText className="cadd-prev" text={back} />}
        </label>
      </div>
      <div className="cadd-tools">
        {cloze ? (
          <button className="tb" onMouseDown={(e) => e.preventDefault()} onClick={makeGap} title="Valitse sana lauseesta ja paina">
            Tee aukko
          </button>
        ) : null}
        <button className="tb" onMouseDown={(e) => e.preventDefault()} onClick={formula} title="Kaava $…$-merkkien väliin">
          Kaava
        </button>
        <Drop btnClass="tb" label="Merkit" title="Merkit kaavaan" menuClass="cadd-syms">
          {(close) =>
            SYMS.map(([l, tex, b]) => (
              <button key={tex} className="mi" onMouseDown={(e) => e.preventDefault()} onClick={() => (sym(tex, b), close())} aria-label={`Lisää ${l}`}>
                {l}
              </button>
            ))
          }
        </Drop>
        <button className="tb" onClick={() => pickImage(setImg)}>{img ? 'Vaihda kuva' : 'Kuva'}</button>
        <span className="cadd-hint muted hide-xs">Enter siirtyy eteenpäin · Shift+Enter uusi rivi · kuvan voi liittää tai raahata</span>
        <span className="cadd-go">
          {done > 0 && (
            <span className="cadd-done" aria-live="polite">
              {plural(done, 'kortti', 'korttia')} lisätty
            </span>
          )}
          <button className="btn main" disabled={!ready} onClick={add}>
            {gap && clozeCards(front).length > 1 ? `Lisää ${clozeCards(front).length} korttia` : 'Lisää kortti'}
          </button>
        </span>
      </div>
      {over && <div className="cadd-drop">Pudota kuva korttiin</div>}
    </div>
  );
}
