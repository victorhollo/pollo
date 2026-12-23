// Läksyt: lyhyt muistutus siitä, mitä pitää tehdä ja mihin mennessä. Näkyy etusivulla ja moduulin sivulla.
// Tehty läksy jää näkyviin yliviivattuna loppupäiväksi. Aiemmin tehdyt pysyvät tallessa (moduulin sivulla "Tehdyt").
import { useEffect, useRef, useState } from 'react';
import { toast } from '../App';
import { addLaksy, deleteLaksy, getData, inJakso, restoreLaksy, updateLaksy, useData, type Laksy } from '../lib/db';
import { chipLabel, dueLabel, schoolDays, shortDay, showNow, sortLaksyt } from '../lib/laksyt';
import { nextLessonDay } from '../lib/lukkari';
import { DatePick } from './DatePick';
import { lahetaLennokki, useLennokki } from '../lib/lenna';
import { Ikoni } from './Ikoni';

export type LaksyOpen = { edit?: Laksy; moduleId?: string };
const clean = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 300);

export function LaksyDialog({ edit, moduleId, onClose }: LaksyOpen & { onClose: () => void }) {
  const d = useData()!;
  const [days] = useState(() => schoolDays(new Date(), 3));
  const [text, setText] = useState(edit?.text ?? '');
  const [mid, setMid] = useState(edit ? (edit.moduleId ?? '') : (moduleId ?? ''));
  // ensi tunti lukujärjestyksen mukaan; uusi läksy menee sille päivälle, kunnes päivän valitsee itse
  const ensiOf = (id: string) => nextLessonDay(d, d.modules.find((m) => m.id === id));
  const [due, setDue] = useState<string | undefined>(() => (edit ? edit.due : (ensiOf(mid) ?? days[0])));
  const [other, setOther] = useState(() => !!edit?.due && !days.includes(edit.due) && edit.due !== ensiOf(mid));
  const touched = useRef(!!edit);
  const box = useRef<HTMLInputElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    addEventListener('keydown', k);
    return () => {
      removeEventListener('keydown', k);
      if (back?.isConnected) back.focus();
    };
  }, []);

  // tämän jakson moduulit palkkijärjestyksessä; valittu moduuli mukaan, vaikka se olisi toisesta jaksosta
  const mods = d.modules.filter((m) => inJakso(m, d.settings.current)).sort((a, b) => (a.palkki ?? 9) - (b.palkki ?? 9));
  const picked = d.modules.find((m) => m.id === mid);
  if (picked && !mods.includes(picked)) mods.unshift(picked);
  const ensi = nextLessonDay(d, picked);
  // aina viisi valintaa: yksi leveä ja neljä samankokoista. Muu valittu päivä näkyy kohdassa Muu päivä
  const first = ensi ?? days[0];
  const rest = days.filter((x) => x !== first).slice(0, 2);
  const isOther = other || (!!due && due !== first && !rest.includes(due));
  const t = clean(text);

  const save = () => {
    if (!t) return box.current?.focus();
    const p = { text: t, due: due || undefined, moduleId: picked?.id };
    if (edit) {
      updateLaksy(edit.id, p);
      toast('Läksy tallennettu.');
    } else {
      addLaksy(p);
      toast(`Läksy lisätty${p.due ? ` · ${dueLabel(p.due).text}` : ''}.`);
    }
    onClose();
  };
  const del = () => {
    const list = getData().laksyt;
    const at = list.findIndex((x) => x.id === edit!.id);
    const was = list[at] ?? edit!;
    deleteLaksy(was.id);
    toast('Läksy poistettu.', { label: 'Kumoa', run: () => restoreLaksy(was, at) });
    onClose();
  };
  const when = (v: string | undefined, o = false) => ((touched.current = true), setDue(v), setOther(o));
  const pickModule = (id: string) => {
    setMid(id);
    if (!touched.current) (setDue(ensiOf(id) ?? days[0]), setOther(false));
  };

  return (
    <div className="modal" onClick={onClose}>
      <div className="dlg lk-dlg" role="dialog" aria-modal="true" aria-labelledby="lk-h" onClick={(e) => e.stopPropagation()}>
        <div className="spread">
          <h2 id="lk-h" style={{ margin: 0 }}>{edit ? 'Muokkaa läksyä' : 'Uusi läksy'}</h2>
          <button className="btn ghost" onClick={onClose}>Sulje</button>
        </div>
        <label className="field">
          <span>Mitä pitää tehdä?</span>
          <input
            ref={box}
            type="text"
            value={text}
            maxLength={300}
            placeholder="Esim. Tehtävät 12–15"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), save())}
          />
        </label>
        <div className="field">
          <span id="lk-when">Mihin mennessä?</span>
          <div className="lk-when" role="group" aria-labelledby="lk-when">
            <button type="button" data-date={chipLabel(first) === 'Huomenna' ? shortDay(first) : undefined} aria-pressed={!isOther && due === first} onClick={() => when(first)}>
              {ensi ? `Ensi tunniksi · ${chipLabel(ensi).replace(/^Huomenna$/, 'huomenna')}` : chipLabel(first)}
            </button>
            {rest.map((x) => (
              <button key={x} type="button" aria-pressed={!isOther && due === x} onClick={() => when(x)}>
                {chipLabel(x)}
              </button>
            ))}
            <button type="button" aria-pressed={isOther} onClick={() => when(due, true)}>
              Muu päivä
            </button>
            <button type="button" aria-pressed={!isOther && !due} onClick={() => when(undefined)}>
              Ei päivää
            </button>
          </div>
          {isOther && <DatePick label="Läksyn päivä" value={due} onChange={(v) => setDue(v)} clearable={false} />}
        </div>
        <label className="field">
          <span>Moduuli</span>
          <select value={picked?.id ?? ''} onChange={(e) => pickModule(e.target.value)}>
            <option value="">Ei moduulia</option>
            {mods.map((m) => (
              <option key={m.id} value={m.id}>
                {m.code} {m.name}
              </option>
            ))}
          </select>
        </label>
        <div className="row lk-acts">
          <button className="btn main" onClick={save} disabled={!t}>
            {edit ? 'Tallenna' : 'Lisää läksy'}
          </button>
          {edit && (
            <button className="btn ghost lk-del" onClick={del}>
              Poista läksy
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ l, code, onEdit }: { l: Laksy; code?: string; onEdit: () => void }) {
  const due = l.due ? dueLabel(l.due) : null;
  return (
    <li className={'lk-row' + (l.done ? ' done' : '')}>
      <input type="checkbox" checked={!!l.done} onChange={(e) => {
          if (e.target.checked) lahetaLennokki(e.target, code ?? getData().modules.find((m) => m.id === l.moduleId)?.code ?? '', l.text);
          updateLaksy(l.id, { done: e.target.checked ? Date.now() : undefined });
        }} aria-label={`Tehty: ${l.text}`} />
      <button className="lk-t" onClick={onEdit} title="Muokkaa läksyä">
        {code && <b>{code}</b>}
        {code && ' '}
        <span>{l.text}</span>
      </button>
      {due && <span className={'lk-due' + (due.late && !l.done ? ' late' : '')}>{due.text}</span>}
    </li>
  );
}

const MAX = 5;

/** Etusivun "Tänään"-palsta: kaikki läksyt. */
export function HomeLaksyt({ open }: { open: (o: LaksyOpen) => void }) {
  const d = useData()!;
  const [all, setAll] = useState(false);
  const list = sortLaksyt(d.laksyt.filter((l) => showNow(l)));
  useLennokki(list.some((l) => !l.done));
  if (!list.length)
    return (
      <button className="lk-first" onClick={() => open({})}>
        <Ikoni n="plus" /> Merkitse läksy
      </button>
    );
  const left = list.filter((l) => !l.done).length;
  const shown = all ? list : list.slice(0, MAX);
  const code = (l: Laksy) => d.modules.find((m) => m.id === l.moduleId)?.code;
  return (
    <section className="lk-home" aria-labelledby="lk-hh">
      <div className="lk-head">
        <h2 id="lk-hh" className="eyebrow">
          Läksyt{left ? ` · ${left}` : ''}
        </h2>
        <button className="lk-plus" onClick={() => open({})} aria-label="Uusi läksy" title="Uusi läksy">
          <Ikoni n="plus" />
        </button>
      </div>
      <ul className="lk-list">
        {shown.map((l) => (
          <Row key={l.id} l={l} code={code(l)} onEdit={() => open({ edit: l })} />
        ))}
      </ul>
      {list.length > MAX && (
        <button className="lk-more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Näytä vähemmän' : `Näytä kaikki (${list.length})`}
        </button>
      )}
    </section>
  );
}

/** Moduulin sivu: vain tämän moduulin läksyt. Näkyy, kun moduulilla on läksyjä. */
export function ModuleLaksyt({ moduleId, open }: { moduleId: string; open: (o: LaksyOpen) => void }) {
  const d = useData()!;
  const [old, setOld] = useState(false);
  const mine = d.laksyt.filter((l) => l.moduleId === moduleId);
  const now = sortLaksyt(mine.filter((l) => showNow(l)));
  const past = mine.filter((l) => !showNow(l)).sort((a, b) => b.done! - a.done!);
  useLennokki(now.some((l) => !l.done));
  if (!now.length && !old) return null;
  const left = now.filter((l) => !l.done).length;
  return (
    <section className="card lk-mod" aria-labelledby="lk-mh">
      <div className="lk-head">
        <h2 id="lk-mh">Läksyt</h2>
        <span className="small muted">{left ? `${left} tekemättä` : 'Kaikki tehty'}</span>
        {past.length > 0 && (
          <button className="btn ghost lk-past" aria-expanded={old} onClick={() => setOld(!old)}>
            {old ? 'Piilota tehdyt' : `Tehdyt (${past.length})`}
          </button>
        )}
      </div>
      <ul className="lk-list">
        {now.map((l) => (
          <Row key={l.id} l={l} onEdit={() => open({ edit: l })} />
        ))}
        {old && past.map((l) => <Row key={l.id} l={l} onEdit={() => open({ edit: l })} />)}
      </ul>
    </section>
  );
}
