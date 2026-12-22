// Mistä materiaalista: kaikki, oppiaine tai moduuli. Vain ne, joissa on sivuja.
import type { Data } from '../lib/db';
import type { Scope } from '../lib/kysy';

export const scopeOf = (query: URLSearchParams): Scope =>
  query.get('moduuli') ? { kind: 'moduuli', id: query.get('moduuli')! } : query.get('aine') ? { kind: 'aine', id: query.get('aine')! } : { kind: 'kaikki' };
export const scopeQuery = (s: Scope) => (s.kind === 'kaikki' ? '' : `?${s.kind}=${s.id}`);

export const scopeName = (d: Data, s: Scope) => {
  if (s.kind === 'moduuli') {
    const m = d.modules.find((x) => x.id === s.id);
    return m ? `${m.code} ${m.name}`.trim() : 'Moduuli';
  }
  if (s.kind === 'aine') return d.subjects.find((x) => x.id === s.id)?.name ?? 'Oppiaine';
  return 'Kaikki sivut';
};

export function ScopePick({ d, id, scope, onPick, disabled }: { d: Data; id: string; scope: Scope; onPick: (s: Scope) => void; disabled?: boolean }) {
  const groups = d.subjects
    .map((s) => ({ s, ms: d.modules.filter((m) => m.subjectId === s.id && (m.id === scope.id || d.pages.some((p) => p.moduleId === m.id && !p.deleted && p.body.trim()))) }))
    .filter((g) => g.ms.length || g.s.id === scope.id);
  return (
    <select
      id={id}
      disabled={disabled}
      value={`${scope.kind}:${scope.id ?? ''}`}
      onChange={(e) => {
        const [kind, x] = e.target.value.split(':');
        onPick(kind === 'kaikki' ? { kind: 'kaikki' } : { kind: kind as Scope['kind'], id: x });
      }}
    >
      <option value="kaikki:">Kaikki sivut</option>
      {groups.map(({ s, ms }) => (
        <optgroup key={s.id} label={s.name}>
          <option value={`aine:${s.id}`}>Koko oppiaine: {s.name}</option>
          {ms.map((m) => (
            <option key={m.id} value={`moduuli:${m.id}`}>
              {m.code} {m.name}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
