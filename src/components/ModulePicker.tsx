import { isLukio } from '../lib/taso';
// "Mihin?" – moduulin valinta: tämän jakson moduulit numeronäppäimillä, muut haulla.
import { useEffect, useState } from 'react';
import { foldersOf, inJakso, useData, type Module } from '../lib/db';
import { FolderIco } from '../pages/Module';
import { hueStyle, modHue } from './ui';

export function ModulePicker({ title, onPick, onClose, top, ask, prefer, preferTag }: { title: string; onPick: (mid: string) => void; onClose: () => void; top?: React.ReactNode; ask?: string; /** moduuli, jossa ollaan nyt: listan ensimmäiseksi */ prefer?: string; /** merkintä ehdotetulle, oletus "tämä" */ preferTag?: string }) {
  const d = useData()!;
  const lk = isLukio(d);
  const here = d.modules.find((m) => m.id === prefer);
  const now = [...(here ? [here] : []), ...d.modules.filter((m) => inJakso(m, d.settings.current) && m.id !== here?.id)];
  const [all, setAll] = useState(now.length === 0);
  const [q, setQ] = useState('');
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = (m: Module) => `${m.code} ${m.name} ${d.subjects.find((s) => s.id === m.subjectId)?.name ?? ''}`.toLowerCase();
  const list = all ? d.modules.filter((m) => words.every((w) => hay(m).includes(w))).slice(0, 9) : now;

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onClose();
      if (all && (e.target as HTMLElement).tagName === 'INPUT' && e.key !== 'Enter') return;
      const n = Number(e.key);
      if (n >= 1 && n <= list.length) (e.preventDefault(), onPick(list[n - 1].id));
      if (e.key === 'Enter' && list[0]) (e.preventDefault(), onPick(list[0].id));
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  });

  return (
    <div className="modal" onClick={onClose}>
      <div className="dlg" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>{title}</h2>
        {top}
        {ask && <div className="small muted">{ask}</div>}
        {all && <input autoFocus aria-label={lk ? 'Hae moduulia' : 'Hae kurssia'} className="search" placeholder={lk ? 'Hae moduulia… esim. bi2 tai ekologia' : 'Hae kurssia tai ainetta…'} value={q} onChange={(e) => setQ(e.target.value)} />}
        <div className="pick">
          {list.map((m, i) => (
            <button key={m.id} onClick={() => onPick(m.id)} style={hueStyle(modHue(d, m))}>
              {!all && <kbd>{i + 1}</kbd>}
              {m.code ? <b>{m.code}</b> : null}
              <span>{m.name}</span>
              {!m.code && (() => { const sn = d.subjects.find((x) => x.id === m.subjectId)?.name; return sn && sn !== m.name ? <span className="muted">{sn}</span> : null; })()}
              {!all && m.id === here?.id && <small className="here">{preferTag ?? 'tämä'}</small>}
            </button>
          ))}
          {all && list.length === 0 && <div className="muted small">{lk ? 'Ei moduulia. Lisää moduuleja jakson aloituksessa.' : 'Ei kurssia. Lisää kursseja etusivulla.'}</div>}
        </div>
        {!all && (
          <button className="btn ghost" onClick={() => setAll(true)}>
            {lk ? 'Muu moduuli…' : 'Muu kurssi…'}
          </button>
        )}
      </div>
    </div>
  );
}

/** Kansion valinta siirrettäessä: "suoraan moduuliin" tai jokin moduulin kansioista. Numeronäppäimet toimivat. */
export function FolderPicker({ moduleId, current, onPick, onClose }: { moduleId: string; current?: string; onPick: (fid?: string) => void; onClose: () => void }) {
  const d = useData()!;
  const m = d.modules.find((x) => x.id === moduleId);
  const opts = [{ id: '', name: `Suoraan moduuliin ${m?.code ?? ''}`.trim() }, ...foldersOf(d, moduleId)];
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onClose();
      const n = Number(e.key);
      if (n >= 1 && n <= Math.min(9, opts.length)) (e.preventDefault(), onPick(opts[n - 1].id || undefined));
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  });
  return (
    <div className="modal" onClick={onClose}>
      <div className="dlg" role="dialog" aria-modal="true" aria-label="Mihin kansioon?" onClick={(e) => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>Mihin kansioon?</h2>
        <div className="pick fpick">
          {opts.map((f, i) => (
            <button key={f.id} autoFocus={i === 0} onClick={() => onPick(f.id || undefined)}>
              {i < 9 && <kbd>{i + 1}</kbd>}
              {f.id ? <FolderIco /> : null}
              <b>{f.name}</b>
              {current === f.id && <small className="here">nyt</small>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
