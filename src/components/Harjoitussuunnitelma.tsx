// Harjoitussuunnitelma moduulin sivulla: mitä lasketaan minäkin päivänä kokeeseen asti. Tehtävän teko avaa laskuvihkon.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { toast } from '../App';
import { hasKey } from '../lib/ai';
import { examDateOf, getData, updateModule, type Data, type Module, type SuunnitelmaTyo } from '../lib/db';
import { go, href } from '../lib/router';
import { plural } from '../lib/stats';
import { avattu, carryOver, dueTyot, isoDay, kertausSivu, kesken, makePlan, needsSpread, nextTyo, pickTyo, respread, setDone, startKertaus, startTask, TASOT, vihkossa, yllapitoTyot } from '../lib/suunnitelma';
import { AiButton } from './AiKey';
import { AiLaskuri } from './Vihko';
import { longDay } from './DatePick';
import { Ikoni } from './Ikoni';
import { SuunnitelmaPaja } from './SuunnitelmaPaja';

// käynnissä olevat työt säilyvät, vaikka sivulta poistuttaisiin
let busy: Record<string, string> = {};
const subs = new Set<() => void>();
const setBusy = (id: string, what?: string) => {
  const { [id]: _old, ...rest } = busy;
  busy = what ? { ...rest, [id]: what } : rest;
  subs.forEach((f) => f());
};
const useBusy = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => busy);

export function Harjoitussuunnitelma({ m, exam }: { m: Module; exam?: string }) {
  const what = useBusy()[m.id];
  const [all, setAll] = useState(false);
  const [own, setOwn] = useState<{ text: string; taso: 0 | 1 | 2 }>({ text: '', taso: 2 });
  const plan = m.suunnitelma;
  const today = isoDay();

  // väliin jääneet työt siirtyvät jäljellä oleville päiville, päivää kohden enintään katon verran
  useEffect(() => {
    if (plan && exam && needsSpread(plan, today, exam)) updateModule(m.id, { suunnitelma: respread(plan, today, exam) });
  }, [plan, exam, today, m.id]);

  const current = () => getData().modules.find((x) => x.id === m.id)?.suunnitelma;
  const make = async () => {
    if (!exam || busy[m.id]) return;
    const old = current();
    setBusy(m.id, 'plan');
    try {
      const next = await makePlan(m, exam);
      // tulokset, aloitetut tehtävät ja palaavat siirtyvät uuteen suunnitelmaan (haetaan vasta nyt, ettei odottaessa tehty katoa)
      updateModule(m.id, { suunnitelma: carryOver(current(), next) });
      // kumottu suunnitelma saa uuden ajan, jotta synkka pitää sen, ja välissä tehdyt tulokset siirtyvät siihen
      toast(`Harjoitussuunnitelma ${m.code} on valmis.`, old && { label: 'Kumoa', run: () => updateModule(m.id, { suunnitelma: carryOver(current(), { ...old, at: Date.now() }) }) });
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(m.id);
    }
  };
  /** oma = itse valittu tyyppi: se saa näkyä vihkon otsikossa. */
  const start = async (t: SuunnitelmaTyo | null, oma = false) => {
    if (!t || busy[m.id]) return;
    const at = location.hash;
    setBusy(m.id, t.id);
    try {
      const page = t.kind === 'kertaa' ? await startKertaus(m, t) : await startTask(m, t, undefined, undefined, oma);
      // jos opiskelija on jo siirtynyt muualle, häntä ei viedä pois
      if (location.hash === at) go(`sivu/${page}`);
      else toast(t.kind === 'kertaa' ? 'Kertaus on valmis.' : 'Laskutehtävä on valmis.', { label: 'Avaa', run: () => go(`sivu/${page}`) });
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(m.id);
    }
  };

  if (!plan)
    return (
      <section className="card ka hsu-start" aria-labelledby="hs-h">
        <div>
          <h2 id="hs-h">Harjoitussuunnitelma</h2>
          <p className="small muted">
            {!exam
              ? 'Aseta ensin koepäivä moduulin tiedoista. Suunnitelma jaetaan päiville sen mukaan.'
              : what
                ? 'Luetaan materiaalia ja opetussuunnitelmaa. Voit jatkaa muualla sillä aikaa.'
                : 'Pöllö lukee moduulin materiaalin ja opetussuunnitelman ja jakaa laskuharjoittelun päiville kokeeseen asti.'}
          </p>
        </div>
        {exam && what === 'plan' && <SuunnitelmaPaja exam={exam} title={m.code} />}
        {exam && (
          <AiButton className="btn main" disabled={!!what} run={() => void make()}>
            {what ? <><span className="spin" /> Tehdään…</> : <><Ikoni n="tekoaly" /> Tee suunnitelma</>}
          </AiButton>
        )}
      </section>
    );

  // kesken jäänyt tehtävä avataan vihkosta ennen kuin uusi tehdään
  const seuraava = () => {
    const k = kesken(current());
    if (!k) return void start(nextTyo(plan, exam));
    avattu.row = k.blockId ?? null;
    go(`sivu/${k.vihkoId}`);
  };
  // päiviin mahtumattomat lisätyöt eivät näy päivien listoissa; osattujen ylläpito on omana listanaan eikä kuulu kokeen töihin
  const tyot = plan.tyot.filter((t) => !t.yllapito && (t.done || !t.lisa));
  const lisa = plan.tyot.filter((t) => !t.yllapito && !t.done && t.lisa).length;
  const yllapito = yllapitoTyot(plan, today);
  const done = tyot.filter((t) => t.done).length;
  const n = tyot.length;
  const now = tyot.filter((t) => t.day === today).sort((a, b) => (b.askel ? 1 : 0) - (a.askel ? 1 : 0));
  const types = [...new Set(plan.tyot.filter((t) => t.kind === 'laske').map((t) => t.text))];
  const ownText = types.includes(own.text) ? own.text : (types[0] ?? '');
  const tulokset = plan.tyot.filter((t) => t.tulos && t.done && isoDay(new Date(t.done)) === today);
  const palaa = [...new Set(tulokset.filter((t) => t.tulos === 'palaa').map((t) => t.text))];
  const days = [...new Set(tyot.map((t) => t.day))].sort().filter((day) => day !== today);
  const row = (t: SuunnitelmaTyo) => {
    const pages = getData().pages;
    const vihko = pages.find((p) => p.id === t.vihkoId && !p.deleted);
    const kertaus = t.kind === 'kertaa' ? kertausSivu(m, t) : undefined;
    // aloitetun tehtävän tyyppi ja aihe vasta tarkistuksen jälkeen: kokeessakin menetelmä pitää tunnistaa itse
    const piilo = t.kind === 'laske' && !!t.blockId && !t.tulos && !t.done;
    return (
      <li key={t.id} className={'hsu-row' + (t.done ? ' done' : '')}>
        <label>
          <input type="checkbox" checked={!!t.done} onChange={(e) => setDone(m.id, t.id, e.target.checked)} />
          <span>
            <span className="hsu-t">{piilo ? 'Laskutehtävä' : t.text}</span>
            <span className="small muted">
              {t.kind === 'kertaa' ? 'Kertaa' : TASOT[t.taso ?? 0]}{piilo ? ' · aloitettu, tyyppi näkyy tarkistuksen jälkeen' : ` · ${t.aihe}`}
              {t.askel && !t.done && ' · uudelleen uusilla luvuilla'}
              {t.yllapito && !t.done && ' · osattu tyyppi, kertaus'}
              {t.tulos && (t.tulos === 'osattu' ? ' · osattu' : ' · palaa harjoitteluun')}
              {!t.pageId && ' · ei materiaalissasi'}
            </span>
          </span>
        </label>
        {kertaus ? (
          <a className="btn ghost" href={href(`sivu/${kertaus.page.id}`)}>{kertaus.tehty ? 'Avaa kertaus' : 'Avaa sivu'}</a>
        ) : t.kind === 'laske' && vihko && (t.done || vihkossa(t, pages)) ? (
          <a className="btn ghost" href={href(`sivu/${vihko.id}`)} onClick={() => (avattu.row = t.blockId ?? null)}>Avaa vihko</a>
        ) : (
          !t.done && (
            <AiButton className="btn" disabled={!!what} run={() => void start(t)}>
              {what === t.id ? <><span className="spin" /> Tehdään…</> : t.kind === 'kertaa' ? 'Tee kertaus' : 'Harjoittele'}
            </AiButton>
          )
        )}
      </li>
    );
  };

  return (
    <section className="card ka hsu" aria-labelledby="hs-h">
      <div className="ka-head">
        <h2 id="hs-h">Harjoitussuunnitelma</h2>
        <span className="small muted ka-n" aria-live="polite">{done === n ? `Kaikki ${n} tehty` : `${done} / ${n} tehty`}</span>
        <AiButton className="btn ghost ka-clear" disabled={!!what} run={() => void make()}>
          {what === 'plan' ? 'Tehdään…' : 'Tee uudelleen'}
        </AiButton>
      </div>
      <div className="ka-bar" aria-hidden="true"><i style={{ width: `${n ? (done / n) * 100 : 0}%` }} /></div>
      <h3>Tänään</h3>
      {now.length ? <ul className="ka-list">{now.map(row)}</ul> : <p className="small muted">Tälle päivälle ei ole harjoituksia.</p>}
      {lisa > 0 && <p className="small muted">{plural(lisa, 'harjoitus', 'harjoitusta')} jäi pois, ettei päivään tule liikaa. Saat niitä Seuraava tehtävä -napista, kun päivän työt on tehty.</p>}
      {tulokset.length > 0 && (
        <p className="hsu-tulos" aria-live="polite">
          Tänään laskettu {plural(tulokset.length, 'tehtävä', 'tehtävää')}, osattu {tulokset.length - tulokset.filter((t) => t.tulos === 'palaa').length}.
          {palaa.length > 0 && ` Palaa harjoitteluun: ${palaa.join(', ')}.`}
        </p>
      )}
      <div className="hsu-oma">
        <AiButton className="btn main" disabled={!!what} run={seuraava}>
          {what && what !== 'plan' ? <><span className="spin" /> Tehdään…</> : 'Seuraava tehtävä'}
        </AiButton>
        <span className="small muted">tai valitse itse</span>
        <select aria-label="Tehtävätyyppi" value={ownText} onChange={(e) => setOwn({ ...own, text: e.target.value })}>
          {types.map((t) => <option key={t}>{t}</option>)}
        </select>
        <select aria-label="Taso" value={own.taso} onChange={(e) => setOwn({ ...own, taso: Number(e.target.value) as 0 | 1 | 2 })}>
          {TASOT.map((t, i) => <option key={t} value={i}>{t}</option>)}
        </select>
        <AiButton className="btn" disabled={!!what} run={() => void start(pickTyo(plan, ownText, own.taso), true)}>Tee tehtävä</AiButton>
        {hasKey() && <AiLaskuri />}
      </div>
      {yllapito.length > 0 && (
        <>
          <h3>Osattujen kertaus</h3>
          <p className="small muted">Osatut tyypit palaavat koetasolla 30 ja 90 päivän päästä, jotta ne pysyvät muistissa ylioppilaskokeeseen asti. Ne eivät kuulu päivän töihin.</p>
          <ul className="ka-list">{yllapito.map(row)}</ul>
        </>
      )}
      {days.length > 0 && (
        <button className="btn ghost hsu-all" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Näytä vain tämä päivä' : `Näytä muut päivät (${plural(days.length, 'päivä', 'päivää')})`}
        </button>
      )}
      {all && days.map((day) => (
        <div key={day}>
          <h3>{longDay(day)}</h3>
          <ul className="ka-list">{tyot.filter((t) => t.day === day).map(row)}</ul>
        </div>
      ))}
    </section>
  );
}

/** Päivän laskut etusivulle ja kertauksen loppuun: linkki jokaisen moduulin suunnitelmaan. */
export function LaskeTanaan({ d, className }: { d: Data; className: string }) {
  return d.modules.map((m) => {
    const s = m.suunnitelma, e = examDateOf(d, m) ?? s?.exam;
    // kokeen jälkeen myös osattujen kertaus, ennen koetta se ei ole päivän töitä
    const n = dueTyot(s, e).length + (e && e < isoDay() ? yllapitoTyot(s).length : 0);
    return n ? <a key={m.id} className={className} href={href(`moduuli/${m.id}`)}>Laske {plural(n, 'tehtävä', 'tehtävää')} · {m.code}</a> : null;
  });
}
