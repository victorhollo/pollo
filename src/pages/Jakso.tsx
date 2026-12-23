// Jakson aloitus: moduulit LOPS-listasta, palkit ja koeviikon päivät.
import { useEffect, useState } from 'react';
import { useKansiot } from '../lib/kansiot';
import { toast } from '../App';
import { DatePick } from '../components/DatePick';
import { LukkariEdit } from '../components/Lukkari';
import { hueStyle, modHue } from '../components/ui';
import {
  addModule, addSubject, deleteModuleIfEmpty, examNear, jaksoKey, jaksoLabel, jaksoNear, KESTOT, kestoLabel, kestoOf, nextJakso, ownExam, parseJakso, restoreModule, saveJakso, setKesto, type Kesto, updateModule, updateSettings, useData, type Data, type Module,
} from '../lib/db';
import { LOPS } from '../lib/lops';
import { go, href } from '../lib/router';
import { jaksoOptions } from './Module';
import { Ikoni } from '../components/Ikoni';

/** Lukuvuosi, joka on nyt käynnissä (alkaa elokuussa). */
const schoolYear = () => {
  const t = new Date();
  return t.getMonth() >= 7 ? t.getFullYear() : t.getFullYear() - 1;
};
export const guessJakso = () => {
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

export function JaksoPage({ k, osa }: { k?: string; osa?: string }) {
  const d = useData()!;
  // ?osa=lukujarjestys vierittää suoraan lukujärjestykseen
  useEffect(() => {
    if (osa === 'lukujarjestys') document.getElementById('lj-h')?.scrollIntoView({ block: 'start' });
  }, [osa]);
  const [key, setKey] = useState(k ?? d.settings.current ?? guessJakso());
  const cur = d.settings.current;
  const vaihda = useKansiot(cur ? parseJakso(cur).n : null, parseJakso(key).n, key !== cur && !!d.settings.startYear);
  const [q, setQ] = useState('');
  const [custom, setCustom] = useState<{ code: string; name: string } | null>(null);
  const first = !d.settings.startYear;
  const mods = d.modules.filter((m) => m.jakso === key).sort((a, b) => a.code.localeCompare(b.code, 'fi'));
  const jakso = d.jaksot.find((j) => j.key === key) ?? { key, examDays: {} };
  // edellisestä jaksosta tähän jatkuvat (1,5 jaksoa): koe on tässä jaksossa
  const cont = d.modules.filter((m) => m.jatkuu && m.jakso && nextJakso(m.jakso) === key).sort((a, b) => a.code.localeCompare(b.code, 'fi'));
  const usesPalkki = (m: Module) => !ownExam(m);
  const palkit = [...new Set(mods.filter(usesPalkki).map((m) => m.palkki).filter((p): p is number => !!p))].sort((a, b) => a - b);
  const halves = [...cont, ...mods.filter((m) => m.half || m.jatkuu).sort((a, b) => kestoOf(a).localeCompare(kestoOf(b)) || a.code.localeCompare(b.code, 'fi'))];
  // kalenteriin merkitään jakson muut koepäivät
  const marks = (skip: string) => {
    const out: Record<string, string> = {};
    for (const p of palkit) {
      const day = jakso.examDays[p];
      if (day && `p${p}` !== skip) out[day] = [out[day], `palkki ${p}`].filter(Boolean).join(', ');
    }
    for (const m of halves) if (m.examDate && m.id !== skip) out[m.examDate] = [out[m.examDate], m.code].filter(Boolean).join(', ');
    return out;
  };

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
      <p className="small muted">Yleensä 5–7. Palkki ratkaisee koepäivän. Jos moduuli kestää vain puoli jaksoa (esim. MAA9) tai puolitoista jaksoa, valitse se kestoksi.</p>
      <div className="pages">
        {mods.map((m) => (
          <div key={m.id} className="pagerow jrow" style={hueStyle(modHue(d, m))}>
            <b className="mcode">{m.code}</b>
            <span className="ptitle ell">{m.name}</span>
            <span className="jsel">
              <label className="small muted row">
                Palkki
                <select className="mini" value={m.palkki ?? ''} onChange={(e) => updateModule(m.id, { palkki: Number(e.target.value) || undefined })}>
                  <option value="">–</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label className="small muted row">
                Kesto
                <select className="mini" value={kestoOf(m)} onChange={(e) => setKesto(m, e.target.value as Kesto)}>
                  {KESTOT.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
            </span>
            <button
              className="btn ghost"
              title="Poista tästä jaksosta"
              onClick={() =>
                deleteModuleIfEmpty(m.id)
                  ? toast(`${m.code} poistettu.`, { label: 'Kumoa', run: () => restoreModule(m) })
                  : (updateModule(m.id, { jakso: undefined }), toast(`${m.code} siirretty kohtaan Ilman jaksoa, sivut tallessa.`, { label: 'Kumoa', run: () => updateModule(m.id, { jakso: m.jakso }) }))
              }
            >
              <Ikoni n="sulje" />
            </button>
          </div>
        ))}
        {cont.map((m) => (
          <div key={m.id} className="pagerow jrow" style={hueStyle(modHue(d, m))}>
            <b className="mcode">{m.code}</b>
            <span className="ptitle ell">{m.name}</span>
            <button className="link small muted jcont" onClick={() => setKey(m.jakso!)}>
              Jatkuu jaksosta {parseJakso(m.jakso!).n}<Ikoni n="seuraava" s={14} className="per" />
            </button>
          </div>
        ))}
      </div>
      <div className="card stack" style={{ marginTop: 8 }}>
        <input type="text" placeholder="Lisää moduuli, esim. bi2" value={q} onChange={(e) => setQ(e.target.value)}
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

      <h2 className="h2 gap48">Koepäivät</h2>
      {palkit.length === 0 && halves.length === 0 ? (
        <p className="small muted">Valitse moduuleille palkit, niin voit antaa jokaiselle palkille koepäivän.</p>
      ) : (
        <>
          <p className="small muted">Palkin koepäivä koskee kaikkia sen moduuleja.{halves.length > 0 && ' Puolen tai puolentoista jakson moduulille annetaan oma päivä, koska sen koe on usein muulloin kuin koeviikolla.'}</p>
          <div className="card grid g3 dates">
            {palkit.map((p) => (
              <div key={p} className="field">
                <span>
                  Palkki {p} · {mods.filter((m) => m.palkki === p && usesPalkki(m)).map((m) => m.code).join(', ')}
                </span>
                <DatePick
                  label={`Palkin ${p} koepäivä`}
                  value={jakso.examDays[p] || undefined}
                  near={jaksoNear(d, key)}
                  marks={marks(`p${p}`)}
                  onChange={(v) => {
                    const examDays = { ...jakso.examDays };
                    if (v) examDays[p] = v;
                    else delete examDays[p];
                    saveJakso({ ...jakso, examDays });
                  }}
                />
              </div>
            ))}
            {halves.map((m) => {
              const pd = !ownExam(m) && m.palkki ? jakso.examDays[m.palkki] : undefined;
              return (
                <div key={m.id} className="field">
                  <span>
                    {m.code} · {m.jakso === key ? kestoLabel(m) : `jatkuu jaksosta ${parseJakso(m.jakso!).n}`}
                  </span>
                  <DatePick
                    label={`${m.code} koepäivä`}
                    value={m.examDate}
                    near={m.examDate ?? pd ?? examNear(d, m)}
                    marks={marks(m.id)}
                    placeholder={pd ? `Sama kuin palkki ${m.palkki}` : 'Valitse päivä'}
                    onChange={(v) => updateModule(m.id, { examDate: v })}
                  />
                </div>
              );
            })}
          </div>
        </>
      )}

      {!!d.settings.current && (
        <>
          <h2 className="h2 gap48" id="lj-h">Lukujärjestys</h2>
          {d.settings.lukkari && <p className="small muted">Sama lukujärjestys koskee joka jaksoa. Ruudussa näkyy palkin moduuli tässä jaksossa.</p>}
          <LukkariEdit jakso={key} />
        </>
      )}

      <div className="row gap48">
        {key !== d.settings.current ? (
          <button
            className="btn go big"
            disabled={!d.settings.startYear}
            onClick={() => {
              const label = jaksoLabel(d, key);
              updateSettings({ current: key });
              vaihda(() => {
                toast(`${label} aloitettu.`);
                go('');
              });
            }}
          >
            Aloita tämä jakso
          </button>
        ) : (
          <a className="btn main big" href={href('')}>Valmis</a>
        )}
        <span className="small muted">{!d.settings.startYear ? 'Valitse ensin, minä syksynä aloitit lukion.' : !d.settings.current ? 'Lukujärjestyksen voit lisätä myöhemmin.' : 'Kaikki muutokset tallentuvat heti.'}</span>
      </div>
    </div>
  );
}
