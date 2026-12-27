// Kokeen palautus: opettajan palauttama koe tehtävittäin. Ensin tehtävien määrä, sitten rivit.
// Kaikki tallentuu kirjoittaessa. Väärin menneestä kortti ja palaava harjoitus. Ei tekoälyä.
import { useState } from 'react';
import { toast } from '../App';
import { addCardsUndo, getData, updateModule, useData, type Module, type Palautus, type PalautusSyy, type PalautusTehtava } from '../lib/db';
import { aiheVaihtoehdot, EHDOTUS, fmtPisteet, kirjattava, kirjaus, korttiSivu, luePisteet, MAX_TEHTAVIA, menetetty, muutaTehtava, SYY_NIMI, SYYT, tyhjaTehtava, uusiPalautus, vastaava, yhteenveto } from '../lib/palautus';
import { href } from '../lib/router';
import { isoDay, record } from '../lib/suunnitelma';
import { Missing } from './Module';

const nyt = (id: string) => getData().modules.find((x) => x.id === id)?.palautus;
const tallenna = (id: string, p: Palautus | undefined) => updateModule(id, { palautus: p ? { ...p, muutettu: Date.now() } : { at: Date.now(), muutettu: Date.now(), tehtavat: [] } }); // tyhjä = poistettu, jotta poisto menee myös toiselle laitteelle

export function PalautusPage({ moduleId }: { moduleId: string }) {
  const d = useData()!;
  const m = d.modules.find((x) => x.id === moduleId);
  if (!m) return <Missing />;
  return (
    <div className="narrow">
      <div className="crumb">
        <a href={href(`moduuli/${m.id}`)}>{`${m.code} ${m.name}`.trim()}</a>
      </div>
      <h1>Kokeen palautus</h1>
      {m.palautus?.tehtavat.length ? <Muokkaus m={m} p={m.palautus} /> : <Aloitus m={m} />}
    </div>
  );
}

function Aloitus({ m }: { m: Module }) {
  const [n, setN] = useState('');
  const luku = Number(n);
  const ok = Number.isInteger(luku) && luku >= 1 && luku <= MAX_TEHTAVIA;
  return (
    <div className="card stack">
      <p className="muted">Kirjoita palautetun kokeen pisteet tehtävittäin. Näet, mihin pisteet menivät ja mitä kannattaa harjoitella.</p>
      <form className="row pal-alku" onSubmit={(e) => (e.preventDefault(), ok && tallenna(m.id, uusiPalautus(luku)))}>
        <label className="field">
          <span>Montako tehtävää kokeessa oli?</span>
          <input type="text" inputMode="numeric" autoFocus value={n} onChange={(e) => setN(e.target.value.replace(/\D/g, '').slice(0, 2))} />
        </label>
        <button className="btn go" disabled={!ok}>Aloita</button>
      </form>
    </div>
  );
}

function Muokkaus({ m, p }: { m: Module; p: Palautus }) {
  const v = yhteenveto(p.tehtavat);
  const opts = aiheVaihtoehdot(m.suunnitelma);
  const top = v.syyt[0]?.pisteet ?? 0;
  const menetelma = [...new Set(p.tehtavat.filter((t) => t.syy === 'menetelma' && menetetty(t) > 0 && t.aihe?.trim()).map((t) => t.aihe!.trim()))];
  const lisaa = () => {
    const cur = nyt(m.id);
    if (cur && cur.tehtavat.length < MAX_TEHTAVIA) tallenna(m.id, { ...cur, muutettu: Date.now(), tehtavat: [...cur.tehtavat, tyhjaTehtava()] });
  };
  const poistaKaikki = () => {
    const cur = nyt(m.id);
    if (!cur) return;
    tallenna(m.id, undefined);
    toast('Kokeen palautus poistettu.', { label: 'Kumoa', run: () => tallenna(m.id, cur) });
  };

  return (
    <>
      <div className="card stack pal-tulos">
        <div className="pal-summa">
          <b>{fmtPisteet(v.saatu)} / {fmtPisteet(v.max)}</b> pistettä{v.pct !== null && <> · <b>{v.pct} %</b></>}
        </div>
        {v.syyt.length > 0 && (
          <>
            <h2 className="h2">Mihin pisteet menivät</h2>
            <ul className="pal-syyt">
              {v.syyt.map((x) => (
                <li key={x.syy}>
                  <span>{SYY_NIMI[x.syy]}</span>
                  <span className="bar"><i style={{ width: `${(x.pisteet / top) * 100}%` }} /></span>
                  <b>{fmtPisteet(x.pisteet)} p</b>
                </li>
              ))}
            </ul>
          </>
        )}
        {v.ilmanSyyta > 0 && <p className="small muted">{fmtPisteet(v.ilmanSyyta)} menetetylle pisteelle ei ole valittu syytä.</p>}
        {v.suurin && (
          <div className="pal-ehdotus">
            <b>Ehdotus</b>
            <p>{EHDOTUS[v.suurin]}</p>
            {v.suurin === 'menetelma' && menetelma.length > 0 && <p className="small">Aiheet: {menetelma.join(', ')}</p>}
          </div>
        )}
        <p className="small muted">
          {m.grade != null ? <>Arvosana {m.grade}. </> : <>Kun saat arvosanan, merkitse se <a href={href(`moduuli/${m.id}`)}>moduulin sivulle</a>.</>}
        </p>
      </div>

      {opts.length > 0 && (
        <datalist id={`pal-aiheet-${m.id}`}>
          {opts.map((o) => <option key={o} value={o} />)}
        </datalist>
      )}
      <ol className="pal-list">
        {p.tehtavat.map((t, i) => (
          <Rivi key={t.id} m={m} t={t} i={i} list={opts.length ? `pal-aiheet-${m.id}` : undefined} />
        ))}
      </ol>
      <div className="row pal-acts">
        {p.tehtavat.length < MAX_TEHTAVIA && <button className="btn" onClick={lisaa}>Lisää tehtävä</button>}
        <button className="btn ghost pal-del" onClick={poistaKaikki}>Poista palautus</button>
      </div>
      <p className="small muted">Muutokset tallentuvat heti.</p>
    </>
  );
}

function Pisteet({ label, value, onSave }: { label: string; value?: number; onSave: (n: number | undefined) => void }) {
  const [txt, setTxt] = useState(fmtPisteet(value));
  const bad = luePisteet(txt) === null;
  return (
    <label className="field pal-num">
      <span>{label}</span>
      <input
        type="text"
        inputMode="decimal"
        value={txt}
        aria-invalid={bad || undefined}
        onChange={(e) => {
          setTxt(e.target.value);
          const n = luePisteet(e.target.value);
          if (n !== null) onSave(n);
        }}
        onBlur={() => !bad && setTxt(fmtPisteet(value))}
      />
    </label>
  );
}

function Rivi({ m, t, i, list }: { m: Module; t: PalautusTehtava; i: number; list?: string }) {
  const [kortti, setKortti] = useState<{ front: string; back: string } | null>(null);
  const lost = menetetty(t);
  const s = m.suunnitelma;
  const muuta = (patch: Partial<Omit<PalautusTehtava, 'id'>>) => {
    const cur = nyt(m.id);
    if (cur) tallenna(m.id, muutaTehtava(cur, t.id, patch));
  };
  const poista = () => {
    const cur = nyt(m.id);
    if (!cur) return;
    const at = cur.tehtavat.findIndex((x) => x.id === t.id);
    const pois = cur.tehtavat[at];
    if (!pois) return;
    tallenna(m.id, { ...cur, muutettu: Date.now(), tehtavat: cur.tehtavat.filter((x) => x.id !== t.id) });
    toast(`Tehtävä ${i + 1} poistettu.`, {
      label: 'Kumoa',
      run: () => {
        const now = nyt(m.id) ?? { ...cur, tehtavat: [] };
        if (now.tehtavat.some((x) => x.id === pois.id)) return;
        const tehtavat = now.tehtavat.slice();
        tehtavat.splice(Math.min(at, tehtavat.length), 0, pois);
        tallenna(m.id, { ...now, muutettu: Date.now(), tehtavat });
      },
    });
  };
  const teeKortti = () => {
    if (!kortti) return;
    const pageId = korttiSivu(m.id, vastaava(s, t.aihe ?? '')?.pageId);
    const { n, undo } = addCardsUndo([{ pageId, front: kortti.front, back: kortti.back }]);
    if (!n) return toast('Kirjoita kortin kumpikin puoli. Samanlainen kortti voi olla jo olemassa.');
    muuta({ kortti: Date.now() });
    setKortti(null);
    toast('Kortti tehty. Se tulee kertaukseen.', { label: 'Kumoa', run: () => (undo(), muuta({ kortti: undefined })) });
  };
  const harjoitukseen = () => {
    const cur = getData().modules.find((x) => x.id === m.id);
    const r = cur?.palautus && kirjaus(cur.palautus, t.id, cur.suunnitelma, isoDay(), Date.now());
    if (!r) return;
    updateModule(m.id, { palautus: { ...r.palautus, muutettu: Date.now() }, suunnitelma: r.suunnitelma });
    record(m.id, r.tyoId, false);
    toast('Tyyppi palaa harjoitussuunnitelmaan huomenna.');
  };

  return (
    <li className="card pal-rivi">
      <div className="pal-head">
        <b>Tehtävä {i + 1}</b>
        {lost > 0 && <span className="small pal-lost">−{fmtPisteet(lost)} p</span>}
        <button className="btn ghost pal-del" onClick={poista} aria-label={`Poista tehtävä ${i + 1}`}>Poista</button>
      </div>
      <div className="pal-kentat">
        <Pisteet label="Pisteet" value={t.p} onSave={(p) => muuta({ p })} />
        <Pisteet label="Maksimi" value={t.max} onSave={(max) => muuta({ max })} />
        <label className="field pal-aihe">
          <span>Aihe</span>
          <input type="text" list={list} value={t.aihe ?? ''} placeholder={list ? 'Valitse tai kirjoita' : 'Kirjoita aihe'} onChange={(e) => muuta({ aihe: e.target.value || undefined })} />
        </label>
      </div>
      {lost > 0 && (
        <>
          <label className="field">
            <span>Miksi pisteitä meni?</span>
            <select value={t.syy ?? ''} onChange={(e) => muuta({ syy: (e.target.value || undefined) as PalautusSyy | undefined })}>
              <option value="">Valitse syy</option>
              {SYYT.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          {kortti ? (
            <div className="stack pal-kortti">
              <label className="field">
                <span>Etupuoli</span>
                <textarea rows={2} autoFocus value={kortti.front} onChange={(e) => setKortti({ ...kortti, front: e.target.value })} />
              </label>
              <label className="field">
                <span>Takapuoli</span>
                <textarea rows={3} value={kortti.back} onChange={(e) => setKortti({ ...kortti, back: e.target.value })} />
              </label>
              <div className="row">
                <button className="btn go" disabled={!kortti.front.trim() || !kortti.back.trim()} onClick={teeKortti}>Tallenna kortti</button>
                <button className="btn ghost" onClick={() => setKortti(null)}>Peru</button>
              </div>
            </div>
          ) : (
            <div className="row">
              <button className="btn" onClick={() => setKortti({ front: t.aihe?.trim() ?? '', back: '' })}>{t.kortti ? 'Tee toinen kortti' : 'Tee kortti'}</button>
              {s && !t.kirjattu && (
                <button className="btn" disabled={!kirjattava(t)} title={t.aihe?.trim() ? undefined : 'Kirjoita ensin aihe'} onClick={harjoitukseen}>Harjoittele uudelleen</button>
              )}
              {t.kortti && <span className="small muted">Kortti tehty.</span>}
              {t.kirjattu && <span className="small muted">Palaa harjoitussuunnitelmaan.</span>}
            </div>
          )}
          {s && !t.kirjattu && !t.aihe?.trim() && <p className="small muted">Kirjoita aihe, niin tyypin voi laittaa takaisin harjoitukseen.</p>}
        </>
      )}
    </li>
  );
}
