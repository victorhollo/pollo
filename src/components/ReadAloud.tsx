// Lue ääneen: muistiinpano kappale kerrallaan selaimen omalla puheella. Luettava kappale korostuu ja vierii näkyviin.
import { useEffect, useRef, useState } from 'react';
import { speak } from '../lib/speak';
import { Ikoni } from './Ikoni';

const RATES = [0.75, 1, 1.25, 1.5];
const RKEY = 'pollo.tts.rate';
const LANG_NAME: Record<string, string> = { 'fi-FI': 'Suomi', 'en-GB': 'Englanti', 'sv-SE': 'Ruotsi', 'de-DE': 'Saksa', 'fr-FR': 'Ranska', 'es-ES': 'Espanja', 'it-IT': 'Italia', 'ru-RU': 'Venäjä', 'ja-JP': 'Japani', 'zh-CN': 'Kiina', 'pt-PT': 'Portugali' };

/** Luettavat kappaleet editorista: tekstikappaleet ja otsikot, kaavat sanana "kaava". */
function blocks(): HTMLElement[] {
  const root = document.querySelector('.ProseMirror');
  if (!root) return [];
  return [...root.querySelectorAll<HTMLElement>('p, h1, h2, h3, h4, h5, h6, pre')].filter((el) => textOf(el));
}
function textOf(el: HTMLElement) {
  const c = el.cloneNode(true) as HTMLElement;
  c.querySelectorAll('.katex, [data-type="inline-math"], [data-type="block-math"]').forEach((k) => k.replaceWith(' kaava '));
  return (c.textContent ?? '').replace(/\s+/g, ' ').trim();
}
const loadRate = () => {
  try {
    const r = Number(localStorage.getItem(RKEY));
    return RATES.includes(r) ? r : 1;
  } catch {
    return 1;
  }
};

export function ReadAloud({ langs, onClose }: { langs: string[]; onClose: () => void }) {
  const [i, setI] = useState(-1);
  const [n, setN] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(loadRate);
  const [lang, setLang] = useState(langs[0]);
  const [err, setErr] = useState('');
  const run = useRef(0); // vanhan kappaleen loppumiskutsu ei saa jatkaa uutta lukua
  const lit = useRef<HTMLElement | null>(null);

  // korostus CSS-korostuksena: editorin omaan DOMiin ei saa koskea
  const mark = (el: HTMLElement | null) => {
    lit.current = el;
    const hl = typeof CSS !== 'undefined' && 'highlights' in CSS ? CSS.highlights : null;
    if (hl) {
      if (!el) hl.delete('tts');
      else {
        const r = new Range();
        r.selectNodeContents(el);
        hl.set('tts', new Highlight(r));
      }
    }
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  };
  const play = (at: number, r = rate, l = lang) => {
    const bs = blocks();
    setN(bs.length);
    const token = ++run.current;
    if (at >= bs.length || at < 0) {
      speechSynthesis.cancel();
      mark(null);
      setPlaying(false);
      setI(at < 0 ? 0 : bs.length);
      return;
    }
    setI(at);
    mark(bs[at]);
    const okk = speak(textOf(bs[at]), l, { rate: r, onEnd: () => token === run.current && play(at + 1, r, l) });
    if (!okk) {
      setErr(`Laitteessa ei ole kielen ${LANG_NAME[l] ?? l} ääntä.`);
      setPlaying(false);
      return;
    }
    setErr('');
    setPlaying(true);
  };
  const pause = () => {
    run.current++;
    speechSynthesis.cancel();
    setPlaying(false);
  };
  const stop = () => {
    run.current++;
    speechSynthesis.cancel();
    mark(null);
    onClose();
  };

  useEffect(() => {
    // aloitetaan kohdasta, jossa kursori on, muuten alusta
    const bs = blocks();
    const sel = document.getSelection()?.anchorNode;
    const at = sel ? bs.findIndex((b) => b.contains(sel)) : -1;
    if (!bs.length) setErr('Tällä välilehdellä ei ole luettavaa tekstiä.');
    else play(Math.max(0, at));
    return () => {
      run.current++;
      speechSynthesis.cancel();
      if (typeof CSS !== 'undefined' && 'highlights' in CSS) CSS.highlights.delete('tts');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const done = n > 0 && i >= n;
  const setR = (r: number) => {
    setRate(r);
    try {
      localStorage.setItem(RKEY, String(r));
    } catch {
      /* ei tallennusta */
    }
    if (playing) play(i, r);
  };
  return (
    <div className="tts" role="region" aria-label="Lue ääneen" onKeyDown={(e) => e.key === 'Escape' && (e.preventDefault(), stop())}>
      <span className="tts-pos small" aria-live="polite">
        {err || (done ? 'Luettu loppuun' : n ? `Kappale ${i + 1} / ${n}` : '')}
      </span>
      <div className="tts-btns">
        <button className="btn ghost sm" onClick={() => play(Math.max(0, Math.min(i, n) - 1))} disabled={i <= 0} aria-label="Edellinen kappale">
          <Ikoni n="edellinen" s={20} />
        </button>
        {playing ? (
          <button className="btn main sm" autoFocus onClick={pause}>
            Tauko
          </button>
        ) : (
          <button className="btn main sm" onClick={() => play(done ? 0 : Math.max(0, i))} disabled={!n}>
            {done ? 'Alusta' : 'Jatka'}
          </button>
        )}
        <button className="btn ghost sm" onClick={() => play(i + 1)} disabled={!n || i >= n - 1} aria-label="Seuraava kappale">
          <Ikoni n="seuraava" s={20} />
        </button>
      </div>
      <label className="tts-sel small">
        <span>Nopeus</span>
        <select value={rate} onChange={(e) => setR(Number(e.target.value))}>
          {RATES.map((r) => (
            <option key={r} value={r}>
              {String(r).replace('.', ',')}×
            </option>
          ))}
        </select>
      </label>
      {langs.length > 1 && (
        <label className="tts-sel small">
          <span>Kieli</span>
          <select value={lang} onChange={(e) => (setLang(e.target.value), playing && play(i, rate, e.target.value))}>
            {langs.map((l) => (
              <option key={l} value={l}>
                {LANG_NAME[l] ?? l}
              </option>
            ))}
          </select>
        </label>
      )}
      <button className="btn ghost sm" onClick={stop}>
        Lopeta
      </button>
    </div>
  );
}
