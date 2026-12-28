// Laskukoe: ajastettu koe omista vanhoista laskuharjoituksista. Kokeen aikana ei vihjeitä eikä tarkistusta;
// lopuksi vastaukset verrataan ilman tekoälyä, ja laskut voi tarkistaa tekoälyllä tehtävä kerrallaan.
import { useEffect, useMemo, useRef, useState } from 'react';
import { LiveMd, useStream } from '../components/Live';
import { MathText } from '../components/MathText';
import { hasKey } from '../lib/ai';
import { checkVihko } from '../lib/apuri';
import { useData, type Laskukoe as Koe, type Module } from '../lib/db';
import { aineKokeelle, ajat, aloita, jaljella, kaynnissa, kello, kirjaa, koeEhdokkaat, lopeta, loppuu, MAARAT, merkitse, oletusAika, tallennaVastaukset, tarkistusTeksti, VAHINTAAN, type Luonnos } from '../lib/laskukoe';
import { href } from '../lib/router';
import { Missing } from './Module';

export function Laskukoe({ moduleId }: { moduleId: string }) {
  const d = useData()!;
  const m = d.modules.find((x) => x.id === moduleId);
  const k = m?.laskukoe;
  const [uusi, setUusi] = useState(false);
  if (!m) return <Missing />;

  return (
    <div className="narrow">
      <div className="crumb">
        <a href={href(`moduuli/${m.id}`)}>{`${m.code} ${m.name}`.trim()}</a>
      </div>
      <h1>Laskukoe</h1>
      {k && !k.palautettu ? (
        <KoeKaynnissa key={k.id} m={m} k={k} />
      ) : k && !uusi ? (
        <Tulos key={k.id} m={m} k={k} uusi={() => setUusi(true)} />
      ) : (
        <Aloitus m={m} started={() => setUusi(false)} />
      )}
    </div>
  );
}

function Aloitus({ m, started }: { m: Module; started: () => void }) {
  const d = useData()!;
  const count = useMemo(() => koeEhdokkaat(m, d.pages.filter((p) => !p.deleted)).length, [m, d.pages]);
  const maarat = MAARAT.filter((n) => n <= count);
  const [n, setN] = useState<number>(MAARAT[1]);
  const valittu = maarat.includes(n as (typeof MAARAT)[number]) ? n : (maarat.at(-1) ?? VAHINTAAN);
  const [min, setMin] = useState<number | null>(null);
  const aika = min !== null && ajat(valittu).includes(min) ? min : oletusAika(valittu);
  const [err, setErr] = useState('');

  const start = () => {
    setErr('');
    if (!aloita(m.id, valittu, aika)) return setErr('Tehtäviä ei löytynyt. Tee ensin harjoituksia laskuvihkoon.');
    started();
  };

  return (
    <div className="card stack">
      <p className="muted">
        Tehtävät tulevat omista vanhoista laskuharjoituksistasi eri aiheista. Väärin menneet ja palaavat tyypit tulevat useammin.
        Kokeen aikana ei ole vihjeitä eikä tarkistusta. Vastaukset tallentuvat koko ajan.
      </p>
      {count < VAHINTAAN ? (
        <p>Vanhoja tehtäviä on vasta {count}. Laskukokeeseen tarvitaan vähintään {VAHINTAAN}. Tee lisää harjoituksia harjoitussuunnitelmasta.</p>
      ) : (
        <>
          <div className="stack lkoe-valinnat">
            <div className="seg" role="group" aria-label="Tehtävien määrä">
              {maarat.map((x) => (
                <button key={x} aria-pressed={valittu === x} onClick={() => setN(x)}>{x} tehtävää</button>
              ))}
            </div>
            <div className="seg" role="group" aria-label="Aika">
              {ajat(valittu).map((x) => (
                <button key={x} aria-pressed={aika === x} onClick={() => setMin(x)}>{x} min</button>
              ))}
            </div>
          </div>
          <div className="row">
            <button className="btn go" onClick={start}>Aloita koe</button>
          </div>
        </>
      )}
      {err && <p className="err">{err}</p>}
    </div>
  );
}

function KoeKaynnissa({ m, k }: { m: Module; k: Koe }) {
  const [now, setNow] = useState(() => Date.now());
  const [i, setI] = useState(0);
  const [v, setV] = useState<Luonnos[]>(() => k.tehtavat.map((t) => ({ lasku: t.lasku ?? '', vastaus: t.vastaus ?? '' })));
  const vRef = useRef(v);
  const timer = useRef<number | undefined>(undefined);
  const left = jaljella(k, now);

  // vain tällä laitteella muokatut tallennetaan, ettei vanha näkymä korvaa toisen laitteen vastauksia
  const muutetut = useRef(new Set<number>());
  const omat = () => vRef.current.map((x, j) => (muutetut.current.has(j) ? x : undefined));

  const flush = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    tallennaVastaukset(m.id, k.id, omat());
    muutetut.current.clear();
  };
  // toiselta laitteelta tulleet vastaukset näkyviin, tässä kesken olevat pysyvät
  useEffect(() => {
    const next = k.tehtavat.map((t, j) => (muutetut.current.has(j) ? vRef.current[j] : { lasku: t.lasku ?? '', vastaus: t.vastaus ?? '' }));
    vRef.current = next;
    setV(next);
  }, [k.tehtavat]);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 1000);
    // lukittu puhelin tai taustalla ollut välilehti: aika lasketaan aloitushetkestä, vastaukset talteen ennen piilotusta
    const vis = () => (document.visibilityState === 'hidden' ? flush() : tick());
    document.addEventListener('visibilitychange', vis);
    addEventListener('pagehide', flush);
    return () => (clearInterval(id), document.removeEventListener('visibilitychange', vis), removeEventListener('pagehide', flush), flush());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // aika loppui (myös silloin, kun sovellus oli kiinni): koe palautetaan
  useEffect(() => {
    if (!kaynnissa(k, now)) lopeta(m.id, k.id, omat());
  }, [now, k, m.id]);

  const edit = (p: Partial<Luonnos>) => {
    const next = vRef.current.map((x, j) => (j === i ? { ...x, ...p } : x));
    vRef.current = next;
    muutetut.current.add(i);
    setV(next);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 600);
  };
  const handIn = () => {
    const tyhjia = vRef.current.filter((x) => !x.vastaus.trim()).length;
    if (!confirm(tyhjia ? `Palautetaanko koe? ${tyhjia} tehtävää on vielä ilman vastausta.` : 'Palautetaanko koe?')) return;
    clearTimeout(timer.current);
    lopeta(m.id, k.id, omat());
  };

  const t = k.tehtavat[i];
  const lopussa = left < 5 * 60000;
  return (
    <div className="stack">
      <div className="card lkoe-bar">
        <div className="lkoe-aika" role="timer" aria-label="Aikaa jäljellä">
          <span className="small muted">Aikaa jäljellä</span>
          <b className={lopussa ? 'lkoe-loppu' : ''}>{kello(left)}</b>
        </div>
        <span className="small muted">Päättyy klo {new Date(loppuu(k)).toLocaleTimeString('fi-FI', { hour: '2-digit', minute: '2-digit' })}</span>
        <button className="btn main" onClick={handIn}>Palauta koe</button>
      </div>
      <div className="seg" role="group" aria-label="Tehtävät">
        {k.tehtavat.map((_, j) => (
          <button key={j} aria-pressed={i === j} aria-label={`Tehtävä ${j + 1}${v[j].vastaus.trim() ? ', vastattu' : ''}`} onClick={() => setI(j)}>
            {j + 1}
            {v[j].vastaus.trim() && <span className="lkoe-piste" aria-hidden />}
          </button>
        ))}
      </div>
      <section className="card stack" aria-label={`Tehtävä ${i + 1}`}>
        <h2>Tehtävä {i + 1}/{k.tehtavat.length}</h2>
        <MathText className="lkoe-q" text={t.q} />
        <label className="field">
          <span>Laskut</span>
          <textarea value={v[i].lasku} rows={8} onChange={(e) => edit({ lasku: e.target.value })} />
        </label>
        <label className="field">
          <span>Vastaus</span>
          <input type="text" value={v[i].vastaus} onChange={(e) => edit({ vastaus: e.target.value })} />
        </label>
        <div className="spread">
          <button className="btn ghost" disabled={i === 0} onClick={() => setI(i - 1)}>Edellinen</button>
          <button className="btn" disabled={i === k.tehtavat.length - 1} onClick={() => setI(i + 1)}>Seuraava</button>
        </div>
      </section>
      <p className="small muted">Kokeen aikana ei ole vihjeitä eikä tarkistusta. Vastaukset tallentuvat, vaikka sulkisit sovelluksen.</p>
    </div>
  );
}

type Check = { i: number; busy: boolean; text: string; err?: string };

function Tulos({ m, k, uusi }: { m: Module; k: Koe; uusi: () => void }) {
  const [check, setCheck] = useState<Check | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  const live = useStream();
  const ai = hasKey();
  const aine = aineKokeelle(m);

  // varmistus: jos kirjaus jäi kesken (esim. lataus juuri palautuksen aikana), se tehdään nyt; kirjaa ei kirjaa kahdesti
  useEffect(() => {
    kirjaa(m.id);
  }, [m.id, k.id]);
  useEffect(() => () => ctrl.current?.abort(), []);

  const tarkista = async (i: number) => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    live.reset();
    setCheck({ i, busy: true, text: '' });
    try {
      const t = k.tehtavat[i];
      const text = (await checkVihko('kohta', tarkistusTeksti(t), [], c.signal, (x) => !c.signal.aborted && live.push(x), { aine, ans: t.ans })).trim();
      if (!c.signal.aborted) setCheck({ i, busy: false, text });
    } catch (e) {
      if (!c.signal.aborted) setCheck({ i, busy: false, text: '', err: (e as Error).message });
    }
  };

  const oikein = k.tehtavat.filter((t) => t.tulos === 'oikein').length;
  const auki = k.tehtavat.filter((t) => !t.tulos).length;
  return (
    <div className="stack">
      <div className="card spread">
        <div>
          <h2>{oikein}/{k.tehtavat.length} oikein</h2>
          <p className="small muted">
            {auki ? `Vertaa ${auki === 1 ? 'yksi vastaus' : `${auki} vastausta`} itse oikeaan vastaukseen. ` : ''}
            Väärin menneet tyypit palaavat harjoitussuunnitelmaan uusilla luvuilla.
          </p>
        </div>
        <button className="btn" disabled={auki > 0} onClick={uusi}>Uusi laskukoe</button>
      </div>
      {k.tehtavat.map((t, i) => (
        <section key={i} className="card stack" aria-label={`Tehtävä ${i + 1}`}>
          <div className="spread">
            <h2>Tehtävä {i + 1}</h2>
            <span className={`pill lkoe-tulos${t.tulos ? ' ' + t.tulos : ''}`}>{t.tulos === 'oikein' ? 'Oikein' : t.tulos === 'vaarin' ? 'Väärin' : 'Vertaa itse'}</span>
          </div>
          <p className="small muted">{t.aihe}</p>
          <MathText className="lkoe-q" text={t.q} />
          <dl className="lkoe-vast">
            <dt>Oma vastaus</dt>
            <dd>{t.vastaus?.trim() ? <MathText text={t.vastaus} /> : <span className="muted">Ei vastausta</span>}</dd>
            <dt>Oikea vastaus</dt>
            <dd><MathText text={t.ans} /></dd>
          </dl>
          {t.lasku?.trim() && (
            <details>
              <summary>Omat laskut</summary>
              <pre className="lkoe-lasku">{t.lasku}</pre>
            </details>
          )}
          {!t.tulos && (
            <div className="row">
              <span className="small">Onko vastauksesi sama kuin oikea vastaus?</span>
              <button className="btn" onClick={() => merkitse(m.id, i, true)}>Sama</button>
              <button className="btn" onClick={() => merkitse(m.id, i, false)}>Eri</button>
            </div>
          )}
          {check?.i === i ? (
            <div className="stack" aria-live="polite" aria-busy={check.busy}>
              {check.err ? (
                <div className="err spread" role="alert">
                  <span>{check.err}</span>
                  <button className="btn" onClick={() => void tarkista(i)}>Yritä uudelleen</button>
                </div>
              ) : check.busy && !live.text ? (
                <div className="progress small"><div className="spin" /> Pöllö laskee tehtävän itse…</div>
              ) : (
                <LiveMd text={check.text || live.text} busy={check.busy} />
              )}
              {!check.busy && !check.err && <p className="small muted">Tekoäly voi laskea väärin. Tulos ei muuta kokeen tulosta.</p>}
            </div>
          ) : (
            t.lasku?.trim() && (
              <div className="row">
                <button className="btn ghost" disabled={!ai || !!check?.busy} onClick={() => void tarkista(i)}>Tarkista laskut tekoälyllä</button>
                {!ai && <span className="small muted">Tarvitsee tekoälyavaimen. <a href={href('asetukset')}>Lisää avain asetuksissa</a></span>}
              </div>
            )
          )}
        </section>
      ))}
    </div>
  );
}
