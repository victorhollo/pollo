// Oma päivämäärävalitsin (selaimen oma kalenteri näyttää eri koneilla erilaiselta ja kömpelöltä).
// Arvo on muotoa yyyy-mm-dd tai tyhjä. Nuolinäppäimet liikkuvat päivissä, PageUp/PageDown kuukausissa.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const WD = ['ma', 'ti', 'ke', 'to', 'pe', 'la', 'su'];
const MONTHS = ['tammikuu', 'helmikuu', 'maaliskuu', 'huhtikuu', 'toukokuu', 'kesäkuu', 'heinäkuu', 'elokuu', 'syyskuu', 'lokakuu', 'marraskuu', 'joulukuu'];

const pad = (n: number) => String(n).padStart(2, '0');
export const isoOf = (t: Date) => `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
export const dateOf = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (iso: string, n: number) => {
  const t = dateOf(iso);
  t.setDate(t.getDate() + n);
  return isoOf(t);
};
const addMonths = (iso: string, n: number) => {
  const t = dateOf(iso);
  const day = t.getDate();
  t.setDate(1);
  t.setMonth(t.getMonth() + n);
  t.setDate(Math.min(day, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()));
  return isoOf(t);
};
/** "pe 8.1.2027" */
export const longDay = (iso: string) => dateOf(iso).toLocaleDateString('fi-FI', { weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric' });

interface Props {
  value?: string;
  onChange: (v: string | undefined) => void;
  /** kuukausi, joka näytetään kun arvoa ei ole (yyyy-mm-dd) */
  near?: string;
  /** muut merkittävät päivät (esim. muiden palkkien koepäivät): iso → selite */
  marks?: Record<string, string>;
  placeholder?: string;
  label: string;
  clearable?: boolean;
}

export function DatePick({ value, onChange, near, marks = {}, placeholder = 'Valitse päivä', label, clearable = true }: Props) {
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(value || near || isoOf(new Date()));
  const [up, setUp] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const today = isoOf(new Date());

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    addEventListener('pointerdown', away);
    return () => removeEventListener('pointerdown', away);
  }, [open]);
  // avautuu ylöspäin, jos alla ei ole tilaa
  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    setUp(innerHeight - r.bottom < 380 && r.top > 380);
  }, [open]);
  useEffect(() => {
    if (open) pop.current?.scrollIntoView({ block: 'nearest' });
  }, [open]);
  useEffect(() => {
    if (open) pop.current?.querySelector<HTMLButtonElement>(`[data-d="${focus}"]`)?.focus({ preventScroll: true });
  }, [open, focus]);

  const show = () => (setFocus(value || near || today), setOpen(true));
  const pick = (iso: string | undefined) => {
    onChange(iso);
    setOpen(false);
    btn.current?.focus();
  };

  const t = dateOf(focus);
  const first = new Date(t.getFullYear(), t.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7; // maanantai ensin
  const days = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => {
    const n = i - lead + 1;
    return n >= 1 && n <= days ? isoOf(new Date(t.getFullYear(), t.getMonth(), n)) : null;
  });

  const key = (e: React.KeyboardEvent) => {
    const step: Record<string, () => string> = {
      ArrowLeft: () => addDays(focus, -1),
      ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      PageUp: () => addMonths(focus, -1),
      PageDown: () => addMonths(focus, 1),
      Home: () => addDays(focus, -((dateOf(focus).getDay() + 6) % 7)),
      End: () => addDays(focus, 6 - ((dateOf(focus).getDay() + 6) % 7)),
    };
    if (step[e.key]) {
      e.preventDefault();
      setFocus(step[e.key]());
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      btn.current?.focus();
    }
  };

  return (
    <div className="dp" ref={box}>
      <button
        ref={btn}
        type="button"
        className={'dp-btn' + (value ? '' : ' empty')}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}: ${value ? longDay(value) : 'ei valittu'}`}
        onClick={() => (open ? setOpen(false) : show())}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <rect x="2" y="3.5" width="14" height="12.5" rx="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M2 7.5h14M6 2v3M12 2v3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        <span>{value ? longDay(value) : placeholder}</span>
      </button>
      {open && (
        <div className={'dp-pop' + (up ? ' up' : '')} role="dialog" aria-label={label} ref={pop} onKeyDown={key}>
          <div className="dp-head">
            <button type="button" className="dp-nav" aria-label="Edellinen kuukausi" onClick={() => setFocus(addMonths(focus, -1))}>‹</button>
            <b aria-live="polite">
              {MONTHS[t.getMonth()]} <i>{t.getFullYear()}</i>
            </b>
            <button type="button" className="dp-nav" aria-label="Seuraava kuukausi" onClick={() => setFocus(addMonths(focus, 1))}>›</button>
          </div>
          <div className="dp-grid" role="grid">
            {WD.map((w) => (
              <span key={w} className="dp-wd" role="columnheader">{w}</span>
            ))}
            {cells.map((iso, i) =>
              iso ? (
                <button
                  key={iso}
                  type="button"
                  data-d={iso}
                  tabIndex={iso === focus ? 0 : -1}
                  className={'dp-day' + (iso === value ? ' on' : '') + (iso === today ? ' dp-today' : '') + (marks[iso] ? ' mark' : '') + (i % 7 >= 5 ? ' we' : '')}
                  aria-pressed={iso === value}
                  aria-label={longDay(iso) + (iso === today ? ', tänään' : '') + (marks[iso] ? `, ${marks[iso]}` : '')}
                  title={marks[iso]}
                  onClick={() => pick(iso)}
                >
                  {dateOf(iso).getDate()}
                </button>
              ) : (
                <span key={'e' + i} />
              ),
            )}
          </div>
          <div className="dp-foot">
            <button type="button" className="btn ghost" onClick={() => setFocus(today)}>Tänään</button>
            {Object.keys(marks).length > 0 && (
              <span className="small muted dp-key"><i className="dp-dot" /> muut koepäivät</span>
            )}
            {clearable && value && (
              <button type="button" className="btn ghost" onClick={() => pick(undefined)}>Tyhjennä</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
