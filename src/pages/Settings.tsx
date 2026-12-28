import { isLukio, TASOT, tasoOf, type Taso } from '../lib/taso';
import { IcsBox } from '../components/IcsBox';
import { downloadBackup } from '../lib/backup';
import { useEffect, useState } from 'react';
import { showKeys, toast } from '../App';
import { href } from '../lib/router';
import { plural } from '../lib/stats';
import { cleanKey, loadAi, PROVIDERS, saveAi, testConnection, type AiSettings, type Provider } from '../lib/ai';
import { exportData, importData, updateSettings, useData, wipeData } from '../lib/db';
import { NEW_PER_DAY } from '../lib/srs';
import { deleteCloud, GOOGLE_CLIENT_ID, listCopies, restoreCopy, startSync, stopSync, syncNow, useSync, type CloudCopy } from '../lib/sync';
import { applyUpdate, BUILD, checkUpdate, install, offlineStatus, usePwa } from '../lib/pwa';
import { Ikoni } from '../components/Ikoni';

export function Settings() {
  const d = useData()!;
  const sync = useSync();
  const [s, setS] = useState<AiSettings>(loadAi);
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const p = PROVIDERS[s.provider];
  const upd = (patch: Partial<AiSettings>) => {
    const n = { ...s, ...patch };
    setS(n);
    saveAi(n);
    setTest(null);
  };

  const backup = () => void downloadBackup();
  const restore = async (f?: File) => {
    if (!f) return;
    try {
      const t = await f.text();
      if (!confirm('Korvataanko nykyiset tiedot varmuuskopiolla?')) return;
      const was = await exportData(); // Kumoa palauttaa tilan ennen palautusta
      await importData(t);
      toast('Varmuuskopio palautettu.', { label: 'Kumoa', run: () => void importData(was).then(() => toast('Tiedot ennallaan.')) });
    } catch (e) {
      toast((e as Error).message || 'Tiedostoa ei voitu lukea.');
    }
  };

  return (
    <>
      <h1>
        Asetukset. <span className="g">{sync.on ? 'Tiedot ovat tällä laitteella ja Drivessasi.' : 'Kaikki pysyy tällä laitteella.'}</span>
      </h1>
      <div className="grid g2 gap24" style={{ alignItems: 'start' }}>
        <div className="stack">
        <div className="card stack">
          <h2>Opiskelu</h2>
          <div className="pagerow soft">
            <span className="ico" aria-hidden="true">
              <Ikoni n="koulu" />
            </span>
            <label className="ptitle" htmlFor="taso">
              Koulutaso
            </label>
            <select id="taso" className="mini" value={tasoOf(d) ?? ''} onChange={(e) => updateSettings({ taso: (e.target.value || undefined) as Taso | undefined })}>
              {!tasoOf(d) && <option value="">Valitse</option>}
              {TASOT.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          {isLukio(d) && <a className="pagerow soft" href={href('jakso?osa=lukujarjestys')}>
            <span className="ico" aria-hidden="true">
              <Ikoni n="viikko" />
            </span>
            <span className="ptitle">Lukujärjestys</span>
            <span className="date">{d.settings.lukkari ? plural(Object.keys(d.settings.lukkari.cells).length, 'tunti', 'tuntia') + ' viikossa' : 'ei vielä'}<Ikoni n="seuraava" s={14} className="per" /></span>
          </a>}
          <div className="pagerow soft">
            <span className="ico" aria-hidden="true">
              <Ikoni n="kortit" />
            </span>
            <label className="ptitle" htmlFor="newPerDay">
              Uusia kortteja päivässä
            </label>
            <select id="newPerDay" className="mini" value={d.settings.newPerDay ?? NEW_PER_DAY} onChange={(e) => updateSettings({ newPerDay: Number(e.target.value) })}>
              {[5, 10, 15, 20, 30, 50].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <IcsBox />
        </div>
        <div className="card stack">
          <h2>Tiedot ja varmuuskopio</h2>
          <p className="small muted" style={{ margin: 0 }}>
            {d.modules.length} {isLukio(d) ? 'moduulia' : 'kurssia'}, {d.pages.filter((p) => !p.deleted).length} sivua, {d.cards.length} korttia.{' '}
            {sync.on
              ? 'Tiedot ovat tämän selaimen muistissa ja synkattuina Driveesi. Varmuuskopio on lisäksi oma tiedosto talteen.'
              : 'Tiedot ovat vain tämän selaimen muistissa. Ota varmuuskopio, jos vaihdat laitetta tai tyhjennät selaimen.'}{' '}
            Avaimet eivät tule varmuuskopioon.
          </p>
          {GOOGLE_CLIENT_ID && <SyncBox />}
          <div className="btn-pair">
            <button className="btn main" onClick={backup}>
              Lataa varmuuskopio
            </button>
            <label className="btn">
              Palauta varmuuskopio
              <input type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={(e) => (void restore(e.target.files?.[0]), (e.target.value = ''))} />
            </label>
          </div>
          <a className="pagerow soft" href={href('roskakori')}>
            <span className="ico" aria-hidden="true">
              <Ikoni n="roska" />
            </span>
            <span className="ptitle">Roskakori</span>
            <span className="date">
              {(() => {
                const n = d.pages.filter((p) => p.deleted).length;
                return n ? plural(n, 'sivu', 'sivua') : 'tyhjä';
              })()}{' '}
              <Ikoni n="seuraava" s={14} />
            </span>
          </a>
          <a className="pagerow soft" href={href('tietoja')}>
            <span className="ico" aria-hidden="true">
              <Ikoni n="lukko" />
            </span>
            <span className="ptitle">Tietosuoja ja lisenssit</span>
            <span className="date"><Ikoni n="seuraava" s={14} /></span>
          </a>
          <div className="gap24">
            <button
              className="btn ghost"
              onClick={() =>
                confirm(
                  sync.on
                    ? 'Poistetaanko tämän laitteen kaikki moduulit, sivut ja kortit? Synkka katkaistaan ensin, joten Driven kopio ja muut laitteet säilyvät.'
                    : 'Poistetaanko kaikki moduulit, sivut ja kortit? Tätä ei voi perua. Ota ensin varmuuskopio.',
                ) && (stopSync(), wipeData(), toast('Tämän laitteen tiedot poistettu.'))
              }
            >
              Poista kaikki tiedot
            </button>
          </div>
        </div>
        </div>
        <div className="stack">
          <div className="card stack">
            <h2>Tekoäly</h2>
            <p className="small muted" style={{ margin: 0 }}>
              Muistiinpanot, kortit, visat ja selitykset tehdään tekoälyllä omalla avaimellasi. Avain tallentuu vain tähän selaimeen, ja tekoälyä käytetään vain, kun painat nappia.
            </p>
            <div className="seg ai-seg" role="group" aria-label="Tekoälypalvelu">
              {(Object.keys(PROVIDERS) as Provider[]).map((k) => (
                <button key={k} aria-pressed={s.provider === k} onClick={() => upd({ provider: k })}>
                  {PROVIDERS[k].name}
                  <small>{PROVIDERS[k].free ? 'ilmainen' : 'maksullinen'}</small>
                </button>
              ))}
            </div>
            <div className="card inset small">
              {s.provider === 'groq' ? (
                <>
                  1. Avaa{' '}
                  <a href={p.keyUrl} target="_blank" rel="noreferrer">
                    console.groq.com/keys
                  </a>{' '}
                  ja kirjaudu (esim. Google-tilillä).
                  <br />
                  2. Paina <b>Create API Key</b>, kopioi avain ja liitä se alle.
                  <br />
                  Vain varalle: mallit ovat heikompia kuin Geminissä, ilmainen raja on pieni, ja jos käytät samaa avainta muissa sovelluksissa, raja on yhteinen.
                </>
              ) : s.provider === 'gemini' ? (
                <>
                  1. Avaa{' '}
                  <a href={p.keyUrl} target="_blank" rel="noreferrer">
                    aistudio.google.com/apikey
                  </a>{' '}
                  ja kirjaudu Google-tilillä.
                  <br />
                  2. Paina <b>Create API key</b> ja valitse <b>Create project</b>, niin Pöllö saa oman projektin. Silloin ilmainen käyttöraja ei ole yhteinen muiden sovellustesi kanssa.
                  <br />
                  3. Kopioi avain ja liitä se alle.
                  <br />
                  Suositus: ilmainen, suomi on hyvää ja pitkä luku menee kerralla.
                </>
              ) : (
                <>
                  Maksullinen, laskutus käytön mukaan. Luo avain osoitteessa{' '}
                  <a href={p.keyUrl} target="_blank" rel="noreferrer">
                    console.anthropic.com
                  </a>
                  .
                </>
              )}
            </div>
            <label className="field">
              <span>{p.name}-avain</span>
              <input
                type="password"
                autoComplete="off"
                value={s.keys[s.provider] ?? ''}
                placeholder="Liitä avain tähän"
                onChange={(e) => upd({ keys: { ...s.keys, [s.provider]: cleanKey(e.target.value) } })}
              />
            </label>
            <label className="field">
              <span>Malli</span>
              <select value={s.models[s.provider] ?? p.models[0].id} onChange={(e) => upd({ models: { ...s.models, [s.provider]: e.target.value } })}>
                {p.models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}: {m.desc}
                  </option>
                ))}
              </select>
            </label>
            <div className="row">
              <button
                className="btn main"
                disabled={!s.keys[s.provider] || testing}
                onClick={async () => {
                  setTesting(true);
                  setTest(null);
                  try {
                    await testConnection(s);
                    setTest({ ok: true, text: 'Yhteys toimii.' });
                  } catch (e) {
                    setTest({ ok: false, text: (e as Error).message });
                  } finally {
                    setTesting(false);
                  }
                }}
              >
                {testing ? 'Testataan…' : 'Testaa yhteys'}
              </button>
            </div>
            {test && <div className={test.ok ? 'ok' : 'err'}>{test.text}</div>}
          </div>
          <AppBox />
          <div className="card stack">
          <h2>Pikanäppäimet</h2>
          <div className="small muted">
            Missä tahansa: <b>N</b> uusi sivu, <b>Ctrl K</b> tai <b>/</b> haku, <b>?</b> kaikki pikanäppäimet.
            <br />
            Kertauksessa: <b>välilyönti</b> näyttää vastauksen, <b>1–4</b> arvioi (Uudelleen, Vaikea, Osasin, Helppo).
          </div>
          <button className="btn ky-open" onClick={showKeys}>
            Näytä kaikki pikanäppäimet
          </button>
          </div>
        </div>
      </div>
    </>
  );
}

const UA = navigator.userAgent;
const IOS = /iPhone|iPad|iPod/.test(UA) || (/Mac/.test(UA) && navigator.maxTouchPoints > 1);
const ANDROID = /Android/.test(UA);
const MAC_SAFARI = !IOS && /Mac/.test(UA) && /Safari/.test(UA) && !/Chrome|Chromium|Edg|Firefox/.test(UA);

/** Asennus, toiminta ilman verkkoa ja päivitykset. */
function AppBox() {
  const p = usePwa();
  const [off, setOff] = useState<{ ready: number; total: number } | null>(null);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState('');
  const done = !!off && off.ready >= off.total;
  useEffect(() => {
    if (!p.sw || done) return;
    let on = true;
    const tick = () => void offlineStatus().then((s) => on && s && setOff(s));
    tick();
    const i = setInterval(tick, 1500);
    return () => ((on = false), clearInterval(i));
  }, [p.sw, done]);
  const check = async () => {
    setChecking(true);
    const r = await checkUpdate();
    setChecking(false);
    setNote(r === 'uusi' ? 'Uusi versio latautuu. Päivitä-nappi tulee tähän hetken päästä.' : r === 'ei' ? 'Käytössä on uusin versio.' : 'Tarkistus ei onnistunut. Onko verkko päällä?');
  };
  const date = BUILD.split('-').reverse().map(Number).join('.');
  return (
    <div className="card stack">
      <h2>Sovellus</h2>
      {p.installed ? (
        <p className="small muted" style={{ margin: 0 }}>
          Pöllö on asennettu tälle laitteelle. Se aukeaa omasta kuvakkeestaan omaan ikkunaansa.
        </p>
      ) : p.canInstall ? (
        <>
          <p className="small muted" style={{ margin: 0 }}>
            Asenna Pöllö omaksi sovellukseksi: oma kuvake, oma ikkuna ja nopea avaus.
          </p>
          <button className="btn main app-install" onClick={() => void install().then((ok) => ok && toast('Pöllö on asennettu.'))}>
            Asenna Pöllö
          </button>
        </>
      ) : (
        <p className="small muted" style={{ margin: 0 }}>
          {IOS ? (
            <>
              Asenna Pöllö kotivalikkoon: paina Safarin <b>Jaa</b>-nappia ja valitse <b>Lisää Koti-valitsimeen</b>.
            </>
          ) : MAC_SAFARI ? (
            <>
              Asenna Pöllö omaksi sovellukseksi: Safarin valikosta <b>Arkisto → Lisää Dockiin</b>.
            </>
          ) : ANDROID ? (
            <>
              Asenna Pöllö aloitusnäytölle: avaa selaimen valikko (⋮) ja valitse <b>Asenna sovellus</b> tai <b>Lisää aloitusnäytölle</b>.
            </>
          ) : (
            <>
              Pöllön voi asentaa omaksi sovellukseksi Chromessa ja Edgessä: osoiterivin asennusnappi tai valikosta <b>Asenna sovellus</b>.
            </>
          )}
        </p>
      )}
      {p.sw && (
        <div className="card inset stack app-off">
          <h3 style={{ margin: 0 }}>Ilman verkkoa</h3>
          <p className="small" style={{ margin: 0 }} aria-live="polite">
            {done ? 'Valmis. Muistiinpanot, kortit ja kertaus toimivat myös ilman verkkoa.' : off ? `Ladataan talteen… ${Math.floor((off.ready / off.total) * 100)} %` : 'Ladataan talteen…'}
          </p>
          <p className="small muted" style={{ margin: 0 }}>
            Verkkoa tarvitsevat tekoäly, Drive-synkka, tekstintunnistus kuvasta ja laskuvihko.
          </p>
        </div>
      )}
      {p.waiting ? (
        <div className="ok spread app-upd">
          <span>Uusi versio on valmis.</span>
          <button className="btn main" onClick={() => void applyUpdate()}>
            Päivitä nyt
          </button>
        </div>
      ) : (
        <div className="spread app-ver">
          <span className="small muted">{BUILD ? `Versio ${date}` : 'Kehitysversio'}</span>
          {p.sw && (
            <button className="btn ghost" disabled={checking} onClick={() => void check()}>
              {checking ? 'Tarkistetaan…' : 'Tarkista päivitys'}
            </button>
          )}
        </div>
      )}
      {note && !p.waiting && (
        <p className="small muted" style={{ margin: 0 }} role="status">
          {note}
        </p>
      )}
    </div>
  );
}

/** Driven aiemmat tilat (yksi päivältä) ja Driven kopion poisto. */
function Aiemmat() {
  const [list, setList] = useState<CloudCopy[] | null>(null);
  const [busy, setBusy] = useState(false);
  const run = (f: () => Promise<void>) => async () => {
    setBusy(true);
    try {
      await f();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const date = (at: number) => new Date(at).toLocaleString('fi-FI', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
  const restore = (c: CloudCopy) =>
    run(async () => {
      if (!confirm(`Palautetaanko tila ${date(c.at)}? Silloin olleet sivut ja kortit palaavat silloiseen muotoon kaikilla laitteilla. Sen jälkeen lisätyt säilyvät.`)) return;
      const undo = await restoreCopy(c.id);
      toast('Aiempi tila palautettu.', { label: 'Kumoa', run: () => void undo().then(() => toast('Tiedot ennallaan.')) });
    })();
  return (
    <>
      {list?.map((c) => (
        <div key={c.id} className="spread">
          <span>{date(c.at)}</span>
          <button className="btn ghost" disabled={busy} onClick={() => void restore(c)}>Palauta</button>
        </div>
      ))}
      {list && !list.length && <p className="small muted" style={{ margin: 0 }}>Aiempia tiloja ei ole vielä. Pöllö ottaa niitä yhden päivässä ja säilyttää kymmenen viimeisintä.</p>}
      <div className="row">
        {!list && <button className="btn ghost" disabled={busy} onClick={run(async () => setList(await listCopies()))}>Aiemmat tilat</button>}
        <button
          className="btn ghost"
          disabled={busy}
          onClick={run(async () => {
            if (!confirm('Poistetaanko kaikki Pöllön tiedot Google Drivesta, myös aiemmat tilat? Tätä ei voi perua. Tämän laitteen tiedot säilyvät. Katkaise synkka ensin muilla laitteillasi, muuten ne lähettävät tiedot uudelleen.')) return;
            await deleteCloud();
            toast('Driven kopio poistettu ja synkka katkaistu.');
          })}
        >
          Poista Driven kopio
        </button>
      </div>
    </>
  );
}

function SyncBox() {
  const s = useSync();
  const at = s.last && new Date(s.last);
  const when =
    at &&
    (at.toDateString() === new Date().toDateString()
      ? `tänään klo ${at.toLocaleTimeString('fi-FI', { hour: '2-digit', minute: '2-digit' })}`
      : at.toLocaleString('fi-FI', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }));
  return (
    <div className="card inset stack">
      <h3 style={{ margin: 0 }}>Synkka Google Driveen</h3>
      {!s.on ? (
        <>
          <p className="small" style={{ margin: 0 }}>
            Tiedot tallessa omassa Google Drivessasi ja käytössä myös toisella laitteella. Pöllö synkkaa automaattisesti. Tiedot menevät Driven piilotettuun kansioon, jota vain Pöllö näkee.
            Tekoälyavain ei siirry.
          </p>
          <div className="row">
            <button className="btn main" disabled={s.busy} onClick={() => void startSync()}>
              {s.busy ? 'Yhdistetään…' : 'Ota synkka käyttöön'}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="small" style={{ margin: 0 }}>
            {s.busy ? 'Synkataan…' : s.needsLogin ? 'Tauolla: Google-kirjautuminen vanheni.' : when ? `Synkattu ${when}.` : 'Käytössä.'}
            {s.account && ` Tili ${s.account}.`} Muutokset siirtyvät noin minuutissa. Google-kirjautuminen
            kestää tunnin kerrallaan, minkä jälkeen jatkaminen vaatii yhden klikkauksen. Jos sama sivu muuttuu kahdella laitteella, uudempi jää voimaan ja vanhempi menee sivun versiohistoriaan.
          </p>
          <div className="row">
            <button className="btn" disabled={s.busy} onClick={() => void syncNow(true)}>
              Synkkaa nyt
            </button>
            <button className="btn ghost" onClick={() => confirm('Katkaistaanko synkka tällä laitteella? Tiedot jäävät tähän laitteeseen ja Driveen.') && stopSync()}>
              Katkaise
            </button>
          </div>
          <Aiemmat />
        </>
      )}
      {s.error && !s.needsLogin && <div className="err">{s.error}</div>}
    </div>
  );
}
