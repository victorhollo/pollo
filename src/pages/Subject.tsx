import { Ring, hueStyle } from '../components/ui';
import { cardsOfModule, jaksoLabel, pagesOf, updateSubject, useData } from '../lib/db';
import { href } from '../lib/router';
import { memory, plural } from '../lib/stats';
import { Missing } from './Module';

export function SubjectPage({ id }: { id: string }) {
  const d = useData()!;
  const s = d.subjects.find((x) => x.id === id);
  if (!s) return <Missing />;
  const mods = d.modules.filter((m) => m.subjectId === id).sort((a, b) => (a.jakso ?? '9').localeCompare(b.jakso ?? '9') || a.code.localeCompare(b.code, 'fi'));
  return (
    <div className="narrow">
      <div className="crumb"><a href={href('')}>Etusivu</a></div>
      <div className="mod-head" style={hueStyle(s.hue)}>
        <div>
          <div className="eyebrow">Oppiaine</div>
          <h1 className="sr">{s.name}</h1>
          <input className="title-in" aria-label="Oppiaineen nimi" key={s.name} defaultValue={s.name} onBlur={(e) => e.target.value.trim() && updateSubject(id, { name: e.target.value.trim() })} />
        </div>
      </div>
      <div className="pages">
        {mods.map((m) => (
          <a key={m.id} className="pagerow" href={href(`moduuli/${m.id}`)}>
            <b className="mcode">{m.code}</b>
            <span className="ptitle ell">{m.name}</span>
            <span className="date">{m.jakso ? jaksoLabel(d, m.jakso) : 'ei jaksoa'} · {plural(pagesOf(d, m.id).length, 'sivu', 'sivua')}</span>
            <Ring v={memory(cardsOfModule(d, m.id))} hue={s.hue} />
          </a>
        ))}
      </div>
    </div>
  );
}
