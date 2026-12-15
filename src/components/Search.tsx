// Ctrl+K: pikahaku sivuista (otsikko, teksti, moduuli, oppiaine).
import { useEffect, useState } from 'react';
import { livePages, useData, type Page } from '../lib/db';
import { noteText } from '../lib/note';
import { go } from '../lib/router';
import { ICON } from './ui';
import { pageTitle } from '../lib/title';

export function Search({ onClose }: { onClose: () => void }) {
  const d = useData()!;
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const mods = new Map(d.modules.map((m) => [m.id, m]));
  const subj = new Map(d.subjects.map((s) => [s.id, s]));
  const folders = new Map(d.folders.map((f) => [f.id, f]));
  const where = (p: Page) => {
    const m = mods.get(p.moduleId);
    const f = p.folderId ? folders.get(p.folderId) : undefined;
    return `${m ? subj.get(m.subjectId)?.name ?? '' : ''} › ${m?.code ?? ''}${f ? ` › ${f.name}` : ''}`;
  };
  const hits = words.length
    ? livePages(d)
        .map((p) => {
          const head = `${mods.get(p.moduleId)?.code ?? ''} ${mods.get(p.moduleId)?.name ?? ''} ${where(p)} ${p.title}`.toLowerCase();
          const text = noteText(p.body);
          const body = text.toLowerCase();
          if (!words.every((w) => head.includes(w) || body.includes(w))) return null;
          const score = words.filter((w) => head.includes(w)).length;
          const i = words.map((w) => body.indexOf(w)).find((x) => x >= 0) ?? -1;
          const snip = i >= 0 ? text.slice(Math.max(0, i - 30), i + 60).replace(/\s+/g, ' ') : '';
          return { p, score, snip };
        })
        .filter((x) => x !== null)
        .sort((a, b) => b.score - a.score || b.p.updated - a.p.updated)
        .slice(0, 8)
    : [...livePages(d)].sort((a, b) => b.updated - a.updated).slice(0, 6).map((p) => ({ p, score: 0, snip: '' }));
  const open = (p: Page) => (onClose(), go(`sivu/${p.id}`));
  const ask = () => (onClose(), go(`kysy${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`));

  useEffect(() => setSel(0), [q]);
  return (
    <div className="modal" onClick={onClose}>
      <div className="dlg" role="dialog" aria-modal="true" aria-label="Haku" onClick={(e) => e.stopPropagation()}>
        <input
          autoFocus
          className="search"
          placeholder="Hae sivuja… esim. bi2 foto"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            else if (e.key === 'ArrowDown') (e.preventDefault(), setSel((s) => Math.min(hits.length, s + 1)));
            else if (e.key === 'ArrowUp') (e.preventDefault(), setSel((s) => Math.max(0, s - 1)));
            else if (e.key === 'Enter') (hits[sel] ? open(hits[sel].p) : ask());
          }}
        />
        {!words.length && hits.length > 0 && <div className="small muted">Viimeksi muokatut</div>}
        {hits.map(({ p, snip }, i) => (
          <button key={p.id} className={'hit' + (i === sel ? ' on' : '')} onMouseEnter={() => setSel(i)} onClick={() => open(p)}>
            <span className="ico">{ICON[p.type]}</span>
            <span className="ell">
              {pageTitle(p)}
              {snip && <span className="snip"> … {snip} …</span>}
            </span>
            <span className="date">{where(p)}</span>
          </button>
        ))}
        {words.length > 0 && hits.length === 0 && <div className="small muted">Ei osumia sivujen nimistä tai tekstistä.</div>}
        <button className={'hit ask' + (sel === hits.length ? ' on' : '')} onMouseEnter={() => setSel(hits.length)} onClick={ask}>
          <span className="ico" aria-hidden="true">?</span>
          <span className="ell">{q.trim() ? <>Kysy materiaalista: <b>{q.trim()}</b></> : 'Kysy materiaalista…'}</span>
        </button>
      </div>
    </div>
  );
}
