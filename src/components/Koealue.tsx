// Koealue moduulin sivulla: opettajan ilmoittamat kohdat rastilistana. Monen rivin liitos tekee monta kohtaa kerralla.
// Kohdan nimi voi osua sivun nimeen, jolloin sivulle pääsee suoraan. Poisto ja monen kohdan lisäys voi kumota.
import { useEffect, useRef, useState } from 'react';
import { toast } from '../App';
import { getData, uid, updateModule, type KoeKohta, type Module, type Page } from '../lib/db';
import { kappaleet, matchPage, parseLines } from '../lib/koealue';
import { href } from '../lib/router';
import { pageTitle } from '../lib/title';
import { Ikoni } from './Ikoni';

const grow = (el: HTMLTextAreaElement | null) => {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = el.scrollHeight + 2 + 'px'; // reunat mukaan
};
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

export function Koealue({ m, pages }: { m: Module; pages: Page[] }) {
  const items = m.koealue ?? [];
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  const sec = useRef<HTMLElement>(null);
  // korkeus mitataan uudelleen, kun fontti latautuu tai leveys muuttuu (puhelimen kääntö)
  useEffect(() => {
    const all = () => sec.current?.querySelectorAll('textarea').forEach(grow);
    document.fonts?.ready.then(all);
    addEventListener('resize', all);
    return () => removeEventListener('resize', all);
  }, []);
  // aina tuorein lista: Kumoa voi tulla vasta muiden muutosten jälkeen
  const now = () => getData().modules.find((x) => x.id === m.id)?.koealue ?? [];
  const put = (next: KoeKohta[]) => updateModule(m.id, { koealue: next.length ? next : undefined });
  const patch = (id: string, p: Partial<KoeKohta>) =>
    put(
      now().map((k) => {
        if (k.id !== id) return k;
        const { done: _d, ...rest } = { ...k, ...p };
        const done = 'done' in p ? p.done : k.done;
        return done ? { ...rest, done } : rest;
      }),
    );

  const add = (text: string) => {
    const lines = parseLines(text, now().map((k) => k.text));
    if (!lines.length) {
      if (clean(text)) toast('Kohta on jo koealueessa.');
      return;
    }
    const fresh = lines.map((t) => ({ id: uid(), text: t }));
    put([...now(), ...fresh]);
    if (fresh.length > 1) {
      const ids = new Set(fresh.map((k) => k.id));
      toast(`${fresh.length} kohtaa lisätty koealueeseen.`, { label: 'Kumoa', run: () => put(now().filter((k) => !ids.has(k.id))) });
    }
  };
  /** "kappaleet 1–7" yhtenä kohtana (vanha tai muokattu): omiksi kohdikseen samaan paikkaan. */
  const split = (k: KoeKohta, osat: string[]) => {
    const old = now();
    const have = new Set(old.filter((x) => x.id !== k.id).map((x) => x.text.toLowerCase()));
    const fresh = osat.filter((t) => !have.has(t.toLowerCase())).map((t) => ({ id: uid(), text: t, ...(k.done && { done: k.done }) }));
    put(old.flatMap((x) => (x.id === k.id ? fresh : [x])));
    toast('Jokainen kappale on nyt oma kohtansa.', {
      label: 'Kumoa',
      run: () => {
        const ids = new Set(fresh.map((x) => x.id));
        const list = now(), at = list.findIndex((x) => ids.has(x.id));
        const rest = list.filter((x) => !ids.has(x.id));
        put(at < 0 ? [...rest, k] : [...rest.slice(0, at), k, ...rest.slice(at)]);
      },
    });
  };
  const remove = (k: KoeKohta) => {
    const at = now().findIndex((x) => x.id === k.id);
    put(now().filter((x) => x.id !== k.id));
    toast('Kohta poistettu.', {
      label: 'Kumoa',
      run: () => {
        const list = now();
        if (!list.some((x) => x.id === k.id)) put([...list.slice(0, at), k, ...list.slice(at)]);
      },
    });
  };
  const clearAll = () => {
    const old = now();
    put([]);
    setAdding(false);
    toast('Koealue tyhjennetty.', { label: 'Kumoa', run: () => put([...old, ...now().filter((k) => !old.some((o) => o.id === k.id))]) });
  };
  const submit = () => {
    add(draft);
    setDraft('');
    requestAnimationFrame(() => grow(box.current));
  };

  if (!items.length && !adding)
    return (
      <button className="ka-start" onClick={() => (setAdding(true), requestAnimationFrame(() => box.current?.focus()))}>
        <b><Ikoni n="plus" s={16} /> Koealue</b>
        <span className="small muted">Kirjoita tai liitä opettajan ilmoittamat aiheet, niin voit rastia ne kerratuiksi.</span>
      </button>
    );

  const done = items.filter((k) => k.done).length;
  return (
    <section ref={sec} className="card ka" aria-labelledby="ka-h">
      <div className="ka-head">
        <h2 id="ka-h">Koealue</h2>
        {items.length > 0 && (
          <span className="small muted ka-n" aria-live="polite">
            {done === items.length ? `Kaikki ${items.length} kerrattu` : `${done} / ${items.length} kerrattu`}
          </span>
        )}
        {items.length > 0 && (
          <button className="btn ghost ka-clear" onClick={clearAll}>
            Tyhjennä
          </button>
        )}
      </div>
      {items.length > 0 && (
        <div className="ka-bar" aria-hidden="true">
          <i style={{ width: `${(done / items.length) * 100}%` }} />
        </div>
      )}
      {items.length > 0 && (
        <ul className="ka-list">
          {items.map((k) => {
            const p = matchPage(k.text, pages);
            return (
              <li key={k.id} className={'ka-row' + (k.done ? ' done' : '')}>
                <input type="checkbox" checked={!!k.done} onChange={(e) => patch(k.id, { done: e.target.checked ? Date.now() : undefined })} aria-label={`Kerrattu: ${k.text}`} />
                <textarea
                  key={k.text}
                  rows={1}
                  ref={grow}
                  defaultValue={k.text}
                  aria-label="Koealueen kohta"
                  onInput={(e) => grow(e.currentTarget)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.preventDefault(), e.currentTarget.blur());
                    if (e.key === 'Escape') ((e.currentTarget.value = k.text), e.currentTarget.blur());
                  }}
                  onBlur={(e) => {
                    const t = clean(e.currentTarget.value).slice(0, 300);
                    const osat = kappaleet(t);
                    if (!t) remove(k);
                    else if (osat.length > 1) split(k, osat);
                    else if (t !== k.text) patch(k.id, { text: t });
                  }}
                />
                {p && (
                  <a className="ka-page small" href={href(`sivu/${p.id}`)} aria-label={`Avaa sivu ${pageTitle(p)}`}>
                    {pageTitle(p)}<Ikoni n="seuraava" s={14} className="per" />
                  </a>
                )}
                <button className="ka-del" onClick={() => remove(k)} aria-label={`Poista kohta: ${k.text}`} title="Poista kohta">
                  <Ikoni n="sulje" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="ka-add">
        <textarea
          ref={box}
          rows={1}
          value={draft}
          placeholder={items.length ? 'Lisää kohta…' : 'Esim. Kappaleet 1–4'}
          aria-label="Lisää kohta koealueeseen"
          onChange={(e) => (setDraft(e.target.value), grow(e.currentTarget))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) (e.preventDefault(), draft.trim() && submit());
            if (e.key === 'Escape' && !draft && !items.length) setAdding(false);
          }}
          onPaste={(e) => {
            const t = e.clipboardData.getData('text');
            if (!/\n/.test(t.trim())) return;
            e.preventDefault();
            add(t);
          }}
        />
        <button className="btn" disabled={!draft.trim()} onClick={submit}>
          Lisää
        </button>
      </div>
      {!items.length && <p className="small muted ka-tip">Vinkki: liitä opettajan viesti, niin jokainen rivi tulee omaksi kohdakseen.</p>}
    </section>
  );
}
