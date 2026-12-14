// Jakson aloitus: moduulit LOPS-listasta, palkit ja koeviikon päivät.
import { useState } from 'react';
import { toast } from '../App';
import { hueStyle, modHue } from '../components/ui';
import {
  addModule, addSubject, deleteModuleIfEmpty, jaksoKey, jaksoLabel, saveJakso, updateModule, updateSettings, useData, type Data,
} from '../lib/db';
import { LOPS } from '../lib/lops';
import { go, href } from '../lib/router';
import { jaksoOptions } from './Module';

/** Lukuvuosi, joka on nyt käynnissä (alkaa elokuussa). */
const schoolYear = () => {
  const t = new Date();
  return t.getMonth() >= 7 ? t.getFullYear() : t.getFullYear() - 1;
};
const guessJakso = () => {
  const m = new Date().getMonth(); // syys–loka, marras–joulu, tammi–helmi, maalis–huhti, touko
  return jaksoKey(schoolYear(), m >= 7 && m <= 9 ? 1 : m >= 10 ? 2 : m <= 1 ? 3 : m <= 3 ? 4 : 5);
};

function subjectForCustom(d: Data, code: string) {
  const prefix = code.toUpperCase().replace(/[0-9.]+$/, '');
  const own = d.subjects.find((s) => s.code.toUpperCase() === prefix);
  if (own) return own;
  const lops = LOPS.find((s) => s.code.toUpperCase() === prefix);
  return lops ? addSubject(lops.code, lops.name) : addSubject('MUU', 'Muut');
}

export function JaksoPage({ k }: { k?: string }) {
  const d = useData()!;
  const [key, setKey] = useState(k ?? d.settings.current ?? guessJakso());
  const [q, setQ] = useState('');
  const [custom, setCustom] = useState<{ code: string; name: string } | null>(null);
  const first = !d.settings.startYear;
  const mods = d.modules.filter((m) => m.jakso === key).sort((a, b) => a.code.localeCompare(b.code, 'fi'));
  const jakso = d.jaksot.find((j) => j.key === key) ?? { key, examDays: {} };
  const palkit = [...new Set(mods.map((m) => m.palkki).filter((p): p is number => !!p))].sort((a, b) => a - b);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = words.length
    ? LOPS.flatMap((s) => s.modules.map(([code, name]) => ({ s, code, name })))
        .filter((x) => words.every((w) => `${x.code} ${x.name} ${x.s.name}`.toLowerCase().includes(w)))
        .slice(0, 8)
    : [];
  const ownOf = (code: string) => d.modules.find((m) => m.code.toUpperCase() === code.toUpperCase());

  const take = (code: string, name: string, subj: { code: string; name: string }) => {
    const own = ownOf(code);
    if (own) updateModule(own.id, { jakso: key });
    else addModule({ subjectId: addSubject(subj.code, subj.name).id, code, name, jakso: key });
    setQ('');
  };

  return (
    <div className="narrow">
      <div className="eyebrow gap24">{first ? 'Aloitus' : 'Jakso'}</div>
      <h1 className="h1">
        {jaksoLabel(d, key)} <span className="g">{key === d.settings.current ? 'nyt' : ''}</span>
      </h1>

      <div className="card stack gap24">
        <div className="grid g2">
          <label className="field">
            <span>Minä syksynä aloitit lukion?</span>
            <select value={d.settings.startYear ?? ''} onChange={(e) => updateSettings({ startYear: Number(e.target.value) })}>
              {first && <option value="">Valitse…</option>}
              {[0, 1, 2, 3].map((i) => {
                const y = schoolYear() - i;
                return <option key={y} value={y}>Syksyllä {y}</option>;
              })}
            </select>
          </label>
          <label className="field">
            <span>Jakso</span>
            <select value={key} onChange={(e) => setKey(e.target.value)}>
              {jaksoOptions(d).map((j) => <option key={j} value={j}>{jaksoLabel(d, j)}{j === d.settings.current ? ' (nyt)' : ''}</option>)}
            </select>
          </label>
        </div>
      </div>

      <h2 className="h2 gap48">Moduulit tässä jaksossa</h2>
      <p className="small muted">Yleensä 5–7. Palkki ratkaisee koepäivän.</p>
      <div className="pages">
        {mods.map((m) => (
          <div key={m.id} className="pagerow" style={hueStyle(modHue(d, m))}>
            <b className="mcode">{m.code}</b>
            <span className="ptitle ell">{m.name}</span>
            <label className="small muted row" style={{ marginLeft: 'auto', flexWrap: 'nowrap' }}>
              Palkki
              <select className="mini" value={m.palkki ?? ''} onChange={(e) => updateModule(m.id, { palkki: Number(e.target.value) || undefined })}>
                <option value="">–</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <button
              className="btn ghost"
              title="Poista tästä jaksosta"
              onClick={() => (deleteModuleIfEmpty(m.id) ? toast(`${m.code} poistettu.`) : (updateModule(m.id, { jakso: undefined }), toast(`${m.code} siirretty kohtaan Ilman jaksoa, sivut tallessa.`)))}
            >
              ✕
            </button>
          </div>
        ))}
      </div>
      <div className="card stack" style={{ marginTop: 8 }}>
        <input type="text" placeholder="Lisää moduuli… esim. bi2, maa6 tai ekologia" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && hits[0] && take(hits[0].code, hits[0].name, hits[0].s)} />
        {hits.map((h) => {
          const own = ownOf(h.code);
          const here = own?.jakso === key;
          return (
            <button key={h.s.code + h.code} className="hit" disabled={here} onClick={() => take(h.code, h.name, h.s)}>
              <b style={{ width: 64 }}>{h.code}</b>
              <span className="ell">{h.name}</span>
              <span className="date">{here ? 'jo tässä jaksossa' : own ? `sinulla jo${own.jakso ? ', ' + jaksoLabel(d, own.jakso) : ''} – siirrä tähän` : h.s.name}</span>
            </button>
          );
        })}
        {words.length > 0 && hits.length === 0 && !custom && (
          <button className="btn" onClick={() => setCustom({ code: q.trim().toUpperCase(), name: '' })}>Lisää oma moduuli “{q.trim()}”</button>
        )}
        {custom && (
          <div className="row">
            <input type="text" style={{ width: 110 }} value={custom.code} onChange={(e) => setCustom({ ...custom, code: e.target.value })} placeholder="Koodi" />
            <input type="text" style={{ flex: 1, width: 'auto' }} autoFocus value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} placeholder="Nimi" />
            <button
              className="btn main"
              disabled={!custom.code.trim()}
              onClick={() => {
                addModule({ subjectId: subjectForCustom(d, custom.code.trim()).id, code: custom.code, name: custom.name, jakso: key });
                setCustom(null);
                setQ('');
              }}
            >
              Lisää
            </button>
          </div>
        )}
        {d.modules.some((m) => !m.jakso) && !words.length && (
          <div className="row small">
            <span className="muted">Ilman jaksoa:</span>
            {d.modules.filter((m) => !m.jakso).map((m) => (
              <button key={m.id} className="pill" onClick={() => updateModule(m.id, { jakso: key })} title="Lisää tähän jaksoon">
                + {m.code || m.name}
              </button>
            ))}
          </div>
        )}
      </div>

      <h2 className="h2 gap48">Koeviikko</h2>
      {palkit.length === 0 ? (
        <p className="small muted">Valitse moduuleille palkit, niin voit antaa jokaiselle palkille koepäivän.</p>
      ) : (
        <div className="card grid g3">
          {palkit.map((p) => (
            <label key={p} className="field">
              <span>
                Palkki {p}: {mods.filter((m) => m.palkki === p).map((m) => m.code).join(', ')}
              </span>
              <input type="date" value={jakso.examDays[p] ?? ''} onChange={(e) => saveJakso({ ...jakso, examDays: { ...jakso.examDays, [p]: e.target.value } })} />
            </label>
          ))}
        </div>
      )}

      <div className="row gap48">
        {key !== d.settings.current ? (
          <button
            className="btn go big"
            disabled={!d.settings.startYear}
            onClick={() => {
              updateSettings({ current: key });
              toast(`${jaksoLabel(d, key)} aloitettu.`);
              go('');
            }}
          >
            Aloita tämä jakso
          </button>
        ) : (
          <a className="btn main big" href={href('')}>Valmis</a>
        )}
        <span className="small muted">Kaikki muutokset tallentuvat heti.</span>
      </div>
    </div>
  );
}
